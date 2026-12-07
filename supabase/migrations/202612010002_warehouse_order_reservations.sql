begin;

-- A location-level reservation needs reconciliation before it can be converted
-- to sets. Recheck the audited baseline under lock before changing the model.
lock table public.sales_order_line, public.inventory_allocation, public.inventory_balance in share row exclusive mode;
do $$
begin
  if exists (select 1 from public.sales_order_line where quantity_allocated > 0) or exists (
    select 1 from public.inventory_allocation
    where allocation_type = 'on_hand' and allocation_status in ('active', 'picked')
      and (inventory_balance_id is not null or warehouse_location_id is not null or product_packing_box_id is not null)
  ) then
    raise exception 'Reconcile existing order-linked box or bin reservations before cutting over';
  end if;
end;
$$;

create table if not exists public.inventory_legacy_allocation_hold (
  source_balance_id uuid primary key,
  product_id uuid not null references public.product(id),
  warehouse_id uuid not null references public.warehouse(id),
  location_id uuid not null,
  box_id uuid,
  quantity numeric(14,3) not null check (quantity > 0),
  recorded_at timestamptz not null default now()
);
alter table public.inventory_legacy_allocation_hold enable row level security;
revoke all on public.inventory_legacy_allocation_hold from public, anon, authenticated;
grant select on public.inventory_legacy_allocation_hold to service_role;

insert into public.inventory_legacy_allocation_hold (source_balance_id, product_id, warehouse_id, location_id, box_id, quantity)
select id, product_id, warehouse_id, warehouse_location_id, product_packing_box_id, quantity_allocated
from public.inventory_balance where quantity_allocated > 0
on conflict (source_balance_id) do nothing;

alter table public.sales_order_line add column if not exists fulfillment_warehouse_id uuid references public.warehouse(id);
alter table public.inventory_allocation drop constraint inventory_allocation_source_check;
alter table public.inventory_allocation add constraint inventory_allocation_source_check check (
  (allocation_type = 'on_hand' and (
    inventory_balance_id is not null or warehouse_location_id is not null
    or (sales_order_line_id is not null and warehouse_id is not null and product_packing_box_id is null
        and incoming_inventory_id is null and quantity_allocated = trunc(quantity_allocated))
  )) or (allocation_type = 'incoming' and incoming_inventory_id is not null)
) not valid;

create unique index if not exists inventory_allocation_order_warehouse_set_key
on public.inventory_allocation(sales_order_line_id, warehouse_id)
where allocation_type = 'on_hand' and inventory_balance_id is null
  and warehouse_location_id is null and product_packing_box_id is null;

create or replace view public.order_warehouse_reservation as
select id, sales_order_line_id, product_id, warehouse_id, quantity_allocated, allocation_status
from public.inventory_allocation
where allocation_type = 'on_hand' and inventory_balance_id is null
  and warehouse_location_id is null and product_packing_box_id is null
  and sales_order_line_id is not null and warehouse_id is not null;

