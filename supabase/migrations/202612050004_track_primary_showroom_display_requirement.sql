alter table public.primary_showroom_enrollment
  add column if not exists required_display_count_configured boolean;

-- An existing zero could be a default or a choice. Preserve its unknown provenance.
alter table public.primary_showroom_enrollment
  alter column required_display_count_configured set default false;
