create table if not exists public.brand_product_pricing_setting (
  brand_id uuid primary key references public.brand(id) on delete cascade,
  imap_multiplier numeric(12, 4) not null default 1,
  msrp_multiplier numeric(12, 4) not null default 1,
  non_stocking_multiplier numeric(12, 4) not null default 1,
  updated_at timestamptz not null default now(),
  constraint brand_product_pricing_positive check (
    imap_multiplier > 0 and msrp_multiplier > 0 and non_stocking_multiplier > 0
  )
);

alter table public.product
  add column if not exists imap_multiplier numeric(12, 4),
  add column if not exists imap_price numeric(12, 2),
  add column if not exists msrp_multiplier numeric(12, 4),
  add column if not exists msrp_price numeric(12, 2),
  add column if not exists non_stocking_multiplier numeric(12, 4),
  add column if not exists non_stocking_price numeric(12, 2);

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.product'::regclass
      and conname = 'product_pricing_positive'
  ) then
    alter table public.product add constraint product_pricing_positive check (
      (imap_multiplier is null or imap_multiplier > 0)
      and (msrp_multiplier is null or msrp_multiplier > 0)
      and (non_stocking_multiplier is null or non_stocking_multiplier > 0)
      and (imap_price is null or imap_price >= 0)
      and (msrp_price is null or msrp_price >= 0)
      and (non_stocking_price is null or non_stocking_price >= 0)
    );
  end if;
end $$;

grant select, insert, update on public.brand_product_pricing_setting to service_role;
grant select (imap_multiplier, imap_price, msrp_multiplier, msrp_price,
  non_stocking_multiplier, non_stocking_price),
  update (imap_multiplier, imap_price, msrp_multiplier, msrp_price,
  non_stocking_multiplier, non_stocking_price)
  on public.product to service_role;
