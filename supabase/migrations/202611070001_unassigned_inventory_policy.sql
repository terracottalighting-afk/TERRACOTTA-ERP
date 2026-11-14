begin;

insert into public.system_setting (
  setting_key, setting_value, value_type, category, setting_label,
  description, default_value_json, validation_json
) values (
  'product_unassigned_inventory_hold', 'true'::jsonb, 'boolean', 'product',
  'Hold Location Unassigned inventory',
  'Whether stock at the temporary Unspecified Pick location is held or regular sellable inventory.',
  'true'::jsonb, '{"type":"boolean"}'::jsonb
)
on conflict (setting_key) do nothing;

create or replace function public.set_unassigned_inventory_hold(p_hold boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_hold is null then raise exception 'Choose Hold or Regular for unassigned inventory'; end if;

  -- A held balance cannot satisfy an already committed order reservation.
  if p_hold and exists (
    select 1 from public.inventory_balance balance
    join public.warehouse_location location on location.id = balance.warehouse_location_id
    where location.location_code = 'UNSPECIFIED-PICK'
      and balance.inventory_condition = 'regular'
      and (balance.quantity_allocated > 0 or exists (
        select 1 from public.inventory_allocation allocation
        where allocation.inventory_balance_id = balance.id
          and allocation.allocation_status in ('active', 'picked')
      ))
  ) then
    raise exception 'Unassigned stock has allocations. Move or release those allocations before changing to Hold.';
  end if;

  -- The balance uniqueness key includes condition. Refuse an ambiguous merge.
  if exists (
    select 1 from public.inventory_balance balance
    join public.warehouse_location location on location.id = balance.warehouse_location_id
    where location.location_code = 'UNSPECIFIED-PICK'
      and balance.inventory_condition in ('hold', 'regular')
    group by balance.product_id, balance.product_packing_box_id, balance.warehouse_location_id
    having count(*) > 1
  ) then
    raise exception 'Some unassigned stock has both Hold and Regular rows. Reconcile those rows before changing this setting.';
  end if;

  update public.inventory_balance balance
  set inventory_condition = case when p_hold then 'hold'::public.inventory_condition else 'regular'::public.inventory_condition end,
      updated_at = now()
  from public.warehouse_location location
  where location.id = balance.warehouse_location_id
    and location.location_code = 'UNSPECIFIED-PICK'
    and balance.inventory_condition in ('hold', 'regular')
    and balance.inventory_condition <> case when p_hold then 'hold'::public.inventory_condition else 'regular'::public.inventory_condition end;

  update public.system_setting
  set setting_value = to_jsonb(p_hold), updated_at = now()
  where setting_key = 'product_unassigned_inventory_hold';
end;
$$;

revoke all on function public.set_unassigned_inventory_hold(boolean) from public;
grant execute on function public.set_unassigned_inventory_hold(boolean) to service_role;

commit;
