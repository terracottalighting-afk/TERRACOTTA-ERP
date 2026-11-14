-- Correct the product snapshot field used while inserting RGA lines.
-- Product master records use `name`, not `product_name`.
create or replace function set_rga_line_snapshots_and_validate()
returns trigger
language plpgsql
as $$
declare
  line_record sales_order_line%rowtype;
  product_record product%rowtype;
  brand_record brand%rowtype;
  rga_record rga%rowtype;
  prior_quantity numeric(14,3);
begin
  select * into rga_record from rga where id = new.rga_id;
  if not found then
    raise exception 'RGA % does not exist', new.rga_id;
  end if;

  select * into line_record from sales_order_line where id = new.sales_order_line_id;
  if not found then
    raise exception 'Sales order line % does not exist', new.sales_order_line_id;
  end if;
  if rga_record.sales_order_id is not null and line_record.sales_order_id <> rga_record.sales_order_id then
    raise exception 'RGA line must belong to the original sales order selected on the RGA';
  end if;
  if line_record.quantity_shipped <= 0 then
    raise exception 'Only shipped sales order lines are available for RGA';
  end if;

  select * into product_record from product where id = line_record.product_id;
  select * into brand_record from brand where id = line_record.brand_id_snapshot;

  select coalesce(sum(existing.quantity_requested), 0)
    into prior_quantity
  from rga_line existing
  join rga existing_rga on existing_rga.id = existing.rga_id
  where existing.sales_order_line_id = new.sales_order_line_id
    and existing.id <> coalesce(new.id, '00000000-0000-0000-0000-000000000000'::uuid)
    and existing.status <> 'cancelled'
    and existing_rga.status not in ('cancelled', 'rejected');

  new.product_id := coalesce(new.product_id, line_record.product_id);
  new.brand_id_snapshot := coalesce(new.brand_id_snapshot, line_record.brand_id_snapshot);
  new.brand_name_snapshot := coalesce(nullif(new.brand_name_snapshot, ''), line_record.brand_name_snapshot);
  new.product_sku_snapshot := coalesce(nullif(new.product_sku_snapshot, ''), line_record.product_sku_snapshot, product_record.sku);
  new.product_name_snapshot := coalesce(nullif(new.product_name_snapshot, ''), line_record.product_name_snapshot, product_record.name);
  new.quantity_shipped_snapshot := coalesce(nullif(new.quantity_shipped_snapshot, 0), line_record.quantity_shipped);
  new.previous_rga_quantity_snapshot := prior_quantity;
  new.available_rga_quantity_snapshot := line_record.quantity_shipped - prior_quantity;

  if new.product_id <> line_record.product_id then
    raise exception 'RGA line product must match the original sales order line product';
  end if;
  if new.quantity_requested > new.available_rga_quantity_snapshot then
    raise exception 'RGA quantity % exceeds available RGA quantity % for sales order line %',
      new.quantity_requested, new.available_rga_quantity_snapshot, new.sales_order_line_id;
  end if;

  if rga_record.requested_resolution_type = 'credit' then
    new.credit_required := true;
    new.replacement_required := false;
  elsif rga_record.requested_resolution_type = 'replacement' then
    new.credit_required := false;
    new.replacement_required := true;
  end if;
  if brand_record.id is null then
    raise exception 'Brand snapshot is required for RGA line %', new.sales_order_line_id;
  end if;

  return new;
end;
$$;
