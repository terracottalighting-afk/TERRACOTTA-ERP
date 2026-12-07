-- QA exports reuse the ERP email audit table. Limit access to this workflow.
create index if not exists vendor_qa_email_history_scope
on public.email_send_history (
  entity_id,
  (generated_document_refs_json->>'vendor_id'),
  (generated_document_refs_json->>'version'),
  created_at desc
)
where entity_type = 'vendor_qa_report';

create function public.begin_vendor_qa_email(
  p_id uuid, p_order_id uuid, p_vendor_id uuid, p_version text, p_actor uuid,
  p_from text, p_to text[], p_subject text, p_body text, p_filename text,
  p_attachment_hash text, p_manual_recipient boolean
)
returns void language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if not exists (select 1 from public.user_account where id = p_actor and is_active and user_type = 'internal') then
    raise exception 'An active ERP staff account is required.';
  end if;
  if p_version is null or p_version !~ '^[a-f0-9]{64}$'
    or p_attachment_hash is null or p_attachment_hash !~ '^[a-f0-9]{64}$'
    or coalesce(cardinality(p_to), 0) = 0 or nullif(btrim(p_filename), '') is null then
    raise exception 'Recipients and a versioned PDF are required.';
  end if;
  insert into public.email_send_history (
    id, entity_type, entity_id, sent_by_user_id, from_identity_snapshot,
    to_addresses, subject_snapshot, body_snapshot, manual_recipient_override,
    generated_document_refs_json, send_status
  ) values (
    p_id, 'vendor_qa_report', p_order_id, p_actor, p_from, p_to, p_subject, p_body, p_manual_recipient,
    jsonb_build_object('vendor_id', p_vendor_id, 'version', p_version, 'filename', p_filename, 'sha256', p_attachment_hash), 'sending'
  );
end;
$$;

create function public.finish_vendor_qa_email(
  p_id uuid, p_actor uuid, p_result text, p_error text, p_provider_id text, p_sent_at timestamptz
)
returns void language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if p_result is null or p_result not in ('accepted', 'rejected', 'unknown') then
    raise exception 'The delivery result is invalid.';
  end if;
  update public.email_send_history set
    send_status = p_result,
    error_message = p_error,
    sent_at = case when p_result = 'accepted' then coalesce(p_sent_at, clock_timestamp()) end,
    generated_document_refs_json = generated_document_refs_json || jsonb_build_object('provider_message_id', p_provider_id)
  where id = p_id and entity_type = 'vendor_qa_report' and sent_by_user_id = p_actor and send_status = 'sending';
  if not found then raise exception 'The QA email attempt could not be updated.'; end if;
end;
$$;

create function public.vendor_qa_email_history(p_order_id uuid, p_vendor_id uuid, p_version text)
returns table (
  id uuid, sender text, from_address text, recipients text[], subject text, version text,
  filename text, attempted_at timestamptz, sent_at timestamptz, delivery_result text, detail text
)
language sql stable security definer set search_path = pg_catalog, public as $$
  select history.id, staff.display_name, history.from_identity_snapshot, history.to_addresses,
    history.subject_snapshot, history.generated_document_refs_json->>'version',
    history.generated_document_refs_json->>'filename', history.created_at,
    history.sent_at, history.send_status, history.error_message
  from public.email_send_history history
  left join public.user_account staff on staff.id = history.sent_by_user_id
  where history.entity_type = 'vendor_qa_report' and history.entity_id = p_order_id
    and history.generated_document_refs_json->>'vendor_id' = p_vendor_id::text
    and history.generated_document_refs_json->>'version' = p_version
  order by history.created_at desc, history.id desc
  limit 25;
$$;

revoke all on function public.begin_vendor_qa_email(uuid, uuid, uuid, text, uuid, text, text[], text, text, text, text, boolean) from public, anon, authenticated;
revoke all on function public.finish_vendor_qa_email(uuid, uuid, text, text, text, timestamptz) from public, anon, authenticated;
revoke all on function public.vendor_qa_email_history(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.begin_vendor_qa_email(uuid, uuid, uuid, text, uuid, text, text[], text, text, text, text, boolean) to service_role;
grant execute on function public.finish_vendor_qa_email(uuid, uuid, text, text, text, timestamptz) to service_role;
grant execute on function public.vendor_qa_email_history(uuid, uuid, text) to service_role;
