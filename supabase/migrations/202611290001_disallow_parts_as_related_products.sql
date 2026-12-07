-- Reject new part recommendations without modifying existing links.
create or replace function public.reject_part_recommendation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1
    from public.product as product
    join public.product_subcategory as subcategory on subcategory.id = product.product_subcategory_id
    where product.id = new.related_product_id
      and (
        lower(btrim(subcategory.name)) in ('fixture part', 'part', 'parts')
        or lower(btrim(subcategory.subcategory_code)) in ('fixture-part', 'part', 'parts')
      )
  ) then
    raise exception using
      errcode = '23514',
      message = 'Related Products only accepts complete products. Link parts on the Parts tab.';
  end if;
  return new;
end;
$$;

create or replace trigger product_related_product_reject_parts
before insert or update of related_product_id on public.product_related_product
for each row execute function public.reject_part_recommendation();
