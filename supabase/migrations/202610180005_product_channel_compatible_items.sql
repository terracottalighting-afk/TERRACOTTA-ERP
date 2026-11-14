alter table public.product_channel_data
  add column if not exists compatible_items text;

notify pgrst, 'reload schema';
