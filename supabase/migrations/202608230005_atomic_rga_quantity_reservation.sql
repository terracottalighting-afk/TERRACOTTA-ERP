-- An RGA request must reserve its affected shipped quantities as soon as it is
-- submitted. Create the request header and its lines in one transaction so a
-- failed line validation can never leave an empty, visible RGA behind.

create or replace function public.set_rga_line_snapshots_and_validate()
returns trigger
language plpgsql
as $$
declare
  line_record public.sales_order_line%rowtype;
  product_record public.product%rowtype;
  brand_record public.brand%rowtype;
  rga_record public.rga%rowtype;
  prior_quantity numeric(14,3);
begin
  select * into rga_record from public.rga where id = new.rga_id;
  if not found then
    raise exception 'RGA % does not exist', new.rga_id;
  end if;

  -- Serializes competing requests for the same original order line.
  select * into line_record
  from public.sales_order_line
  where id = new.sales_order_line_id
  for update;
  if not found then
    raise exception 'Sales order line % does not exist', new.sales_order_line_id;
  end if;

  if rga_record.sales_order_id is not null and line_record.sales_order_id <> rga_record.sales_order_id then
    raise exception 'RGA line must belong to the original sales order selected on the RGA';
  end if;
  if line_record.quantity_shipped <= 0 then
    raise exception 'Only shipped sales order lines are available for RGA';
  end if;

  select * into product_record from public.product where id = line_record.product_id;
  select * into brand_record from public.brand where id = line_record.brand_id_snapshot;

  select coalesce(sum(existing.quantity_requested), 0)
    into prior_quantity
  from public.rga_line existing
  join public.rga existing_rga on existing_rga.id = existing.rga_id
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

create or replace function public.create_order_rga_request(
  p_sales_order_id uuid,
  p_rga_reason_category public.rga_reason_category,
  p_requested_resolution_type public.rga_resolution_type,
  p_return_required boolean,
  p_customer_pays_return_freight boolean,
  p_issue_description text,
  p_lines jsonb
)
returns table (rga_id uuid, rga_number text)
language plpgsql
security definer
set search_path = public
as $$
declare
  order_record public.sales_order%rowtype;
  created_rga public.rga%rowtype;
  line_payload jsonb;
  requested_line_id uuid;
  requested_quantity numeric(14,3);
begin
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'Select at least one affected shipped item.';
  end if;

  select * into order_record from public.sales_order where id = p_sales_order_id;
  if not found or order_record.order_type = 'quote' then
    raise exception 'The original sales order was not found.';
  end if;

  -- A line can occur only once in this request; otherwise it could evade the
  -- per-line availability limit through multiple smaller entries.
  if exists (
    select 1
    from jsonb_array_elements(p_lines) entry(value)
    group by (entry.value ->> 'sales_order_line_id')
    having count(*) > 1
  ) then
    raise exception 'An order line can only be included once in an RGA request.';
  end if;

  insert into public.rga (
    customer_account_id,
    customer_location_id,
    customer_pays_return_freight,
    issue_description,
    requested_resolution_type,
    return_required,
    rga_reason_category,
    sales_order_id,
    status
  ) values (
    order_record.customer_account_id,
    order_record.customer_location_id,
    p_customer_pays_return_freight,
    nullif(btrim(coalesce(p_issue_description, '')), ''),
    p_requested_resolution_type,
    p_return_required,
    p_rga_reason_category,
    order_record.id,
    'pending_review'
  ) returning * into created_rga;

  for line_payload in select value from jsonb_array_elements(p_lines) loop
    requested_line_id := (line_payload ->> 'sales_order_line_id')::uuid;
    requested_quantity := (line_payload ->> 'quantity_requested')::numeric;
    if requested_line_id is null or requested_quantity is null or requested_quantity <= 0 then
      raise exception 'Each selected item needs a requested quantity greater than zero.';
    end if;

    insert into public.rga_line (rga_id, sales_order_line_id, quantity_requested)
    values (created_rga.id, requested_line_id, requested_quantity);
  end loop;

  return query select created_rga.id, created_rga.rga_number;
end;
$$;

revoke all on function public.create_order_rga_request(uuid, public.rga_reason_category, public.rga_resolution_type, boolean, boolean, text, jsonb) from public;
grant execute on function public.create_order_rga_request(uuid, public.rga_reason_category, public.rga_resolution_type, boolean, boolean, text, jsonb) to service_role;

-- These are incomplete headers left by prior failed RGA submissions. They have
-- no affected items and therefore must not reserve stock or appear as RGAs.
delete from public.rga r
where r.status = 'pending_review'
  and not exists (select 1 from public.rga_line rl where rl.rga_id = r.id);
