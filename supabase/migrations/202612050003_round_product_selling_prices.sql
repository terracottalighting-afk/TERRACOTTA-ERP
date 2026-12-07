create or replace function public.save_product_pricing_and_finishes(
  p_product_id uuid,
  p_dn_base_price numeric,
  p_imap_multiplier numeric,
  p_msrp_multiplier numeric,
  p_non_stocking_multiplier numeric,
  p_finish_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  finish_id_to_save uuid;
  inactive_finish_id uuid;
begin
  if p_dn_base_price is null or p_dn_base_price < 0
    or p_imap_multiplier is null or p_imap_multiplier <= 0
    or p_msrp_multiplier is null or p_msrp_multiplier <= 0
    or p_non_stocking_multiplier is null or p_non_stocking_multiplier <= 0 then
    raise exception 'Enter a valid DN base price and positive multipliers.';
  end if;

  if exists (
    select 1 from unnest(coalesce(p_finish_ids, '{}'::uuid[])) selected(finish_id)
    left join public.finish f on f.id = selected.finish_id and f.is_active
    where f.id is null
  ) then
    raise exception 'Select valid active finishes.';
  end if;

  update public.product
  set default_price = p_dn_base_price,
      imap_multiplier = p_imap_multiplier,
      imap_price = round(p_dn_base_price * p_imap_multiplier),
      msrp_multiplier = p_msrp_multiplier,
      msrp_price = round(p_dn_base_price * p_msrp_multiplier),
      non_stocking_multiplier = p_non_stocking_multiplier,
      non_stocking_price = round(p_dn_base_price * p_non_stocking_multiplier)
  where id = p_product_id;

  if not found then
    raise exception 'Product was not found.';
  end if;

  update public.product_finish
  set is_active = false
  where product_id = p_product_id
    and is_active
    and not (finish_id = any(coalesce(p_finish_ids, '{}'::uuid[])));

  for finish_id_to_save in
    select distinct selected.finish_id
    from unnest(coalesce(p_finish_ids, '{}'::uuid[])) selected(finish_id)
  loop
    if exists (
      select 1 from public.product_finish
      where product_id = p_product_id
        and finish_id = finish_id_to_save
        and is_active
    ) then
      continue;
    end if;

    select id into inactive_finish_id
    from public.product_finish
    where product_id = p_product_id
      and finish_id = finish_id_to_save
      and not is_active
    order by created_at desc
    limit 1;

    if inactive_finish_id is null then
      insert into public.product_finish (product_id, finish_id)
      values (p_product_id, finish_id_to_save);
    else
      update public.product_finish set is_active = true
      where id = inactive_finish_id;
    end if;
    inactive_finish_id := null;
  end loop;
end;
$$;

-- Recalculate existing values that match the previous formula. Preserve unset and separately maintained prices.
update public.product
set imap_price = round(default_price * imap_multiplier)
where imap_price = round(default_price * imap_multiplier, 2)
  and imap_price <> round(default_price * imap_multiplier)
  and round(default_price * imap_multiplier) < 10000000000;

update public.product
set msrp_price = round(default_price * msrp_multiplier)
where msrp_price = round(default_price * msrp_multiplier, 2)
  and msrp_price <> round(default_price * msrp_multiplier)
  and round(default_price * msrp_multiplier) < 10000000000;

update public.product
set non_stocking_price = round(default_price * non_stocking_multiplier)
where non_stocking_price = round(default_price * non_stocking_multiplier, 2)
  and non_stocking_price <> round(default_price * non_stocking_multiplier)
  and round(default_price * non_stocking_multiplier) < 10000000000;
