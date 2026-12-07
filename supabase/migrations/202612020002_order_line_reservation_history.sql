begin;

-- Keep the identifiers and names as audit snapshots even if master data changes.
create table public.order_line_reservation_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null,
  line_id uuid not null,
  sku text not null,
  warehouse_id uuid not null,
  warehouse_name text not null,
  actor_user_id uuid not null,
  actor_name text not null,
  action text not null check (action in ('release', 'resume')),
  quantity_sets numeric(14,3) not null check (quantity_sets >= 0 and quantity_sets = trunc(quantity_sets)),
  reason text,
  reserved_after numeric(14,3) not null check (reserved_after >= 0),
  awaiting_after numeric(14,3) not null check (awaiting_after >= 0),
  recorded_at timestamptz not null default clock_timestamp(),
  check (action <> 'release' or (quantity_sets > 0 and reason is not null and char_length(reason) between 1 and 500))
);
create index order_line_reservation_history_order_idx
  on public.order_line_reservation_history(order_id, recorded_at desc, id desc);
alter table public.order_line_reservation_history enable row level security;
revoke all on public.order_line_reservation_history from public, anon, authenticated, service_role;
grant select on public.order_line_reservation_history to service_role;

create or replace function public.manage_order_line_reservation(
  p_order_id uuid,
  p_line_id uuid,
  p_warehouse_id uuid,
  p_expected_reserved numeric,
  p_expected_ceiling bigint,
  p_release_sets bigint,
  p_expected_awaiting numeric,
  p_reason text,
  p_actor_user_id uuid
)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  line public.sales_order_line%rowtype;
  current_reserved numeric;
  order_row public.sales_order%rowtype;
  actor_name text;
  warehouse_label text;
  outstanding numeric;
  resulting_reserved numeric;
  event_id uuid;
  normalized_reason text := nullif(regexp_replace(p_reason, '^[[:space:]]+|[[:space:]]+$', '', 'g'), '');
begin
  select display_name into actor_name from public.user_account
  where id = p_actor_user_id and is_active and user_type = 'internal';
  if not found then raise exception 'An active ERP staff account is required'; end if;
  if p_release_sets is not null and (normalized_reason is null or char_length(normalized_reason) > 500) then
    raise exception 'Enter a release reason of 1 to 500 characters';
  end if;

  select * into line from public.sales_order_line
  where id = p_line_id and sales_order_id = p_order_id for update;
  if not found then raise exception 'The selected order line was not found'; end if;
  perform 1 from public.product where id = line.product_id for update;

  select * into strict order_row from public.sales_order where id = p_order_id;
  if order_row.order_type = 'quote'
    or order_row.status not in ('open', 'partially_shipped', 'pending_invoicing', 'partial_closed')
    or line.quantity_ordered <= line.quantity_shipped + line.quantity_cancelled + line.quantity_cleared
  then raise exception 'Only unshipped quantities on an open order can change reservations'; end if;

  if line.fulfillment_warehouse_id is null or line.fulfillment_warehouse_id is distinct from p_warehouse_id then
    raise exception 'The fulfillment warehouse changed. Refresh the order and try again';
  end if;
  select name into warehouse_label from public.warehouse where id = p_warehouse_id and is_active;
  if not found then raise exception 'Select an active fulfillment warehouse before changing reservations'; end if;
  outstanding := line.quantity_ordered - line.quantity_shipped - line.quantity_cancelled - line.quantity_cleared;
  select coalesce(sum(quantity_allocated), 0) into current_reserved
  from public.order_warehouse_reservation
  where sales_order_line_id = line.id and product_id = line.product_id
    and warehouse_id = line.fulfillment_warehouse_id and allocation_status in ('active', 'picked');
  if current_reserved is distinct from p_expected_reserved
    or line.allocation_ceiling_sets is distinct from p_expected_ceiling
    or greatest(outstanding - current_reserved, 0) is distinct from p_expected_awaiting then
    raise exception 'The reservation changed. Refresh the order and review the current quantities';
  end if;

  if p_release_sets is null then
    if line.allocation_ceiling_sets is null then raise exception 'This line has no manual allocation hold'; end if;
    update public.sales_order_line set allocation_ceiling_sets = null where id = line.id;
  else
    if p_release_sets <= 0 or p_release_sets > current_reserved then
      raise exception 'Release a whole number of sets up to the current reserved quantity';
    end if;
    update public.sales_order_line set allocation_ceiling_sets = current_reserved - p_release_sets where id = line.id;
  end if;
  select reserved_sets into strict resulting_reserved
  from public.sales_order_line_warehouse_reservation where line_id = line.id;
  insert into public.order_line_reservation_history (
    order_id, line_id, sku, warehouse_id, warehouse_name, actor_user_id, actor_name,
    action, quantity_sets, reason, reserved_after, awaiting_after
  ) values (
    p_order_id, line.id, line.product_sku_snapshot, p_warehouse_id, warehouse_label, p_actor_user_id, actor_name,
    case when p_release_sets is null then 'resume' else 'release' end,
    coalesce(p_release_sets, greatest(resulting_reserved - current_reserved, 0)),
    case when p_release_sets is not null then normalized_reason else null end,
    resulting_reserved, greatest(outstanding - resulting_reserved, 0)
  ) returning id into event_id;
  return event_id;
end;
$$;

revoke all on function public.manage_order_line_reservation(uuid, uuid, uuid, numeric, bigint, bigint, numeric, text, uuid)
  from public, anon, authenticated;
grant execute on function public.manage_order_line_reservation(uuid, uuid, uuid, numeric, bigint, bigint, numeric, text, uuid)
  to service_role;
-- The previous unaudited path may not be used to circumvent the release reason.
revoke execute on function public.update_order_line_allocation_hold(uuid, uuid, uuid, numeric, bigint, bigint) from service_role;

notify pgrst, 'reload schema';
commit;
