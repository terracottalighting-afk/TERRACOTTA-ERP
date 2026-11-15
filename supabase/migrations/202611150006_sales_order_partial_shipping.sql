alter table public.sales_order
  add column if not exists allow_partial_shipping boolean not null default true;

comment on column public.sales_order.allow_partial_shipping is
  'When true, available order items may ship before every remaining item is in stock. When false, every remaining active item must ship together.';

notify pgrst, 'reload schema';
