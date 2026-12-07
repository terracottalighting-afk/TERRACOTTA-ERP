begin;

create or replace function public.post_brand_invoices(
  p_packing_list_id uuid,
  p_invoice_date date,
  p_brand_freight_allocations jsonb,
  p_brand_dropship_allocations jsonb,
  p_brand_tax_allocations jsonb,
  p_payment_terms text,
  p_payment_days integer,
  p_customer_freight_charge numeric,
  p_commission_overrides jsonb,
  p_commission_override_reasons jsonb,
  p_freight_override_reason text,
  p_review jsonb,
  p_staff_user_id uuid default null
)
returns setof uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  shipment_id uuid;
  packing_row packing_list%rowtype;
  brand_ids uuid[];
  existing_ids uuid[];
  existing_brands uuid[];
  created_ids uuid[] := '{}';
  created_brands uuid[];
  calculated_due_date date;
  brand record;
  reviewed_brand jsonb;
  commission_override jsonb;
  commission_rate numeric;
  freight numeric;
  dropship numeric;
  tax numeric;
  allocated_freight numeric := 0;
  allocated_dropship numeric := 0;
  sync_noncommission_order boolean := false;
  invoice_id uuid;
  invoice_row customer_invoice%rowtype;
  posted_commission numeric;
  posted_rate numeric;
  posted_payee text;
