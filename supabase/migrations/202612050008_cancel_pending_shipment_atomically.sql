begin;

create function public.cancel_pending_freight_shipment(p_shipment_id uuid, p_sales_order_id uuid)
returns table (storage_bucket text, storage_path text)
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  shipment public.freight_shipment%rowtype;
  packing public.packing_list%rowtype;
begin
  -- Use the same lock order as shipment posting.
  select * into shipment from public.freight_shipment where id = p_shipment_id for update;
  if not found or shipment.status not in ('pending', 'in_progress') then
    raise exception 'Only an unposted pending shipment can be cancelled.';
  end if;

  select * into packing from public.packing_list
  where freight_shipment_id = p_shipment_id and sales_order_id = p_sales_order_id
  order by id limit 1 for update;
  if not found or packing.status not in ('draft', 'released') or exists (
    select from public.packing_list where freight_shipment_id = p_shipment_id and id <> packing.id
  ) then
    raise exception 'The shipment no longer has a single pending packing list for this order.';
  end if;

  -- Cascading deletes remove the draft lines, planned picks and their bin allocations.
  delete from public.packing_list where id = packing.id;
  delete from public.freight_shipment where id = shipment.id;

  return query update public.attachment a set is_active = false
    where a.entity_type = 'freight_shipment' and a.entity_id = p_shipment_id and a.is_active
    returning a.storage_bucket, a.storage_path;
end;
$$;

revoke execute on function public.cancel_pending_freight_shipment(uuid, uuid) from public, anon, authenticated;
grant execute on function public.cancel_pending_freight_shipment(uuid, uuid) to service_role;

notify pgrst, 'reload schema';
commit;
