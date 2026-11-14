begin;

alter table public.import_container
  add column if not exists warehouse_delivery_date date,
  add column if not exists receiving_completed_at timestamptz,
  add column if not exists receiving_completed_by_name text;

create table public.container_receiving_exception (
  id uuid primary key default gen_random_uuid(),
  import_container_id uuid not null references public.import_container(id) on delete cascade,
  import_container_line_id uuid not null unique references public.import_container_line(id) on delete restrict,
  container_number_snapshot text not null,
  vendor_name_snapshot text not null,
  product_sku_snapshot text not null,
  expected_quantity numeric(14,3) not null,
  delivered_quantity numeric(14,3) not null,
  delivery_date date not null,
  status text not null default 'open' check (status in ('open', 'closed')),
  closed_at timestamptz,
  closed_by_name text,
  resolution_note text,
  created_at timestamptz not null default now(),
  constraint container_receiving_exception_mismatch check (expected_quantity <> delivered_quantity),
  constraint container_receiving_exception_closed_details check (
    (status = 'open' and closed_at is null and closed_by_name is null)
    or (status = 'closed' and closed_at is not null and closed_by_name is not null)
  )
);
create index container_receiving_exception_container_idx on public.container_receiving_exception(import_container_id);
create index container_receiving_exception_status_idx on public.container_receiving_exception(status);

