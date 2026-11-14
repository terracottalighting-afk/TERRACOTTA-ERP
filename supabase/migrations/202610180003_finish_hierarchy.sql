-- Finish names remain the values selected by products. Classification is optional
-- so existing finish and product_finish rows retain their current meaning.
create table public.finish_category (
  id uuid primary key default gen_random_uuid(),
  category_code text not null unique,
  name text not null,
  is_active boolean not null default true,
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint finish_category_code_not_blank check (btrim(category_code) <> ''),
  constraint finish_category_name_not_blank check (btrim(name) <> '')
);

create table public.finish_subcategory (
  id uuid primary key default gen_random_uuid(),
  finish_category_id uuid not null references public.finish_category(id) on delete restrict,
  subcategory_code text not null,
  name text not null,
  is_active boolean not null default true,
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint finish_subcategory_code_not_blank check (btrim(subcategory_code) <> ''),
  constraint finish_subcategory_name_not_blank check (btrim(name) <> ''),
  constraint finish_subcategory_parent_code_unique unique (finish_category_id, subcategory_code),
  constraint finish_subcategory_parent_key unique (id, finish_category_id)
);

create table public.finish_surface_process (
  id uuid primary key default gen_random_uuid(),
  finish_subcategory_id uuid not null references public.finish_subcategory(id) on delete restrict,
  process_code text not null,
  name text not null,
  is_active boolean not null default true,
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint finish_surface_process_code_not_blank check (btrim(process_code) <> ''),
  constraint finish_surface_process_name_not_blank check (btrim(name) <> ''),
  constraint finish_surface_process_parent_code_unique unique (finish_subcategory_id, process_code)
);

alter table public.finish
  add column finish_surface_process_id uuid references public.finish_surface_process(id) on delete restrict;

create index finish_subcategory_category_idx on public.finish_subcategory(finish_category_id);
create index finish_surface_process_subcategory_idx on public.finish_surface_process(finish_subcategory_id);
create index finish_surface_process_idx on public.finish(finish_surface_process_id);

insert into public.finish_category (category_code, name, sort_order) values
  ('GOLD', 'Gold', 10),
  ('SILVER', 'Silver', 20),
  ('BRASS', 'Brass', 30),
  ('RUST', 'Rust', 40),
  ('BLACK', 'Black', 50),
  ('WHITE', 'White', 60),
  ('GRAY', 'Gray', 70),
  ('PEWTER', 'Pewter', 80),
  ('NICKLE', 'Nickle', 90),
  ('CHROME', 'Chrome', 100),
  ('FROSTED', 'Frosted', 110),
  ('MULTI FINISHES', 'Multi Finishes', 120);

grant select, insert, update on public.finish_category, public.finish_subcategory, public.finish_surface_process to service_role;
grant select (finish_surface_process_id), update (finish_surface_process_id) on public.finish to service_role;
