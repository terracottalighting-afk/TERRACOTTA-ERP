alter table public.finish
  add column if not exists finish_category_id uuid references public.finish_category(id) on delete restrict
    check (finish_category_id is null or finish_surface_process_id is null);

create index if not exists finish_category_id_idx on public.finish(finish_category_id)
  where finish_category_id is not null;

grant select (finish_category_id) on public.finish to service_role;

create or replace function public.create_category_finish_with_pricing(
  p_product_id uuid,
  p_dn_base_price numeric,
  p_imap_multiplier numeric,
  p_msrp_multiplier numeric,
  p_non_stocking_multiplier numeric,
  p_finish_name text,
  p_finish_description text,
  p_finish_category_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_finish_id uuid;
begin
  if nullif(btrim(p_finish_name), '') is null or char_length(btrim(p_finish_name)) > 120 then
    raise exception 'Enter a finish name of 120 characters or fewer.';
  end if;
  if p_finish_description is not null and char_length(p_finish_description) > 500 then
    raise exception 'Finish description must be 500 characters or fewer.';
  end if;
  if not exists (
    select 1 from public.finish_category
    where id = p_finish_category_id and is_active
  ) then
    raise exception 'Choose an active Finish Category.';
  end if;

  insert into public.finish (finish_name, description, finish_category_id)
  values (btrim(p_finish_name), nullif(btrim(p_finish_description), ''), p_finish_category_id)
  returning id into new_finish_id;

  perform public.save_product_pricing_and_finishes(
    p_product_id, p_dn_base_price, p_imap_multiplier, p_msrp_multiplier,
    p_non_stocking_multiplier, array[new_finish_id]
  );

  return new_finish_id;
end;
$$;

revoke all on function public.create_category_finish_with_pricing(
  uuid, numeric, numeric, numeric, numeric, text, text, uuid
) from public;
grant execute on function public.create_category_finish_with_pricing(
  uuid, numeric, numeric, numeric, numeric, text, text, uuid
) to service_role;
