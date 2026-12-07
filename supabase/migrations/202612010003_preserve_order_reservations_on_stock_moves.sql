begin;

comment on view public.warehouse_sku_reservation_summary is
  'Available to sell = eligible complete sets (sets_after_legacy) in the fulfillment warehouse minus active/picked order sets, floored at zero. Complete sets require all identified required box types in regular pickable stock. Unreconciled legacy holds reduce eligibility separately.';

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
  return null;
end;
$$;
drop trigger if exists check_warehouse_reservation_capacity on public.inventory_balance;
create constraint trigger check_warehouse_reservation_capacity
after insert or update or delete on public.inventory_balance
deferrable initially deferred for each row execute function public.check_warehouse_reservation_capacity();

-- A relabeling or transfer must preserve the existing order reservations.
-- Evaluate the flag when the inventory event is queued, before the move resets it.
create or replace function public.replenish_warehouse_reservations_after_stock_change()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.inventory_condition = 'regular'
    and (tg_op = 'INSERT' or new.quantity_available > old.quantity_available
      or new.warehouse_id is distinct from old.warehouse_id
      or new.warehouse_location_id is distinct from old.warehouse_location_id)
  then
    perform public.fill_waiting_warehouse_reservations(new.product_id, new.warehouse_id);
  end if;
  return null;
end;
$$;
revoke all on function public.replenish_warehouse_reservations_after_stock_change() from public, anon, authenticated;

drop trigger if exists replenish_warehouse_reservations_after_stock_change on public.inventory_balance;
create constraint trigger replenish_warehouse_reservations_after_stock_change
after insert or update on public.inventory_balance
deferrable initially deferred for each row
when (current_setting('erp.inventory_stock_move', true) is distinct from 'on')
execute function public.replenish_warehouse_reservations_after_stock_change();

