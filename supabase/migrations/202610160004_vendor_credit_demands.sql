begin;

alter table public.container_vendor_invoice
  add column if not exists price_variance_note text;

create sequence public.vendor_credit_demand_number_seq;

create table public.vendor_credit_demand (
  id uuid primary key default gen_random_uuid(),
  demand_number text not null unique default ('CD-' || lpad(nextval('public.vendor_credit_demand_number_seq')::text, 6, '0')),
  import_container_id uuid not null references public.import_container(id) on delete restrict,
  vendor_id uuid not null references public.vendor(id) on delete restrict,
  container_number_snapshot text not null,
  vendor_name_snapshot text not null,
  issue_date date not null default current_date,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected', 'cancelled')),
  notes text,
  status_note text,
  status_changed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (import_container_id, vendor_id)
);

create table public.vendor_credit_demand_line (
  id uuid primary key default gen_random_uuid(),
  vendor_credit_demand_id uuid not null references public.vendor_credit_demand(id) on delete cascade,
  receiving_exception_id uuid not null unique references public.container_receiving_exception(id) on delete restrict,
  sku_snapshot text not null,
  expected_quantity numeric(14,3) not null,
  delivered_quantity numeric(14,3) not null,
  shortage_quantity numeric(14,3) not null check (shortage_quantity > 0),
  delivery_date date not null,
  unit_price numeric(14,2) not null check (unit_price >= 0),
  currency text not null,
  invoice_number_snapshot text not null
);

create index vendor_credit_demand_vendor_idx on public.vendor_credit_demand(vendor_id, issue_date desc);
create index vendor_credit_demand_container_idx on public.vendor_credit_demand(import_container_id);

create function public.issue_vendor_credit_demand(
  p_container_id uuid,
  p_vendor_id uuid,
  p_notes text default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  demand_id uuid;
  invoice_row public.container_vendor_invoice%rowtype;
  container_row public.import_container%rowtype;
  inserted_count integer;
  expected_count integer;
begin
  select * into container_row from public.import_container where id = p_container_id for update;
  if not found or container_row.receiving_completed_at is null then
    raise exception 'Complete container receiving before issuing a credit demand';
  end if;
  select * into invoice_row from public.container_vendor_invoice
  where import_container_id = p_container_id and vendor_id = p_vendor_id;
  if not found then raise exception 'Create the vendor invoice before issuing a credit demand'; end if;
  if exists (select 1 from public.vendor_credit_demand where import_container_id = p_container_id and vendor_id = p_vendor_id) then
    raise exception 'A credit demand already exists for this vendor and container';
  end if;

  select count(*) into expected_count
  from public.container_receiving_exception e
  join public.import_container_line cl on cl.id = e.import_container_line_id
  join public.vendor_purchase_order_line pol on pol.id = cl.vendor_purchase_order_line_id
  join public.vendor_purchase_order po on po.id = pol.vendor_purchase_order_id
  where e.import_container_id = p_container_id and po.vendor_id = p_vendor_id
    and e.expected_quantity > e.delivered_quantity;
  if expected_count = 0 then raise exception 'This vendor has no shortage on the container'; end if;
  if exists (
    select 1 from public.container_receiving_exception e
    join public.import_container_line cl on cl.id = e.import_container_line_id
    join public.vendor_purchase_order_line pol on pol.id = cl.vendor_purchase_order_line_id
    join public.vendor_purchase_order po on po.id = pol.vendor_purchase_order_id
    left join public.container_vendor_invoice_line il
      on il.container_vendor_invoice_id = invoice_row.id and il.import_container_line_id = cl.id and il.line_type = 'product'
    where e.import_container_id = p_container_id and po.vendor_id = p_vendor_id
      and e.expected_quantity > e.delivered_quantity and il.id is null
  ) then raise exception 'Every shortage needs a matching vendor invoice line'; end if;

  insert into public.vendor_credit_demand (
    import_container_id, vendor_id, container_number_snapshot, vendor_name_snapshot, notes
  ) values (
    p_container_id, p_vendor_id, container_row.container_number, invoice_row.vendor_name_snapshot,
    nullif(btrim(p_notes), '')
  ) returning id into demand_id;

  insert into public.vendor_credit_demand_line (
    vendor_credit_demand_id, receiving_exception_id, sku_snapshot,
    expected_quantity, delivered_quantity, shortage_quantity, delivery_date,
    unit_price, currency, invoice_number_snapshot
  )
  select demand_id, e.id, e.product_sku_snapshot, e.expected_quantity,
    e.delivered_quantity, e.expected_quantity - e.delivered_quantity,
    e.delivery_date, il.unit_price, invoice_row.currency,
    coalesce(nullif(invoice_row.vendor_invoice_number, ''), invoice_row.erp_invoice_number)
  from public.container_receiving_exception e
  join public.import_container_line cl on cl.id = e.import_container_line_id
  join public.vendor_purchase_order_line pol on pol.id = cl.vendor_purchase_order_line_id
  join public.vendor_purchase_order po on po.id = pol.vendor_purchase_order_id
  join public.container_vendor_invoice_line il
    on il.container_vendor_invoice_id = invoice_row.id and il.import_container_line_id = cl.id and il.line_type = 'product'
  where e.import_container_id = p_container_id and po.vendor_id = p_vendor_id
    and e.expected_quantity > e.delivered_quantity;
  get diagnostics inserted_count = row_count;
  if inserted_count <> expected_count then raise exception 'Credit demand lines do not match the vendor shortages'; end if;
  return demand_id;
end;
$$;

create function public.update_vendor_credit_demand_status(
  p_demand_id uuid,
  p_status text,
  p_status_note text
) returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if p_status not in ('accepted', 'rejected', 'cancelled') then
    raise exception 'Choose a valid credit demand status';
  end if;
  if nullif(btrim(p_status_note), '') is null then
    raise exception 'Record the vendor response or cancellation reason';
  end if;
  update public.vendor_credit_demand
  set status = p_status, status_note = btrim(p_status_note), status_changed_at = now()
  where id = p_demand_id and status = 'pending';
  if not found then raise exception 'Only pending credit demands can change status'; end if;
end;
$$;

revoke all on public.vendor_credit_demand, public.vendor_credit_demand_line from public, anon, authenticated;
grant select on public.vendor_credit_demand, public.vendor_credit_demand_line to service_role;
revoke all on function public.issue_vendor_credit_demand(uuid, uuid, text) from public;
revoke all on function public.update_vendor_credit_demand_status(uuid, text, text) from public;
grant execute on function public.issue_vendor_credit_demand(uuid, uuid, text) to service_role;
grant execute on function public.update_vendor_credit_demand_status(uuid, text, text) to service_role;

commit;
