-- Directional merchandising links used to recommend products in ecommerce displays.
create table public.product_related_product (
  product_id uuid not null references public.product(id) on delete cascade,
  related_product_id uuid not null references public.product(id) on delete cascade,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (product_id, related_product_id),
  constraint product_related_product_no_self_reference
    check (product_id <> related_product_id),
  constraint product_related_product_sort_order_nonnegative
    check (sort_order >= 0)
);

create index product_related_product_reverse_idx
  on public.product_related_product(related_product_id);

grant select, insert, update, delete
  on table public.product_related_product
  to service_role;

comment on table public.product_related_product is
  'Directional product recommendations for ecommerce and other merchandising displays.';