create or replace view public.warehouse_sku_reservation_summary as
with scopes as (
  select product_id, warehouse_id from public.inventory_balance
  union
  select product_id, warehouse_id from public.order_warehouse_reservation
),
box_balances as (
  select b.product_id, b.warehouse_id, b.product_packing_box_id as box_id,
    sum(b.quantity_on_hand) as pickable_units,
    sum(b.quantity_available) as after_legacy_holds
  from public.inventory_balance b
  join public.warehouse_location l on l.id = b.warehouse_location_id
  join public.warehouse warehouse on warehouse.id = b.warehouse_id and warehouse.is_active
  left join public.warehouse_aisle a on a.id = l.warehouse_aisle_id
  left join public.warehouse_zone z on z.id = coalesce(a.warehouse_zone_id, l.warehouse_zone_id)
  where b.inventory_condition = 'regular' and l.is_active and l.is_pickable
    and regexp_replace(upper(trim(coalesce(z.zone_code, ''))), '[[:space:]_-]+', ' ', 'g')
      not in ('DEMOLISHED ZONE', 'QUARANTINE ZONE')
  group by b.product_id, b.warehouse_id, b.product_packing_box_id
),
requirements as (
  select id as product_id, null::uuid as box_id from public.product where no_box_needed
  union all
  select box.product_id, box.id from public.product_packing_box box
  join public.product p on p.id = box.product_id and not p.no_box_needed
  where box.is_active and box.is_required_for_sale
),
stock as (
  select s.product_id, s.warehouse_id,
    floor(coalesce(min(coalesce(b.pickable_units, 0)), 0)) as pickable_sets,
    floor(coalesce(min(coalesce(b.after_legacy_holds, 0)), 0)) as sets_after_legacy
  from scopes s
  left join requirements r on r.product_id = s.product_id
  left join box_balances b on r.product_id is not null and b.product_id = s.product_id
    and b.warehouse_id = s.warehouse_id and b.box_id is not distinct from r.box_id
  group by s.product_id, s.warehouse_id
),
reserved as (
  select product_id, warehouse_id, sum(quantity_allocated) as sets
  from public.order_warehouse_reservation where allocation_status in ('active', 'picked')
  group by product_id, warehouse_id
)
select stock.product_id, stock.warehouse_id, pickable_sets, sets_after_legacy,
  pickable_sets - sets_after_legacy as legacy_capacity_reduction,
  coalesce(reserved.sets, 0) as reserved_sets,
  greatest(sets_after_legacy - coalesce(reserved.sets, 0), 0) as available_sets
from stock left join reserved using (product_id, warehouse_id);

revoke all on public.order_warehouse_reservation, public.warehouse_sku_reservation_summary from public, anon, authenticated;
grant select on public.order_warehouse_reservation, public.warehouse_sku_reservation_summary to service_role;

create or replace view public.sales_order_line_warehouse_reservation as
select line.id as line_id, line.fulfillment_warehouse_id as warehouse_id, warehouse.name as warehouse_name,
  coalesce(reservation.quantity_allocated, 0) as reserved_sets
from public.sales_order_line line
left join public.warehouse warehouse on warehouse.id = line.fulfillment_warehouse_id
left join public.order_warehouse_reservation reservation on reservation.sales_order_line_id = line.id
  and reservation.warehouse_id = line.fulfillment_warehouse_id and reservation.allocation_status in ('active', 'picked');
revoke all on public.sales_order_line_warehouse_reservation from public, anon, authenticated;
grant select on public.sales_order_line_warehouse_reservation to service_role;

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

create or replace function public.default_order_line_warehouse()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if new.fulfillment_warehouse_id is null then
    select (array_agg(id))[1] into new.fulfillment_warehouse_id from public.warehouse where is_active having count(*) = 1;
  end if;
  return new;
end;
$$;

create or replace function public.sync_order_line_warehouse_reservation()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.refresh_order_warehouse_reservation(new.id);
  return new;
end;
$$;

create or replace function public.sync_order_warehouse_reservations()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare line_id uuid;
begin
  for line_id in select id from public.sales_order_line where sales_order_id = new.id order by product_id, id loop
    perform public.refresh_order_warehouse_reservation(line_id);
  end loop;
  return new;
end;
$$;

drop trigger if exists default_order_line_warehouse on public.sales_order_line;
create trigger default_order_line_warehouse before insert on public.sales_order_line
for each row execute function public.default_order_line_warehouse();
drop trigger if exists sync_order_line_warehouse_reservation on public.sales_order_line;
create trigger sync_order_line_warehouse_reservation after insert or update of fulfillment_warehouse_id, product_id,
  quantity_ordered, quantity_shipped, quantity_cancelled, quantity_cleared on public.sales_order_line
