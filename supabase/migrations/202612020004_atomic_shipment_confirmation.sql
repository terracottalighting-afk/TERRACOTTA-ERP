begin;

create or replace function public.validate_freight_warehouse_reservations(p_shipment_id uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  packed record;
  problem record;
  reserved numeric;
  line_label text;
begin
  if not exists (
    select from public.packing_list_line l join public.packing_list p on p.id = l.packing_list_id
    where p.freight_shipment_id = p_shipment_id
  ) then raise exception 'Add items and record their physical picks before shipping'; end if;

  -- Serialize competing shipments on each order, including lines omitted from a full shipment.
  perform o.id from public.sales_order o where exists (
    select from public.packing_list p where p.freight_shipment_id = p_shipment_id and p.sales_order_id = o.id
  ) order by o.id for update;

  perform l.id from public.sales_order_line l where exists (
    select from public.packing_list p where p.freight_shipment_id = p_shipment_id and p.sales_order_id = l.sales_order_id
  ) order by l.id for update;

  perform p.id from public.product p where exists (
    select from public.packing_list_line l join public.packing_list pl on pl.id = l.packing_list_id
    where pl.freight_shipment_id = p_shipment_id and l.product_id = p.id
  ) order by p.id for update;

  select l.id, l.product_sku_snapshot as sku, l.line_number into problem
  from public.sales_order_line l join public.sales_order o on o.id = l.sales_order_id
  where exists (select from public.packing_list p where p.freight_shipment_id = p_shipment_id and p.sales_order_id = o.id)
    and (o.order_type = 'quote' or o.credit_hold_status = 'on_credit_hold'
      or o.status not in ('open', 'partially_shipped', 'pending_invoicing', 'partial_closed'))
  order by o.id, l.line_number limit 1;
  if found then
    raise exception '% (order line %): the order is no longer eligible to ship. Check its status and credit hold.', problem.sku, problem.line_number
      using detail = 'shipment-line:' || problem.id;
  end if;

  for packed in
    select l.id, l.product_id, l.sales_order_line_id, l.quantity_shipped, l.product_sku_snapshot as sku,
      so.line_number, so.fulfillment_warehouse_id, p.no_box_needed,
      so.sales_order_id = packing.sales_order_id and so.product_id = l.product_id as matches_order,
      so.quantity_ordered - so.quantity_shipped - so.quantity_cancelled - so.quantity_cleared as remaining,
      sum(l.quantity_shipped) over (partition by l.sales_order_line_id) as total_shipping
    from public.packing_list_line l
    join public.packing_list packing on packing.id = l.packing_list_id
    join public.sales_order_line so on so.id = l.sales_order_line_id
    join public.product p on p.id = l.product_id
    where packing.freight_shipment_id = p_shipment_id
    order by so.sales_order_id, so.line_number, l.id
  loop
    line_label := format('%s (order line %s)', packed.sku, packed.line_number);
    if not packed.matches_order then
      raise exception '%: the draft item no longer matches this order. Review its SKU.', line_label
        using detail = 'shipment-line:' || packed.sales_order_line_id;
    end if;
    if packed.quantity_shipped <> trunc(packed.quantity_shipped) or packed.total_shipping > packed.remaining then
      raise exception '%: the draft ships % sets, but only % remain on the order. Correct Quantity to Ship.',
        line_label, trim_scale(packed.total_shipping), trim_scale(greatest(packed.remaining, 0))
        using detail = 'shipment-line:' || packed.sales_order_line_id;
    end if;

    select coalesce(sum(quantity_allocated), 0) into reserved from public.order_warehouse_reservation
    where sales_order_line_id = packed.sales_order_line_id and product_id = packed.product_id
      and warehouse_id = packed.fulfillment_warehouse_id and allocation_status in ('active', 'picked');
    if reserved < packed.total_shipping then
      raise exception '%: the draft ships % sets, but only % are reserved in the fulfillment warehouse.',
        line_label, trim_scale(packed.total_shipping), trim_scale(reserved)
        using detail = 'shipment-line:' || packed.sales_order_line_id;
    end if;

    if exists (
      select from public.packing_list_line_box b where b.packing_list_line_id = packed.id
        and (b.warehouse_id is distinct from packed.fulfillment_warehouse_id or b.product_id <> packed.product_id
          or b.inventory_movement_id is not null or b.box_quantity_shipped <> trunc(b.box_quantity_shipped)
          or (packed.no_box_needed and b.product_packing_box_id is not null)
          or (not packed.no_box_needed and not exists (
            select from public.product_packing_box box where box.id = b.product_packing_box_id
              and box.product_id = packed.product_id and box.is_active and box.is_required_for_sale
          )))
    ) then
      raise exception '%: choose eligible required boxes from the assigned fulfillment warehouse.', line_label
        using detail = 'shipment-line:' || packed.sales_order_line_id;
    end if;

    if not exists (select from public.packing_list_line_box b where b.packing_list_line_id = packed.id)
      or (packed.no_box_needed and (select sum(b.box_quantity_shipped) from public.packing_list_line_box b
        where b.packing_list_line_id = packed.id) <> packed.quantity_shipped)
      or (not packed.no_box_needed and exists (
        select from public.product_packing_box box
        where box.product_id = packed.product_id and box.is_active and box.is_required_for_sale
          and (select coalesce(sum(b.box_quantity_shipped), 0) from public.packing_list_line_box b
            where b.packing_list_line_id = packed.id and b.product_packing_box_id = box.id) <> packed.quantity_shipped
      )) then
      raise exception '%: record every required box and location for each of the % sets shipping.',
        line_label, trim_scale(packed.quantity_shipped) using detail = 'shipment-line:' || packed.sales_order_line_id;
    end if;
  end loop;

  select l.id, l.product_sku_snapshot as sku, l.line_number into problem
  from public.sales_order_line l join public.sales_order o on o.id = l.sales_order_id
  cross join lateral (
    select coalesce(sum(pl.quantity_shipped), 0) as shipping
    from public.packing_list_line pl join public.packing_list p on p.id = pl.packing_list_id
    where p.freight_shipment_id = p_shipment_id and pl.sales_order_line_id = l.id
  ) order_pick
  where not o.allow_partial_shipping
    and exists (select from public.packing_list p where p.freight_shipment_id = p_shipment_id and p.sales_order_id = o.id)
    and order_pick.shipping <> greatest(l.quantity_ordered - l.quantity_shipped - l.quantity_cancelled - l.quantity_cleared, 0)
  order by o.id, l.line_number limit 1;
  if found then
    raise exception '% (order line %): this order requires a full shipment. Include every remaining set.', problem.sku, problem.line_number
      using detail = 'shipment-line:' || problem.id;
  end if;

  -- Lock each exact source balance, then compare the combined demand from every draft line for that bin/box.
  perform stock.id from public.inventory_balance stock where stock.inventory_condition = 'regular' and exists (
    select from public.packing_list_line_box b join public.packing_list_line l on l.id = b.packing_list_line_id
    join public.packing_list p on p.id = l.packing_list_id
    where p.freight_shipment_id = p_shipment_id and stock.product_id = b.product_id and stock.warehouse_id = b.warehouse_id
      and stock.warehouse_location_id = b.warehouse_location_id
      and stock.product_packing_box_id is not distinct from b.product_packing_box_id
  ) order by stock.id for update;

  with picks as (
    select b.*, l.sales_order_line_id, l.product_sku_snapshot as sku, so.line_number,
      sum(b.box_quantity_shipped) over (partition by b.product_id, b.product_packing_box_id, b.warehouse_id, b.warehouse_location_id) as bin_quantity
    from public.packing_list_line_box b join public.packing_list_line l on l.id = b.packing_list_line_id
    join public.packing_list p on p.id = l.packing_list_id
    join public.sales_order_line so on so.id = l.sales_order_line_id
    where p.freight_shipment_id = p_shipment_id
  )
  select picks.*, location.location_code, warehouse.name as warehouse_name,
    coalesce(least(stock.quantity_available, stock.quantity_on_hand), 0) as pickable,
    warehouse.is_active and location.is_active and location.is_pickable and not location.is_hold_location
      and not location.is_damaged_location and not location.is_receiving_location
      and regexp_replace(upper(trim(coalesce(zone.zone_code, ''))), '[[:space:]_-]+', ' ', 'g')
        not in ('QUARANTINE ZONE', 'DEMOLISHED ZONE') as eligible,
    picks.inventory_balance_id is null or picks.inventory_balance_id = stock.id as matches_balance
  into problem
  from picks
  join public.warehouse warehouse on warehouse.id = picks.warehouse_id
  join public.warehouse_location location on location.id = picks.warehouse_location_id
  left join public.warehouse_aisle aisle on aisle.id = location.warehouse_aisle_id
  left join public.warehouse_zone zone on zone.id = coalesce(aisle.warehouse_zone_id, location.warehouse_zone_id)
  left join public.inventory_balance stock on stock.product_id = picks.product_id and stock.warehouse_id = picks.warehouse_id
    and stock.warehouse_location_id = location.id and stock.inventory_condition = 'regular'
    and stock.product_packing_box_id is not distinct from picks.product_packing_box_id
  where location.warehouse_id <> picks.warehouse_id or not warehouse.is_active or not location.is_active or not location.is_pickable
    or location.is_hold_location or location.is_damaged_location or location.is_receiving_location
    or regexp_replace(upper(trim(coalesce(zone.zone_code, ''))), '[[:space:]_-]+', ' ', 'g') in ('QUARANTINE ZONE', 'DEMOLISHED ZONE')
    or (picks.inventory_balance_id is not null and picks.inventory_balance_id is distinct from stock.id)
    or picks.bin_quantity > coalesce(least(stock.quantity_available, stock.quantity_on_hand), 0)
  order by picks.sku, picks.line_number, picks.id limit 1;

  if found then
    raise exception '% (order line %): % at % / % needs % units across this shipment. %', problem.sku, problem.line_number,
      coalesce(problem.box_label_snapshot, 'Box ' || problem.box_sequence_snapshot), problem.warehouse_name, problem.location_code,
      trim_scale(problem.bin_quantity), case when problem.eligible and problem.matches_balance is not false
        then format('Only %s are available at that location.', trim_scale(problem.pickable))
        else 'Choose a current pickable balance at the fulfillment warehouse.' end
      using detail = 'shipment-line:' || problem.sales_order_line_id;
  end if;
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

-- Confirmation posts the recorded picks. It never creates bin assignments.
create or replace function public.confirm_freight_shipment(
  p_freight_shipment_id uuid,
  p_released_by_user_id uuid default null,
  p_ship_date date default current_date
)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.release_freight_shipment(p_freight_shipment_id, p_released_by_user_id, p_ship_date);
end;
$$;

-- Draft writes take the same shipment lock as confirmation. A line added while
-- confirmation is running must either be included in validation or be rejected.
create or replace function public.guard_shipment_draft_pick_write()
returns trigger language plpgsql set search_path = public, pg_temp as $$
declare
  packing_id uuid;
  shipment_state public.freight_shipment_status;
  packing_state public.packing_list_status;
begin
  if tg_table_name = 'packing_list_line' then
    packing_id := new.packing_list_id;
  else
    select packing_list_id into packing_id from public.packing_list_line where id = new.packing_list_line_id;
  end if;

  select s.status, p.status into shipment_state, packing_state
  from public.packing_list p join public.freight_shipment s on s.id = p.freight_shipment_id
  where p.id = packing_id for update of s;
  if found and (shipment_state not in ('pending', 'in_progress') or packing_state not in ('draft', 'released')) then
    raise exception 'Only a pending shipment can change its draft items or picks';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_shipment_draft_line on public.packing_list_line;
create trigger guard_shipment_draft_line before insert or update of packing_list_id, sales_order_line_id, product_id, quantity_shipped
on public.packing_list_line for each row execute function public.guard_shipment_draft_pick_write();

drop trigger if exists guard_shipment_draft_box on public.packing_list_line_box;
create trigger guard_shipment_draft_box before insert or update of packing_list_line_id, product_id, product_packing_box_id,
  warehouse_id, warehouse_location_id, inventory_balance_id, box_quantity_shipped
on public.packing_list_line_box for each row execute function public.guard_shipment_draft_pick_write();

revoke execute on function public.confirm_freight_shipment(uuid, uuid, date),
  public.release_freight_shipment(uuid, uuid, date) from public, anon, authenticated;
grant execute on function public.confirm_freight_shipment(uuid, uuid, date),
  public.release_freight_shipment(uuid, uuid, date) to service_role;

notify pgrst, 'reload schema';
commit;
