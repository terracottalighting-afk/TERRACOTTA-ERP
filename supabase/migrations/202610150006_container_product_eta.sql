begin;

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
  arrivals.incoming_quantity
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
  select
    min(incoming.expected_date) as next_incoming_eta,
    coalesce(sum(incoming.remaining_quantity), 0) as incoming_quantity
  from (
    select
      c.eta as expected_date,
      cl.quantity_packed - cl.quantity_received as remaining_quantity
    from public.import_container_line cl
    join public.import_container c on c.id = cl.import_container_id
    where cl.product_id = p.id
      and cl.is_active
      and c.loaded_date is not null
      and c.container_status not in ('draft', 'booked', 'cancelled', 'closed')
      and cl.quantity_packed > cl.quantity_received

    union all

    select
      ii.expected_date,
      greatest(ii.expected_quantity - greatest(ii.received_quantity, coalesce(loaded.packed_quantity, 0)), 0)
    from public.incoming_inventory ii
    left join lateral (
      select sum(cl.quantity_packed) as packed_quantity
      from public.import_container_line cl
      join public.import_container c on c.id = cl.import_container_id
      where cl.vendor_purchase_order_line_id = ii.vendor_purchase_order_line_id
        and cl.is_active
        and c.loaded_date is not null
        and c.container_status not in ('draft', 'booked', 'cancelled', 'closed')
    ) loaded on true
    where ii.product_id = p.id
      and ii.import_container_line_id is null
      and ii.status in ('expected', 'in_transit')
      and ii.expected_quantity > greatest(ii.received_quantity, coalesce(loaded.packed_quantity, 0))
  ) incoming
) arrivals on true;

commit;
