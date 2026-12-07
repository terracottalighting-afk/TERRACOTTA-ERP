begin;

insert into public.role (role_code, name, user_type, description)
values ('reports_viewer', 'Reports Viewer', 'internal', 'Read-only access to the staff reporting pilot.')
on conflict (role_code) do nothing;

insert into public.permission (permission_code, permission_area, name, description, permission_action)
values ('reports.staff_preview.view', 'reports', 'View Staff Reports Preview', 'Open the read-only staff dashboard preview.', 'view')
on conflict (permission_code) do nothing;

insert into public.role_permission (role_id, permission_id, permission_level)
select r.id, p.id, 'view'
from public.role r cross join public.permission p
where r.role_code in ('reports_viewer', 'system_admin') and p.permission_code = 'reports.staff_preview.view'
on conflict (role_id, permission_id) do nothing;

revoke all on public.user_account, public.user_role, public.role, public.permission,
  public.role_permission, public.user_permission_override, public.audit_log from public, anon, authenticated;

create or replace function public.manage_erp_staff_access(
  p_operation text, p_actor uuid default null, p_target uuid default null,
  p_role uuid default null, p_auth_user uuid default null,
  p_name text default null, p_reason text default null
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  admin_role uuid;
  target_account public.user_account%rowtype;
  auth_email text;
  selected_role text;
  result_id uuid;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('erp-staff-access', 0));
  select id into strict admin_role from public.role where role_code = 'system_admin' and is_active and user_type = 'internal';

  if p_operation = 'bootstrap' then
    if exists (
      select 1 from public.user_role ur join public.user_account ua on ua.id = ur.user_id
      where ur.role_id = admin_role and ur.is_active and ua.is_active and ua.auth_user_id is not null and ua.user_type = 'internal'
    ) then
      raise exception 'A linked System Admin already exists.';
    end if;
  elsif not exists (
    select 1 from public.user_role ur join public.user_account ua on ua.id = ur.user_id
    where ur.user_id = p_actor and ur.role_id = admin_role and ur.is_active
      and ua.auth_user_id is not null and ua.is_active and ua.user_type = 'internal'
  ) then
    raise exception 'Active System Admin access is required.';
  end if;

  if p_operation = 'check_invite' then
    if exists (select 1 from public.user_account where pg_catalog.lower(email) = pg_catalog.lower(pg_catalog.btrim(p_name))) then
      raise exception 'An ERP account already uses this email.';
    end if;
    return p_actor;
  end if;

  if p_operation in ('invite', 'bootstrap') then
    select pg_catalog.lower(email) into auth_email from auth.users
    where id = p_auth_user and (p_operation = 'invite' or email_confirmed_at is not null);
    if auth_email is null or nullif(pg_catalog.btrim(p_name), '') is null then
      raise exception 'A valid authentication account and staff name are required.';
    end if;

    select * into target_account from public.user_account where pg_catalog.lower(email) = auth_email;
    if found then
      if p_operation <> 'bootstrap' or target_account.user_type <> 'internal' or not target_account.is_active
        or (target_account.auth_user_id is not null and target_account.auth_user_id <> p_auth_user) then
        raise exception 'An ERP account already uses this email.';
      end if;
      update public.user_account set auth_user_id = p_auth_user, mfa_required = true where id = target_account.id
      returning id into result_id;
    else
      insert into public.user_account (email, display_name, auth_user_id, user_type, mfa_required)
      values (auth_email, pg_catalog.btrim(p_name), p_auth_user, 'internal', true) returning id into result_id;
    end if;

    if p_operation = 'bootstrap' then
      insert into public.user_role (user_id, role_id, assigned_by_user_id) values (result_id, admin_role, result_id)
      on conflict (user_id, role_id) where is_active do nothing;
    end if;
    insert into public.audit_log (entity_type, entity_id, action, changed_by_user_id, new_values_json)
    values ('user_account', result_id, case when p_operation = 'bootstrap' then 'staff_admin_bootstrapped' else 'staff_invited' end,
      coalesce(p_actor, result_id), pg_catalog.jsonb_build_object('email', auth_email));
    return result_id;
  end if;

  select * into target_account from public.user_account where id = p_target and user_type = 'internal' for update;
  if not found or not target_account.is_active or target_account.auth_user_id is null then
    raise exception 'Select an active staff account linked to sign-in.';
  end if;

  if p_operation in ('assign', 'remove') then
    select role_code into selected_role from public.role where id = p_role and is_active and user_type = 'internal';
    if selected_role is null then raise exception 'Select an active internal role.'; end if;
    if p_operation = 'assign' then
      insert into public.user_role (user_id, role_id, assigned_by_user_id) values (p_target, p_role, p_actor)
      on conflict (user_id, role_id) where is_active do nothing returning id into result_id;
    else
      if p_target = p_actor and p_role = admin_role then raise exception 'Use a different System Admin to remove your own administrator role.'; end if;
      update public.user_role set is_active = false where user_id = p_target and role_id = p_role and is_active
      returning id into result_id;
    end if;
    if result_id is not null then
      insert into public.audit_log (entity_type, entity_id, action, changed_by_user_id, new_values_json)
      values ('user_account', p_target, case when p_operation = 'assign' then 'staff_role_assigned' else 'staff_role_removed' end,
        p_actor, pg_catalog.jsonb_build_object('role', selected_role));
    end if;
    return p_target;
  end if;

  if p_operation = 'deactivate' then
    if p_target = p_actor then raise exception 'Use a different System Admin to deactivate your account.'; end if;
    if nullif(pg_catalog.btrim(p_reason), '') is null then raise exception 'Enter a reason for deactivation.'; end if;
    update public.user_account set is_active = false, disabled_at = pg_catalog.now(),
      disabled_by_user_id = p_actor, disabled_reason = pg_catalog.btrim(p_reason) where id = p_target;
    insert into public.audit_log (entity_type, entity_id, action, changed_by_user_id, old_values_json, new_values_json)
    values ('user_account', p_target, 'staff_deactivated', p_actor, '{"is_active":true}',
      pg_catalog.jsonb_build_object('is_active', false, 'reason', pg_catalog.btrim(p_reason)));
    return p_target;
  end if;
  raise exception 'Unknown staff access operation.';
end;
$$;

revoke execute on function public.manage_erp_staff_access(text, uuid, uuid, uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.manage_erp_staff_access(text, uuid, uuid, uuid, uuid, text, text) to service_role;
notify pgrst, 'reload schema';
commit;
