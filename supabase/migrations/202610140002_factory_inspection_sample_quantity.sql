alter table public.factory_inspection_product
  add column if not exists sampled_quantity integer;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'factory_inspection_product_sampled_quantity_positive'
      and conrelid = 'public.factory_inspection_product'::regclass
  ) then
    alter table public.factory_inspection_product
      add constraint factory_inspection_product_sampled_quantity_positive
      check (sampled_quantity is null or sampled_quantity > 0);
  end if;
end $$;
