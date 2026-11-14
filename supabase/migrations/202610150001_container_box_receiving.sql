begin;

create or replace function public.validate_receiving_record_line()
returns trigger
language plpgsql
as $$
declare
  source_product_id uuid;
  ordered_or_packed_qty numeric(14,3);
  already_receipted_qty numeric(14,3);
  required_box_count integer;
  receipt_status public.receiving_status;
begin
  if new.source_line_type = 'vendor_po_line' then
    select product_id, quantity_ordered into source_product_id, ordered_or_packed_qty
    from public.vendor_purchase_order_line where id = new.source_line_id;
  elsif new.source_line_type = 'container_line' then
    select product_id, quantity_packed into source_product_id, ordered_or_packed_qty
    from public.import_container_line where id = new.source_line_id;
  else
    return new;
  end if;

  if source_product_id is null then
    raise exception 'Receiving source line % does not exist', new.source_line_id;
  end if;
  if new.product_id <> source_product_id then
    raise exception 'Receiving line product must match source line product';
  end if;

  if new.source_line_type = 'container_line' then
    select count(*) into required_box_count
    from public.product_packing_box
    where product_id = source_product_id and is_active and is_required_for_sale;

    if required_box_count > 0 then
      if new.product_packing_box_id is null or not exists (
        select 1 from public.product_packing_box
        where id = new.product_packing_box_id and product_id = source_product_id
          and is_active and is_required_for_sale
      ) then
        raise exception 'Select a required packing box for this product';
      end if;
    elsif new.product_packing_box_id is not null then
      raise exception 'This product has no required packing boxes';
    end if;

    select status into receipt_status from public.receiving_record where id = new.receiving_record_id;
    select coalesce(sum(rrl.quantity_received), 0) into already_receipted_qty
    from public.receiving_record_line rrl
    join public.receiving_record rr on rr.id = rrl.receiving_record_id
    where rrl.source_line_type = 'container_line'
      and rrl.source_line_id = new.source_line_id
      and rrl.product_packing_box_id is not distinct from new.product_packing_box_id
      and rrl.id <> coalesce(new.id, '00000000-0000-0000-0000-000000000000'::uuid)
      and (rr.status = 'posted' or (rr.id = new.receiving_record_id and receipt_status = 'draft'));
  else
    select coalesce(sum(rrl.quantity_received), 0) into already_receipted_qty
    from public.receiving_record_line rrl
    join public.receiving_record rr on rr.id = rrl.receiving_record_id
    where rrl.source_line_type = new.source_line_type
      and rrl.source_line_id = new.source_line_id
      and rrl.id <> coalesce(new.id, '00000000-0000-0000-0000-000000000000'::uuid)
      and rr.status = 'posted';
  end if;

  if already_receipted_qty + new.quantity_received > ordered_or_packed_qty then
    raise exception 'Received quantity exceeds the packed or ordered quantity';
  end if;
  return new;
