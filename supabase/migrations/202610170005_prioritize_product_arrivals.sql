begin;

create index if not exists incoming_inventory_vendor_po_line_eta_idx
  on public.incoming_inventory(vendor_purchase_order_line_id, expected_date)
  where import_container_line_id is null and status in ('expected', 'in_transit');

create or replace view public.inventory_sku_summary as
select
  p.id as product_id,
  p.sku,
  p.name as product_name,
  p.brand_id,
  balances.total_quantity_on_hand,
  balances.total_quantity_allocated,
  balances.total_quantity_available,
  balances.sellable_quantity,
  balances.non_sellable_quantity,
  balances.last_movement_at,
  arrivals.next_incoming_eta,
  coalesce(arrivals.incoming_quantity, 0) as incoming_quantity
from public.product p
left join lateral (
  select
    sum(case when ib.inventory_condition <> 'demolished_trash'
               and not coalesce(public.is_demolished_warehouse_location(ib.warehouse_location_id), false)
             then ib.quantity_on_hand else 0 end) as total_quantity_on_hand,
    sum(case when ib.inventory_condition <> 'demolished_trash'
               and not coalesce(public.is_demolished_warehouse_location(ib.warehouse_location_id), false)
             then ib.quantity_allocated else 0 end) as total_quantity_allocated,
    sum(case when not coalesce(public.is_demolished_warehouse_location(ib.warehouse_location_id), false)
             then ib.quantity_available else 0 end) as total_quantity_available,
    sum(case when ib.inventory_condition = 'regular'
               and not coalesce(public.is_demolished_warehouse_location(ib.warehouse_location_id), false)
             then ib.quantity_available else 0 end) as sellable_quantity,
    sum(case when ib.inventory_condition <> 'regular' and ib.inventory_condition <> 'demolished_trash'
               and not coalesce(public.is_demolished_warehouse_location(ib.warehouse_location_id), false)
             then ib.quantity_on_hand else 0 end) as non_sellable_quantity,
    max(ib.last_movement_at) as last_movement_at
  from public.inventory_balance ib
  where ib.product_id = p.id
) balances on true
left join lateral (
  with loaded_containers as (
    select
      c.id,
      c.eta as expected_date,
      sum(cl.quantity_packed - cl.quantity_received) as remaining_quantity
    from public.import_container_line cl
    join public.import_container c on c.id = cl.import_container_id
    where cl.product_id = p.id
      and cl.is_active
      and c.loaded_date is not null
      and c.receiving_completed_at is null
      and c.container_status::text not in
        ('draft', 'booked', 'cancelled', 'closed', 'delivered', 'delivered_with_exceptions', 'received')
      and cl.quantity_packed > cl.quantity_received
    group by c.id, c.eta
  ),
  live_purchase_orders as (
    select
      pol.id,
      forecast.expected_date,
      greatest(pol.quantity_ordered - greatest(pol.quantity_exited_factory, pol.quantity_received), 0) as remaining_quantity
    from public.vendor_purchase_order_line pol
    join public.vendor_purchase_order po on po.id = pol.vendor_purchase_order_id
    left join lateral (
      select min(ii.expected_date) as expected_date
      from public.incoming_inventory ii
      where ii.vendor_purchase_order_line_id = pol.id
        and ii.import_container_line_id is null
        and ii.status in ('expected', 'in_transit')
    ) forecast on true
    where pol.product_id = p.id
      and po.status::text not in
        ('draft', 'ready_for_review', 'for_vendor_confirmation', 'cancelled', 'closed')
      and pol.line_status::text not in ('cancelled', 'closed')
      and pol.production_status::text <> 'cancelled'
      and pol.quantity_ordered > greatest(pol.quantity_exited_factory, pol.quantity_received)
  ),
  candidates as (
    -- Loaded containers take precedence; only unexited units on live POs are a fallback.
    select expected_date, remaining_quantity from loaded_containers
    union all
    select expected_date, remaining_quantity from live_purchase_orders
    where not exists (select 1 from loaded_containers)
  )
  select
    expected_date as next_incoming_eta,
    sum(remaining_quantity) as incoming_quantity
  from candidates
  group by expected_date
  order by expected_date nulls last
  limit 1
) arrivals on true;

commit;
