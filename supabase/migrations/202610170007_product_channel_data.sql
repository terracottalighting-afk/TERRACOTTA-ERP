create table if not exists public.product_channel_data (
  product_id uuid primary key references public.product(id) on delete cascade,
  base_item_number text,
  short_description text,
  warranty text,
  prop_65 boolean,
  shipping_method text,
  video_url text,
  spec_sheet_url text,
  keywords text,
  country_of_origin text,
  outdoor boolean,
  sloped_ceiling_compatible boolean,
  glass_description text,
  shade_description text,
  backplate_dimension text,
  max_height_in numeric(10, 2),
  min_height_in numeric(10, 2),
  updated_at timestamptz not null default now(),
  constraint product_channel_data_heights_valid check (
    (min_height_in is null or min_height_in >= 0)
    and (max_height_in is null or max_height_in >= 0)
    and (min_height_in is null or max_height_in is null or min_height_in <= max_height_in)
  )
);

grant select, insert, update on public.product_channel_data to service_role;