begin
  select freight_shipment_id into shipment_id
  from public.packing_list where id = p_packing_list_id;
  perform 1 from public.freight_shipment
  where id = shipment_id and status in ('shipped', 'delivered')
  for share;
  if not found then
    raise exception 'Confirm the shipment before creating its invoices';
  end if;

  select * into packing_row from public.packing_list
  where id = p_packing_list_id for update;
  if not found or packing_row.freight_shipment_id is distinct from shipment_id
    or not packing_row.invoice_required or packing_row.status not in ('shipped', 'invoiced') then
    raise exception 'This packing list is no longer ready for invoicing';
  end if;

  perform 1 from public.packing_list_line where packing_list_id = packing_row.id for share;
  select array_agg(distinct brand_id_snapshot order by brand_id_snapshot)
  into brand_ids from public.packing_list_line where packing_list_id = packing_row.id;
  if coalesce(cardinality(brand_ids), 0) = 0 then
    raise exception 'The packing list has no shipped brand lines to invoice';
  end if;

  select array_agg(id order by brand_id), array_agg(brand_id order by brand_id)
  into existing_ids, existing_brands from public.customer_invoice
  where packing_list_id = packing_row.id and invoice_status <> 'void';
  if packing_row.invoice_generation_status_snapshot = 'fully_invoiced_by_brand'
    and existing_brands = brand_ids then
    -- A saved invoice set is a successful retry only if it matches the review.
    if packing_row.shipping_fee is distinct from p_customer_freight_charge
      or exists (
        select 1 from public.customer_invoice invoice
        where invoice.id = any(existing_ids) and (
          invoice.invoice_date is distinct from p_invoice_date
          or invoice.due_date is distinct from (p_review ->> 'dueDate')::date
          or invoice.payment_terms_snapshot is distinct from p_payment_terms
          or invoice.freight_amount is distinct from coalesce((p_brand_freight_allocations ->> invoice.brand_id::text)::numeric, 0)
          or invoice.freight_amount is distinct from (p_review -> 'brands' -> invoice.brand_id::text ->> 'freight')::numeric
          or invoice.dropship_fee_amount is distinct from coalesce((p_brand_dropship_allocations ->> invoice.brand_id::text)::numeric, 0)
          or invoice.dropship_fee_amount is distinct from (p_review -> 'brands' -> invoice.brand_id::text ->> 'dropship')::numeric
          or invoice.tax_amount is distinct from coalesce((p_brand_tax_allocations ->> invoice.brand_id::text)::numeric, 0)
          or invoice.tax_amount is distinct from (p_review -> 'brands' -> invoice.brand_id::text ->> 'tax')::numeric
          or invoice.subtotal_amount is distinct from (p_review -> 'brands' -> invoice.brand_id::text ->> 'subtotal')::numeric
          or invoice.total_amount is distinct from (p_review -> 'brands' -> invoice.brand_id::text ->> 'invoiceTotal')::numeric
        )
      ) then
      raise exception 'The saved invoices differ from this confirmation. Review the saved freight, taxes, and totals before continuing';
    end if;
    return query select unnest(existing_ids);
    return;
  end if;
  if existing_ids is not null or packing_row.invoice_generation_status_snapshot <> 'not_invoiced' then
    raise exception 'This packing list has an incomplete or inconsistent invoice set. Review the existing invoices before continuing';
  end if;

  if p_invoice_date is null or not isfinite(p_invoice_date)
    or p_invoice_date not between date '0001-01-01' and date '9999-12-31'
    or p_payment_days is null or p_payment_days < 0
    or (p_payment_terms is distinct from 'Other' and p_payment_days is distinct from
      case p_payment_terms when 'Upon Receipt' then 0 when 'Net 30' then 30
        when 'Net 60' then 60 when 'Net 90' then 90 end) then
    raise exception 'Check the invoice date and payment terms and review the invoices again';
  end if;
  calculated_due_date := coalesce(packing_row.ship_date, p_invoice_date) + p_payment_days;
  if p_review ->> 'invoiceDate' is distinct from to_char(p_invoice_date, 'YYYY-MM-DD')
    or p_review ->> 'shipmentDate' is distinct from to_char(packing_row.ship_date, 'YYYY-MM-DD')
    or p_review ->> 'dueDate' is distinct from to_char(calculated_due_date, 'YYYY-MM-DD') then
    raise exception 'The invoice or shipment dates changed. Review the dates before posting';
  end if;
  if jsonb_typeof(p_review -> 'brands') is distinct from 'object'
    or (select array_agg(key order by key) from jsonb_object_keys(p_review -> 'brands') as keys(key))
      is distinct from (select array_agg(id::text order by id::text) from unnest(brand_ids) as brands(id)) then
    raise exception 'The shipped brands changed. Return to Invoice Setup to review the current lines';
  end if;
  if p_customer_freight_charge is null or p_customer_freight_charge < 0
    or p_customer_freight_charge > 999999999999.99
    or p_customer_freight_charge <> round(p_customer_freight_charge, 2) then
    raise exception 'Enter a valid customer freight charge to the cent';
  end if;

  for brand in
    select brand_id_snapshot as id, max(brand_name_snapshot) as name, sum(line_total) as subtotal
    from public.packing_list_line where packing_list_id = packing_row.id group by brand_id_snapshot
  loop
    reviewed_brand := p_review -> 'brands' -> brand.id::text;
    freight := coalesce((p_brand_freight_allocations ->> brand.id::text)::numeric, 0);
    dropship := coalesce((p_brand_dropship_allocations ->> brand.id::text)::numeric, 0);
    tax := coalesce((p_brand_tax_allocations ->> brand.id::text)::numeric, 0);
    if exists (
      select 1 from unnest(array[freight, dropship, tax]) amount
      where amount < 0 or amount > 999999999999.99 or amount <> round(amount, 2)
    ) then
      raise exception 'Enter valid freight, drop-ship, and tax amounts to the cent for %', brand.name;
    end if;
    allocated_freight := allocated_freight + freight;
    allocated_dropship := allocated_dropship + dropship;
    if freight is distinct from (reviewed_brand ->> 'freight')::numeric
      or dropship is distinct from (reviewed_brand ->> 'dropship')::numeric
      or tax is distinct from (reviewed_brand ->> 'tax')::numeric then
      raise exception 'The reviewed freight, drop-ship fee, or tax for % does not match the submitted amounts. Review the invoice again', brand.name;
    end if;
    if brand.subtotal < 0 or brand.subtotal is distinct from (reviewed_brand ->> 'subtotal')::numeric
      or brand.subtotal + freight + dropship + tax is distinct from (reviewed_brand ->> 'invoiceTotal')::numeric then
      raise exception 'The reviewed product subtotal or invoice total for % changed. Review the invoice again', brand.name;
    end if;

    commission_override := coalesce(p_commission_overrides -> brand.id::text, '{}');
    if jsonb_typeof(commission_override) <> 'object'
      or (commission_override ? 'payable' and jsonb_typeof(commission_override -> 'payable') <> 'boolean') then
      raise exception 'Review the commission settings for %', brand.name;
    end if;
    commission_rate := (commission_override ->> 'percent')::numeric;
    if commission_rate < 0 or commission_rate > 100 or commission_rate <> round(commission_rate, 2) then
      raise exception 'Commission rates must be between 0 and 100 with up to two decimal places';
    end if;
    if (commission_override ->> 'payable')::boolean is distinct from packing_row.commission_payable_snapshot
      and commission_override ? 'payable'
      and nullif(btrim(p_commission_override_reasons ->> brand.id::text), '') is null then
      raise exception 'Enter a commission decision-change reason for %', brand.name;
    end if;
    sync_noncommission_order := sync_noncommission_order or
      coalesce(not (commission_override ->> 'payable')::boolean, false);
  end loop;

  if allocated_freight <> p_customer_freight_charge then
    raise exception 'Brand freight allocations must equal the customer freight charge';
  end if;
  if allocated_dropship <> packing_row.dropship_fee_amount then
    raise exception 'Brand drop-ship allocations must equal the saved drop-ship fee';
  end if;

  perform 1 from public.sales_order where id = packing_row.sales_order_id for update;

  for invoice_id in
    select public.create_invoices_with_freight_audit(
      p_packing_list_id, p_invoice_date, p_brand_freight_allocations, p_brand_dropship_allocations,
      p_brand_tax_allocations, p_payment_terms, p_payment_days, p_customer_freight_charge,
      p_commission_overrides, p_commission_override_reasons, p_freight_override_reason, p_staff_user_id
    )
  loop
    select * into strict invoice_row from public.customer_invoice where id = invoice_id;
    reviewed_brand := p_review -> 'brands' -> invoice_row.brand_id::text;
    select coalesce(sum(snapshot.commission_amount), 0), max(snapshot.commission_percent), max(agency.name)
    into posted_commission, posted_rate, posted_payee
    from public.commission_snapshot snapshot
    join public.sales_rep_agency agency on agency.id = snapshot.sales_rep_agency_id
    where snapshot.customer_invoice_id = invoice_id;

    if invoice_row.invoice_date is distinct from p_invoice_date
      or invoice_row.due_date is distinct from calculated_due_date
      or invoice_row.subtotal_amount is distinct from (reviewed_brand ->> 'subtotal')::numeric
      or invoice_row.freight_amount is distinct from coalesce((p_brand_freight_allocations ->> invoice_row.brand_id::text)::numeric, 0)
      or invoice_row.dropship_fee_amount is distinct from coalesce((p_brand_dropship_allocations ->> invoice_row.brand_id::text)::numeric, 0)
      or invoice_row.tax_amount is distinct from coalesce((p_brand_tax_allocations ->> invoice_row.brand_id::text)::numeric, 0)
      or invoice_row.total_amount is distinct from (reviewed_brand ->> 'invoiceTotal')::numeric then
      raise exception 'The posted invoice did not match the reviewed dates or amounts. Review the invoices again';
    end if;
    if invoice_row.commission_payable is distinct from (reviewed_brand ->> 'commissionPayable')::boolean
      or posted_commission is distinct from (reviewed_brand ->> 'commissionAmount')::numeric
      or posted_rate is distinct from (reviewed_brand ->> 'commissionRate')::numeric
      or posted_payee is distinct from reviewed_brand ->> 'commissionPayee' then
      raise exception 'Commission settings changed. Return to Invoice Setup to review the payee and rates';
    end if;
    created_ids := array_append(created_ids, invoice_id);
  end loop;
  select array_agg(brand_id order by brand_id) into created_brands
  from public.customer_invoice
  where packing_list_id = packing_row.id and id = any(created_ids) and invoice_status <> 'void';
  if cardinality(created_ids) <> cardinality(brand_ids) or created_brands is distinct from brand_ids
    or not exists (
      select 1 from public.packing_list where id = packing_row.id
        and invoice_generation_status_snapshot = 'fully_invoiced_by_brand'
    ) then
    raise exception 'The full set of brand invoices could not be created. Try again from Invoice Setup';
  end if;

  if sync_noncommission_order then
    update public.sales_order set commission_payable = false where id = packing_row.sales_order_id;
  end if;
  return query select unnest(created_ids);
end;
$$;

revoke execute on function public.post_brand_invoices(uuid, date, jsonb, jsonb, jsonb, text, integer, numeric, jsonb, jsonb, text, jsonb, uuid) from public, anon, authenticated;
grant execute on function public.post_brand_invoices(uuid, date, jsonb, jsonb, jsonb, text, integer, numeric, jsonb, jsonb, text, jsonb, uuid) to service_role;
notify pgrst, 'reload schema';

commit;
