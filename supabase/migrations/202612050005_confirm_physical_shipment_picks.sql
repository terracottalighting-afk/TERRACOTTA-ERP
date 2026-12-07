begin;

alter table public.freight_shipment
  add column pick_plan_revision uuid not null default gen_random_uuid(),
  add column physical_picks_confirmed_at timestamptz;

-- Use the shipment lock shared by draft editing and posting.
create or replace function public.guard_shipment_draft_pick_write()
returns trigger language plpgsql set search_path = public, pg_temp as $$
declare
  packing_id uuid;
  shipment_id uuid;
  shipment_state public.freight_shipment_status;
  packing_state public.packing_list_status;
begin
  if tg_table_name = 'packing_list' then
    select s.id, s.status into shipment_id, shipment_state
    from public.freight_shipment s where s.id = old.freight_shipment_id for update;
    packing_state := old.status;
  else
    if tg_table_name = 'packing_list_line' then
      packing_id := case when tg_op = 'DELETE' then old.packing_list_id else new.packing_list_id end;
    else
      select packing_list_id into packing_id from public.packing_list_line
      where id = case when tg_op = 'DELETE' then old.packing_list_line_id else new.packing_list_line_id end;
    end if;

    select s.id, s.status, p.status into shipment_id, shipment_state, packing_state
    from public.packing_list p join public.freight_shipment s on s.id = p.freight_shipment_id
    where p.id = packing_id for update of s;
  end if;

  if shipment_id is not null then
    if shipment_state not in ('pending', 'in_progress') or packing_state not in ('draft', 'released') then
      raise exception 'Only a pending shipment can change its draft items or picks';
    end if;
    update public.freight_shipment set
      pick_plan_revision = gen_random_uuid(),
      physical_picks_confirmed_at = null
    where id = shipment_id;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

-- The existing insert/update triggers use the updated function above.
create trigger guard_shipment_draft_line_delete before delete
on public.packing_list_line for each row execute function public.guard_shipment_draft_pick_write();
create trigger guard_shipment_draft_box_delete before delete
on public.packing_list_line_box for each row execute function public.guard_shipment_draft_pick_write();
create trigger guard_shipment_draft_list_delete before delete
on public.packing_list for each row when (old.freight_shipment_id is not null and old.status in ('draft', 'released'))
execute function public.guard_shipment_draft_pick_write();

create function public.confirm_freight_shipment_physical_picks(
  p_shipment_id uuid, p_sales_order_id uuid, p_pick_plan_revision uuid
)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  shipment public.freight_shipment%rowtype;
begin
  select * into shipment from public.freight_shipment where id = p_shipment_id for update;
  if not found or shipment.status not in ('pending', 'in_progress') then
    raise exception 'Only a pending shipment can confirm physical picks';
  end if;
  if not exists (select from public.packing_list
    where freight_shipment_id = p_shipment_id and sales_order_id = p_sales_order_id)
    or exists (select from public.packing_list where freight_shipment_id = p_shipment_id and status not in ('draft', 'released')) then
    raise exception 'This shipment no longer has a pending packing list for this order';
  end if;
  if shipment.pick_plan_revision is distinct from p_pick_plan_revision then
    raise exception 'The pick plan changed. Review the saved quantities and bins and confirm again';
  end if;
  if shipment.physical_picks_confirmed_at is not null then return; end if;

  perform public.validate_freight_warehouse_reservations(p_shipment_id);
  update public.freight_shipment set physical_picks_confirmed_at = clock_timestamp() where id = p_shipment_id;
end;
$$;

revoke execute on function public.confirm_freight_shipment_physical_picks(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.confirm_freight_shipment_physical_picks(uuid, uuid, uuid) to service_role;

create or replace function public.release_freight_shipment(
  p_freight_shipment_id uuid,
  p_released_by_user_id uuid default null,
  p_ship_date date default current_date
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  shipment_row freight_shipment%rowtype;
  packing_row packing_list%rowtype;
  box_row packing_list_line_box%rowtype;
  movement_id uuid;
  effective_user_id uuid;
begin
  select * into shipment_row from freight_shipment where id = p_freight_shipment_id for update;
  if not found then raise exception 'Freight shipment % does not exist', p_freight_shipment_id; end if;
  if shipment_row.status in ('shipped', 'delivered') then return; end if;

  if shipment_row.status not in ('pending', 'in_progress') then
    raise exception 'Only a pending shipment can be released';
  end if;

  if shipment_row.physical_picks_confirmed_at is null then
    raise exception 'Confirm physical picks before confirming the shipment';
  end if;

  if nullif(btrim(shipment_row.carrier), '') is null or nullif(btrim(shipment_row.master_tracking_number), '') is null then
    raise exception 'Complete Carrier and Master Tracking No. before confirming the shipment';
  end if;

  perform id from public.packing_list where freight_shipment_id = p_freight_shipment_id order by id for update;
  if exists (select from public.packing_list where freight_shipment_id = p_freight_shipment_id and status not in ('draft', 'released')) then
    raise exception 'The shipment contains a packing list that is no longer pending release';
  end if;
  perform public.validate_freight_warehouse_reservations(p_freight_shipment_id);

  effective_user_id := coalesce(p_released_by_user_id, shipment_row.created_by_user_id, shipment_row.updated_by_user_id);
  if effective_user_id is null then
    select id into effective_user_id from user_account where is_active = true and user_type = 'internal' order by created_at, id limit 1;
  end if;
  if effective_user_id is null then raise exception 'An active internal ERP user is required to post a shipment.'; end if;

  for packing_row in select * from packing_list where freight_shipment_id = p_freight_shipment_id for update loop
    for box_row in select * from packing_list_line_box where packing_list_line_id in (select id from packing_list_line where packing_list_id = packing_row.id) for update loop
      movement_id := apply_inventory_movement(box_row.product_id, box_row.product_packing_box_id, box_row.warehouse_id, box_row.warehouse_location_id, null, 'regular', null, 'ship', box_row.box_quantity_shipped, 'packing_list_line_box', box_row.id, effective_user_id, 'shipment_release', 'Released freight shipment.');
      update packing_list_line_box set inventory_movement_id = movement_id where id = box_row.id;
    end loop;
    update sales_order_line sol set quantity_shipped = quantity_shipped + shipped.ship_qty, updated_at = now()
    from (select sales_order_line_id, sum(quantity_shipped) as ship_qty from packing_list_line where packing_list_id = packing_row.id group by sales_order_line_id) shipped
    where sol.id = shipped.sales_order_line_id;
    update packing_list set status = 'shipped', ship_date = coalesce(ship_date, p_ship_date), packed_by_user_id = coalesce(packed_by_user_id, effective_user_id), updated_at = now() where id = packing_row.id;
    perform refresh_sales_order_after_shipping(packing_row.sales_order_id);
  end loop;

  update freight_shipment
  set status = 'shipped',
      ship_date = coalesce(ship_date, p_ship_date),
      shipped_by_user_id = coalesce(shipped_by_user_id, effective_user_id),
      updated_at = now()
  where id = p_freight_shipment_id;
end;
$$;

notify pgrst, 'reload schema';
commit;
