alter table public.factory_inspection_product
  add column if not exists inspection_date date;

update public.factory_inspection_product product
set inspection_date = inspection.inspection_date
from public.factory_inspection inspection
where inspection.id = product.factory_inspection_id
  and product.inspection_date is null;
