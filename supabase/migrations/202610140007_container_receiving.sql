begin;

alter table public.receiving_record
  add column if not exists received_by_name text;

alter table public.receiving_record
  drop constraint if exists receiving_record_posted_fields_check;

alter table public.receiving_record
  add constraint receiving_record_posted_fields_check
  check (
    status <> 'posted'
    or (posted_at is not null and (received_by_user_id is not null or nullif(btrim(received_by_name), '') is not null))
  );

insert into public.warehouse_zone (warehouse_id, zone_code, name)
select w.id, 'ERP-RECEIVING', 'Receiving'
from public.warehouse w
where w.is_active
  and not exists (
    select 1 from public.warehouse_location l
    where l.warehouse_id = w.id and l.is_active and l.is_receiving_location
  )
on conflict (warehouse_id, zone_code) do nothing;

insert into public.warehouse_aisle (warehouse_zone_id, aisle_code, name)
select z.id, 'STAGING', 'Staging'
from public.warehouse_zone z
join public.warehouse w on w.id = z.warehouse_id
where w.is_active and z.zone_code = 'ERP-RECEIVING'
  and not exists (
    select 1 from public.warehouse_location l
    where l.warehouse_id = w.id and l.is_active and l.is_receiving_location
  )
on conflict (warehouse_zone_id, aisle_code) do nothing;

insert into public.warehouse_location (
  warehouse_id, warehouse_zone_id, warehouse_aisle_id, location_code, location_name,
  location_type, is_pickable, is_receiving_location
)
select w.id, z.id, a.id, 'ERP-RECEIVING', 'Receiving Staging', 'receiving', false, true
from public.warehouse w
join public.warehouse_zone z on z.warehouse_id = w.id and z.zone_code = 'ERP-RECEIVING'
join public.warehouse_aisle a on a.warehouse_zone_id = z.id and a.aisle_code = 'STAGING'
where w.is_active
  and not exists (
    select 1 from public.warehouse_location l
    where l.warehouse_id = w.id and l.is_active and l.is_receiving_location
  )
on conflict do nothing;

