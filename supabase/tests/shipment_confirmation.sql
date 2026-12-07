begin;

do $test$
declare
  scenario text;
  token text;
  brand uuid;
  customer uuid;
  product uuid;
  main_box uuid;
  glass_box uuid;
  warehouse uuid;
  bin_a uuid;
  bin_b uuid;
  bin_glass uuid;
  balance_a uuid;
  balance_b uuid;
  balance_glass uuid;
  sales_order_id uuid;
  sales_line_id uuid;
  shipment_id uuid;
  packing_id uuid;
  packed_line_id uuid;
  revision uuid;
  picks_before jsonb;
  details text;
  message text;
  expected_error text;
  planned integer;
  picked_a integer;
  expected_order_status text;
begin
  select id into strict brand from public.brand order by id limit 1;
  select id into strict customer from public.customer_account order by id limit 1;
  select id into strict warehouse from public.warehouse where is_active order by id limit 1;

  foreach scenario in array array['complete', 'partial', 'insufficient', 'full_required', 'changed_order', 'pickup', 'ltl', 'sea', 'cancel'] loop
    token := left(gen_random_uuid()::text, 10);
    planned := case when scenario in ('partial', 'full_required') then 2 else 3 end;
    picked_a := planned - 1;
    insert into public.product (sku, brand_id, name) values ('TEST-CONFIRM-' || token, brand, 'Shipment confirmation fixture') returning id into product;
    insert into public.product_packing_box(product_id, box_sequence, box_label) values (product, 1, 'Main') returning id into main_box;
    insert into public.product_packing_box(product_id, box_sequence, box_label) values (product, 2, 'Glass') returning id into glass_box;
    insert into public.warehouse_location(warehouse_id, location_code, is_pickable) values (warehouse, 'TEST-A-' || token, true) returning id into bin_a;
    insert into public.warehouse_location(warehouse_id, location_code, is_pickable) values (warehouse, 'TEST-B-' || token, true) returning id into bin_b;
    insert into public.warehouse_location(warehouse_id, location_code, is_pickable) values (warehouse, 'TEST-GLASS-' || token, true) returning id into bin_glass;
    insert into public.inventory_balance(product_id, product_packing_box_id, warehouse_id, warehouse_location_id, quantity_on_hand)
      values (product, main_box, warehouse, bin_a, 2) returning id into balance_a;
    insert into public.inventory_balance(product_id, product_packing_box_id, warehouse_id, warehouse_location_id, quantity_on_hand)
      values (product, main_box, warehouse, bin_b, 4) returning id into balance_b;
    insert into public.inventory_balance(product_id, product_packing_box_id, warehouse_id, warehouse_location_id, quantity_on_hand)
      values (product, glass_box, warehouse, bin_glass, 6) returning id into balance_glass;

    insert into public.sales_order(sales_order_number, customer_account_id, ship_to_type, is_dropship,
      customer_po_number, ship_to_snapshot_json, ship_to_display_name_snapshot, customer_name_snapshot, status, allow_partial_shipping)
      values ('TEST-ORDER-' || token, customer, 'dropship', true, token, '{}', 'Test', 'Test', 'open', scenario in ('partial', 'changed_order'))
      returning id into sales_order_id;
    insert into public.sales_order_line(sales_order_id, line_number, product_id, brand_id_snapshot, brand_name_snapshot,
      product_sku_snapshot, product_name_snapshot, quantity_ordered, unit_price, fulfillment_warehouse_id)
      values (sales_order_id, 1, product, brand, 'Test', 'TEST-CONFIRM-' || token, 'Test', 3, 15, warehouse) returning id into sales_line_id;

    insert into public.freight_shipment(freight_shipment_number, customer_account_id, ship_to_type, is_dropship,
      ship_to_snapshot_json, carrier, shipping_type, master_tracking_number, pro_number, bol_number)
      values ('TEST-SHIP-' || token, customer, 'dropship', true, '{}',
        case when scenario = 'pickup' then null else 'Fixture carrier' end,
        (case scenario when 'pickup' then 'will_call' when 'ltl' then 'ltl' when 'sea' then 'sea_freight' else 'parcel' end)::public.shipping_type,
        case when scenario not in ('pickup', 'ltl', 'sea') then 'Test-' || token end,
        case when scenario = 'ltl' then 'PRO-' || token end,
        case when scenario = 'sea' then 'BOL-' || token end) returning id into shipment_id;
    insert into public.packing_list(packing_list_number, freight_shipment_id, sales_order_id, customer_account_id,
      ship_to_type, is_dropship, customer_po_number_snapshot, ship_to_snapshot_json)
      values ('TEST-PACK-' || token, shipment_id, sales_order_id, customer, 'dropship', true, token, '{}') returning id into packing_id;
    insert into public.packing_list_line(packing_list_id, sales_order_line_id, product_id, brand_id_snapshot, brand_name_snapshot,
      product_sku_snapshot, product_name_snapshot, quantity_ordered_snapshot, quantity_previously_shipped_snapshot, quantity_shipped, unit_price_snapshot)
      values (packing_id, sales_line_id, product, brand, 'Test', 'TEST-CONFIRM-' || token, 'Test', 3, 0, planned, 15) returning id into packed_line_id;
    insert into public.packing_list_line_box(packing_list_line_id, product_id, product_packing_box_id, box_sequence_snapshot,
      warehouse_id, warehouse_location_id, box_quantity_shipped, inventory_balance_id)
      values (packed_line_id, product, main_box, 1, warehouse, bin_a, picked_a, balance_a),
             (packed_line_id, product, main_box, 1, warehouse, bin_b, 1, balance_b),
             (packed_line_id, product, glass_box, 2, warehouse, bin_glass, planned, balance_glass);

    if not exists (select from public.freight_shipment where id = shipment_id and status = 'pending')
      or not exists (select from public.packing_list where id = packing_id and status = 'draft')
      or not exists (select from public.sales_order_line where id = sales_line_id and quantity_shipped = 0)
      or (select array_agg(quantity_on_hand order by warehouse_location_id) from public.inventory_balance where product_id = product)
        is distinct from (select array_agg(qty order by bin) from (values (bin_a, 2::numeric), (bin_b, 4::numeric), (bin_glass, 6::numeric)) as expected(bin, qty))
      or exists (select from public.inventory_movement where product_id = product) then
      raise exception '%: saving the pending picks changed order or physical quantities', scenario;
    end if;
    select jsonb_agg(to_jsonb(b) - 'inventory_movement_id' order by b.id) into picks_before
    from public.packing_list_line_box b where b.packing_list_line_id = packed_line_id;

    if scenario = 'cancel' then
      begin
        perform public.cancel_pending_freight_shipment(shipment_id, gen_random_uuid());
        raise exception 'Cancellation accepted the wrong order';
      exception when raise_exception then
        if sqlerrm <> 'The shipment no longer has a single pending packing list for this order.' then raise; end if;
      end;
      insert into public.attachment (entity_type, entity_id, category, original_file_name, storage_bucket, storage_path)
        values ('freight_shipment', shipment_id, 'shipping_other', 'fixture.txt', 'customer-attachments', 'test/' || token);
      if not exists (select from public.cancel_pending_freight_shipment(shipment_id, sales_order_id)
        where storage_path = 'test/' || token) then
        raise exception 'Cancellation did not identify the shipment attachment for cleanup';
      end if;
      if exists (select from public.freight_shipment where id = shipment_id)
        or exists (select from public.packing_list where id = packing_id)
        or exists (select from public.packing_list_line where id = packed_line_id)
        or exists (select from public.packing_list_line_box where packing_list_line_id = packed_line_id)
        or exists (select from public.attachment where entity_id = shipment_id and is_active)
        or not exists (select from public.sales_order where id = sales_order_id and status = 'open')
        or not exists (select from public.sales_order_line where id = sales_line_id and quantity_shipped = 0)
        or (select reserved_sets from public.sales_order_line_warehouse_reservation where line_id = sales_line_id) is distinct from 3::numeric
        or (select quantity_on_hand from public.inventory_balance where id = balance_a) <> 2
        or (select quantity_on_hand from public.inventory_balance where id = balance_b) <> 4
        or (select quantity_on_hand from public.inventory_balance where id = balance_glass) <> 6
        or exists (select from public.inventory_movement where product_id = product) then
        raise exception 'Cancellation did not clear the pending draft while preserving the order and stock';
      end if;
      continue;
    end if;

    select pick_plan_revision into strict revision from public.freight_shipment where id = shipment_id;
    begin
      perform public.confirm_freight_shipment(shipment_id);
      raise exception 'Shipment posted without physical pick confirmation';
    exception when raise_exception then
      if sqlerrm <> 'Confirm physical picks before confirming the shipment' then raise; end if;
    end;
    if scenario <> 'full_required' then
      perform public.confirm_freight_shipment_physical_picks(shipment_id, sales_order_id, revision);
      if not exists (select from public.freight_shipment where id = shipment_id and status = 'pending' and physical_picks_confirmed_at is not null)
        or not exists (select from public.sales_order_line where id = sales_line_id and quantity_shipped = 0)
        or exists (select from public.inventory_movement where product_id = product)
        or (select quantity_on_hand from public.inventory_balance where id = balance_a) <> 2
        or (select quantity_on_hand from public.inventory_balance where id = balance_b) <> 4
        or (select quantity_on_hand from public.inventory_balance where id = balance_glass) <> 6 then
        raise exception 'Physical confirmation changed inventory or failed to save';
      end if;
    end if;
    if scenario = 'partial' then
      -- A blank required box record is not packing-ready, even with confirmed bin quantities.
      update public.product_packing_box set box_label = null where id = glass_box;
      begin
        perform public.confirm_freight_shipment(shipment_id);
        raise exception 'Shipment posted with incomplete required box details';
      exception when raise_exception then
        if sqlerrm not like '%required box details missing for Box 2.%' then raise; end if;
      end;
      update public.product_packing_box set box_label = 'Glass' where id = glass_box;
      update public.packing_list_line_box set box_quantity_shipped = 2
        where packing_list_line_id = packed_line_id and inventory_balance_id = balance_b;
      begin
        perform public.confirm_freight_shipment_physical_picks(shipment_id, sales_order_id, revision);
        raise exception 'A stale pick plan was physically confirmed';
      exception when raise_exception then
        if sqlerrm not like 'The pick plan changed.%' then raise; end if;
      end;
      begin
        perform public.confirm_freight_shipment(shipment_id);
        raise exception 'Shipment posted after its confirmed picks changed';
      exception when raise_exception then
        if sqlerrm <> 'Confirm physical picks before confirming the shipment' then raise; end if;
      end;
      update public.packing_list_line_box set box_quantity_shipped = 1
        where packing_list_line_id = packed_line_id and inventory_balance_id = balance_b;
      select pick_plan_revision into strict revision from public.freight_shipment where id = shipment_id;
      perform public.confirm_freight_shipment_physical_picks(shipment_id, sales_order_id, revision);
      select jsonb_agg(to_jsonb(b) - 'inventory_movement_id' order by b.id) into picks_before
      from public.packing_list_line_box b where b.packing_list_line_id = packed_line_id;
    end if;

    if scenario = 'insufficient' then
      -- Enough stock still exists in the warehouse. Only the selected bin is short.
      update public.inventory_balance set quantity_on_hand = 1 where id = balance_a;
      expected_error := '%TEST-A-%Only 1 are available%';
    elsif scenario = 'changed_order' then
      update public.sales_order_line set quantity_ordered = 2 where id = sales_line_id;
      expected_error := '%only 2 remain on the order%';
    elsif scenario = 'full_required' then
      expected_error := '%requires a full shipment%';
    else
      expected_error := null;
    end if;

    if expected_error is not null then
      begin
        if scenario = 'full_required' then
          perform public.confirm_freight_shipment_physical_picks(shipment_id, sales_order_id, revision);
        else
          perform public.confirm_freight_shipment(shipment_id);
        end if;
        raise exception '%: invalid draft was posted', scenario;
      exception when raise_exception then
        get stacked diagnostics details = pg_exception_detail, message = message_text;
        if message not like expected_error or details is distinct from 'shipment-line:' || sales_line_id then raise; end if;
      end;

      if not exists (select from public.freight_shipment where id = shipment_id and status = 'pending' and ship_date is null)
        or not exists (select from public.packing_list where id = packing_id and status = 'draft')
        or not exists (select from public.sales_order_line where id = sales_line_id and quantity_shipped = 0)
        or exists (select from public.inventory_movement where product_id = product)
        or (select quantity_on_hand from public.inventory_balance where id = balance_a) <> (case when scenario = 'insufficient' then 1 else 2 end)
        or (select quantity_on_hand from public.inventory_balance where id = balance_b) <> 4
        or (select quantity_on_hand from public.inventory_balance where id = balance_glass) <> 6 then
        raise exception '%: rejected confirmation changed the draft, order or warehouse', scenario;
      end if;
    else
      if scenario = 'complete' then
        update public.freight_shipment set master_tracking_number = null, pro_number = 'Wrong parcel reference' where id = shipment_id;
        begin
          perform public.confirm_freight_shipment(shipment_id);
          raise exception 'Parcel shipment posted with no master tracking';
        exception when raise_exception then
          if sqlerrm <> 'Enter Master Tracking No. before confirming the shipment.' then raise; end if;
        end;
        update public.freight_shipment set master_tracking_number = 'Test-' || token where id = shipment_id;
      end if;
      perform public.confirm_freight_shipment(shipment_id, p_ship_date => date '2026-12-02');
      perform public.confirm_freight_shipment(shipment_id, p_ship_date => date '2026-12-03');
      begin
        perform public.cancel_pending_freight_shipment(shipment_id, sales_order_id);
        raise exception 'A posted shipment was cancelled';
      exception when raise_exception then
        if sqlerrm <> 'Only an unposted pending shipment can be cancelled.' then raise; end if;
      end;
      select case when invoice_required then 'pending_invoicing' when planned = 3 then 'closed' else 'partially_shipped' end
        into expected_order_status from public.packing_list where id = packing_id;

      if not exists (select from public.freight_shipment where id = shipment_id and status = 'shipped' and ship_date = date '2026-12-02')
        or not exists (select from public.packing_list where id = packing_id and status = 'shipped')
        or not exists (select from public.sales_order o where o.id = sales_order_id and o.status::text = expected_order_status)
        or not exists (select from public.sales_order_line where id = sales_line_id and quantity_ordered = 3 and quantity_shipped = planned)
        or (select reserved_sets from public.sales_order_line_warehouse_reservation where line_id = sales_line_id) <> 3 - planned
        or (select quantity_on_hand from public.inventory_balance where id = balance_a) <> 2 - picked_a
        or (select quantity_on_hand from public.inventory_balance where id = balance_b) <> 3
        or (select quantity_on_hand from public.inventory_balance where id = balance_glass) <> 6 - planned
        or (select count(*) from public.inventory_movement where product_id = product and movement_type = 'ship') <> 3
        or exists (select from public.packing_list_line_box b left join public.inventory_movement movement on movement.id = b.inventory_movement_id
          where b.packing_list_line_id = packed_line_id and (movement.source_entity_id is distinct from b.id
            or movement.from_location_id is distinct from b.warehouse_location_id or movement.quantity is distinct from b.box_quantity_shipped)) then
        raise exception '%: posting or retry did not reconcile status, quantities, reservations and stock movements', scenario;
      end if;
    end if;

    if picks_before is distinct from (select jsonb_agg(to_jsonb(b) - 'inventory_movement_id' order by b.id)
      from public.packing_list_line_box b where b.packing_list_line_id = packed_line_id) then
      raise exception '%: confirmation changed the recorded box quantities or locations', scenario;
    end if;
  end loop;
end;
$test$;

set constraints all immediate;
rollback;
