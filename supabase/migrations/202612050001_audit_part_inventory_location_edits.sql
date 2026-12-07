begin;

create or replace function public.save_part_inventory_locations(
  p_product_id uuid,
  p_expected_on_hand numeric,
  p_rows jsonb,
  p_expected_balances jsonb
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  saved_balances public.inventory_balance[];
  saved_snapshot jsonb;
  committed_balance_ids uuid[];
  change_row record;
  transfer_quantity numeric;
  adjustment numeric;
begin
  perform 1 from public.product where id = p_product_id for update;
  if not found then raise exception 'Part was not found'; end if;
  perform 1 from public.inventory_balance where product_id = p_product_id order by id for update;

  select coalesce(array_agg(balance), '{}'),
         coalesce(jsonb_agg(jsonb_build_object(
           'id', balance.id, 'boxId', balance.product_packing_box_id,
           'locationId', balance.warehouse_location_id, 'condition', balance.inventory_condition,
           'onHand', balance.quantity_on_hand, 'allocated', balance.quantity_allocated
         ) order by balance.id) filter (where balance.quantity_on_hand > 0), '[]')
  into saved_balances, saved_snapshot
  from public.inventory_balance balance
  where balance.product_id = p_product_id;

  if saved_snapshot is distinct from p_expected_balances then
    raise exception 'Part inventory changed since you opened the editor. Reload and review the updated balances';
  end if;

  select coalesce(array_agg(balance.id), '{}') into committed_balance_ids
  from unnest(saved_balances) balance
  where balance.quantity_on_hand > 0 and (
    exists (
      select 1 from public.inventory_allocation allocation
      where allocation.product_id = p_product_id and allocation.allocation_type = 'on_hand'
        and allocation.allocation_status in ('active', 'picked')
        and (allocation.inventory_balance_id = balance.id
          or (allocation.inventory_balance_id is null and allocation.warehouse_location_id = balance.warehouse_location_id))
    )
    or exists (
      select 1 from public.packing_list_line_box pick
      join public.packing_list_line line on line.id = pick.packing_list_line_id
      join public.packing_list packing on packing.id = line.packing_list_id
      where packing.status in ('draft', 'released') and pick.product_id = p_product_id
        and (pick.inventory_balance_id = balance.id
          or (pick.inventory_balance_id is null and pick.warehouse_location_id = balance.warehouse_location_id
            and pick.product_packing_box_id is not distinct from balance.product_packing_box_id))
    )
  );

  perform public.save_product_inventory_locations(p_product_id, p_expected_on_hand, p_rows);

  for change_row in
    select coalesce(old_balance.id, new_balance.id) as balance_id,
      coalesce(old_balance.product_packing_box_id, new_balance.product_packing_box_id) as box_id,
      old_balance.warehouse_id as old_warehouse_id, new_balance.warehouse_id as new_warehouse_id,
      old_balance.warehouse_location_id as old_location_id, new_balance.warehouse_location_id as new_location_id,
      old_balance.inventory_condition as old_condition, new_balance.inventory_condition as new_condition,
      coalesce(old_balance.quantity_on_hand, 0) as old_quantity,
      coalesce(new_balance.quantity_on_hand, 0) as new_quantity,
      coalesce(old_balance.quantity_allocated, 0) as old_allocated
    from unnest(saved_balances) old_balance
    full join (select * from public.inventory_balance where product_id = p_product_id) new_balance using (id)
    where (old_balance.warehouse_location_id, old_balance.inventory_condition, coalesce(old_balance.quantity_on_hand, 0))
      is distinct from
      (new_balance.warehouse_location_id, new_balance.inventory_condition, coalesce(new_balance.quantity_on_hand, 0))
  loop
    adjustment := change_row.new_quantity - change_row.old_quantity;
    transfer_quantity := 0;
    if change_row.old_location_id is distinct from change_row.new_location_id
      or change_row.old_condition is distinct from change_row.new_condition then
      transfer_quantity := least(change_row.old_quantity, change_row.new_quantity);
    end if;

    if change_row.new_quantity > 0 and change_row.old_location_id is distinct from change_row.new_location_id
      and not exists (select 1 from public.warehouse where id = change_row.new_warehouse_id and is_active) then
      raise exception 'Choose an active destination warehouse for the part inventory';
    end if;

    if (transfer_quantity > 0 or adjustment < 0) and (
      change_row.old_allocated > case when transfer_quantity > 0 then 0 else change_row.new_quantity end
      or change_row.balance_id = any(committed_balance_ids)
    ) then
      raise exception 'The part balance has allocated or picked stock. Resolve those commitments before reducing or relocating it';
    end if;

    if transfer_quantity > 0 then
      insert into public.inventory_movement (
        product_id, product_packing_box_id, warehouse_id, from_location_id, to_location_id,
        from_condition, to_condition, movement_type, quantity, source_entity_type, source_entity_id, reason_code
      ) values (
        p_product_id, change_row.box_id, change_row.old_warehouse_id, change_row.old_location_id, change_row.new_location_id,
        change_row.old_condition, change_row.new_condition, 'transfer', transfer_quantity, 'inventory_balance', change_row.balance_id,
        case when change_row.old_warehouse_id <> change_row.new_warehouse_id then 'warehouse_transfer'
             when change_row.old_location_id <> change_row.new_location_id then 'inventory_location_move'
             else 'inventory_condition_change' end
      );
    end if;

    if adjustment <> 0 then
      insert into public.inventory_movement (
        product_id, product_packing_box_id, warehouse_id, from_location_id, to_location_id,
        from_condition, to_condition, movement_type, quantity, source_entity_type, source_entity_id, reason_code
      ) values (
        p_product_id, change_row.box_id,
        case when adjustment < 0 then change_row.old_warehouse_id else change_row.new_warehouse_id end,
        case when adjustment < 0 then change_row.old_location_id end,
        case when adjustment > 0 then change_row.new_location_id end,
        case when adjustment < 0 then change_row.old_condition end,
        case when adjustment > 0 then change_row.new_condition end,
        'adjust', abs(adjustment), 'inventory_balance', change_row.balance_id, 'part_inventory_quantity_adjustment'
      );
    end if;
  end loop;
end;
$$;

revoke all on function public.save_part_inventory_locations(uuid, numeric, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.save_part_inventory_locations(uuid, numeric, jsonb, jsonb) to service_role;

notify pgrst, 'reload schema';
commit;
