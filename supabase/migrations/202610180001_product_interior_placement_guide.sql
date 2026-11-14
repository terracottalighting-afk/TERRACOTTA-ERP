alter table public.product_channel_data
  add column if not exists interior_placement_description text,
  add column if not exists interior_styles_pairing text,
  add column if not exists best_rooms_to_place text,
  add column if not exists ideal_ceiling_heights text;

notify pgrst, 'reload schema';
