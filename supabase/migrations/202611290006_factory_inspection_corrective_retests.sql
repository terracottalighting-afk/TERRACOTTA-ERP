alter table public.factory_inspection_line
  add column corrective_action text,
  add column responsible_person text,
  add constraint factory_inspection_correction_details check (
    (corrective_action is null and responsible_person is null) or (
      round_number > 1
      and corrective_action is not null and length(btrim(corrective_action)) between 1 and 2000
      and responsible_person is not null and length(btrim(responsible_person)) between 1 and 200
    )
  );

create function public.protect_factory_inspection_round()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then
    if old.pass_fail_status in ('pass', 'fail') then
      raise exception 'Completed inspection rounds cannot be deleted.';
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE' and old.pass_fail_status in ('pass', 'fail') then
    -- One-time documentation for a legacy completed passing retest; its result and observation stay frozen.
    if old.pass_fail_status = 'pass' and old.round_number > 1
       and old.corrective_action is null and new.corrective_action is not null
       and (to_jsonb(old) - array['corrective_action', 'responsible_person'])
           = (to_jsonb(new) - array['corrective_action', 'responsible_person']) then
      return new;
    end if;
    raise exception 'Completed inspection rounds are read-only.';
  end if;

  if new.pass_fail_status in ('pass', 'fail') then
    if btrim(coalesce(new.actual_result, '')) = '' then
      raise exception 'Enter the observed result.';
    end if;
    if new.round_number > 1 and (new.corrective_action is null or new.responsible_person is null) then
      raise exception 'Record the corrective action and responsible person before completing this retest.';
    end if;
  end if;
  return new;
end;
$$;

create trigger protect_factory_inspection_round
before insert or update or delete on public.factory_inspection_line
for each row execute function public.protect_factory_inspection_round();

-- Keep the existing save operation and the automatic creation of a pending next round.
create or replace function public.save_factory_inspection_round(
  p_result_line_id uuid,
  p_actual_result text,
  p_status text
)
returns void language plpgsql set search_path = public, pg_temp as $$
declare
  current_line public.factory_inspection_line%rowtype;
begin
  if btrim(coalesce(p_actual_result, '')) = '' or p_status is null or p_status not in ('pass', 'fail') then
    raise exception 'Enter the observed result and select PASS or FAIL.';
  end if;
  select * into current_line from public.factory_inspection_line where id = p_result_line_id for update;
  if not found then
    raise exception 'The inspection round was not found.';
  end if;
  if current_line.pass_fail_status <> 'na' or exists (
    select 1 from public.factory_inspection_line later
    where later.factory_inspection_id = current_line.factory_inspection_id
      and later.vendor_purchase_order_line_id = current_line.vendor_purchase_order_line_id
      and later.inspection_point_id = current_line.inspection_point_id
      and later.round_number > current_line.round_number
  ) then
    raise exception 'Only the current pending round can be completed.';
  end if;

  update public.factory_inspection_line
  set actual_result = btrim(p_actual_result), pass_fail_status = p_status::public.inspection_result_status
  where id = current_line.id;

  if p_status = 'fail' then
    insert into public.factory_inspection_line (
      factory_inspection_id, vendor_purchase_order_line_id, product_id, checkpoint_name,
      expected_result, inspection_area_id, inspection_point_id, photo_required, round_number
    ) values (
      current_line.factory_inspection_id, current_line.vendor_purchase_order_line_id, current_line.product_id,
      current_line.checkpoint_name, current_line.expected_result, current_line.inspection_area_id,
      current_line.inspection_point_id, current_line.photo_required, current_line.round_number + 1
    );
  end if;
end;
$$;

revoke all on function public.save_factory_inspection_round(uuid, text, text) from public, anon, authenticated;
grant execute on function public.save_factory_inspection_round(uuid, text, text) to service_role;
