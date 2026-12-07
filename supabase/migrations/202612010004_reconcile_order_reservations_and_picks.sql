begin;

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
      and not location.is_hold_location and not location.is_damaged_location
      and not location.is_receiving_location
      and regexp_replace(upper(trim(coalesce((
        select zone.zone_code from public.warehouse_zone zone
        where zone.id = coalesce((select aisle.warehouse_zone_id from public.warehouse_aisle aisle
          where aisle.id = location.warehouse_aisle_id), location.warehouse_zone_id)
      ), ''))), '[[:space:]_-]+', ' ', 'g') not in ('QUARANTINE ZONE', 'DEMOLISHED ZONE')
  ) then
    raise exception 'The pick must use an active, pickable location for the ordered SKU and warehouse';
  end if;
  if line.fulfillment_warehouse_id is null then
    raise exception 'Assign a fulfillment warehouse on the order before recording picks';
  elsif line.fulfillment_warehouse_id <> new.warehouse_id then
    raise exception 'Pick this SKU in its reserved fulfillment warehouse';
  end if;
  if new.box_quantity_shipped <> trunc(new.box_quantity_shipped)
    or not exists (
      select 1 from public.product p
      where p.id = line.product_id and (
        (p.no_box_needed and new.product_packing_box_id is null) or
        (not p.no_box_needed and exists (
          select 1 from public.product_packing_box box where box.id = new.product_packing_box_id
            and box.product_id = p.id and box.is_active and box.is_required_for_sale
        ))
      )
    ) then raise exception 'Pick whole quantities of the required box types for the ordered SKU'; end if;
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

create or replace function public.update_reserved_draft_picks(p_packing_list_id uuid, p_shipment_id uuid, p_lines jsonb)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  adjustment record;
  order_line_id uuid;
  reserved numeric;
