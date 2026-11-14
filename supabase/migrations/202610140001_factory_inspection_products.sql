create table if not exists public.factory_inspection_product (
  id uuid primary key default gen_random_uuid(),
  factory_inspection_id uuid not null references public.factory_inspection(id) on delete cascade,
  vendor_purchase_order_line_id uuid not null references public.vendor_purchase_order_line(id) on delete cascade,
  added_at timestamptz not null default now(),
  unique (factory_inspection_id, vendor_purchase_order_line_id)
);

create index if not exists factory_inspection_product_inspection_idx
  on public.factory_inspection_product(factory_inspection_id, added_at);

insert into public.factory_inspection_product (factory_inspection_id, vendor_purchase_order_line_id)
select distinct factory_inspection_id, vendor_purchase_order_line_id
from public.factory_inspection_line
where vendor_purchase_order_line_id is not null
on conflict (factory_inspection_id, vendor_purchase_order_line_id) do nothing;

grant select, insert, update, delete on table public.factory_inspection_product to service_role;
