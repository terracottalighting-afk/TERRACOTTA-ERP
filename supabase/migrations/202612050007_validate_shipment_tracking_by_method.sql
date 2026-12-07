begin;

create function public.require_freight_shipment_details(shipment public.freight_shipment)
returns void language plpgsql set search_path = public, pg_temp as $$
declare
  master_reference text := nullif(btrim(shipment.master_tracking_number, E' \t\n\r'), '');
  pro_reference text := nullif(btrim(shipment.pro_number, E' \t\n\r'), '');
  bol_reference text := nullif(btrim(shipment.bol_number, E' \t\n\r'), '');
  tracking_requirement text;
begin
  if shipment.shipping_type = 'will_call' then return; end if;
  if nullif(btrim(shipment.carrier, E' \t\n\r'), '') is null then
    raise exception 'Select a carrier or Customer Pickup before confirming the shipment.';
  end if;
  if shipment.shipping_type is null then
    raise exception 'Complete the Freight Type before confirming the shipment.';
  end if;
  if master_reference is not null then return; end if;

  case shipment.shipping_type
    when 'ltl' then
      if pro_reference is not null then return; end if;
      tracking_requirement := 'Master Tracking No. or PRO No.';
    when 'truck_freight' then
      if pro_reference is not null or bol_reference is not null then return; end if;
      tracking_requirement := 'Master Tracking No. or PRO No. or Bill of Lading No.';
    when 'sea_freight' then
      if bol_reference is not null then return; end if;
      tracking_requirement := 'Master Tracking No. or Bill of Lading No.';
    else
      tracking_requirement := 'Master Tracking No.';
  end case;
  raise exception 'Enter % before confirming the shipment.', tracking_requirement;
end;
$$;

create or replace function public.enforce_freight_shipment_release_details()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if new.status = 'shipped' and old.status is distinct from 'shipped' then
    perform public.require_freight_shipment_details(new);
  end if;
  return new;
end;
$$;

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

  perform public.require_freight_shipment_details(shipment_row);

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
