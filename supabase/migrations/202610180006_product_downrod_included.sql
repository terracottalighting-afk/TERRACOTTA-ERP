alter table public.product_hanging_config
  add column if not exists downrod_included boolean;

update public.product_hanging_config
set downrod_included = true
where mounting_type = 'Rod Hung' and downrod_included is null;

notify pgrst, 'reload schema';
