alter table public.product_hanging_config
  add column if not exists rods jsonb not null default '[]'::jsonb;

alter table public.product_hanging_config
  drop constraint if exists product_hanging_rods_array;

alter table public.product_hanging_config
  add constraint product_hanging_rods_array check (jsonb_typeof(rods) = 'array');

grant select, insert, update on public.product_hanging_config to service_role;