for each row execute function public.sync_order_line_warehouse_reservation();
drop trigger if exists sync_order_warehouse_reservations on public.sales_order;
create trigger sync_order_warehouse_reservations after update of status, order_type on public.sales_order
for each row when (old.status is distinct from new.status or old.order_type is distinct from new.order_type)
execute function public.sync_order_warehouse_reservations();

with sole_active_warehouse as (
  select (array_agg(id))[1] as id from public.warehouse where is_active having count(*) = 1
)
update public.sales_order_line line set fulfillment_warehouse_id = warehouse.id
from sole_active_warehouse warehouse, public.sales_order sales
where line.sales_order_id = sales.id and line.fulfillment_warehouse_id is null
  and sales.order_type <> 'quote' and sales.status in ('open', 'partially_shipped', 'pending_invoicing', 'partial_closed')
  and line.quantity_ordered > line.quantity_shipped + line.quantity_cancelled + line.quantity_cleared;

revoke all on function public.refresh_order_warehouse_reservation(uuid),
  public.sync_order_line_warehouse_reservation(), public.sync_order_warehouse_reservations()
from public, anon, authenticated;
grant execute on function public.refresh_order_warehouse_reservation(uuid) to service_role;

create or replace function public.remove_order_line_warehouse_reservation()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  delete from public.inventory_allocation
  where id in (select id from public.order_warehouse_reservation where sales_order_line_id = old.id);
  return old;
end;
$$;
drop trigger if exists remove_order_line_warehouse_reservation on public.sales_order_line;
create trigger remove_order_line_warehouse_reservation before delete on public.sales_order_line
for each row execute function public.remove_order_line_warehouse_reservation();

-- Keep legacy holds at their recorded balances until staff reconcile them.
-- New reservations never write to a location's quantity_allocated column.
create or replace function public.protect_legacy_location_allocations()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if (tg_op = 'INSERT' and new.quantity_allocated <> 0)
     or (tg_op = 'DELETE' and old.quantity_allocated <> 0)
     or (tg_op = 'UPDATE' and (new.quantity_allocated is distinct from old.quantity_allocated
       or (old.quantity_allocated > 0 and (
         new.warehouse_location_id is distinct from old.warehouse_location_id
         or new.inventory_condition is distinct from old.inventory_condition
         or new.product_packing_box_id is distinct from old.product_packing_box_id
       )))) then
    raise exception 'Location-level allocations are archived legacy holds. Reconcile the legacy hold before changing it';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
drop trigger if exists protect_legacy_location_allocations on public.inventory_balance;
create trigger protect_legacy_location_allocations before insert or update or delete on public.inventory_balance
for each row execute function public.protect_legacy_location_allocations();