create or replace function public.receive_delivered_container(
  p_container_id uuid,
  p_warehouse_id uuid,
  p_receiving_location_id uuid,
  p_received_date date,
  p_received_by_name text,
  p_lines jsonb,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  container_row public.import_container%rowtype;
  source_line public.import_container_line%rowtype;
  entry jsonb;
  line_id uuid;
  regular_qty numeric;
  hold_qty numeric;
  damaged_qty numeric;
  line_total numeric;
  receipt_id uuid;
  posted_total numeric := 0;
  seen_line_ids uuid[] := '{}'::uuid[];
  po_receipt record;
  po_id uuid;
  po_ids uuid[] := '{}'::uuid[];
begin
  if nullif(btrim(p_received_by_name), '') is null then
    raise exception 'Enter the name of the person who received the container';
  end if;
  if p_received_date is null or p_received_date > current_date then
    raise exception 'Enter a received date that is not in the future';
  end if;
  if jsonb_typeof(p_lines) is distinct from 'array' then
    raise exception 'Enter at least one received quantity';
  end if;
  if jsonb_array_length(p_lines) = 0 then
    raise exception 'Enter at least one received quantity';
  end if;

  select * into container_row
  from public.import_container
  where id = p_container_id
  for update;
  if not found or container_row.container_status not in ('delivered', 'partially_received') then
    raise exception 'Only delivered containers can be received';
  end if;
  if container_row.destination_warehouse_id is not null
     and container_row.destination_warehouse_id <> p_warehouse_id then
    raise exception 'The selected warehouse differs from the container destination';
  end if;
  if not exists (select 1 from public.warehouse where id = p_warehouse_id and is_active) then
    raise exception 'Select an active warehouse';
  end if;
  if not exists (
    select 1 from public.warehouse_location
    where id = p_receiving_location_id and warehouse_id = p_warehouse_id
      and is_active and is_receiving_location
  ) then
    raise exception 'Select an active receiving location in the warehouse';
  end if;

  insert into public.receiving_record (
    source_type, source_id, warehouse_id, received_date, received_by_name, notes
  ) values (
    'container', p_container_id, p_warehouse_id, p_received_date,
    btrim(p_received_by_name), nullif(btrim(p_notes), '')
  ) returning id into receipt_id;

  for entry in select value from jsonb_array_elements(p_lines) loop
    line_id := (entry->>'line_id')::uuid;
    if line_id is null or line_id = any(seen_line_ids) then
      raise exception 'Each container product line may be received only once per receipt';
    end if;
    seen_line_ids := array_append(seen_line_ids, line_id);

    select * into source_line
    from public.import_container_line
    where id = line_id and import_container_id = p_container_id and is_active
    for update;
    if not found then
      raise exception 'Container product line is not available for receiving';
    end if;

    regular_qty := coalesce((entry->>'regular')::numeric, 0);
    hold_qty := coalesce((entry->>'hold')::numeric, 0);
    damaged_qty := coalesce((entry->>'damaged')::numeric, 0);
    line_total := regular_qty + hold_qty + damaged_qty;
    if regular_qty < 0 or hold_qty < 0 or damaged_qty < 0
       or regular_qty <> round(regular_qty, 3)
       or hold_qty <> round(hold_qty, 3)
       or damaged_qty <> round(damaged_qty, 3) then
      raise exception 'Received quantities must be nonnegative with at most three decimal places';
    end if;
    if line_total <= 0 or line_total > source_line.quantity_packed - source_line.quantity_received then
      raise exception 'Received quantity must be greater than zero and cannot exceed the remaining packed quantity';
    end if;

    if regular_qty > 0 then
      insert into public.receiving_record_line (
        receiving_record_id, product_id, source_line_type, source_line_id,
        quantity_received, warehouse_location_id, inventory_condition, notes
      ) values (
        receipt_id, source_line.product_id, 'container_line', line_id,
        regular_qty, p_receiving_location_id, 'regular', nullif(btrim(entry->>'notes'), '')
      );
    end if;
    if hold_qty > 0 then
      insert into public.receiving_record_line (
        receiving_record_id, product_id, source_line_type, source_line_id,
        quantity_received, warehouse_location_id, inventory_condition, notes
      ) values (
        receipt_id, source_line.product_id, 'container_line', line_id,
        hold_qty, p_receiving_location_id, 'hold', nullif(btrim(entry->>'notes'), '')
      );
    end if;
    if damaged_qty > 0 then
      insert into public.receiving_record_line (
        receiving_record_id, product_id, source_line_type, source_line_id,
        quantity_received, warehouse_location_id, inventory_condition, notes
      ) values (
        receipt_id, source_line.product_id, 'container_line', line_id,
        damaged_qty, p_receiving_location_id, 'damaged', nullif(btrim(entry->>'notes'), '')
      );
    end if;
    posted_total := posted_total + line_total;
  end loop;

  if posted_total <= 0 then
    raise exception 'Enter at least one received quantity';
  end if;
  perform public.post_receiving_record(receipt_id, null);

  for po_receipt in
    select cl.vendor_purchase_order_line_id, sum(rl.quantity_received) as quantity
    from public.receiving_record_line rl
    join public.import_container_line cl on cl.id = rl.source_line_id
    where rl.receiving_record_id = receipt_id
    group by cl.vendor_purchase_order_line_id
  loop
    update public.vendor_purchase_order_line
    set quantity_received = quantity_received + po_receipt.quantity,
        line_status = case
          when line_status in ('closed', 'cancelled') then line_status
          when quantity_received + po_receipt.quantity >= quantity_ordered then 'received'::public.vendor_purchase_order_line_status
          else 'partially_received'::public.vendor_purchase_order_line_status
        end,
        updated_at = now()
    where id = po_receipt.vendor_purchase_order_line_id
    returning vendor_purchase_order_id into po_id;
    po_ids := array_append(po_ids, po_id);
  end loop;

  for po_id in select distinct unnest(po_ids) loop
    update public.vendor_purchase_order po
    set status = case
      when not exists (
        select 1 from public.vendor_purchase_order_line line
        where line.vendor_purchase_order_id = po.id
          and line.line_status not in ('received', 'closed', 'cancelled')
      ) then 'received'::public.vendor_purchase_order_status
      else 'partially_received'::public.vendor_purchase_order_status
    end,
    updated_at = now()
    where po.id = po_id and po.status not in ('closed', 'cancelled');
  end loop;

  update public.import_container
  set destination_warehouse_id = coalesce(destination_warehouse_id, p_warehouse_id),
      updated_at = now()
  where id = p_container_id;

  return receipt_id;
end;
$$;

revoke all on function public.receive_delivered_container(uuid, uuid, uuid, date, text, jsonb, text) from public;
grant execute on function public.receive_delivered_container(uuid, uuid, uuid, date, text, jsonb, text) to service_role;
grant select on table public.receiving_record_line to service_role;

alter table public.inventory_movement
  add column if not exists performed_by_name text;

insert into public.warehouse_location (
  warehouse_id, warehouse_zone_id, warehouse_aisle_id, location_code, location_name,
  location_type, is_pickable, is_hold_location, is_damaged_location
)
select w.id, z.id, a.id, v.code, v.name, v.location_type, false, v.is_hold, v.is_damaged
from public.warehouse w
join public.warehouse_zone z on z.warehouse_id = w.id and z.zone_code = 'ERP-RECEIVING'
join public.warehouse_aisle a on a.warehouse_zone_id = z.id and a.aisle_code = 'STAGING'
cross join (values
  ('ERP-HOLD', 'Hold', 'hold'::public.warehouse_location_type, true, false),
  ('ERP-DAMAGED', 'Damaged', 'damaged'::public.warehouse_location_type, false, true)
) as v(code, name, location_type, is_hold, is_damaged)
where w.is_active
on conflict do nothing;

create or replace function public.putaway_received_stock(
  p_balance_id uuid,
  p_to_location_id uuid,
  p_quantity numeric,
  p_performed_by_name text,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  source_row public.inventory_balance%rowtype;
  destination_row public.warehouse_location%rowtype;
  movement_id uuid;
begin
  if nullif(btrim(p_performed_by_name), '') is null then
    raise exception 'Enter the name of the person putting away stock';
  end if;
  if p_quantity is null or p_quantity <= 0 or p_quantity <> round(p_quantity, 3) then
    raise exception 'Enter a positive quantity with at most three decimal places';
  end if;

  select * into source_row
  from public.inventory_balance
  where id = p_balance_id
  for update;
  if not found then
    raise exception 'Receiving stock was not found';
  end if;
  if not exists (
    select 1 from public.warehouse_location
    where id = source_row.warehouse_location_id and is_active and is_receiving_location
  ) then
    raise exception 'Stock must be at an active receiving location to put away';
  end if;
  if p_quantity > source_row.quantity_on_hand - source_row.quantity_allocated then
    raise exception 'Putaway quantity exceeds unallocated stock at receiving';
  end if;

  select * into destination_row
  from public.warehouse_location
  where id = p_to_location_id
  for update;
  if not found or not destination_row.is_active or destination_row.warehouse_id <> source_row.warehouse_id
     or destination_row.is_receiving_location then
    raise exception 'Select an active destination in the same warehouse';
  end if;
  if (source_row.inventory_condition = 'regular' and not destination_row.is_pickable)
     or (source_row.inventory_condition = 'hold' and not destination_row.is_hold_location)
     or (source_row.inventory_condition = 'damaged' and not destination_row.is_damaged_location)
     or source_row.inventory_condition not in ('regular', 'hold', 'damaged') then
    raise exception 'Destination is not valid for this stock condition';
  end if;

  update public.inventory_balance
  set quantity_on_hand = quantity_on_hand - p_quantity,
      last_movement_at = now(), updated_at = now()
  where id = p_balance_id;

  insert into public.inventory_balance (
    product_id, product_packing_box_id, warehouse_id, warehouse_location_id,
    inventory_condition, quantity_on_hand, last_movement_at
  ) values (
    source_row.product_id, source_row.product_packing_box_id, source_row.warehouse_id,
    p_to_location_id, source_row.inventory_condition, p_quantity, now()
  )
  on conflict (product_id, (coalesce(product_packing_box_id, '00000000-0000-0000-0000-000000000000'::uuid)), warehouse_location_id, inventory_condition)
  do update set quantity_on_hand = public.inventory_balance.quantity_on_hand + excluded.quantity_on_hand,
                last_movement_at = now(), updated_at = now();

  insert into public.inventory_movement (
    product_id, product_packing_box_id, warehouse_id, from_location_id, to_location_id,
    from_condition, to_condition, movement_type, quantity, source_entity_type,
    source_entity_id, performed_by_name, reason_code, notes
  ) values (
    source_row.product_id, source_row.product_packing_box_id, source_row.warehouse_id,
    source_row.warehouse_location_id, p_to_location_id, source_row.inventory_condition,
    source_row.inventory_condition, 'putaway', p_quantity, 'inventory_balance',
    p_balance_id, btrim(p_performed_by_name), 'warehouse_putaway', nullif(btrim(p_notes), '')
  ) returning id into movement_id;

  return movement_id;
end;
$$;

revoke all on function public.putaway_received_stock(uuid, uuid, numeric, text, text) from public;
grant execute on function public.putaway_received_stock(uuid, uuid, numeric, text, text) to service_role;

commit;
