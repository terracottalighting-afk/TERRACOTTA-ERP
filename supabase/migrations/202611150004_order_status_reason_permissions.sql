begin;

grant select, insert, update, delete
  on table public.order_status_reason_setting
  to service_role;

commit;