-- Check the final balance after a transaction. Shipment release consumes the
-- reservation and the physical boxes in the same transaction.
create or replace function public.fill_waiting_warehouse_reservations(p_product_id uuid, p_warehouse_id uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  waiting_line uuid;
begin
  perform 1 from public.product where id = p_product_id for update;
  for waiting_line in
    select line.id from public.sales_order_line line
    join public.sales_order sales on sales.id = line.sales_order_id
    where line.product_id = p_product_id and line.fulfillment_warehouse_id = p_warehouse_id
      and sales.order_type <> 'quote' and sales.status in ('open', 'partially_shipped', 'pending_invoicing', 'partial_closed')
      and line.quantity_ordered > line.quantity_shipped + line.quantity_cancelled + line.quantity_cleared
    order by sales.order_date, sales.created_at, line.line_number, line.id
    for update of line skip locked
  loop
    exit when not exists (select 1 from public.warehouse_sku_reservation_summary
      where product_id = p_product_id and warehouse_id = p_warehouse_id and available_sets > 0);
    perform public.refresh_order_warehouse_reservation(waiting_line);
  end loop;
end;
$$;

create or replace function public.check_warehouse_reservation_capacity()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform 1 from public.product
  where id in (old.product_id, new.product_id) order by id for update;
  if exists (
    select 1 from public.warehouse_sku_reservation_summary
    where reserved_sets > sets_after_legacy
      and ((tg_op <> 'INSERT' and product_id = old.product_id and warehouse_id = old.warehouse_id)
        or (tg_op <> 'DELETE' and product_id = new.product_id and warehouse_id = new.warehouse_id))
  ) then
    raise exception 'The stock change would leave a warehouse order reservation without complete sets';
  end if;
  if tg_op <> 'DELETE' and new.inventory_condition = 'regular'
    and (tg_op = 'INSERT' or new.quantity_available > old.quantity_available
      or new.warehouse_id is distinct from old.warehouse_id
      or new.warehouse_location_id is distinct from old.warehouse_location_id)
  then
    perform public.fill_waiting_warehouse_reservations(new.product_id, new.warehouse_id);
  end if;
  return null;
end;
$$;
drop trigger if exists check_warehouse_reservation_capacity on public.inventory_balance;
create constraint trigger check_warehouse_reservation_capacity
after insert or update or delete on public.inventory_balance
deferrable initially deferred for each row execute function public.check_warehouse_reservation_capacity();

create or replace function public.reuse_released_warehouse_capacity()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if old.allocation_type = 'on_hand' and old.allocation_status in ('active', 'picked')
    and old.inventory_balance_id is null and old.warehouse_location_id is null
    and old.product_packing_box_id is null and old.warehouse_id is not null
    and (tg_op = 'DELETE' or new.allocation_status not in ('active', 'picked')
      or new.quantity_allocated < old.quantity_allocated or new.product_id <> old.product_id)
  then
    perform public.fill_waiting_warehouse_reservations(old.product_id, old.warehouse_id);
  end if;
  return null;
end;
$$;
drop trigger if exists reuse_released_warehouse_capacity on public.inventory_allocation;
create constraint trigger reuse_released_warehouse_capacity
after update or delete on public.inventory_allocation deferrable initially deferred
for each row execute function public.reuse_released_warehouse_capacity();

create or replace function public.validate_warehouse_pick()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  line public.sales_order_line%rowtype;
  reserved numeric;
  already_picked numeric;
  available_in_bin numeric;
begin
  select so_line.* into strict line from public.packing_list_line packed_line
  join public.sales_order_line so_line on so_line.id = packed_line.sales_order_line_id
  where packed_line.id = new.packing_list_line_id for update of so_line;
  if line.product_id <> new.product_id or not exists (
    select 1 from public.warehouse_location location join public.warehouse w on w.id = location.warehouse_id
    where location.id = new.warehouse_location_id and location.warehouse_id = new.warehouse_id
      and w.is_active and location.is_active and location.is_pickable
  ) then
    raise exception 'The pick must use an active, pickable location for the ordered SKU and warehouse';
  end if;
  if line.fulfillment_warehouse_id is null then
    update public.sales_order_line set fulfillment_warehouse_id = new.warehouse_id where id = line.id;
  elsif line.fulfillment_warehouse_id <> new.warehouse_id then
    raise exception 'Pick this SKU in its reserved fulfillment warehouse';
  end if;
  perform public.refresh_order_warehouse_reservation(line.id);
  select quantity_allocated into reserved from public.order_warehouse_reservation
  where sales_order_line_id = line.id and warehouse_id = new.warehouse_id and allocation_status in ('active', 'picked');
  select coalesce(sum(pick.box_quantity_shipped), 0) into already_picked
  from public.packing_list_line_box pick
  join public.packing_list_line packed_line on packed_line.id = pick.packing_list_line_id
  join public.packing_list packing on packing.id = packed_line.packing_list_id
  where packed_line.sales_order_line_id = line.id and packing.status in ('draft', 'released')
    and pick.product_packing_box_id is not distinct from new.product_packing_box_id and pick.id <> new.id;
  if already_picked + new.box_quantity_shipped > coalesce(reserved, 0) then
    raise exception 'The pick exceeds complete sets reserved for this order in the fulfillment warehouse';
  end if;
  select quantity_available into available_in_bin from public.inventory_balance b
  where b.id = new.inventory_balance_id and b.product_id = new.product_id and b.warehouse_id = new.warehouse_id
    and b.warehouse_location_id = new.warehouse_location_id
    and b.product_packing_box_id is not distinct from new.product_packing_box_id and b.inventory_condition = 'regular'
  for update;
  select coalesce(sum(pick.box_quantity_shipped), 0) into already_picked
  from public.packing_list_line_box pick
  join public.packing_list_line packed_line on packed_line.id = pick.packing_list_line_id
  join public.packing_list packing on packing.id = packed_line.packing_list_id
  where pick.inventory_balance_id = new.inventory_balance_id and pick.id <> new.id
    and packing.status in ('draft', 'released');
  if available_in_bin is null or already_picked + new.box_quantity_shipped > available_in_bin then
    raise exception 'There is not enough unpicked stock at this bin for the selected box';
  end if;
  return new;
end;
$$;
drop trigger if exists validate_warehouse_pick on public.packing_list_line_box;
create trigger validate_warehouse_pick before insert or update of warehouse_id, warehouse_location_id,
  product_packing_box_id, box_quantity_shipped on public.packing_list_line_box
for each row execute function public.validate_warehouse_pick();

create or replace function public.validate_freight_warehouse_reservations(p_shipment_id uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  packed record;
  reserved numeric;
begin
  for packed in
    select l.id, l.product_id, l.sales_order_line_id, l.quantity_shipped, so_line.fulfillment_warehouse_id, p.no_box_needed
    from public.packing_list_line l
    join public.packing_list packing on packing.id = l.packing_list_id
    join public.sales_order_line so_line on so_line.id = l.sales_order_line_id
    join public.product p on p.id = l.product_id
    where packing.freight_shipment_id = p_shipment_id
    order by l.product_id, l.sales_order_line_id, l.id
  loop
    perform public.refresh_order_warehouse_reservation(packed.sales_order_line_id);
    select quantity_allocated into reserved from public.order_warehouse_reservation
    where sales_order_line_id = packed.sales_order_line_id
      and warehouse_id = packed.fulfillment_warehouse_id and allocation_status in ('active', 'picked');
    if coalesce(reserved, 0) < (
      select sum(l.quantity_shipped) from public.packing_list_line l join public.packing_list packing on packing.id = l.packing_list_id
      where packing.freight_shipment_id = p_shipment_id and l.sales_order_line_id = packed.sales_order_line_id
    ) then raise exception 'Shipment exceeds the complete sets reserved in the fulfillment warehouse'; end if;
    if exists (
      select 1 from public.packing_list_line_box b where b.packing_list_line_id = packed.id
        and (b.warehouse_id is distinct from packed.fulfillment_warehouse_id or b.product_id <> packed.product_id
          or (packed.no_box_needed and b.product_packing_box_id is not null)
          or (not packed.no_box_needed and not exists (
            select 1 from public.product_packing_box box where box.id = b.product_packing_box_id
              and box.product_id = packed.product_id and box.is_active and box.is_required_for_sale
          )))
    ) then raise exception 'Shipment picks must match the required boxes and the reserved warehouse'; end if;
    if (
      packed.no_box_needed and (select coalesce(sum(b.box_quantity_shipped), 0)
        from public.packing_list_line_box b where b.packing_list_line_id = packed.id) <> packed.quantity_shipped
    ) or (
      not packed.no_box_needed and exists (
        select 1 from public.product_packing_box box
        where box.product_id = packed.product_id and box.is_active and box.is_required_for_sale
          and (select coalesce(sum(b.box_quantity_shipped), 0) from public.packing_list_line_box b
            where b.packing_list_line_id = packed.id and b.product_packing_box_id = box.id) <> packed.quantity_shipped
      )
    ) then raise exception 'Every required box must be picked for each set shipping'; end if;
  end loop;
end;
$$;

revoke all on function public.remove_order_line_warehouse_reservation(), public.check_warehouse_reservation_capacity(),
  public.validate_warehouse_pick(), public.validate_freight_warehouse_reservations(uuid),
  public.fill_waiting_warehouse_reservations(uuid, uuid), public.reuse_released_warehouse_capacity()
from public, anon, authenticated;

create or replace function public.update_reserved_draft_picks(p_packing_list_id uuid, p_shipment_id uuid, p_lines jsonb)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  adjustment record;
begin
  perform 1 from public.freight_shipment where id = p_shipment_id and status in ('pending', 'in_progress') for update;
  if not found then raise exception 'Only a pending shipment can be adjusted'; end if;
  perform 1 from public.packing_list where id = p_packing_list_id and freight_shipment_id = p_shipment_id
    and status = 'draft' for update;
  if not found then raise exception 'Only a draft packing list can be adjusted'; end if;
  if exists (
    select 1 from jsonb_to_recordset(p_lines) as a(line_id uuid, quantity numeric)
    where a.quantity < 0 or a.quantity <> trunc(a.quantity) or not exists (
      select 1 from public.packing_list_line l where l.id = a.line_id and l.packing_list_id = p_packing_list_id
    )
  ) then raise exception 'Invalid draft packing-list quantities'; end if;

  delete from public.packing_list_line_box
  where packing_list_line_id in (select (value->>'line_id')::uuid from jsonb_array_elements(p_lines));
  for adjustment in select * from jsonb_to_recordset(p_lines) as a(line_id uuid, quantity numeric, picks jsonb)
  loop
    if adjustment.quantity = 0 then
      delete from public.packing_list_line where id = adjustment.line_id;
      continue;
    end if;
    update public.packing_list_line set quantity_shipped = adjustment.quantity where id = adjustment.line_id;
    insert into public.packing_list_line_box (
      packing_list_line_id, product_id, product_packing_box_id, box_sequence_snapshot, box_label_snapshot,
      box_length_snapshot, box_width_snapshot, box_height_snapshot, net_weight_snapshot, gross_weight_snapshot,
      warehouse_id, warehouse_location_id, box_quantity_shipped, inventory_balance_id
    )
    select adjustment.line_id, b.product_id, box.id, coalesce(box.box_sequence, 1), coalesce(box.box_label, 'No packing box'),
      box.box_length, box.box_width, box.box_height, box.net_weight, box.gross_weight,
      b.warehouse_id, b.warehouse_location_id, pick.quantity, b.id
    from jsonb_to_recordset(adjustment.picks) as pick(balance_id uuid, quantity numeric)
    join public.inventory_balance b on b.id = pick.balance_id
    left join public.product_packing_box box on box.id = b.product_packing_box_id;
  end loop;
  perform public.validate_freight_warehouse_reservations(p_shipment_id);
end;
$$;
revoke all on function public.update_reserved_draft_picks(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.update_reserved_draft_picks(uuid, uuid, jsonb) to service_role;

-- freight_shipment records the actual shipment date in ship_date.
-- The previous Phase 1 audit fallback referenced a non-existent actual_ship_date column.
create or replace function public.release_freight_shipment(
  p_freight_shipment_id uuid,
  p_released_by_user_id uuid default null,
  p_ship_date date default current_date
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  shipment_row freight_shipment%rowtype;
  packing_row packing_list%rowtype;
  box_row packing_list_line_box%rowtype;
  line_row packing_list_line%rowtype;
  movement_id uuid;
  effective_user_id uuid;
begin
  select * into shipment_row from freight_shipment where id = p_freight_shipment_id for update;
  if not found then raise exception 'Freight shipment % does not exist', p_freight_shipment_id; end if;
  if shipment_row.status in ('shipped', 'delivered') then raise exception 'Freight shipment % has already been released', p_freight_shipment_id; end if;

  perform public.validate_freight_warehouse_reservations(p_freight_shipment_id);

  effective_user_id := coalesce(p_released_by_user_id, shipment_row.created_by_user_id, shipment_row.updated_by_user_id);
  if effective_user_id is null then
    select id into effective_user_id from user_account where is_active = true and user_type = 'internal' order by created_at, id limit 1;
  end if;
  if effective_user_id is null then raise exception 'An active internal ERP user is required to post a shipment.'; end if;

  for packing_row in select * from packing_list where freight_shipment_id = p_freight_shipment_id for update loop
    if packing_row.status in ('shipped', 'invoiced') then raise exception 'Packing list % has already been shipped', packing_row.packing_list_number; end if;
    for line_row in select * from packing_list_line where packing_list_id = packing_row.id loop
      if not exists (select 1 from packing_list_line_box where packing_list_line_id = line_row.id) then
        raise exception 'Packing list line % has no box allocation; final release requires box/bin detail', line_row.id;
      end if;
    end loop;
    for box_row in select * from packing_list_line_box where packing_list_line_id in (select id from packing_list_line where packing_list_id = packing_row.id) for update loop
      movement_id := apply_inventory_movement(box_row.product_id, box_row.product_packing_box_id, box_row.warehouse_id, box_row.warehouse_location_id, null, 'regular', null, 'ship', box_row.box_quantity_shipped, 'packing_list_line_box', box_row.id, effective_user_id, 'shipment_release', 'Released freight shipment.');
      update packing_list_line_box set inventory_movement_id = movement_id where id = box_row.id;
    end loop;
    update sales_order_line sol set quantity_shipped = quantity_shipped + shipped.ship_qty, updated_at = now()
    from (select sales_order_line_id, sum(quantity_shipped) as ship_qty from packing_list_line where packing_list_id = packing_row.id group by sales_order_line_id) shipped
    where sol.id = shipped.sales_order_line_id;
    update packing_list set status = 'shipped', ship_date = coalesce(ship_date, p_ship_date), packed_by_user_id = coalesce(packed_by_user_id, effective_user_id), updated_at = now() where id = packing_row.id;
    perform refresh_sales_order_after_shipping(packing_row.sales_order_id);
  end loop;

  update freight_shipment
  set status = 'shipped',
      ship_date = coalesce(ship_date, p_ship_date),
      shipped_by_user_id = coalesce(shipped_by_user_id, effective_user_id),
      updated_at = now()
  where id = p_freight_shipment_id;
end;
$$;

grant execute on function public.release_freight_shipment(uuid, uuid, date) to service_role;

create or replace function public.confirm_freight_shipment(
  p_freight_shipment_id uuid,
  p_released_by_user_id uuid default null,
  p_ship_date date default current_date
)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  shipment public.freight_shipment%rowtype;
  packed record;
  box record;
  balance record;
  needed numeric;
  picked numeric;
begin
  select * into shipment from public.freight_shipment where id = p_freight_shipment_id for update;
  if not found then raise exception 'Freight shipment % does not exist', p_freight_shipment_id; end if;
  if shipment.status in ('shipped', 'delivered') then raise exception 'Freight shipment % has already been released', p_freight_shipment_id; end if;

  for packed in
    select l.id, l.product_id, l.sales_order_line_id, l.quantity_shipped, l.product_sku_snapshot,
      so_line.fulfillment_warehouse_id, p.no_box_needed
    from public.packing_list_line l
    join public.packing_list packing on packing.id = l.packing_list_id
    join public.sales_order_line so_line on so_line.id = l.sales_order_line_id
    join public.product p on p.id = l.product_id
    where packing.freight_shipment_id = p_freight_shipment_id
      and not exists (select 1 from public.packing_list_line_box b where b.packing_list_line_id = l.id)
    order by l.product_id, l.sales_order_line_id, l.id
  loop
    if packed.fulfillment_warehouse_id is null then
      raise exception 'Select a fulfillment warehouse and pick locations for SKU % before shipping', packed.product_sku_snapshot;
    end if;
    for box in
      select id, box_sequence, box_label, box_length, box_width, box_height, net_weight, gross_weight
      from public.product_packing_box
      where product_id = packed.product_id and is_active and is_required_for_sale and not packed.no_box_needed
      union all select null, 1, 'No packing box', null, null, null, null, null where packed.no_box_needed
    loop
      needed := packed.quantity_shipped;
      for balance in
        select b.id, b.warehouse_location_id, b.quantity_available - coalesce((
          select sum(pick.box_quantity_shipped) from public.packing_list_line_box pick
          join public.packing_list_line other_line on other_line.id = pick.packing_list_line_id
          join public.packing_list other_list on other_list.id = other_line.packing_list_id
          where pick.inventory_balance_id = b.id and other_list.status in ('draft', 'released')
        ), 0) as free_boxes
        from public.inventory_balance b
        join public.warehouse_location l on l.id = b.warehouse_location_id
        where b.product_id = packed.product_id and b.warehouse_id = packed.fulfillment_warehouse_id
          and b.product_packing_box_id is not distinct from box.id
          and b.inventory_condition = 'regular' and b.quantity_available > 0 and l.is_active and l.is_pickable
        order by free_boxes desc, b.id for update of b
      loop
        picked := least(needed, balance.free_boxes);
        if picked <= 0 then continue; end if;
        insert into public.packing_list_line_box (
          packing_list_line_id, product_id, product_packing_box_id, box_sequence_snapshot, box_label_snapshot,
          box_length_snapshot, box_width_snapshot, box_height_snapshot, net_weight_snapshot, gross_weight_snapshot,
          warehouse_id, warehouse_location_id, box_quantity_shipped, inventory_balance_id
        ) values (
          packed.id, packed.product_id, box.id, box.box_sequence, box.box_label,
          box.box_length, box.box_width, box.box_height, box.net_weight, box.gross_weight,
          packed.fulfillment_warehouse_id, balance.warehouse_location_id, picked, balance.id
        );
        needed := needed - picked;
        exit when needed = 0;
      end loop;
      if needed > 0 then
        raise exception 'Not enough unpicked stock for SKU % / Box % in the fulfillment warehouse',
          packed.product_sku_snapshot, box.box_sequence;
      end if;
    end loop;
  end loop;
  perform public.release_freight_shipment(p_freight_shipment_id, p_released_by_user_id, p_ship_date);
end;
$$;

create or replace view public.inventory_sku_summary as
select
  p.id as product_id,
  p.sku,
  p.name as product_name,
  p.brand_id,
  balances.total_quantity_on_hand,
  coalesce(reservations.allocated_sets, 0) as total_quantity_allocated,
  coalesce(reservations.available_sets, 0) as total_quantity_available,
  coalesce(reservations.available_sets, 0) as sellable_quantity,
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
    sum(case when ib.inventory_condition <> 'regular' and ib.inventory_condition <> 'demolished_trash'
               and not coalesce(public.is_demolished_warehouse_location(ib.warehouse_location_id), false)
             then ib.quantity_on_hand else 0 end) as non_sellable_quantity,
    max(ib.last_movement_at) as last_movement_at
  from public.inventory_balance ib
  where ib.product_id = p.id
) balances on true
left join lateral (
  select sum(reserved_sets) as allocated_sets, sum(available_sets) as available_sets
  from public.warehouse_sku_reservation_summary
  where product_id = p.id
) reservations on true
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

notify pgrst, 'reload schema';

commit;
