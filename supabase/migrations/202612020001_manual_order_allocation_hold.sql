begin;

alter table public.sales_order_line
  add column allocation_ceiling_sets bigint
  check (allocation_ceiling_sets >= 0);

comment on column public.sales_order_line.allocation_ceiling_sets is
  'Manual ceiling on automatic reservations for this order line. NULL allows normal allocation. Shipment consumes the ceiling along with the reserved sets.';

create or replace function public.refresh_order_warehouse_reservation(p_line_id uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  line public.sales_order_line%rowtype;
  order_row public.sales_order%rowtype;
  target_warehouse uuid;
  remaining numeric;
  capacity numeric;
  other_reserved numeric;
  reserved_quantity numeric;
begin
  select * into line from public.sales_order_line where id = p_line_id for update;
  if not found then return; end if;
  perform 1 from public.product where id = line.product_id for update;
  select * into order_row from public.sales_order where id = line.sales_order_id;
  remaining := greatest(line.quantity_ordered - line.quantity_shipped - line.quantity_cancelled - line.quantity_cleared, 0);
  target_warehouse := line.fulfillment_warehouse_id;
  if not found or order_row.order_type = 'quote'
    or order_row.status not in ('open', 'partially_shipped', 'pending_invoicing', 'partial_closed') then
    remaining := 0;
  end if;
  if line.allocation_ceiling_sets is not null then
    remaining := least(remaining, line.allocation_ceiling_sets);
  end if;
  if target_warehouse is not null and not exists (
    select 1 from public.warehouse where id = target_warehouse and is_active
  ) then target_warehouse := null; end if;

  update public.inventory_allocation set allocation_status = 'released', released_at = now()
  where id in (select id from public.order_warehouse_reservation
    where sales_order_line_id = line.id and allocation_status in ('active', 'picked')
      and (remaining = 0 or warehouse_id is distinct from target_warehouse or product_id <> line.product_id));
  if remaining = 0 or target_warehouse is null then return; end if;
  select sets_after_legacy into capacity from public.warehouse_sku_reservation_summary
  where product_id = line.product_id and warehouse_id = target_warehouse;
  select coalesce(sum(quantity_allocated), 0) into other_reserved
  from public.order_warehouse_reservation
  where product_id = line.product_id and warehouse_id = target_warehouse
    and sales_order_line_id <> line.id and allocation_status in ('active', 'picked');
  reserved_quantity := least(floor(remaining), greatest(coalesce(capacity, 0) - other_reserved, 0));

  if reserved_quantity <= 0 then
    update public.inventory_allocation set allocation_status = 'released', released_at = now()
    where id in (select id from public.order_warehouse_reservation
      where sales_order_line_id = line.id and warehouse_id = target_warehouse and allocation_status in ('active', 'picked'));
    return;
  end if;

  insert into public.inventory_allocation (sales_order_line_id, product_id, warehouse_id, allocation_type, quantity_allocated)
  values (line.id, line.product_id, target_warehouse, 'on_hand', reserved_quantity)
  on conflict (sales_order_line_id, warehouse_id)
    where allocation_type = 'on_hand' and inventory_balance_id is null
      and warehouse_location_id is null and product_packing_box_id is null
  do update set product_id = excluded.product_id, quantity_allocated = excluded.quantity_allocated,
    allocation_status = case when inventory_allocation.allocation_status = 'picked'
      and inventory_allocation.quantity_allocated = excluded.quantity_allocated
      then 'picked'::public.inventory_allocation_status else 'active'::public.inventory_allocation_status end, released_at = null;
end;
$$;

create or replace function public.consume_manual_allocation_ceiling()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  -- A shipment consumes existing reserved sets. It does not free room on a
  -- manual ceiling for the same order to reserve the released demand again.
  new.allocation_ceiling_sets := greatest(0, floor(
    old.allocation_ceiling_sets - (new.quantity_shipped - old.quantity_shipped)
  ));
  return new;
end;
$$;

create trigger consume_manual_allocation_ceiling
before update of quantity_shipped on public.sales_order_line
for each row when (old.allocation_ceiling_sets is not null and new.quantity_shipped > old.quantity_shipped)
execute function public.consume_manual_allocation_ceiling();

drop trigger sync_order_line_warehouse_reservation on public.sales_order_line;
create trigger sync_order_line_warehouse_reservation
after insert or update of fulfillment_warehouse_id, product_id, quantity_ordered, quantity_shipped,
  quantity_cancelled, quantity_cleared, allocation_ceiling_sets on public.sales_order_line
for each row execute function public.sync_order_line_warehouse_reservation();

create or replace function public.update_order_line_allocation_hold(
  p_order_id uuid,
  p_line_id uuid,
  p_warehouse_id uuid,
  p_expected_reserved numeric,
  p_expected_ceiling bigint,
  p_release_sets bigint
)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  line public.sales_order_line%rowtype;
  current_reserved numeric;
  order_row public.sales_order%rowtype;
begin
  select * into line from public.sales_order_line
  where id = p_line_id and sales_order_id = p_order_id for update;
  if not found then raise exception 'The selected order line was not found'; end if;
  perform 1 from public.product where id = line.product_id for update;

  select * into strict order_row from public.sales_order where id = p_order_id;
  if order_row.order_type = 'quote'
    or order_row.status not in ('open', 'partially_shipped', 'pending_invoicing', 'partial_closed')
    or line.quantity_ordered <= line.quantity_shipped + line.quantity_cancelled + line.quantity_cleared
  then raise exception 'Only unshipped quantities on an open order can change reservations'; end if;

  if line.fulfillment_warehouse_id is null or line.fulfillment_warehouse_id is distinct from p_warehouse_id then
    raise exception 'The fulfillment warehouse changed. Refresh the order and try again';
  end if;
  select coalesce(sum(quantity_allocated), 0) into current_reserved
  from public.order_warehouse_reservation
  where sales_order_line_id = line.id and product_id = line.product_id
    and warehouse_id = line.fulfillment_warehouse_id and allocation_status in ('active', 'picked');
  if current_reserved is distinct from p_expected_reserved
    or line.allocation_ceiling_sets is distinct from p_expected_ceiling then
    raise exception 'The reservation changed. Refresh the order and review the current quantities';
  end if;

  if p_release_sets is null then
    if line.allocation_ceiling_sets is null then raise exception 'This line has no manual allocation hold'; end if;
    update public.sales_order_line set allocation_ceiling_sets = null where id = line.id;
  else
    if p_release_sets <= 0 or p_release_sets > current_reserved then
      raise exception 'Release a whole number of sets up to the current reserved quantity';
    end if;
    update public.sales_order_line set allocation_ceiling_sets = current_reserved - p_release_sets where id = line.id;
  end if;
end;
$$;

revoke all on function public.update_order_line_allocation_hold(uuid, uuid, uuid, numeric, bigint, bigint)
from public, anon, authenticated;
grant execute on function public.update_order_line_allocation_hold(uuid, uuid, uuid, numeric, bigint, bigint) to service_role;

create or replace view public.sales_order_line_warehouse_reservation as
select line.id as line_id, line.fulfillment_warehouse_id as warehouse_id, warehouse.name as warehouse_name,
  coalesce(reservation.quantity_allocated, 0) as reserved_sets,
  line.allocation_ceiling_sets,
  case when sales.order_type <> 'quote' and sales.status in ('open', 'partially_shipped', 'pending_invoicing', 'partial_closed')
    then greatest(line.quantity_ordered - line.quantity_shipped - line.quantity_cancelled
      - line.quantity_cleared - coalesce(reservation.quantity_allocated, 0), 0)
    else 0 end as awaiting_allocation_sets
from public.sales_order_line line
join public.sales_order sales on sales.id = line.sales_order_id
left join public.warehouse warehouse on warehouse.id = line.fulfillment_warehouse_id
left join public.order_warehouse_reservation reservation on reservation.sales_order_line_id = line.id
  and reservation.product_id = line.product_id and reservation.warehouse_id = line.fulfillment_warehouse_id
  and reservation.allocation_status in ('active', 'picked');

notify pgrst, 'reload schema';
commit;
