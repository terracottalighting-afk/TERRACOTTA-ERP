-- Factory exit is recorded when a container is Loaded, not when its draft packing list changes.
create or replace function public.validate_import_container_line()
returns trigger language plpgsql as $$
declare
  po_product_id uuid;
  ordered_qty numeric(14,3);
  total_packed numeric(14,3);
begin
  select product_id, quantity_ordered into po_product_id, ordered_qty
  from public.vendor_purchase_order_line where id = new.vendor_purchase_order_line_id;
  if po_product_id is null then
    raise exception 'Vendor PO line % does not exist', new.vendor_purchase_order_line_id;
  end if;
  if new.product_id <> po_product_id then
    raise exception 'Container line product must match vendor PO line product';
  end if;

  select coalesce(sum(container_line.quantity_packed), 0) into total_packed
  from public.import_container_line container_line
  join public.import_container container on container.id = container_line.import_container_id
  where container_line.vendor_purchase_order_line_id = new.vendor_purchase_order_line_id
    and container_line.is_active
    and container.container_status::text <> 'cancelled'
    and container_line.id <> coalesce(new.id, '00000000-0000-0000-0000-000000000000'::uuid);
  if total_packed + new.quantity_packed > ordered_qty then
    raise exception 'Total packed quantity across active containers cannot exceed vendor PO ordered quantity';
  end if;
  return new;
end;
$$;

create or replace function public.close_completed_vendor_purchase_order()
returns trigger language plpgsql as $$
begin
  if exists (
    select 1 from public.vendor_purchase_order_line line
    where line.vendor_purchase_order_id = new.vendor_purchase_order_id
      and line.production_status <> 'cancelled'
  ) and not exists (
    select 1 from public.vendor_purchase_order_line line
    where line.vendor_purchase_order_id = new.vendor_purchase_order_id
      and line.production_status <> 'cancelled'
      and line.quantity_exited_factory < line.quantity_ordered
  ) then
    update public.vendor_purchase_order set status = 'closed'
    where id = new.vendor_purchase_order_id
      and status::text not in ('draft', 'ready_for_review', 'for_vendor_confirmation', 'cancelled', 'closed');
  elsif exists (
    select 1 from public.vendor_purchase_order_line line
    where line.vendor_purchase_order_id = new.vendor_purchase_order_id
      and line.production_status <> 'cancelled'
      and line.quantity_exited_factory < line.quantity_ordered
  ) then
    update public.vendor_purchase_order set status = 'open'
    where id = new.vendor_purchase_order_id and status = 'closed';
  end if;
  return new;
end;
$$;

create or replace function public.refresh_vendor_po_line_factory_exit(p_line_id uuid)
returns void language plpgsql as $$
declare
  loaded_quantity numeric(14,3);
begin
  select coalesce(sum(container_line.quantity_packed), 0) into loaded_quantity
  from public.import_container_line container_line
  join public.import_container container on container.id = container_line.import_container_id
  where container_line.vendor_purchase_order_line_id = p_line_id
    and container_line.is_active
    and container.loaded_date is not null
    and container.container_status::text <> 'cancelled';

  update public.vendor_purchase_order_line
  set quantity_exited_factory = loaded_quantity
  where id = p_line_id and quantity_exited_factory is distinct from loaded_quantity;
end;
$$;

create or replace function public.refresh_vendor_po_exit_on_container()
returns trigger language plpgsql as $$
declare
  line_id uuid;
begin
  if (old.loaded_date is distinct from new.loaded_date)
     or (old.container_status is distinct from new.container_status
         and (old.container_status::text = 'cancelled' or new.container_status::text = 'cancelled')) then
    for line_id in
      select distinct vendor_purchase_order_line_id
      from public.import_container_line where import_container_id = new.id
    loop
      perform public.refresh_vendor_po_line_factory_exit(line_id);
    end loop;
  end if;
  return new;
end;
$$;

drop trigger if exists refresh_vendor_po_exit_on_container on public.import_container;
create trigger refresh_vendor_po_exit_on_container
after update of loaded_date, container_status on public.import_container
for each row execute function public.refresh_vendor_po_exit_on_container();

create or replace function public.refresh_vendor_po_exit_on_container_line()
returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    perform public.refresh_vendor_po_line_factory_exit(old.vendor_purchase_order_line_id);
    return old;
  end if;
  if tg_op = 'UPDATE' then
    if old.vendor_purchase_order_line_id is distinct from new.vendor_purchase_order_line_id then
      perform public.refresh_vendor_po_line_factory_exit(old.vendor_purchase_order_line_id);
    end if;
  end if;
  perform public.refresh_vendor_po_line_factory_exit(new.vendor_purchase_order_line_id);
  return new;
end;
$$;

drop trigger if exists refresh_vendor_po_exit_on_container_line on public.import_container_line;
create trigger refresh_vendor_po_exit_on_container_line
after insert or update of quantity_packed, is_active, vendor_purchase_order_line_id or delete
on public.import_container_line for each row
execute function public.refresh_vendor_po_exit_on_container_line();

-- Correct draft reservations previously counted as factory exits, including POs closed early.
do $$
declare line_id uuid;
begin
  for line_id in select id from public.vendor_purchase_order_line loop
    perform public.refresh_vendor_po_line_factory_exit(line_id);
  end loop;
end;
$$;

update public.vendor_purchase_order po
set status = 'open'
where po.status = 'closed'
  and exists (
    select 1 from public.vendor_purchase_order_line line
    where line.vendor_purchase_order_id = po.id
      and line.production_status <> 'cancelled'
      and line.quantity_exited_factory < line.quantity_ordered
  );

update public.vendor_purchase_order po
set status = 'closed'
where po.status::text not in ('draft', 'ready_for_review', 'for_vendor_confirmation', 'cancelled', 'closed')
  and exists (
    select 1 from public.vendor_purchase_order_line line
    where line.vendor_purchase_order_id = po.id and line.production_status <> 'cancelled'
  )
  and not exists (
    select 1 from public.vendor_purchase_order_line line
    where line.vendor_purchase_order_id = po.id
      and line.production_status <> 'cancelled'
      and line.quantity_exited_factory < line.quantity_ordered
  );
