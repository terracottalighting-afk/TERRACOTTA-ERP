begin;

create or replace function public.save_product_inventory_locations(
  p_product_id uuid,
  p_expected_on_hand numeric,
  p_rows jsonb
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  product_no_box_needed boolean;
  required_box_count integer;
  calculated_on_hand numeric;
  default_box_id uuid;
begin
  if p_expected_on_hand is null or p_expected_on_hand < 0
     or p_expected_on_hand <> trunc(p_expected_on_hand) then
    raise exception 'Expected total on-hand must be a whole number zero or higher';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'Inventory balance rows are required';
  end if;

  select no_box_needed into product_no_box_needed
  from public.product where id = p_product_id for update;
  if not found then raise exception 'Product was not found'; end if;
  perform 1 from public.inventory_balance where product_id = p_product_id for update;

  create temporary table inventory_location_save_rows (
    balance_id uuid,
    box_token text,
    box_id uuid,
    location_id uuid,
    condition public.inventory_condition,
    on_hand numeric,
    allocated numeric,
    is_deleted boolean
  ) on commit drop;

  insert into pg_temp.inventory_location_save_rows (
    balance_id, box_token, location_id, condition, on_hand, allocated, is_deleted
  )
  select nullif(row_data.id, '')::uuid, row_data.box_id,
         nullif(row_data.location_id, '')::uuid,
         row_data.condition::public.inventory_condition,
         row_data.on_hand, row_data.allocated, coalesce(row_data.is_deleted, false)
  from jsonb_to_recordset(p_rows) as row_data(
    id text, box_id text, location_id text, condition text,
    on_hand numeric, allocated numeric, is_deleted boolean
  );

  if exists (
    select 1 from pg_temp.inventory_location_save_rows
    where on_hand is null or on_hand < 0 or on_hand <> trunc(on_hand)
       or allocated is null or allocated < 0 or allocated <> trunc(allocated)
       or allocated > on_hand
       or (is_deleted and (on_hand <> 0 or allocated <> 0))
       or (not is_deleted and location_id is null)
  ) then
    raise exception 'Inventory quantities must be whole numbers, allocated cannot exceed on-hand, and active rows need a section';
  end if;
  if exists (
    select balance_id from pg_temp.inventory_location_save_rows
    where balance_id is not null group by balance_id having count(*) > 1
  ) then raise exception 'An inventory balance was submitted more than once'; end if;
  if (select count(*) from pg_temp.inventory_location_save_rows where balance_id is not null)
     <> (select count(*) from public.inventory_balance where product_id = p_product_id)
     or exists (
       select 1 from pg_temp.inventory_location_save_rows staged
       left join public.inventory_balance current_balance
         on current_balance.id = staged.balance_id and current_balance.product_id = p_product_id
       where staged.balance_id is not null and current_balance.id is null
     ) then
    raise exception 'Inventory balances changed while this page was open. Refresh and try again';
  end if;
  if exists (
    select 1 from pg_temp.inventory_location_save_rows staged
    left join public.warehouse_location location on location.id = staged.location_id
    where not staged.is_deleted and (location.id is null or not location.is_active)
  ) then raise exception 'Choose an active section for each balance'; end if;

  update pg_temp.inventory_location_save_rows staged
  set box_id = current_balance.product_packing_box_id
  from public.inventory_balance current_balance
  where staged.balance_id = current_balance.id;

  if exists (
    select 1 from pg_temp.inventory_location_save_rows
    where balance_id is null and not is_deleted and box_token = '__create_default_box_1__'
  ) then
    if product_no_box_needed then raise exception 'This product does not require a packing box'; end if;
    select id into default_box_id from public.product_packing_box
    where product_id = p_product_id and box_sequence = 1 and is_active;
    if default_box_id is null then
      insert into public.product_packing_box (product_id, box_sequence, is_required_for_sale)
      values (p_product_id, 1, true) returning id into default_box_id;
    end if;
    update pg_temp.inventory_location_save_rows
    set box_id = default_box_id
    where balance_id is null and box_token = '__create_default_box_1__';
  end if;

  update pg_temp.inventory_location_save_rows
  set box_id = box_token::uuid
  where balance_id is null and box_token is not null
    and box_token <> '__create_default_box_1__';
  if exists (
    select 1 from pg_temp.inventory_location_save_rows staged
    left join public.product_packing_box box on box.id = staged.box_id
    where staged.balance_id is null and staged.box_id is not null
      and (box.id is null or box.product_id <> p_product_id or not box.is_active)
  ) then raise exception 'Select an active packing box for this product'; end if;
  if product_no_box_needed and exists (
    select 1 from pg_temp.inventory_location_save_rows
    where balance_id is null and box_id is not null
  ) then raise exception 'This product does not use packing boxes'; end if;

  if exists (
    select 1 from pg_temp.inventory_location_save_rows
    where not is_deleted
    group by coalesce(box_id, '00000000-0000-0000-0000-000000000000'::uuid),
             location_id, condition
    having count(*) > 1
  ) then raise exception 'The same box, section, and condition cannot appear twice'; end if;

  select count(*) into required_box_count from public.product_packing_box
  where product_id = p_product_id and is_active and is_required_for_sale;
  if not product_no_box_needed and exists (
    select 1 from pg_temp.inventory_location_save_rows
    where balance_id is null and not is_deleted and box_id is null
  ) then
    raise exception 'Choose a packing box for new inventory at this location';
  end if;
  if product_no_box_needed then
    select coalesce(sum(on_hand), 0) into calculated_on_hand
    from pg_temp.inventory_location_save_rows
    where not is_deleted and box_id is null;
  elsif required_box_count > 0 then
    select min(box_total) into calculated_on_hand
    from (
      select box.id, coalesce(sum(staged.on_hand), 0) as box_total
      from public.product_packing_box box
      left join pg_temp.inventory_location_save_rows staged
        on staged.box_id = box.id and not staged.is_deleted
      where box.product_id = p_product_id and box.is_active and box.is_required_for_sale
      group by box.id
    ) required_box_totals;
  else
    calculated_on_hand := 0;
  end if;
  if calculated_on_hand <> p_expected_on_hand then
    raise exception 'Location quantities total % complete SKU units, but expected total on-hand is %',
      calculated_on_hand, p_expected_on_hand;
  end if;

  delete from public.inventory_balance balance
  using pg_temp.inventory_location_save_rows staged
  where staged.balance_id = balance.id and staged.is_deleted
    and balance.product_id = p_product_id;

  update public.inventory_balance balance
  set warehouse_id = location.warehouse_id,
      warehouse_location_id = staged.location_id,
      inventory_condition = staged.condition,
      quantity_on_hand = staged.on_hand,
      quantity_allocated = staged.allocated,
      updated_at = now()
  from pg_temp.inventory_location_save_rows staged
  join public.warehouse_location location on location.id = staged.location_id
  where staged.balance_id = balance.id and not staged.is_deleted
    and balance.product_id = p_product_id;

  insert into public.inventory_balance (
    product_id, product_packing_box_id, warehouse_id, warehouse_location_id,
    inventory_condition, quantity_on_hand, quantity_allocated
  )
  select p_product_id, staged.box_id, location.warehouse_id, staged.location_id,
         staged.condition, staged.on_hand, staged.allocated
  from pg_temp.inventory_location_save_rows staged
  join public.warehouse_location location on location.id = staged.location_id
  where staged.balance_id is null and not staged.is_deleted;
end;
$$;

revoke all on function public.save_product_inventory_locations(uuid, numeric, jsonb) from public;
grant execute on function public.save_product_inventory_locations(uuid, numeric, jsonb) to service_role;

commit;
