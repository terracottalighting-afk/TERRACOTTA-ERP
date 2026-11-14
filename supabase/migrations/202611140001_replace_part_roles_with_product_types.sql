-- Product Types under the Fixture Part subcategory are the canonical part
-- classification. product_part.part_role remains only as legacy audit data.

-- Carry any remaining legacy role values into the existing Fixture Part
-- hierarchy so every linked part can be classified without inventing a match.
with fixture_part as (
  select id
  from public.product_subcategory
  where lower(name) in ('fixture part', 'parts')
     or lower(subcategory_code) in ('fixture-part', 'parts')
  order by created_at
  limit 1
), legacy_roles as (
  select role_code as type_code, name
  from public.product_part_role_setting
  union
  select
    upper(regexp_replace(btrim(part_role), '[^a-zA-Z0-9]+', '_', 'g')) as type_code,
    btrim(part_role) as name
  from public.product_part
  where part_role is not null
    and btrim(part_role) <> ''
)
insert into public.product_type (product_subcategory_id, type_code, name)
select fixture_part.id, legacy_roles.type_code, legacy_roles.name
from fixture_part
cross join legacy_roles
where legacy_roles.type_code <> ''
on conflict (product_subcategory_id, type_code) do update
set name = excluded.name,
    is_active = true,
    updated_at = now();

with matching_types as (
  select distinct
    pp.component_product_id,
    pt.id as product_type_id,
    ps.id as product_subcategory_id,
    ps.product_category_id
  from public.product_part pp
  join public.product_type pt
    on regexp_replace(lower(coalesce(pp.part_role, '')), '[^a-z0-9]+', '', 'g') in (
      regexp_replace(lower(pt.name), '[^a-z0-9]+', '', 'g'),
      regexp_replace(lower(pt.type_code), '[^a-z0-9]+', '', 'g')
    )
  join public.product_subcategory ps
    on ps.id = pt.product_subcategory_id
  where pp.is_active
    and pp.part_role is not null
    and (
      lower(ps.name) in ('fixture part', 'parts')
      or lower(ps.subcategory_code) in ('fixture-part', 'parts')
    )
), resolved_types as (
  select
    component_product_id,
    min(product_type_id::text)::uuid as product_type_id,
    min(product_subcategory_id::text)::uuid as product_subcategory_id,
    min(product_category_id::text)::uuid as product_category_id
  from matching_types
  group by component_product_id
  having count(distinct product_type_id) = 1
)
update public.product product
set product_category_id = resolved.product_category_id,
    product_subcategory_id = resolved.product_subcategory_id,
    product_type_id = resolved.product_type_id,
    updated_at = now()
from resolved_types resolved
where product.id = resolved.component_product_id
  and product.product_type_id is null;

-- A component now has one classification of its own, so a parent/component
-- pair can have only one active relationship. Preserve the oldest active link.
with duplicate_links as (
  select
    id,
    row_number() over (
      partition by parent_product_id, component_product_id
      order by created_at, id
    ) as position
  from public.product_part
  where is_active
)
update public.product_part part
set is_active = false,
    updated_at = now()
from duplicate_links duplicate
where part.id = duplicate.id
  and duplicate.position > 1;

drop index if exists public.product_part_active_unique;
create unique index product_part_active_unique
  on public.product_part(parent_product_id, component_product_id)
  where is_active;

-- Retain the former catalog for historical traceability, but prevent it from
-- appearing as an active configuration source.
update public.product_part_role_setting
set is_active = false,
    updated_at = now()
where is_active;

comment on column public.product_part.part_role is
  'Legacy relationship classification. New workflows derive classification from product.product_type_id.';
