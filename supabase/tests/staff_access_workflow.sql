-- Run as a database administrator after the staff-access migration. All fixtures roll back.
begin;

do $$
declare
  administrator_auth uuid := gen_random_uuid();
  invitee_auth uuid := gen_random_uuid();
  administrator uuid;
  invitee uuid;
  administrator_role uuid;
  viewer_role uuid;
  stub text := gen_random_uuid()::text;
begin
  select id into strict administrator_role from public.role where role_code = 'system_admin';
  select id into strict viewer_role from public.role where role_code = 'reports_viewer';
  insert into auth.users (id, email)
  values (administrator_auth, 'admin-' || stub || '@example.invalid'),
    (invitee_auth, 'viewer-' || stub || '@example.invalid');
  insert into public.user_account (auth_user_id, email, display_name)
  values (administrator_auth, 'admin-' || stub || '@example.invalid', 'Fixture administrator') returning id into administrator;
  insert into public.user_role (user_id, role_id) values (administrator, administrator_role);

  invitee := public.manage_erp_staff_access('invite', administrator, p_auth_user => invitee_auth, p_name => 'Fixture staff');
  if exists (select 1 from public.user_role where user_id = invitee) then
    raise exception 'An invitation must not grant a default role';
  end if;
  if has_function_privilege('authenticated', 'public.manage_erp_staff_access(text,uuid,uuid,uuid,uuid,text,text)', 'execute')
     or has_table_privilege('authenticated', 'public.user_role', 'insert') then
    raise exception 'Staff mutations must not be callable through the public client';
  end if;
  if not has_table_privilege('service_role', 'public.user_account', 'select')
     or not has_table_privilege('service_role', 'public.role_permission', 'select')
     or not has_column_privilege('service_role', 'public.user_account', 'last_login_at', 'update')
     or has_column_privilege('service_role', 'public.user_account', 'is_active', 'update')
     or has_table_privilege('authenticated', 'public.user_account', 'select') then
    raise exception 'The ERP server needs staff reads and sign-in metadata writes only';
  end if;
  begin
    perform public.manage_erp_staff_access('assign', invitee, invitee, administrator_role);
    raise exception 'An unprivileged user assigned a role';
  exception when raise_exception then
    if sqlerrm <> 'Active System Admin access is required.' then raise; end if;
  end;
  perform public.manage_erp_staff_access('assign', administrator, invitee, viewer_role);
  if not exists (select 1 from public.user_role where user_id = invitee and role_id = viewer_role and is_active) then
    raise exception 'The viewer role did not persist';
  end if;
  begin
    perform public.manage_erp_staff_access('deactivate', administrator, administrator, p_reason => 'Invalid self-deactivation');
    raise exception 'The administrator deactivated their own account';
  exception when raise_exception then
    if sqlerrm <> 'Use a different System Admin to deactivate your account.' then raise; end if;
  end;
  perform public.manage_erp_staff_access('deactivate', administrator, invitee, p_reason => 'Fixture deactivation');
  if exists (select 1 from public.user_account where id = invitee and is_active) then
    raise exception 'The staff account is still active';
  end if;
  if (select count(*) from public.audit_log where entity_id = invitee and changed_by_user_id = administrator
      and action in ('staff_invited', 'staff_role_assigned', 'staff_deactivated')) <> 3 then
    raise exception 'An audited staff change is missing';
  end if;
end;
$$;

select 'Staff access lifecycle, authorization, and audit checks passed' as result;
rollback;
