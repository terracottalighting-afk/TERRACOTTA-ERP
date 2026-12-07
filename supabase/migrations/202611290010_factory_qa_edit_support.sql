alter table public.factory_inspection_product add column if not exists inspection_date date;

-- Keep the general audit table restricted. Only trusted ERP mutations can record these events.
create function public.log_factory_qa_edit(p_entity_id uuid, p_action text, p_actor uuid, p_values jsonb)
returns void language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  entity text;
begin
  entity := case p_action
    when 'factory_qa_product_added' then 'factory_inspection_product'
    when 'factory_qa_sample_saved' then 'factory_inspection_product'
    when 'factory_qa_correction_saved' then 'factory_inspection_line'
    when 'factory_qa_result_saved' then 'factory_inspection_line'
    when 'factory_qa_photo_added' then 'factory_inspection_line'
  end;
  if entity is null or p_entity_id is null then
    raise exception 'Invalid Factory QA audit event.';
  end if;
  if p_actor is not null and not exists (
    select 1 from public.user_account where id = p_actor and is_active and user_type = 'internal'
  ) then
    raise exception 'Invalid Factory QA staff member.';
  end if;
  insert into public.audit_log (entity_type, entity_id, action, changed_by_user_id, new_values_json)
  values (entity, p_entity_id, p_action, p_actor, p_values);
end;
$$;

revoke all on function public.log_factory_qa_edit(uuid, text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.log_factory_qa_edit(uuid, text, uuid, jsonb) to service_role;
