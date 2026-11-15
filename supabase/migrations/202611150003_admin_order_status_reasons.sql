begin;

create table if not exists public.order_status_reason_setting (
  id uuid primary key default gen_random_uuid(),
  order_status public.sales_order_status not null,
  reason_code text not null,
  name text not null,
  description text,
  is_other boolean not null default false,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint order_status_reason_setting_status_check
    check (order_status in ('pending'::public.sales_order_status, 'hold'::public.sales_order_status)),
  constraint order_status_reason_setting_code_check
    check (reason_code ~ '^[a-z][a-z0-9_]*$'),
  constraint order_status_reason_setting_name_check
    check (btrim(name) <> ''),
  constraint order_status_reason_setting_status_code_key unique (order_status, reason_code)
);

create unique index if not exists order_status_reason_setting_one_other_per_status
  on public.order_status_reason_setting (order_status)
  where is_other;

alter table public.order_status_reason_setting
  drop constraint if exists order_status_reason_setting_id_status_key;
alter table public.order_status_reason_setting
  add constraint order_status_reason_setting_id_status_key unique (id, order_status);

drop trigger if exists set_order_status_reason_setting_updated_at on public.order_status_reason_setting;
create trigger set_order_status_reason_setting_updated_at
  before update on public.order_status_reason_setting
  for each row execute function public.set_updated_at();

insert into public.order_status_reason_setting
  (order_status, reason_code, name, description, is_other, sort_order)
values
  ('pending', 'awaiting_customer_information', 'Awaiting customer information', 'The order is incomplete while customer details or instructions are collected.', false, 10),
  ('pending', 'awaiting_customer_approval', 'Awaiting customer approval', 'The customer must approve the order details before processing continues.', false, 20),
  ('pending', 'awaiting_payment', 'Awaiting payment or deposit', 'Payment, prepayment, or a required deposit has not yet been received.', false, 30),
  ('pending', 'awaiting_internal_review', 'Awaiting internal review', 'The order requires an internal operational review before processing.', false, 40),
  ('pending', 'awaiting_product_confirmation', 'Awaiting product or pricing confirmation', 'Product availability, configuration, or pricing still needs confirmation.', false, 50),
  ('pending', 'other', 'Other', 'Enter a short explanation for a pending reason that is not listed.', true, 100),
  ('hold', 'customer_requested_hold', 'Customer requested hold', 'The customer requested that processing or shipment stop temporarily.', false, 10),
  ('hold', 'credit_hold', 'Credit hold', 'The order must not proceed until the customer credit issue is resolved.', false, 20),
  ('hold', 'inventory_hold', 'Inventory allocation hold', 'Inventory is intentionally reserved or blocked from further processing.', false, 30),
  ('hold', 'shipping_address_hold', 'Shipping or address hold', 'Shipment is blocked because delivery instructions or the address require resolution.', false, 40),
  ('hold', 'management_compliance_hold', 'Management or compliance hold', 'Management or compliance review has explicitly stopped the order.', false, 50),
  ('hold', 'other', 'Other', 'Enter a short explanation for a hold reason that is not listed.', true, 100)
on conflict (order_status, reason_code) do update
set
  name = excluded.name,
  description = excluded.description,
  is_other = excluded.is_other,
  sort_order = excluded.sort_order;

alter table public.sales_order
  add column if not exists status_reason_setting_id uuid
    references public.order_status_reason_setting(id) on delete restrict;

update public.sales_order as sales_order
set status_reason_setting_id = reason.id
from public.order_status_reason_setting as reason
where sales_order.status in ('pending'::public.sales_order_status, 'hold'::public.sales_order_status)
  and sales_order.status_reason_setting_id is null
  and sales_order.status_reason is not null
  and reason.order_status = sales_order.status
  and reason.is_other;

create index if not exists sales_order_status_reason_setting_idx
  on public.sales_order (status_reason_setting_id)
  where status_reason_setting_id is not null;

alter table public.sales_order
  drop constraint if exists sales_order_status_reason_setting_status_fkey;
alter table public.sales_order
  add constraint sales_order_status_reason_setting_status_fkey
    foreign key (status_reason_setting_id, status)
    references public.order_status_reason_setting(id, order_status)
    on delete restrict;

alter table public.sales_order
  drop constraint if exists sales_order_status_reason_setting_check;
alter table public.sales_order
  add constraint sales_order_status_reason_setting_check check (
    (status in ('pending'::public.sales_order_status, 'hold'::public.sales_order_status)
      and status_reason_setting_id is not null)
    or
    (status not in ('pending'::public.sales_order_status, 'hold'::public.sales_order_status)
      and status_reason_setting_id is null)
  );

commit;