end;
$$;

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
  box_id uuid;
  regular_qty numeric;
  hold_qty numeric;
  damaged_qty numeric;
  line_total numeric;
  previous_box_qty numeric;
  prior_complete numeric;
  complete_qty numeric;
  complete_delta numeric;
  receipt_id uuid;
  receipt_line_id uuid;
  movement_id uuid;
  condition_row record;
  box_row record;
  seen_keys text[] := '{}'::text[];
  affected_lines uuid[] := '{}'::uuid[];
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
    raise exception 'Enter at least one received box quantity';
  end if;
  if jsonb_array_length(p_lines) = 0 then
    raise exception 'Enter at least one received box quantity';
  end if;

  select * into container_row from public.import_container where id = p_container_id for update;
  if not found or container_row.container_status not in ('delivered', 'partially_received') then
    raise exception 'Only delivered containers can be received';
  end if;
  if container_row.destination_warehouse_id is not null and container_row.destination_warehouse_id <> p_warehouse_id then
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
    box_id := nullif(entry->>'box_id', '')::uuid;
    if line_id is null or (line_id::text || ':' || coalesce(box_id::text, 'sku')) = any(seen_keys) then
      raise exception 'Each packing box can appear only once per receipt';
    end if;
    seen_keys := array_append(seen_keys, line_id::text || ':' || coalesce(box_id::text, 'sku'));
    if not line_id = any(affected_lines) then
      affected_lines := array_append(affected_lines, line_id);
    end if;

    select * into source_line from public.import_container_line
    where id = line_id and import_container_id = p_container_id and is_active for update;
    if not found then
      raise exception 'Container product line is not available for receiving';
    end if;
    if exists (
      select 1 from public.receiving_record_line rrl
      join public.receiving_record rr on rr.id = rrl.receiving_record_id
      where rrl.source_line_type = 'container_line' and rrl.source_line_id = line_id
        and rrl.product_packing_box_id is null and rr.status = 'posted'
    ) and exists (
      select 1 from public.product_packing_box
      where product_id = source_line.product_id and is_active and is_required_for_sale
    ) then
      raise exception 'Earlier receipt has unassigned boxes; reconcile it before receiving more';
    end if;
    if exists (
      select 1 from public.product_packing_box
      where product_id = source_line.product_id and is_active and is_required_for_sale
    ) then
      if box_id is null or not exists (
        select 1 from public.product_packing_box
        where id = box_id and product_id = source_line.product_id and is_active and is_required_for_sale
      ) then
        raise exception 'Select a required packing box for this product';
      end if;
    elsif box_id is not null then
      raise exception 'This product has no required packing boxes';
    end if;

    regular_qty := coalesce((entry->>'regular')::numeric, 0);
    hold_qty := coalesce((entry->>'hold')::numeric, 0);
    damaged_qty := coalesce((entry->>'damaged')::numeric, 0);
    line_total := regular_qty + hold_qty + damaged_qty;
    if regular_qty < 0 or hold_qty < 0 or damaged_qty < 0
       or regular_qty <> round(regular_qty, 3)
       or hold_qty <> round(hold_qty, 3)
       or damaged_qty <> round(damaged_qty, 3)
       or line_total <= 0 then
      raise exception 'Received box quantities must be positive with at most three decimal places';
    end if;
    select coalesce(sum(rrl.quantity_received), 0) into previous_box_qty
    from public.receiving_record_line rrl
    join public.receiving_record rr on rr.id = rrl.receiving_record_id
    where rrl.source_line_type = 'container_line' and rrl.source_line_id = line_id
      and rrl.product_packing_box_id is not distinct from box_id and rr.status = 'posted';
    if previous_box_qty + line_total > source_line.quantity_packed then
      raise exception 'Received box quantity exceeds the packed SKU quantity';
    end if;

    for condition_row in
      select * from (values
        ('regular'::public.inventory_condition, regular_qty),
        ('hold'::public.inventory_condition, hold_qty),
        ('damaged'::public.inventory_condition, damaged_qty)
      ) as v(condition, quantity)
      where quantity > 0
    loop
      insert into public.receiving_record_line (
        receiving_record_id, product_id, product_packing_box_id, source_line_type,
        source_line_id, quantity_received, warehouse_location_id, inventory_condition, notes
      ) values (
        receipt_id, source_line.product_id, box_id, 'container_line',
        line_id, condition_row.quantity, p_receiving_location_id, condition_row.condition,
        nullif(btrim(entry->>'notes'), '')
      ) returning id into receipt_line_id;

      movement_id := public.apply_inventory_movement(
        source_line.product_id, box_id, p_warehouse_id, null, p_receiving_location_id,
        null, condition_row.condition, 'receive', condition_row.quantity,
        'receiving_record_line', receipt_line_id, null, 'receiving_post',
        nullif(btrim(entry->>'notes'), '')
      );
      update public.receiving_record_line
      set inventory_movement_id = movement_id, updated_at = now()
      where id = receipt_line_id;
    end loop;
  end loop;

  update public.receiving_record
  set status = 'posted', posted_at = now(), updated_at = now()
  where id = receipt_id;

  for line_id in select distinct unnest(affected_lines) loop
    select * into source_line from public.import_container_line where id = line_id for update;
    prior_complete := source_line.quantity_received;
    complete_qty := null;
    for box_row in
      select id from public.product_packing_box
      where product_id = source_line.product_id and is_active and is_required_for_sale
    loop
      select least(source_line.quantity_packed, coalesce(sum(rrl.quantity_received), 0))
      into previous_box_qty
      from public.receiving_record_line rrl
      join public.receiving_record rr on rr.id = rrl.receiving_record_id
      where rrl.source_line_type = 'container_line' and rrl.source_line_id = line_id
        and rrl.product_packing_box_id = box_row.id and rr.status = 'posted';
      complete_qty := case when complete_qty is null then previous_box_qty else least(complete_qty, previous_box_qty) end;
    end loop;
    if complete_qty is null then
      select least(source_line.quantity_packed, coalesce(sum(rrl.quantity_received), 0))
      into complete_qty
      from public.receiving_record_line rrl
      join public.receiving_record rr on rr.id = rrl.receiving_record_id
      where rrl.source_line_type = 'container_line' and rrl.source_line_id = line_id
        and rrl.product_packing_box_id is null and rr.status = 'posted';
    end if;
    complete_delta := complete_qty - prior_complete;
    if complete_delta < 0 then
      raise exception 'Box counts cannot reduce previously received complete SKU sets';
    end if;
    update public.import_container_line set quantity_received = complete_qty, updated_at = now()
    where id = line_id;
    if complete_delta > 0 then
      update public.vendor_purchase_order_line
      set quantity_received = quantity_received + complete_delta,
          line_status = case
            when line_status in ('closed', 'cancelled') then line_status
            when quantity_received + complete_delta >= quantity_ordered then 'received'::public.vendor_purchase_order_line_status
            else 'partially_received'::public.vendor_purchase_order_line_status
          end,
          updated_at = now()
      where id = source_line.vendor_purchase_order_line_id
      returning vendor_purchase_order_id into po_id;
      if po_id is not null then po_ids := array_append(po_ids, po_id); end if;
    end if;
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
    end, updated_at = now()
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

commit;
