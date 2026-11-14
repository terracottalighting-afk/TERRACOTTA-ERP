create unique index if not exists product_image_generated_display_name_unique
  on public.product_image (lower(display_name))
  where is_active
    and display_name ~ ' (Main|Detail|LFST|Drawing|Other) [0-9]{3}$';
