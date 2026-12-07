insert into public.permission (permission_code, permission_area, name, description, permission_action, is_sensitive)
values ('purchasing.container.qa_exception.approve', 'purchasing', 'Approve Container QA Exceptions',
  'Authorize a quantity to load despite a QA exception or record the disposition of an already loaded exception.', 'approve', true)
on conflict (permission_code) do nothing;

-- Assign this permission explicitly through the existing ERP permission model.
create table public.container_qa_exception_decision (
  id uuid primary key default gen_random_uuid(),
  container_id uuid not null references public.import_container(id) on delete restrict,
  po_line_id uuid not null references public.vendor_purchase_order_line(id) on delete restrict,
  decision text not null check (decision in ('override', 'resolve')),
  qa_status text not null check (qa_status in ('pass', 'failed', 'not_inspected')),
  approved_quantity numeric(14,3),
  reason text not null check (length(btrim(reason)) between 1 and 1000),
  recorded_by_user_id uuid not null references public.user_account(id) on delete restrict,
  recorded_at timestamptz not null default now(),
  check ((decision = 'override' and approved_quantity is not null and approved_quantity > 0 and qa_status <> 'pass')
    or (decision = 'resolve' and approved_quantity is null))
);

create index container_qa_exception_decision_lookup
  on public.container_qa_exception_decision(container_id, po_line_id, recorded_at desc);
create index container_qa_exception_decision_po_line
  on public.container_qa_exception_decision(po_line_id);
create unique index container_qa_exception_one_resolution
  on public.container_qa_exception_decision(container_id, po_line_id) where decision = 'resolve';

alter table public.container_qa_exception_decision enable row level security;
revoke all on public.container_qa_exception_decision from public, anon, authenticated, service_role;
grant select, insert on public.container_qa_exception_decision to service_role;

create function public.validate_container_qa_exception_decision()
returns trigger language plpgsql set search_path = public, pg_temp as $$
declare
  shipment public.import_container%rowtype;
  po_line public.vendor_purchase_order_line%rowtype;
  po_stage text;
begin
  select * into strict shipment from public.import_container where id = new.container_id for update;
  select * into strict po_line from public.vendor_purchase_order_line where id = new.po_line_id;
  if new.decision = 'override' then
    select status::text into strict po_stage from public.vendor_purchase_order where id = po_line.vendor_purchase_order_id;
    if shipment.loaded_date is not null or shipment.container_status::text not in ('draft', 'booked')
       or po_stage in ('draft', 'closed', 'cancelled') or po_line.production_status = 'cancelled'
       or new.approved_quantity > po_line.quantity_ordered then
      raise exception 'This line or container is unavailable for a QA loading override';
    end if;
  elsif shipment.loaded_date is null or shipment.container_status::text = 'cancelled' or not exists (
    select 1 from public.import_container_line packed
    where packed.import_container_id = shipment.id and packed.vendor_purchase_order_line_id = po_line.id and packed.is_active
  ) then
    raise exception 'Only an actual loaded line can have a historical QA resolution';
  end if;
  return new;
end;
$$;

create trigger validate_container_qa_exception_decision
before insert on public.container_qa_exception_decision
for each row execute function public.validate_container_qa_exception_decision();
