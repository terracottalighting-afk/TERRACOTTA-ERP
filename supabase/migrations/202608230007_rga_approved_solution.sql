-- Let an authorized reviewer choose the final RGA solution independently of the customer's request.
alter table public.rga
  drop constraint if exists rga_approved_resolution_matches_requested;

drop function if exists public.review_rga_request(uuid, text, text, uuid);

create function public.review_rga_request(
  p_rga_id uuid,
  p_decision text,
  p_approved_resolution_type public.rga_resolution_type,
  p_review_notes text default null,
  p_reviewed_by_user_id uuid default null
)
returns table (rga_id uuid, rga_number text, rga_status public.rga_status)
language plpgsql
security definer
set search_path = public
as $$
declare
  rga_row public.rga%rowtype;
  effective_user_id uuid;
  next_status public.rga_status;
  normalized_notes text;
begin
  if p_decision not in ('approve', 'reject') then
    raise exception 'Review decision must be approve or reject.';
  end if;

  normalized_notes := nullif(btrim(coalesce(p_review_notes, '')), '');
  if p_decision = 'reject' and normalized_notes is null then
    raise exception 'A review note is required when rejecting an RGA.';
  end if;
  if p_decision = 'approve' and p_approved_resolution_type is null then
    raise exception 'Select the approved solution before approving an RGA.';
  end if;

  select * into rga_row
  from public.rga
  where id = p_rga_id
  for update;

  if not found then
    raise exception 'RGA % was not found.', p_rga_id;
  end if;
  if rga_row.status <> 'pending_review' then
    raise exception 'RGA % is not pending review.', rga_row.rga_number;
  end if;

  effective_user_id := coalesce(
    p_reviewed_by_user_id,
    rga_row.updated_by_user_id,
    rga_row.created_by_user_id
  );
  if effective_user_id is null then
    select id into effective_user_id
    from public.user_account
    where is_active = true
      and user_type = 'internal'
    order by created_at, id
    limit 1;
  end if;
  if effective_user_id is null then
    raise exception 'An active internal ERP user is required to review an RGA.';
  end if;

  if p_decision = 'approve' then
    update public.rga
    set status = 'authorized',
        authorized_date = current_date,
        authorized_by_user_id = effective_user_id,
        approved_resolution_type = p_approved_resolution_type,
        resolution_notes = coalesce(normalized_notes, resolution_notes),
        updated_by_user_id = effective_user_id,
        updated_at = now()
    where id = rga_row.id;

  update public.rga_line as rga_line_record
    set quantity_authorized = quantity_requested,
        credit_required = p_approved_resolution_type = 'credit',
        replacement_required = p_approved_resolution_type = 'replacement',
        status = 'authorized',
        updated_by_user_id = effective_user_id,
        updated_at = now()
  where rga_line_record.rga_id = rga_row.id
    and rga_line_record.status = 'open';

    next_status := 'authorized';
  else
    update public.rga
    set status = 'rejected',
        rejected_at = now(),
        rejected_by_user_id = effective_user_id,
        resolution_notes = normalized_notes,
        updated_by_user_id = effective_user_id,
        updated_at = now()
    where id = rga_row.id;

    update public.rga_line as rga_line_record
    set status = 'cancelled',
        updated_by_user_id = effective_user_id,
        updated_at = now()
    where rga_line_record.rga_id = rga_row.id
      and rga_line_record.status = 'open';

    next_status := 'rejected';
  end if;

  insert into public.rga_status_history (
    rga_id,
    old_status,
    new_status,
    changed_by_user_id,
    changed_at,
    reason,
    notes
  ) values (
    rga_row.id,
    rga_row.status,
    next_status,
    effective_user_id,
    now(),
    p_decision,
    normalized_notes
  );

  return query select rga_row.id, rga_row.rga_number, next_status;
end;
$$;

revoke all on function public.review_rga_request(uuid, text, public.rga_resolution_type, text, uuid) from public;
grant execute on function public.review_rga_request(uuid, text, public.rga_resolution_type, text, uuid) to service_role;
