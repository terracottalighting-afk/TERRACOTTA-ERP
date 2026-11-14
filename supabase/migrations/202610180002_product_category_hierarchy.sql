-- Keep existing product_category assignments intact; lower levels are optional.
create table public.product_subcategory (
  id uuid primary key default gen_random_uuid(),
  product_category_id uuid not null references public.product_category(id) on delete restrict,
  subcategory_code text not null,
  name text not null,
  is_active boolean not null default true,
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint product_subcategory_code_not_blank check (btrim(subcategory_code) <> ''),
  constraint product_subcategory_name_not_blank check (btrim(name) <> ''),
  constraint product_subcategory_parent_code_unique unique (product_category_id, subcategory_code),
  constraint product_subcategory_parent_key unique (id, product_category_id)
);

create table public.product_type (
  id uuid primary key default gen_random_uuid(),
  product_subcategory_id uuid not null references public.product_subcategory(id) on delete restrict,
  type_code text not null,
  name text not null,
  is_active boolean not null default true,
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint product_type_code_not_blank check (btrim(type_code) <> ''),
  constraint product_type_name_not_blank check (btrim(name) <> ''),
  constraint product_type_parent_code_unique unique (product_subcategory_id, type_code),
  constraint product_type_parent_key unique (id, product_subcategory_id)
);

alter table public.product
  add column product_subcategory_id uuid,
  add column product_type_id uuid,
  add constraint product_subcategory_requires_category check (product_subcategory_id is null or product_category_id is not null),
  add constraint product_type_requires_subcategory check (product_type_id is null or product_subcategory_id is not null),
  add constraint product_subcategory_matches_category foreign key (product_subcategory_id, product_category_id)
    references public.product_subcategory(id, product_category_id) on update restrict on delete restrict,
  add constraint product_type_matches_subcategory foreign key (product_type_id, product_subcategory_id)
    references public.product_type(id, product_subcategory_id) on update restrict on delete restrict;

create index product_subcategory_category_idx on public.product_subcategory(product_category_id);
create index product_type_subcategory_idx on public.product_type(product_subcategory_id);
create index product_subcategory_idx on public.product(product_subcategory_id);
create index product_type_idx on public.product(product_type_id);

grant select, insert, update on public.product_subcategory, public.product_type to service_role;
grant select (product_subcategory_id, product_type_id), update (product_subcategory_id, product_type_id)
  on public.product to service_role;
