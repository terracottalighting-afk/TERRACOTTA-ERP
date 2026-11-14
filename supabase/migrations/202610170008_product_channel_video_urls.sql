do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'product_channel_data' and column_name = 'video_url'
  ) and not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'product_channel_data' and column_name = 'marketing_video_url'
  ) then
    alter table public.product_channel_data rename column video_url to marketing_video_url;
  end if;
end;
$$;

alter table public.product_channel_data
  add column if not exists customer_service_video_url text;

grant select, insert, update on public.product_channel_data to service_role;
