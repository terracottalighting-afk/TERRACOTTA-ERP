begin;

create or replace function public.create_rga_replacement_order(p_rga_id uuid)
returns table (sales_order_id uuid, sales_order_number text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rga public.rga%rowtype;
  v_source_order public.sales_order%rowtype;
  v_existing_order_id uuid;
  v_existing_order_number text;
  v_new_order_id uuid;
  v_new_order_number text;
  v_base_customer_po text;
  v_candidate_customer_po text;
  v_replacement_customer_po text;
  v_attempt integer;
  v_line_count integer;
begin
  select *
  into v_rga
  from public.rga
  where id = p_rga_id
  for update;

  if not found then
    raise exception 'RGA % was not found', p_rga_id;
  end if;

  if v_rga.status not in ('authorized', 'awaiting_return', 'received')
    or v_rga.approved_resolution_type <> 'replacement' then
    raise exception 'RGA % is not approved for a replacement order', v_rga.rga_number;
  end if;

  select replacement.sales_order_id, replacement_order.sales_order_number
  into v_existing_order_id, v_existing_order_number
  from public.rga_replacement_order replacement
  join public.sales_order replacement_order on replacement_order.id = replacement.sales_order_id
  where replacement.rga_id = p_rga_id
    and replacement.status <> 'cancelled'
  order by replacement.created_at desc
  limit 1;

  if v_existing_order_id is not null then
    return query select v_existing_order_id, v_existing_order_number;
    return;
  end if;

  select *
  into v_source_order
  from public.sales_order
  where id = v_rga.sales_order_id;

  if not found then
    raise exception 'Original sales order for RGA % was not found', v_rga.rga_number;
  end if;

  v_base_customer_po := coalesce(
    nullif(v_rga.original_customer_po_number_snapshot, ''),
    nullif(v_source_order.customer_po_number, ''),
    v_rga.rga_number
  );

  for v_attempt in 1..100 loop
    v_candidate_customer_po := v_base_customer_po || '-R' || lpad(floor(random() * 100)::int::text, 2, '0');

    if not exists (
      select 1
      from public.sales_order existing_order
      where existing_order.customer_account_id = v_rga.customer_account_id
        and lower(existing_order.customer_po_number) = lower(v_candidate_customer_po)
        and existing_order.status <> 'deleted'
    ) then
      v_replacement_customer_po := v_candidate_customer_po;
      exit;
    end if;
  end loop;

  if v_replacement_customer_po is null then
    raise exception 'Could not generate a unique replacement customer PO number for RGA %', v_rga.rga_number;
  end if;

  insert into public.sales_order as created_order (
    sales_order_number,
    customer_account_id,
    customer_location_id,
    ship_to_type,
    is_dropship,
    dropship_fee_amount,
    dropship_fee_override,
    dropship_fee_override_reason,
    customer_po_number,
    order_date,
    requested_ship_date,
    order_source,
    order_type,
    primary_showroom_enrollment_id,
    display_tracking_required,
    rga_id,
    invoice_required,
    status,
    shipping_readiness_status,
    credit_hold_status,
    credit_limit_snapshot,
    balance_at_order_entry_snapshot,
    acknowledgement_document_type,
    currency,
    payment_terms_snapshot,
    discount_percent_snapshot,
    bill_to_snapshot_json,
    ship_to_snapshot_json,
    ship_to_display_name_snapshot,
    customer_name_snapshot,
    customer_account_number_snapshot,
    legacy_account_id_snapshot,
    order_contact_snapshot_json,
    sales_rep_agency_id_snapshot,
    sales_rep_id_snapshot,
    territory_id_snapshot,
    ltl_freight_terms_snapshot,
    ground_freight_terms_snapshot,
    ltl_carrier_snapshot,
    ltl_carrier_account_number_snapshot,
    ground_carrier_snapshot,
    ground_carrier_account_number_snapshot,
    freight_review_required,
    freight_amount,
    tax_amount,
    notes
  )
  values (
    public.generate_sales_order_number(),
    v_rga.customer_account_id,
    v_source_order.customer_location_id,
    v_source_order.ship_to_type,
    v_source_order.is_dropship,
    0,
    false,
    null,
    v_replacement_customer_po,
    current_date,
    v_source_order.requested_ship_date,
    'manual',
    'rga_replacement',
    null,
    false,
    p_rga_id,
    false,
    'open',
    'not_ready',
    'none',
    v_source_order.credit_limit_snapshot,
    v_source_order.balance_at_order_entry_snapshot,
    'order_acknowledgement',
    v_source_order.currency,
    v_source_order.payment_terms_snapshot,
    0,
    v_source_order.bill_to_snapshot_json,
    v_source_order.ship_to_snapshot_json,
    v_source_order.ship_to_display_name_snapshot,
    v_source_order.customer_name_snapshot,
    v_source_order.customer_account_number_snapshot,
    v_source_order.legacy_account_id_snapshot,
    v_source_order.order_contact_snapshot_json,
    v_source_order.sales_rep_agency_id_snapshot,
    v_source_order.sales_rep_id_snapshot,
    v_source_order.territory_id_snapshot,
    v_source_order.ltl_freight_terms_snapshot,
    v_source_order.ground_freight_terms_snapshot,
    v_source_order.ltl_carrier_snapshot,
    v_source_order.ltl_carrier_account_number_snapshot,
    v_source_order.ground_carrier_snapshot,
    v_source_order.ground_carrier_account_number_snapshot,
    false,
    0,
    0,
    concat('Replacement for RGA ', v_rga.rga_number)
  )
  returning created_order.id, created_order.sales_order_number into v_new_order_id, v_new_order_number;

  insert into public.sales_order_line (
    sales_order_id,
    line_number,
    product_id,
    quantity_ordered,
    unit_price,
    discount_percent,
    price_overridden,
    price_override_reason,
    notes
  )
  select
    v_new_order_id,
    row_number() over (order by rga_line.id)::integer,
    rga_line.product_id,
    rga_line.quantity_authorized - rga_line.quantity_replaced,
    0,
    0,
    true,
    'RGA replacement order; no-charge replacement',
    concat('Replacement for RGA ', v_rga.rga_number)
  from public.rga_line
  where rga_line.rga_id = p_rga_id
    and rga_line.quantity_authorized > rga_line.quantity_replaced
    and rga_line.status <> 'cancelled';

  get diagnostics v_line_count = row_count;

  if v_line_count = 0 then
    raise exception 'RGA % has no authorized items remaining to replace', v_rga.rga_number;
  end if;

  insert into public.rga_replacement_order (
    rga_id,
    sales_order_id,
    replacement_reason,
    freight_charge_policy,
    status
  )
  values (
    p_rga_id,
    v_new_order_id,
    concat('Replacement for RGA ', v_rga.rga_number),
    'no_charge',
    'pending'
  );

  return query select v_new_order_id, v_new_order_number;
end;
$$;

revoke all on function public.create_rga_replacement_order(uuid) from public;
grant execute on function public.create_rga_replacement_order(uuid) to service_role;

commit;
