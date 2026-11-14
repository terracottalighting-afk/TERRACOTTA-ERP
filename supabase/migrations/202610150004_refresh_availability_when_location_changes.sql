begin;

create or replace function public.refresh_inventory_availability_for_location()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.inventory_balance
  set quantity_on_hand = quantity_on_hand
  where warehouse_location_id = new.id;
  return new;
end;
$$;

create trigger refresh_inventory_availability_after_location_change
after update of is_active, is_pickable on public.warehouse_location
for each row
when (
  old.is_active is distinct from new.is_active
  or old.is_pickable is distinct from new.is_pickable
)
execute function public.refresh_inventory_availability_for_location();

update public.inventory_balance
set quantity_on_hand = quantity_on_hand
where quantity_available > 0
  and warehouse_location_id in (
    select id from public.warehouse_location
    where not is_active or not is_pickable
  );

commit;
