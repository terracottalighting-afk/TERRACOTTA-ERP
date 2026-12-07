begin;

-- The ERP server reads these records after Supabase Auth verifies the staff member.
-- Staff administration writes remain in the audited security-definer function.
grant select on public.user_account, public.role, public.user_role, public.permission,
  public.role_permission, public.user_permission_override to service_role;

grant update (last_login_at, mfa_enabled, mfa_last_verified_at) on public.user_account to service_role;
grant insert on public.audit_log to service_role;

notify pgrst, 'reload schema';
commit;