create or replace function public.move_product_inventory_stock(
  p_product_id uuid,
  p_source_balance_id uuid,
  p_destination_location_id uuid,
  p_destination_warehouse_id uuid,
  p_quantity numeric,
  p_expected_source jsonb,
  p_expected_destination_on_hand numeric,
  p_confirm_warehouse_transfer boolean
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  source_balance public.inventory_balance%rowtype;
  destination public.warehouse_location%rowtype;
  destination_on_hand numeric;
  bin_reserved numeric;
  bin_picked numeric;
  previous_move_setting text;
  warehouse_transfer boolean;
  movement_id uuid;
begin
  if p_quantity is null or p_quantity <= 0 or p_quantity > 99999999999.999
      or p_quantity <> round(p_quantity, 3) then
    raise exception 'Enter a positive move quantity with at most three decimal places';
  end if;

  perform 1 from public.product where id = p_product_id for update;
  if not found then raise exception 'Product was not found'; end if;
  perform 1 from public.inventory_balance where product_id = p_product_id order by id for update;

  select * into source_balance from public.inventory_balance
  where id = p_source_balance_id and product_id = p_product_id;
  if not found or source_balance.quantity_on_hand <= 0
      or source_balance.inventory_condition = 'demolished_trash'
      or public.is_demolished_warehouse_location(source_balance.warehouse_location_id) then
    raise exception 'Select a source balance with stock that can be moved';
  end if;
  if p_expected_source is distinct from jsonb_build_object(
    'locationId', source_balance.warehouse_location_id,
    'boxId', source_balance.product_packing_box_id,
    'condition', source_balance.inventory_condition,
    'onHand', source_balance.quantity_on_hand
  ) then
    raise exception 'The source balance has changed. Review the updated quantities before moving stock';
  end if;
  if p_quantity > source_balance.quantity_on_hand then
    raise exception 'The move exceeds the source balance';
  end if;

  select * into destination from public.warehouse_location where id = p_destination_location_id for share;
  if not found or not destination.is_active or destination.warehouse_id is distinct from p_destination_warehouse_id
      or destination.id = source_balance.warehouse_location_id
      or destination.location_code = 'UNSPECIFIED-PICK' or destination.is_receiving_location
      or destination.location_type = 'receiving' or public.is_demolished_warehouse_location(destination.id) then
    raise exception 'Choose a different, active storage location';
  end if;
  if (source_balance.inventory_condition = 'regular' and not destination.is_pickable)
      or (source_balance.inventory_condition = 'damaged' and not destination.is_damaged_location) then
    raise exception 'The destination does not support the source stock condition';
  end if;

  warehouse_transfer := source_balance.warehouse_id <> destination.warehouse_id;
  if not exists (select 1 from public.warehouse where id = source_balance.warehouse_id and is_active)
      or not exists (select 1 from public.warehouse where id = destination.warehouse_id and is_active) then
    raise exception 'Both warehouses must be active to move stock';
  end if;
  if warehouse_transfer is distinct from coalesce(p_confirm_warehouse_transfer, false) then
    raise exception 'Review and confirm the warehouse transfer before saving';
  end if;

  -- Only bin-specific commitments restrict the movable quantity. Order set
  -- reservations remain tied to their warehouse and are checked at transaction end.
  select coalesce(sum(quantity_allocated), 0) into bin_reserved
  from public.inventory_allocation
  where inventory_balance_id = source_balance.id
    and allocation_type = 'on_hand' and allocation_status in ('active', 'picked');
  select coalesce(sum(pick.box_quantity_shipped), 0) into bin_picked
  from public.packing_list_line_box pick
  join public.packing_list_line line on line.id = pick.packing_list_line_id
  join public.packing_list packing on packing.id = line.packing_list_id
  where packing.status in ('draft', 'released')
    and (pick.inventory_balance_id = source_balance.id
      or (pick.inventory_balance_id is null and pick.product_id = p_product_id
        and pick.warehouse_location_id = source_balance.warehouse_location_id
        and pick.product_packing_box_id is not distinct from source_balance.product_packing_box_id))
    and source_balance.inventory_condition = 'regular';
  if p_quantity > source_balance.quantity_on_hand - greatest(source_balance.quantity_allocated, bin_reserved) - bin_picked then
    raise exception 'The move would use stock held or already picked at the source location';
  end if;

  select quantity_on_hand into destination_on_hand from public.inventory_balance
  where product_id = p_product_id and warehouse_location_id = destination.id
    and product_packing_box_id is not distinct from source_balance.product_packing_box_id
    and inventory_condition = source_balance.inventory_condition;
  if p_expected_destination_on_hand is distinct from coalesce(destination_on_hand, 0) then
    raise exception 'The destination balance has changed. Review the updated quantities before moving stock';
  end if;

  previous_move_setting := current_setting('erp.inventory_stock_move', true);
  perform set_config('erp.inventory_stock_move', 'on', true);

  update public.inventory_balance
  set quantity_on_hand = quantity_on_hand - p_quantity, last_movement_at = now(), updated_at = now()
  where id = source_balance.id;

  insert into public.inventory_balance (
    product_id, product_packing_box_id, warehouse_id, warehouse_location_id,
    inventory_condition, quantity_on_hand, last_movement_at
  ) values (
    p_product_id, source_balance.product_packing_box_id, destination.warehouse_id, destination.id,
    source_balance.inventory_condition, p_quantity, now()
  )
  on conflict (product_id, (coalesce(product_packing_box_id, '00000000-0000-0000-0000-000000000000'::uuid)), warehouse_location_id, inventory_condition)
  do update set quantity_on_hand = public.inventory_balance.quantity_on_hand + excluded.quantity_on_hand,
                last_movement_at = now(), updated_at = now();

  insert into public.inventory_movement (
    product_id, product_packing_box_id, warehouse_id, from_location_id, to_location_id,
    from_condition, to_condition, movement_type, quantity, source_entity_type,
    source_entity_id, reason_code
  ) values (
    p_product_id, source_balance.product_packing_box_id, source_balance.warehouse_id, source_balance.warehouse_location_id, destination.id,
    source_balance.inventory_condition, source_balance.inventory_condition, 'transfer', p_quantity, 'inventory_balance',
    source_balance.id, case when warehouse_transfer then 'warehouse_transfer' else 'inventory_location_move' end
  ) returning id into movement_id;
  perform set_config('erp.inventory_stock_move', coalesce(previous_move_setting, ''), true);
  return movement_id;
end;
$$;

revoke all on function public.move_product_inventory_stock(uuid, uuid, uuid, uuid, numeric, jsonb, numeric, boolean) from public, anon, authenticated;
grant execute on function public.move_product_inventory_stock(uuid, uuid, uuid, uuid, numeric, jsonb, numeric, boolean) to service_role;

notify pgrst, 'reload schema';
commit;
