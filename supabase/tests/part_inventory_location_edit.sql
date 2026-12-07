begin;

do $test$
declare
  suffix text := left(gen_random_uuid()::text, 12);
  test_brand uuid;
  part_id uuid;
  old_warehouse uuid;
  new_warehouse uuid;
  old_bin uuid;
  new_bin uuid;
  balance_id uuid;
  before_save jsonb;
  proposed jsonb;
begin
  insert into public.brand (brand_code, name)
    values ('TEST-' || suffix, 'Inventory test') returning id into test_brand;
  insert into public.product (sku, brand_id, name, no_box_needed)
    values ('TEST-PART-' || suffix, test_brand, 'Part inventory test', true) returning id into part_id;
  insert into public.warehouse (warehouse_code, name, is_active)
    values ('OLD-' || suffix, 'Inactive warehouse', false) returning id into old_warehouse;
  insert into public.warehouse (warehouse_code, name)
    values ('NEW-' || suffix, 'Leander Warehouse One') returning id into new_warehouse;
  insert into public.warehouse_location (warehouse_id, location_code, is_pickable)
    values (old_warehouse, 'OLD-BIN', true) returning id into old_bin;
  insert into public.warehouse_location (warehouse_id, location_code, is_pickable)
    values (new_warehouse, 'NEW-BIN', true) returning id into new_bin;
  insert into public.inventory_balance (product_id, warehouse_id, warehouse_location_id, quantity_on_hand)
    values (part_id, old_warehouse, old_bin, 1) returning id into balance_id;

  before_save := jsonb_build_array(jsonb_build_object(
    'id', balance_id, 'boxId', null, 'locationId', old_bin, 'condition', 'regular', 'onHand', 1, 'allocated', 0
  ));
  proposed := jsonb_build_array(jsonb_build_object(
    'id', balance_id, 'box_id', null, 'location_id', new_bin, 'condition', 'regular',
    'on_hand', 10, 'allocated', 0, 'is_deleted', false
  ));
  perform public.save_part_inventory_locations(part_id, 10, proposed, before_save);

  if (select count(*) from public.inventory_balance where product_id = part_id) <> 1
    or exists (select 1 from public.inventory_balance where product_id = part_id and warehouse_id = old_warehouse)
    or not exists (select 1 from public.inventory_balance
       where id = balance_id and warehouse_id = new_warehouse and warehouse_location_id = new_bin and quantity_on_hand = 10) then
    raise exception 'Reading saved balances must return exactly 10 units at the new bin and no old balance';
  end if;
  if (select count(*) from public.inventory_movement where product_id = part_id) <> 2
    or not exists (select 1 from public.inventory_movement where product_id = part_id
      and movement_type = 'transfer' and quantity = 1 and from_location_id = old_bin and to_location_id = new_bin
      and source_entity_id = balance_id)
    or not exists (select 1 from public.inventory_movement where product_id = part_id
      and movement_type = 'adjust' and quantity = 9 and from_location_id is null and to_location_id = new_bin
      and source_entity_id = balance_id) then
    raise exception 'The saved audit must show one relocated unit and nine added units';
  end if;

  begin
    perform public.save_part_inventory_locations(part_id, 10, proposed, before_save);
    raise exception 'A stale retry must fail';
  exception when raise_exception then
    if sqlerrm not like 'Part inventory changed since%' then raise; end if;
  end;
  if (select count(*) from public.inventory_movement where product_id = part_id) <> 2 then
    raise exception 'A retry must not add inventory movements';
  end if;
end;
$test$;

rollback;
