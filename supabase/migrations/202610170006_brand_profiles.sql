alter table public.brand
  add column if not exists description text,
  add column if not exists website_url text,
  add column if not exists youtube_url text,
  add column if not exists facebook_url text,
  add column if not exists instagram_url text,
  add column if not exists main_logo_path text,
  add column if not exists market_logo_path text;

insert into public.brand (brand_code, name, legal_company_name)
values
  ('TD', 'Terracotta Designs', 'Terracotta Designs'),
  ('KC', 'Kanova & Company', 'Kanova & Company')
on conflict (brand_code) do nothing;

update public.brand
set name = 'Kanova & Company',
    legal_company_name = case when legal_company_name = 'Kanova & Co.' then 'Kanova & Company' else legal_company_name end
where brand_code = 'KC' and name = 'Kanova & Co.';

grant select, insert, update on table public.brand to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('brand-assets', 'brand-assets', true, 10485760, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 10485760, allowed_mime_types = excluded.allowed_mime_types;
