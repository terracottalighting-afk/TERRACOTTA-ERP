begin;

create or replace function public.post_container_receipt(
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
  delivery_date date;
begin
  select container_status into current_status
  from public.import_container where id = p_container_id for update;
  if not found or current_status not in ('arrived', 'delivered', 'partially_received') then
    raise exception 'Only containers awaiting warehouse receiving can be received';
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

  if not exists (
    select 1 from public.import_container_line
    where import_container_id = p_container_id and is_active
      and quantity_received <> quantity_packed
  ) then
    select max(received_date) into delivery_date
    from public.receiving_record
    where source_type = 'container' and source_id = p_container_id and status = 'posted';
    perform public.complete_container_receiving(p_container_id, delivery_date, p_received_by_name);
  elsif current_status = 'arrived' then
    update public.import_container set container_status = 'partially_received' where id = p_container_id;
  end if;
  return receipt_id;
end;
$$;

-- Reconcile deliveries posted before explicit receiving completion existed.
do $$
declare
  legacy record;
begin
  for legacy in
    select c.id, receipt.received_date, receipt.received_by_name
    from public.import_container c
    join lateral (
      select rr.received_date, rr.received_by_name
      from public.receiving_record rr
      where rr.source_type = 'container' and rr.source_id = c.id and rr.status = 'posted'
      order by rr.received_date desc, rr.posted_at desc, rr.created_at desc
      limit 1
    ) receipt on true
    where c.container_status = 'delivered' and c.receiving_completed_at is null
      and receipt.received_date <= current_date
      and exists (select 1 from public.import_container_line cl where cl.import_container_id = c.id and cl.is_active)
      and not exists (
        select 1 from public.import_container_line cl
        where cl.import_container_id = c.id and cl.is_active
          and cl.quantity_received <> cl.quantity_packed
      )
  loop
    perform public.complete_container_receiving(legacy.id, legacy.received_date, legacy.received_by_name);
  end loop;
end;
$$;

update public.import_container c
set container_status = case
  when exists (
    select 1 from public.receiving_record rr
    where rr.source_type = 'container' and rr.source_id = c.id and rr.status = 'posted'
  ) then 'partially_received'::public.import_container_status
  else 'arrived'::public.import_container_status end,
  updated_at = now()
where c.container_status = 'delivered' and c.receiving_completed_at is null
  and exists (select 1 from public.import_container_line cl where cl.import_container_id = c.id and cl.is_active);

commit;
