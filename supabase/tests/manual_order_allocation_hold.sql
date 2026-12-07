begin;

do $test$
declare
  token text := gen_random_uuid()::text;
  brand_id uuid;
  customer_id uuid;
  staff_id uuid;
  partial_event uuid;
  development_release uuid;
  development_resume uuid;
  development_started_at timestamptz;
  product_id_fixture uuid;
  warehouse_a uuid;
  warehouse_b uuid;
  bin_a uuid;
  bin_b uuid;
  main_box uuid;
  glass_box uuid;
  order_a uuid;
  order_b uuid;
  order_c uuid;
  line_a uuid;
  line_b uuid;
  line_c uuid;
  shipment_id uuid;
  packing_id uuid;
  packed_line uuid;
  original_balances jsonb;
  balances_after_shipment jsonb;
  has_legacy_warehouse_trigger boolean;
begin
  select id into strict brand_id from public.brand order by id limit 1;
  select id into strict customer_id from public.customer_account order by id limit 1;
  select id into strict staff_id from public.user_account where is_active and user_type='internal' order by id limit 1;
  insert into public.product (sku, brand_id, name) values ('TEST-ALLOC-' || token, brand_id, 'Allocation test')
    returning id into product_id_fixture;
  insert into public.product_packing_box(product_id,box_sequence,box_label) values(product_id_fixture,1,'Main')
    returning id into main_box;
  insert into public.product_packing_box(product_id,box_sequence,box_label) values(product_id_fixture,2,'Glass')
    returning id into glass_box;

  -- Isolated active warehouses do not need the legacy unspecified-pick helper.
  select exists (select 1 from pg_trigger where tgrelid = 'public.warehouse'::regclass
    and tgname = 'warehouse_ensure_unspecified_pick_location' and tgenabled = 'O') into has_legacy_warehouse_trigger;
  if has_legacy_warehouse_trigger then alter table public.warehouse disable trigger warehouse_ensure_unspecified_pick_location; end if;
  insert into public.warehouse(warehouse_code,name) values('A-' || token,'Test warehouse A') returning id into warehouse_a;
  insert into public.warehouse(warehouse_code,name) values('B-' || token,'Test warehouse B') returning id into warehouse_b;
  if has_legacy_warehouse_trigger then alter table public.warehouse enable trigger warehouse_ensure_unspecified_pick_location; end if;
  insert into public.warehouse_location(warehouse_id,location_code,is_pickable) values(warehouse_a,'TEST-A',true) returning id into bin_a;
  insert into public.warehouse_location(warehouse_id,location_code,is_pickable) values(warehouse_b,'TEST-B',true) returning id into bin_b;
  insert into public.inventory_balance(product_id,product_packing_box_id,warehouse_id,warehouse_location_id,quantity_on_hand)
  values (product_id_fixture,main_box,warehouse_a,bin_a,10), (product_id_fixture,glass_box,warehouse_a,bin_a,8),
    (product_id_fixture,main_box,warehouse_b,bin_b,4), (product_id_fixture,glass_box,warehouse_b,bin_b,4);
  set constraints replenish_warehouse_reservations_after_stock_change immediate;
  select jsonb_agg(to_jsonb(b) order by b.id) into original_balances
    from public.inventory_balance b where b.product_id=product_id_fixture;

  insert into public.sales_order(sales_order_number,customer_account_id,ship_to_type,is_dropship,customer_po_number,
    ship_to_snapshot_json,ship_to_display_name_snapshot,customer_name_snapshot,status)
  values('TEST-A-'||token,customer_id,'dropship',true,'A-'||token,'{}','Test','Test','open') returning id into order_a;
  insert into public.sales_order(sales_order_number,customer_account_id,ship_to_type,is_dropship,customer_po_number,
    ship_to_snapshot_json,ship_to_display_name_snapshot,customer_name_snapshot,status)
  values('TEST-B-'||token,customer_id,'dropship',true,'B-'||token,'{}','Test','Test','open') returning id into order_b;
  insert into public.sales_order(sales_order_number,customer_account_id,ship_to_type,is_dropship,customer_po_number,
    ship_to_snapshot_json,ship_to_display_name_snapshot,customer_name_snapshot,status)
  values('TEST-C-'||token,customer_id,'dropship',true,'C-'||token,'{}','Test','Test','open') returning id into order_c;

  insert into public.sales_order_line(sales_order_id,line_number,product_id,brand_id_snapshot,brand_name_snapshot,
    product_sku_snapshot,product_name_snapshot,quantity_ordered,unit_price,fulfillment_warehouse_id)
  values(order_a,1,product_id_fixture,brand_id,'Test','Test','Test',10,15,warehouse_a) returning id into line_a;
  insert into public.sales_order_line(sales_order_id,line_number,product_id,brand_id_snapshot,brand_name_snapshot,
    product_sku_snapshot,product_name_snapshot,quantity_ordered,unit_price,fulfillment_warehouse_id)
  values(order_b,1,product_id_fixture,brand_id,'Test','Test','Test',2,0,warehouse_a) returning id into line_b;
  insert into public.sales_order_line(sales_order_id,line_number,product_id,brand_id_snapshot,brand_name_snapshot,
    product_sku_snapshot,product_name_snapshot,quantity_ordered,unit_price,fulfillment_warehouse_id)
  values(order_c,1,product_id_fixture,brand_id,'Test','Test','Test',3,0,warehouse_b) returning id into line_c;

  if not exists (select 1 from public.sales_order_line_warehouse_reservation where line_id=line_a and reserved_sets=8
    and awaiting_allocation_sets=2 and allocation_ceiling_sets is null)
    or (select reserved_sets from public.sales_order_line_warehouse_reservation where line_id=line_b) is distinct from 0::numeric
    or (select available_sets from public.warehouse_sku_reservation_summary
      where product_id=product_id_fixture and warehouse_id=warehouse_b) is distinct from 1::numeric
  then raise exception 'Initial warehouse capacities or reservations were incorrect'; end if;

  begin
    perform public.manage_order_line_reservation(order_a,line_a,warehouse_a,8,null,3,2,'   ',staff_id);
    raise exception 'An empty reason was accepted';
  exception when raise_exception then
    if sqlerrm not like 'Enter a release reason%' then raise; end if;
  end;
  perform public.manage_order_line_reservation(order_a,line_a,warehouse_a,8,null,3,2,'Reserve stock for another order',staff_id);
  if not exists (select 1 from public.sales_order_line_warehouse_reservation where line_id=line_a and reserved_sets=5
    and awaiting_allocation_sets=5 and allocation_ceiling_sets=5)
    or not exists (select 1 from public.sales_order_line where id=line_a and quantity_ordered=10
      and quantity_shipped=0 and line_total=150)
    or (select available_sets from public.warehouse_sku_reservation_summary
      where product_id=product_id_fixture and warehouse_id=warehouse_a) is distinct from 3::numeric
    or (select jsonb_agg(to_jsonb(b) order by b.id) from public.inventory_balance b where b.product_id=product_id_fixture) is distinct from original_balances
  then raise exception 'Partial release changed physical stock or demand, or failed to free three sets'; end if;

  begin
    perform public.manage_order_line_reservation(order_a,line_a,warehouse_a,8,null,3,2,'Duplicate request',staff_id);
    raise exception 'A repeated release was applied twice';
  exception when raise_exception then
    if sqlerrm not like 'The reservation changed.%' then raise; end if;
  end;
  begin
    perform public.manage_order_line_reservation(order_a,line_a,warehouse_a,5,5,6,5,'Invalid quantity',staff_id);
    raise exception 'Release exceeded reserved quantity';
  exception when raise_exception then
    if sqlerrm not like 'Release a whole number%' then raise; end if;
  end;

  set constraints reuse_released_warehouse_capacity immediate;
  if (select reserved_sets from public.sales_order_line_warehouse_reservation where line_id=line_b) is distinct from 2::numeric
    or (select reserved_sets from public.sales_order_line_warehouse_reservation where line_id=line_c) is distinct from 3::numeric
    or (select available_sets from public.warehouse_sku_reservation_summary
      where product_id=product_id_fixture and warehouse_id=warehouse_a) is distinct from 1::numeric
    or (select available_sets from public.warehouse_sku_reservation_summary
      where product_id=product_id_fixture and warehouse_id=warehouse_b) is distinct from 1::numeric
  then raise exception 'Released stock did not reach the waiting order in the same warehouse'; end if;

  update public.sales_order_line set quantity_ordered=11 where id=line_a;
  perform public.refresh_order_warehouse_reservation(line_a);
  if not exists(select 1 from public.sales_order_line_warehouse_reservation where line_id=line_a and reserved_sets=5
    and awaiting_allocation_sets=6 and allocation_ceiling_sets=5)
  then raise exception 'A later edit or recalculation exceeded the manual ceiling'; end if;

  insert into public.freight_shipment(freight_shipment_number,customer_account_id,ship_to_type,is_dropship,
    ship_to_snapshot_json,carrier,shipping_type,master_tracking_number)
    values('TEST-FREIGHT-'||token,customer_id,'dropship',true,'{}','Test carrier','parcel','TEST-'||token)
    returning id into shipment_id;
  insert into public.packing_list(packing_list_number,freight_shipment_id,sales_order_id,customer_account_id,ship_to_type,
    is_dropship,customer_po_number_snapshot,ship_to_snapshot_json)
    values('TEST-PACK-'||token,shipment_id,order_a,customer_id,'dropship',true,'A-'||token,'{}') returning id into packing_id;
  insert into public.packing_list_line(packing_list_id,sales_order_line_id,product_id,brand_id_snapshot,brand_name_snapshot,
    product_sku_snapshot,product_name_snapshot,quantity_ordered_snapshot,quantity_previously_shipped_snapshot,quantity_shipped,unit_price_snapshot)
    values(packing_id,line_a,product_id_fixture,brand_id,'Test','Test','Test',11,0,1,15) returning id into packed_line;
  perform public.update_reserved_draft_picks(packing_id,shipment_id,jsonb_build_array(jsonb_build_object(
    'line_id',packed_line,'quantity',1,'picks',(select jsonb_agg(jsonb_build_object('balance_id',id,'quantity',1))
      from public.inventory_balance where product_id=product_id_fixture and warehouse_id=warehouse_a)
  )));
  perform public.confirm_freight_shipment_physical_picks(shipment_id, order_a,
    (select pick_plan_revision from public.freight_shipment where id = shipment_id));
  perform public.confirm_freight_shipment(shipment_id);
  if not exists(select 1 from public.sales_order_line_warehouse_reservation where line_id=line_a and reserved_sets=4
    and awaiting_allocation_sets=6 and allocation_ceiling_sets=4)
    or not exists(select 1 from public.sales_order_line where id=line_a and quantity_ordered=11 and quantity_shipped=1)
    or not exists(select 1 from public.inventory_balance where product_id=product_id_fixture
      and warehouse_id=warehouse_a and product_packing_box_id=main_box and quantity_on_hand=9)
    or not exists(select 1 from public.inventory_balance where product_id=product_id_fixture
      and warehouse_id=warehouse_a and product_packing_box_id=glass_box and quantity_on_hand=7)
    or (select available_sets from public.warehouse_sku_reservation_summary
      where product_id=product_id_fixture and warehouse_id=warehouse_a) is distinct from 1::numeric
  then raise exception 'Shipping did not consume one reserved set and one ceiling set'; end if;

  select jsonb_agg(to_jsonb(b) order by b.id) into balances_after_shipment
    from public.inventory_balance b where b.product_id=product_id_fixture;
  partial_event := public.manage_order_line_reservation(order_a,line_a,warehouse_a,4,4,2,6,'Release two of four sets',staff_id);
  if not exists(select 1 from public.sales_order_line_warehouse_reservation where line_id=line_a and reserved_sets=2 and awaiting_allocation_sets=8)
    or not exists(select 1 from public.order_line_reservation_history where id=partial_event and order_id=order_a and line_id=line_a
      and actor_user_id=staff_id and recorded_at is not null and action='release' and quantity_sets=2
      and reason='Release two of four sets' and reserved_after=2 and awaiting_after=8 and warehouse_id=warehouse_a)
    or (select available_sets from public.warehouse_sku_reservation_summary
      where product_id=product_id_fixture and warehouse_id=warehouse_a) is distinct from 3::numeric
  then raise exception 'Releasing exactly two of four did not match the preview, history, or warehouse availability'; end if;

  perform public.manage_order_line_reservation(order_a,line_a,warehouse_a,2,2,2,8,'Release the remaining sets',staff_id);
  perform public.fill_waiting_warehouse_reservations(product_id_fixture,warehouse_a);
  if not exists(select 1 from public.sales_order_line_warehouse_reservation where line_id=line_a and reserved_sets=0
    and awaiting_allocation_sets=10 and allocation_ceiling_sets=0)
    or (select available_sets from public.warehouse_sku_reservation_summary
      where product_id=product_id_fixture and warehouse_id=warehouse_a) is distinct from 5::numeric
    or (select jsonb_agg(to_jsonb(b) order by b.id) from public.inventory_balance b where b.product_id=product_id_fixture) is distinct from balances_after_shipment
    or exists (select 1 from public.order_warehouse_reservation r join public.inventory_allocation a on a.id=r.id
      where r.product_id=product_id_fixture
        and (a.product_packing_box_id is not null or a.inventory_balance_id is not null or a.warehouse_location_id is not null))
  then raise exception 'Full release did not preserve stock, demand, and warehouse-only reservations'; end if;

  perform public.manage_order_line_reservation(order_a,line_a,warehouse_a,0,0,null,10,null,staff_id);
  if not exists(select 1 from public.sales_order_line_warehouse_reservation where line_id=line_a and reserved_sets=5
    and awaiting_allocation_sets=5 and allocation_ceiling_sets is null)
    or (select available_sets from public.warehouse_sku_reservation_summary
      where product_id=product_id_fixture and warehouse_id=warehouse_a) is distinct from 0::numeric
    or (select available_sets from public.warehouse_sku_reservation_summary
      where product_id=product_id_fixture and warehouse_id=warehouse_b) is distinct from 1::numeric
  then raise exception 'Resuming allocation exceeded warehouse capacity or changed another warehouse'; end if;
  if (select count(*) from public.order_line_reservation_history where line_id=line_a) <> 4
    or not exists(select 1 from public.order_line_reservation_history where line_id=line_a and action='resume'
      and quantity_sets=5 and reserved_after=5 and awaiting_after=5 and actor_user_id=staff_id)
  then raise exception 'Invalid attempts produced history or successful resume did not record the actual quantity'; end if;

  begin
    perform public.manage_order_line_reservation(order_a,line_a,warehouse_a,5,null,2,5,'No staff actor',null,false);
    raise exception 'A missing staff actor was accepted outside development mode';
  exception when raise_exception then
    if sqlerrm <> 'An active ERP staff account is required' then raise; end if;
  end;

  development_started_at := clock_timestamp();
  development_release := public.manage_order_line_reservation(order_a,line_a,warehouse_a,5,null,2,5,'  Release for development testing  ',null,true);
  development_resume := public.manage_order_line_reservation(order_a,line_a,warehouse_a,3,3,null,7,null,null,true);
  if not exists(select 1 from public.order_line_reservation_history where id=development_release
      and actor_user_id is null and actor_name='Development test' and action='release' and quantity_sets=2
      and reason='Release for development testing' and reserved_after=3 and awaiting_after=7
      and recorded_at >= development_started_at and recorded_at <= clock_timestamp())
    or not exists(select 1 from public.order_line_reservation_history where id=development_resume
      and actor_user_id is null and actor_name='Development test' and action='resume' and quantity_sets=2
      and reason is null and reserved_after=5 and awaiting_after=5
      and recorded_at >= (select recorded_at from public.order_line_reservation_history where id=development_release)
      and recorded_at <= clock_timestamp())
    or not exists(select 1 from public.sales_order_line where id=line_a and allocation_ceiling_sets is null
      and quantity_ordered=11 and quantity_shipped=1)
    or (select jsonb_agg(to_jsonb(b) order by b.id) from public.inventory_balance b where b.product_id=product_id_fixture) is distinct from balances_after_shipment
  then raise exception 'Development release or resume did not preserve the correct history and physical quantities'; end if;
end
$test$;

set constraints all immediate;
rollback;
