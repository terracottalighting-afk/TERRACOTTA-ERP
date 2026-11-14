alter table public.product
  add column if not exists body_width numeric(12, 3),
  add column if not exists body_depth numeric(12, 3),
  add column if not exists body_height numeric(12, 3),
  add column if not exists body_dimension_unit text not null default 'in';

update public.product
set body_dimension_unit = 'in'
where body_dimension_unit is null;

alter table public.product
  alter column body_dimension_unit set default 'in',
  alter column body_dimension_unit set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.product'::regclass
      and conname = 'product_body_dimensions_complete'
  ) then
    alter table public.product add constraint product_body_dimensions_complete
      check (num_nonnulls(body_width, body_depth, body_height) in (0, 3));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.product'::regclass
      and conname = 'product_body_dimensions_positive'
  ) then
    alter table public.product add constraint product_body_dimensions_positive
      check (
        (body_width is null or body_width > 0)
        and (body_depth is null or body_depth > 0)
        and (body_height is null or body_height > 0)
      );
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.product'::regclass
      and conname = 'product_body_dimension_unit_valid'
  ) then
    alter table public.product add constraint product_body_dimension_unit_valid
      check (body_dimension_unit in ('in', 'cm', 'mm', 'm', 'ft'));
  end if;
end $$;

grant select (body_width, body_depth, body_height, body_dimension_unit),
  update (body_width, body_depth, body_height, body_dimension_unit)
  on table public.product to service_role;
