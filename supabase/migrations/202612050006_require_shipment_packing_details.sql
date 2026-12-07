begin;

alter function public.validate_freight_warehouse_reservations(uuid)
  rename to validate_freight_pick_quantities_and_stock;

revoke execute on function public.validate_freight_pick_quantities_and_stock(uuid)
  from public, anon, authenticated, service_role;

-- Physical pick confirmation and shipment posting both use this validator.
create function public.validate_freight_warehouse_reservations(p_shipment_id uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  problem record;
begin
  perform public.validate_freight_pick_quantities_and_stock(p_shipment_id);

  perform box.id
  from public.product_packing_box box
  where box.is_active and box.is_required_for_sale and exists (
    select from public.packing_list_line line
    join public.packing_list packing on packing.id = line.packing_list_id
    join public.product product on product.id = line.product_id
    where packing.freight_shipment_id = p_shipment_id and line.product_id = box.product_id
      and not product.no_box_needed
  )
  order by box.id for share;

  select line.product_sku_snapshot as sku, line.sales_order_line_id, box.box_sequence
  into problem
  from public.packing_list_line_box pick
  join public.packing_list_line line on line.id = pick.packing_list_line_id
  join public.packing_list packing on packing.id = line.packing_list_id
  join public.product product on product.id = line.product_id
  join public.product_packing_box box on box.id = pick.product_packing_box_id
  where packing.freight_shipment_id = p_shipment_id and not product.no_box_needed
    and nullif(nullif(lower(btrim(box.box_label)), ''), 'no packing box') is null
    and nullif(btrim(box.notes), '') is null
    and coalesce(greatest(box.box_length, box.box_width, box.box_height, box.gross_weight), 0) <= 0
  order by line.product_sku_snapshot, line.id, box.box_sequence
  limit 1;

  if found then
    raise exception '%: required box details missing for Box %. Review Packing / Boxes for this product.',
      problem.sku, problem.box_sequence using detail = 'shipment-line:' || problem.sales_order_line_id;
  end if;
end;
$$;

revoke execute on function public.validate_freight_warehouse_reservations(uuid)
  from public, anon, authenticated;
grant execute on function public.validate_freight_warehouse_reservations(uuid) to service_role;

notify pgrst, 'reload schema';
commit;