-- The existing receipt RPC expects delivered. This adapter keeps the visible state at
-- arrived until the warehouse explicitly completes receiving, including on partial receipts.
create function public.post_container_receipt(
  p_container_id uuid,
  p_warehouse_id uuid,
  p_receiving_location_id uuid,
  p_received_date date,
  p_received_by_name text,
  p_lines jsonb,
  p_notes text default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  current_status public.import_container_status;
  receipt_id uuid;
begin
  select container_status into current_status
  from public.import_container where id = p_container_id for update;
  if not found or current_status not in ('arrived', 'delivered', 'partially_received') then
    raise exception 'Only containers at the warehouse can be received';
  end if;
  if exists (select 1 from public.import_container where id = p_container_id and receiving_completed_at is not null) then
    raise exception 'Receiving is already complete for this container';
  end if;
  if current_status = 'arrived' then
    update public.import_container set container_status = 'delivered' where id = p_container_id;
  end if;
  receipt_id := public.receive_delivered_container(
    p_container_id, p_warehouse_id, p_receiving_location_id, p_received_date,
    p_received_by_name, p_lines, p_notes
  );
  if current_status = 'arrived' then
    update public.import_container set container_status = 'arrived' where id = p_container_id;
  end if;
  return receipt_id;
end;
$$;

create function public.complete_container_receiving(
  p_container_id uuid,
  p_delivery_date date,
  p_completed_by_name text
) returns public.import_container_status
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  container_row public.import_container%rowtype;
  final_status public.import_container_status;
  mismatches integer;
begin
  if p_delivery_date is null or p_delivery_date > current_date then
    raise exception 'Enter a delivery date that is not in the future';
  end if;
  if nullif(btrim(p_completed_by_name), '') is null then
    raise exception 'Enter the name of the person completing receiving';
  end if;
  select * into container_row from public.import_container where id = p_container_id for update;
  if not found or container_row.container_status not in ('arrived', 'delivered', 'partially_received')
    or container_row.receiving_completed_at is not null then
    raise exception 'This container is not awaiting receiving completion';
  end if;
  if not exists (select 1 from public.import_container_line where import_container_id = p_container_id and is_active) then
    raise exception 'The container has no active product lines';
  end if;
  if exists (
    select 1 from public.receiving_record
    where source_type = 'container' and source_id = p_container_id
      and status = 'posted' and received_date > p_delivery_date
  ) then
    raise exception 'Delivery date cannot precede a posted receipt date';
  end if;

  insert into public.container_receiving_exception (
    import_container_id, import_container_line_id, container_number_snapshot,
    vendor_name_snapshot, product_sku_snapshot, expected_quantity,
    delivered_quantity, delivery_date
  )
  select p_container_id, cl.id, container_row.container_number,
         po.vendor_name_snapshot, coalesce(pol.product_sku_snapshot, product.sku),
         cl.quantity_packed, cl.quantity_received, p_delivery_date
  from public.import_container_line cl
  join public.vendor_purchase_order_line pol on pol.id = cl.vendor_purchase_order_line_id
  join public.vendor_purchase_order po on po.id = pol.vendor_purchase_order_id
  join public.product product on product.id = cl.product_id
  where cl.import_container_id = p_container_id and cl.is_active
    and cl.quantity_packed <> cl.quantity_received;
  get diagnostics mismatches = row_count;
  final_status := case when mismatches > 0 then 'delivered_with_exceptions'::public.import_container_status
                       else 'delivered'::public.import_container_status end;
  update public.import_container
  set container_status = final_status,
      warehouse_delivery_date = p_delivery_date,
      receiving_completed_at = now(),
      receiving_completed_by_name = btrim(p_completed_by_name),
      updated_at = now()
  where id = p_container_id;
  return final_status;
end;
$$;

create function public.close_container_receiving_exception(
  p_exception_id uuid,
  p_closed_by_name text,
  p_resolution_note text
) returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if nullif(btrim(p_closed_by_name), '') is null or nullif(btrim(p_resolution_note), '') is null then
    raise exception 'Enter your name and a resolution note';
  end if;
  update public.container_receiving_exception
  set status = 'closed', closed_at = now(), closed_by_name = btrim(p_closed_by_name),
      resolution_note = btrim(p_resolution_note)
  where id = p_exception_id and status = 'open';
  if not found then raise exception 'Open receiving exception was not found'; end if;
end;
$$;

revoke all on public.container_receiving_exception from public, anon, authenticated;
grant select on public.container_receiving_exception to service_role;
revoke all on function public.post_container_receipt(uuid, uuid, uuid, date, text, jsonb, text) from public;
revoke all on function public.complete_container_receiving(uuid, date, text) from public;
revoke all on function public.close_container_receiving_exception(uuid, text, text) from public;
grant execute on function public.post_container_receipt(uuid, uuid, uuid, date, text, jsonb, text) to service_role;
grant execute on function public.complete_container_receiving(uuid, date, text) to service_role;
grant execute on function public.close_container_receiving_exception(uuid, text, text) to service_role;
revoke execute on function public.receive_delivered_container(uuid, uuid, uuid, date, text, jsonb, text) from service_role;

create or replace view public.inventory_sku_summary as
select
  p.id as product_id,
  p.sku,
  p.name as product_name,
  p.brand_id,
  balances.total_quantity_on_hand,
  balances.total_quantity_allocated,
  balances.total_quantity_available,
  balances.sellable_quantity,
  balances.non_sellable_quantity,
  balances.last_movement_at,
  arrivals.next_incoming_eta,
  arrivals.incoming_quantity
from public.product p
left join lateral (
  select
    sum(case when ib.inventory_condition <> 'demolished_trash'
               and not coalesce(public.is_demolished_warehouse_location(ib.warehouse_location_id), false)
             then ib.quantity_on_hand else 0 end) as total_quantity_on_hand,
    sum(case when ib.inventory_condition <> 'demolished_trash'
               and not coalesce(public.is_demolished_warehouse_location(ib.warehouse_location_id), false)
             then ib.quantity_allocated else 0 end) as total_quantity_allocated,
    sum(case when not coalesce(public.is_demolished_warehouse_location(ib.warehouse_location_id), false)
             then ib.quantity_available else 0 end) as total_quantity_available,
    sum(case when ib.inventory_condition = 'regular'
               and not coalesce(public.is_demolished_warehouse_location(ib.warehouse_location_id), false)
             then ib.quantity_available else 0 end) as sellable_quantity,
    sum(case when ib.inventory_condition <> 'regular' and ib.inventory_condition <> 'demolished_trash'
               and not coalesce(public.is_demolished_warehouse_location(ib.warehouse_location_id), false)
             then ib.quantity_on_hand else 0 end) as non_sellable_quantity,
    max(ib.last_movement_at) as last_movement_at
  from public.inventory_balance ib
  where ib.product_id = p.id
) balances on true
left join lateral (
  select
    min(incoming.expected_date) as next_incoming_eta,
    coalesce(sum(incoming.remaining_quantity), 0) as incoming_quantity
  from (
    select
      c.eta as expected_date,
      cl.quantity_packed - cl.quantity_received as remaining_quantity
    from public.import_container_line cl
    join public.import_container c on c.id = cl.import_container_id
    where cl.product_id = p.id
      and cl.is_active
      and c.loaded_date is not null
      and c.receiving_completed_at is null
      and c.container_status not in ('draft', 'booked', 'cancelled', 'closed')
      and cl.quantity_packed > cl.quantity_received

    union all

    select
      ii.expected_date,
      greatest(ii.expected_quantity - greatest(ii.received_quantity, coalesce(loaded.packed_quantity, 0)), 0)
    from public.incoming_inventory ii
    left join lateral (
      select sum(cl.quantity_packed) as packed_quantity
      from public.import_container_line cl
      join public.import_container c on c.id = cl.import_container_id
      where cl.vendor_purchase_order_line_id = ii.vendor_purchase_order_line_id
        and cl.is_active
        and c.loaded_date is not null
        and c.container_status not in ('draft', 'booked', 'cancelled', 'closed')
    ) loaded on true
    where ii.product_id = p.id
      and ii.import_container_line_id is null
      and ii.status in ('expected', 'in_transit')
      and ii.expected_quantity > greatest(ii.received_quantity, coalesce(loaded.packed_quantity, 0))
  ) incoming
) arrivals on true;

update public.system_setting
set setting_value = case
      when setting_value ? 'Delivered with Exceptions' then setting_value
      else setting_value || '["Delivered with Exceptions"]'::jsonb end,
    default_value_json = '["Draft", "Booked", "Loaded", "On Water", "Customs Clear", "Arrived at Port", "Delivered", "Delivered with Exceptions", "Cancelled"]'::jsonb
where setting_key = 'purchasing_container_statuses';

commit;
