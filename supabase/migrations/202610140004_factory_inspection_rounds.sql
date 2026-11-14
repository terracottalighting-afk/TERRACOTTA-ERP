alter table public.factory_inspection_line
  add column if not exists round_number integer not null default 1;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'factory_inspection_line_round_positive') then
    alter table public.factory_inspection_line
      add constraint factory_inspection_line_round_positive check (round_number >= 1);
  end if;
end $$;

drop index if exists public.factory_inspection_line_configured_point_key;

create unique index if not exists factory_inspection_line_configured_point_round_key
  on public.factory_inspection_line(factory_inspection_id, vendor_purchase_order_line_id, inspection_point_id, round_number)
  where inspection_point_id is not null;

insert into public.factory_inspection_line (
  factory_inspection_id, vendor_purchase_order_line_id, product_id,
  checkpoint_name, expected_result, inspection_area_id, inspection_point_id,
  photo_required, round_number
)
select failed.factory_inspection_id, failed.vendor_purchase_order_line_id, failed.product_id,
  failed.checkpoint_name, failed.expected_result, failed.inspection_area_id, failed.inspection_point_id,
  failed.photo_required, failed.round_number + 1
from public.factory_inspection_line failed
where failed.inspection_point_id is not null
  and failed.pass_fail_status = 'fail'
  and not exists (
    select 1 from public.factory_inspection_line next_round
    where next_round.factory_inspection_id = failed.factory_inspection_id
      and next_round.vendor_purchase_order_line_id = failed.vendor_purchase_order_line_id
      and next_round.inspection_point_id = failed.inspection_point_id
      and next_round.round_number = failed.round_number + 1
  );

create or replace function public.save_factory_inspection_round(
  p_result_line_id uuid,
  p_actual_result text,
  p_status text
)
returns void
language plpgsql
as $$
declare
  current_line public.factory_inspection_line%rowtype;
  latest_round integer;
begin
  if btrim(coalesce(p_actual_result, '')) = '' or p_status not in ('pass', 'fail') then
    raise exception 'Enter the observed result and select PASS or FAIL.';
  end if;

  select * into current_line
  from public.factory_inspection_line
  where id = p_result_line_id
  for update;
  if not found then
    raise exception 'The inspection round was not found.';
  end if;

  select max(round_number) into latest_round
  from public.factory_inspection_line
  where factory_inspection_id = current_line.factory_inspection_id
    and vendor_purchase_order_line_id = current_line.vendor_purchase_order_line_id
    and inspection_point_id = current_line.inspection_point_id;
  if current_line.round_number <> latest_round or current_line.pass_fail_status = 'fail' then
    raise exception 'Earlier failed inspection rounds are read-only.';
  end if;

  update public.factory_inspection_line
  set actual_result = btrim(p_actual_result),
      pass_fail_status = p_status::public.inspection_result_status
  where id = current_line.id;

  if p_status = 'fail' then
    insert into public.factory_inspection_line (
      factory_inspection_id, vendor_purchase_order_line_id, product_id,
      checkpoint_name, expected_result, inspection_area_id, inspection_point_id,
      photo_required, round_number
    ) values (
      current_line.factory_inspection_id, current_line.vendor_purchase_order_line_id,
      current_line.product_id, current_line.checkpoint_name, current_line.expected_result,
      current_line.inspection_area_id, current_line.inspection_point_id,
      current_line.photo_required, current_line.round_number + 1
    );
  end if;
end;
$$;

revoke all on function public.save_factory_inspection_round(uuid, text, text) from public;
grant execute on function public.save_factory_inspection_round(uuid, text, text) to service_role;
