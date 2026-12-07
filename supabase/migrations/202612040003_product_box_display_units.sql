alter table public.product_packing_box
  add column if not exists display_dimension_unit text not null default 'in'
    check (display_dimension_unit in ('in', 'cm', 'mm')),
  add column if not exists display_weight_unit text not null default 'lb'
    check (display_weight_unit in ('lb', 'kg'));
