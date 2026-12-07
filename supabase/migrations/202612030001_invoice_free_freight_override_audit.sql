begin;

create or replace function public.create_invoices_with_freight_audit(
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
  p_staff_user_id uuid default null
)
returns setof uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  packing_row packing_list%rowtype;
  override_reason text := btrim(coalesce(p_freight_override_reason, ''));
  free_freight_override boolean;
  brand_count integer;
  allocated_freight numeric;
  invalid_freight boolean;
  created_invoice_id uuid;
begin
  select * into strict packing_row
  from public.packing_list
  where id = p_packing_list_id
  for update;

  if p_customer_freight_charge is null or p_customer_freight_charge < 0
    or p_customer_freight_charge >= 'Infinity'::numeric
    or p_customer_freight_charge <> round(p_customer_freight_charge, 2) then
    raise exception 'Enter a non-negative customer freight charge to the cent';
  end if;

  free_freight_override := packing_row.shipping_fee = 0 and p_customer_freight_charge > 0;
  if free_freight_override and (override_reason = '' or char_length(override_reason) > 500) then
    raise exception 'Enter a free freight override reason of up to 500 characters';
  end if;

  select count(*), coalesce(sum(freight), 0),
    coalesce(bool_or(freight < 0 or freight <> round(freight, 2)), false)
  into brand_count, allocated_freight, invalid_freight
  from (
    select distinct brand_id_snapshot,
      coalesce((p_brand_freight_allocations ->> brand_id_snapshot::text)::numeric, 0) as freight
    from public.packing_list_line
    where packing_list_id = p_packing_list_id
  ) as brand_amounts;
  if brand_count > 1 and (invalid_freight or allocated_freight <> p_customer_freight_charge) then
    raise exception 'Brand freight allocations must equal the customer freight charge';
  end if;

  for created_invoice_id in
    select public.create_invoices_from_packing_list_with_terms(
      p_packing_list_id, p_invoice_date, p_brand_freight_allocations,
      p_brand_dropship_allocations, p_brand_tax_allocations, p_payment_terms, p_payment_days,
      p_customer_freight_charge, p_commission_overrides, p_commission_override_reasons
    )
  loop
    if free_freight_override then
      insert into public.audit_log (
        entity_type, entity_id, action, changed_by_user_id, old_values_json, new_values_json
      )
      select 'customer_invoice', invoice.id, 'free_freight_override', p_staff_user_id,
        jsonb_build_object('customer_freight_charge', packing_row.shipping_fee),
        jsonb_build_object(
          'reason', override_reason,
          'customer_freight_charge', p_customer_freight_charge,
          'brand_freight_charge', invoice.freight_amount,
          'packing_list_id', packing_row.id,
          'sales_order_id', packing_row.sales_order_id
        )
      from public.customer_invoice invoice
      where invoice.id = created_invoice_id;
    end if;
    return next created_invoice_id;
  end loop;
end;
$$;

revoke execute on function public.create_invoices_with_freight_audit(uuid, date, jsonb, jsonb, jsonb, text, integer, numeric, jsonb, jsonb, text, uuid) from public, anon, authenticated;
grant execute on function public.create_invoices_with_freight_audit(uuid, date, jsonb, jsonb, jsonb, text, integer, numeric, jsonb, jsonb, text, uuid) to service_role;
notify pgrst, 'reload schema';

commit;