begin
  perform 1 from public.freight_shipment where id = p_shipment_id and status in ('pending', 'in_progress') for update;
  if not found then raise exception 'Only a pending shipment can be adjusted'; end if;
  perform 1 from public.packing_list where id = p_packing_list_id and freight_shipment_id = p_shipment_id
    and status = 'draft' for update;
  if not found then raise exception 'Only a draft packing list can be adjusted'; end if;
  if exists (
    select 1 from jsonb_to_recordset(p_lines) as a(line_id uuid, quantity numeric)
    where a.quantity is null or a.quantity < 0 or a.quantity <> trunc(a.quantity) or not exists (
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
    select sales.id into strict order_line_id
    from public.packing_list_line l join public.sales_order_line sales on sales.id = l.sales_order_line_id
    where l.id = adjustment.line_id for update of sales;
    select reserved_sets into reserved from public.sales_order_line_warehouse_reservation where line_id = order_line_id;
    if adjustment.quantity > coalesce(reserved, 0) then
      raise exception 'Draft shipment quantity exceeds this order line’s reservation. Reduce the quantity or remove the item';
    end if;
    if exists (
      select 1 from jsonb_to_recordset(adjustment.picks) as pick(balance_id uuid, quantity numeric)
      left join public.inventory_balance b on b.id = pick.balance_id
      where b.id is null or pick.quantity is null or pick.quantity <= 0
    ) then raise exception 'Select a current inventory balance and a positive pick quantity'; end if;
    if exists (
      select 1 from jsonb_to_recordset(adjustment.picks) as pick(balance_id uuid, quantity numeric)
      join public.inventory_balance b on b.id = pick.balance_id
      group by b.product_packing_box_id
      having sum(pick.quantity) > adjustment.quantity
    ) then raise exception 'A box type cannot be picked above its planned shipment quantity'; end if;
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
end;
$$;

create or replace function public.validate_freight_warehouse_reservations(p_shipment_id uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  packed record;
  reserved numeric;
begin
  if not exists (
    select 1 from public.packing_list_line line join public.packing_list packing on packing.id = line.packing_list_id
    where packing.freight_shipment_id = p_shipment_id
  ) then raise exception 'Add items and record their physical picks before shipping'; end if;
  for packed in
    select l.id, l.product_id, l.sales_order_line_id, l.quantity_shipped, so_line.fulfillment_warehouse_id, p.no_box_needed
    from public.packing_list_line l
    join public.packing_list packing on packing.id = l.packing_list_id
    join public.sales_order_line so_line on so_line.id = l.sales_order_line_id
    join public.product p on p.id = l.product_id
    where packing.freight_shipment_id = p_shipment_id
    order by l.product_id, l.sales_order_line_id, l.id
    for update of so_line, p
  loop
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
          or b.inventory_movement_id is not null
          or not exists (
            select 1 from public.warehouse_location location
            where location.id = b.warehouse_location_id and location.warehouse_id = b.warehouse_id
              and location.is_active and location.is_pickable and not location.is_hold_location
              and not location.is_damaged_location and not location.is_receiving_location
          )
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

  if shipment_row.status not in ('pending', 'in_progress') then
    raise exception 'Only a pending shipment can be released';
  end if;

  perform public.validate_freight_warehouse_reservations(p_freight_shipment_id);

  effective_user_id := coalesce(p_released_by_user_id, shipment_row.created_by_user_id, shipment_row.updated_by_user_id);
  if effective_user_id is null then
    select id into effective_user_id from user_account where is_active = true and user_type = 'internal' order by created_at, id limit 1;
  end if;
  if effective_user_id is null then raise exception 'An active internal ERP user is required to post a shipment.'; end if;

  for packing_row in select * from packing_list where freight_shipment_id = p_freight_shipment_id for update loop
    if packing_row.status not in ('draft', 'released') then raise exception 'Packing list % is not pending release', packing_row.packing_list_number; end if;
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

-- Confirmation posts the recorded picks. It never creates bin assignments.
create or replace function public.confirm_freight_shipment(
  p_freight_shipment_id uuid,
  p_released_by_user_id uuid default null,
  p_ship_date date default current_date
)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.release_freight_shipment(p_freight_shipment_id, p_released_by_user_id, p_ship_date);
end;
$$;

create or replace view public.warehouse_reservation_reconciliation as
with open_lines as (
  select line.id, line.product_id, line.fulfillment_warehouse_id as warehouse_id,
    line.quantity_ordered - line.quantity_shipped - line.quantity_cancelled - line.quantity_cleared as open_sets
  from public.sales_order_line line
  join public.sales_order sales on sales.id = line.sales_order_id
  where sales.order_type <> 'quote'
    and sales.status in ('open', 'partially_shipped', 'pending_invoicing', 'partial_closed')
    and line.quantity_ordered > line.quantity_shipped + line.quantity_cancelled + line.quantity_cleared
),
active_reservations as (
  select r.* from public.order_warehouse_reservation r where r.allocation_status in ('active', 'picked')
),
demand as (
  select l.product_id, l.warehouse_id, sum(open_sets) as open_sets,
    sum(greatest(open_sets - coalesce(r.quantity_allocated, 0), 0)) as unreserved_sets
  from open_lines l
  left join active_reservations r on r.sales_order_line_id = l.id
    and r.product_id = l.product_id and r.warehouse_id = l.warehouse_id
  group by l.product_id, l.warehouse_id
),
reserved as (
  select r.product_id, r.warehouse_id, sum(r.quantity_allocated) as reserved_sets,
    sum(greatest(r.quantity_allocated - coalesce(l.open_sets, 0), 0)) as excess_reserved_sets
  from active_reservations r
  left join open_lines l on l.id = r.sales_order_line_id
    and l.product_id = r.product_id and l.warehouse_id = r.warehouse_id
  group by r.product_id, r.warehouse_id
),
old_allocations as (
  select product_id, warehouse_id, sum(quantity_allocated) as allocated_units
  from public.inventory_balance where quantity_allocated > 0 group by product_id, warehouse_id
),
legacy_audit as (
  select product_id, warehouse_id, sum(quantity) as hold_units
  from public.inventory_legacy_allocation_hold group by product_id, warehouse_id
),
draft_box_totals as (
  select l.sales_order_line_id, b.product_id, b.warehouse_id, b.product_packing_box_id,
    sum(b.box_quantity_shipped) as boxes_picked
  from public.packing_list_line_box b
  join public.packing_list_line l on l.id = b.packing_list_line_id
  join public.packing_list p on p.id = l.packing_list_id and p.status in ('draft', 'released')
  group by l.sales_order_line_id, b.product_id, b.warehouse_id, b.product_packing_box_id
),
draft_mismatch as (
  select p.product_id, p.warehouse_id, count(distinct p.sales_order_line_id) as affected_lines
  from draft_box_totals p
  left join active_reservations r on r.sales_order_line_id = p.sales_order_line_id
    and r.product_id = p.product_id and r.warehouse_id = p.warehouse_id
  where p.boxes_picked > coalesce(r.quantity_allocated, 0)
  group by p.product_id, p.warehouse_id
),
scopes as (
  select product_id, warehouse_id from demand
  union select product_id, warehouse_id from reserved
  union select product_id, warehouse_id from old_allocations
  union select product_id, warehouse_id from legacy_audit
  union select product_id, warehouse_id from draft_mismatch
)
select s.product_id, p.sku, s.warehouse_id, w.name as warehouse_name,
  coalesce(o.allocated_units, 0) as old_allocated_units,
  coalesce(a.hold_units, 0) as recorded_legacy_hold_units,
  coalesce(availability.legacy_capacity_reduction, 0) as legacy_sets_excluded,
  coalesce(d.open_sets, 0) as open_order_sets,
  coalesce(r.reserved_sets, 0) as reserved_sets,
  coalesce(d.unreserved_sets, 0) as unreserved_order_sets,
  coalesce(r.excess_reserved_sets, 0) as excess_reserved_sets,
  coalesce(m.affected_lines, 0) as draft_pick_conflicts,
  array_remove(array[
    case when o.allocated_units > 0 or a.hold_units > 0 then 'Legacy holds need reconciliation' end,
    case when coalesce(o.allocated_units, 0) <> coalesce(a.hold_units, 0) then 'Legacy snapshot differs from location totals' end,
    case when d.unreserved_sets > 0 and s.warehouse_id is null then 'Assign a fulfillment warehouse' end,
    case when d.unreserved_sets > 0 and s.warehouse_id is not null then 'Open order quantity exceeds reserved sets' end,
    case when r.excess_reserved_sets > 0 then 'Reservation exceeds matching open order quantity' end,
    case when m.affected_lines > 0 then 'Review and return or adjust draft picks against the current order' end
  ], null) as review_reasons
from scopes s
join public.product p on p.id = s.product_id
left join public.warehouse w on w.id = s.warehouse_id
left join demand d on d.product_id = s.product_id and d.warehouse_id is not distinct from s.warehouse_id
left join reserved r on r.product_id = s.product_id and r.warehouse_id = s.warehouse_id
left join old_allocations o on o.product_id = s.product_id and o.warehouse_id = s.warehouse_id
left join legacy_audit a on a.product_id = s.product_id and a.warehouse_id = s.warehouse_id
left join draft_mismatch m on m.product_id = s.product_id and m.warehouse_id = s.warehouse_id
left join public.warehouse_sku_reservation_summary availability
  on availability.product_id = s.product_id and availability.warehouse_id = s.warehouse_id;

revoke all on public.warehouse_reservation_reconciliation from public, anon, authenticated;
grant select on public.warehouse_reservation_reconciliation to service_role;

notify pgrst, 'reload schema';
commit;
