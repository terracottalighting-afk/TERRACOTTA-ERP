-- The existing 'na' enum value represents an unfinished round.
alter type public.inspection_result_status add value if not exists 'not_applicable';

alter table public.factory_inspection_line
  add column not_applicable_reason text,
  add column recorded_at timestamptz,
  add column recorded_by_user_id uuid references public.user_account(id) on delete restrict,
  add constraint factory_inspection_na_audited check (
    pass_fail_status::text <> 'not_applicable' or (
      round_number = 1 and actual_result is null and not_applicable_reason is not null
      and length(btrim(not_applicable_reason)) between 1 and 2000
      and recorded_at is not null and recorded_by_user_id is not null
    )
  );

alter table public.factory_inspection_product
  add column finalized_at timestamptz,
  add column finalized_by_user_id uuid references public.user_account(id) on delete restrict,
  add column finalized_checklist jsonb;

create function public.protect_finalized_inspection_product()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if old.finalized_at is not null then
    raise exception 'The product inspection has been finalized.';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create trigger protect_finalized_inspection_product
before update or delete on public.factory_inspection_product
for each row execute function public.protect_finalized_inspection_product();

create function public.protect_finalized_qa_round()
returns trigger language plpgsql set search_path = public, pg_temp as $$
declare
  target public.factory_inspection_line%rowtype;
  finalized timestamptz;
begin
  if tg_op = 'INSERT' then target := new; else target := old; end if;
  select finalized_at into finalized from public.factory_inspection_product
  where factory_inspection_id = target.factory_inspection_id
    and vendor_purchase_order_line_id = target.vendor_purchase_order_line_id for update;
  if finalized is not null or (tg_op <> 'INSERT' and target.pass_fail_status::text = 'not_applicable') then
    raise exception 'This inspection record is read-only.';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create trigger protect_finalized_qa_round
before insert or update or delete on public.factory_inspection_line
for each row execute function public.protect_finalized_qa_round();

create function public.protect_finalized_qa_evidence()
returns trigger language plpgsql set search_path = public, pg_temp as $$
declare
  finalized timestamptz;
begin
  select product.finalized_at into finalized
  from public.factory_inspection_line round
  join public.factory_inspection_product product
    on product.factory_inspection_id = round.factory_inspection_id and product.vendor_purchase_order_line_id = round.vendor_purchase_order_line_id
  where round.id = old.factory_inspection_line_id for update of product;
  if finalized is not null then
    raise exception 'Evidence for a finalized inspection is read-only.';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create trigger protect_finalized_qa_evidence
before update or delete on public.factory_inspection_line_image
for each row execute function public.protect_finalized_qa_evidence();

create function public.record_factory_inspection_not_applicable(p_round_id uuid, p_reason text, p_actor uuid)
returns void language plpgsql set search_path = public, pg_temp as $$
declare
  target public.factory_inspection_line%rowtype;
begin
  if not exists (select 1 from public.user_account where id = p_actor and is_active and user_type = 'internal') then
    raise exception 'Sign in with an active ERP staff account.';
  end if;
  if length(btrim(coalesce(p_reason, ''))) not between 1 and 2000 then
    raise exception 'Enter the reason this check is not applicable.';
  end if;
  select * into strict target from public.factory_inspection_line where id = p_round_id for update;
  if target.round_number <> 1 or target.pass_fail_status::text <> 'na' or exists (
    select 1 from public.factory_inspection_line later
    where later.factory_inspection_id = target.factory_inspection_id
      and later.vendor_purchase_order_line_id = target.vendor_purchase_order_line_id
      and later.inspection_point_id = target.inspection_point_id and later.round_number > 1
  ) then
    raise exception 'Only an unfinished first round can be marked Not applicable.';
  end if;
  update public.factory_inspection_line set
    pass_fail_status = 'not_applicable', actual_result = null, not_applicable_reason = btrim(p_reason),
    recorded_by_user_id = p_actor, recorded_at = now()
  where id = target.id;
end;
$$;

create function public.finalize_factory_inspection_product(
  p_inspection_id uuid, p_po_line_id uuid, p_actor uuid, p_checklist jsonb
)
returns void language plpgsql set search_path = public, pg_temp as $$
declare
  selected public.factory_inspection_product%rowtype;
begin
  if not exists (select 1 from public.user_account where id = p_actor and is_active and user_type = 'internal') then
    raise exception 'Sign in with an active ERP staff account.';
  end if;
  select * into strict selected from public.factory_inspection_product
  where factory_inspection_id = p_inspection_id and vendor_purchase_order_line_id = p_po_line_id for update;
  if selected.finalized_at is not null then return; end if;
  if not exists (
    select 1 from public.vendor_purchase_order_line line
    where line.id = p_po_line_id and line.production_status <> 'cancelled'
      and selected.sampled_quantity > 0 and selected.sampled_quantity <= line.quantity_ordered
  ) then raise exception 'Record a valid physical sample quantity before finalizing.'; end if;
  if p_checklist is null or jsonb_typeof(p_checklist) <> 'object' or p_checklist = '{}'::jsonb then
    raise exception 'An inspection checklist is required.';
  end if;

  if exists (
    select 1 from jsonb_each(p_checklist) as point(id, rule)
    where coalesce(point.rule->>'status', '') not in ('required', 'excluded', 'unconfirmed')
       or (
         point.rule->>'status' <> 'excluded' and not exists (
           select 1 from public.factory_inspection_line round
           where round.factory_inspection_id = p_inspection_id and round.vendor_purchase_order_line_id = p_po_line_id
             and round.inspection_point_id::text = point.id
             and (round.pass_fail_status::text = 'not_applicable'
               or (point.rule->>'status' = 'required' and round.pass_fail_status::text = 'pass'))
         )
       )
  ) then raise exception 'Complete all required points and review unconfirmed applicability.'; end if;

  if exists (
    select 1 from public.factory_inspection_line failed
    where failed.factory_inspection_id = p_inspection_id and failed.vendor_purchase_order_line_id = p_po_line_id
      and failed.pass_fail_status::text = 'fail'
      and not exists (
        select 1 from public.factory_inspection_line retest
        where retest.factory_inspection_id = failed.factory_inspection_id
          and retest.vendor_purchase_order_line_id = failed.vendor_purchase_order_line_id
          and retest.inspection_point_id = failed.inspection_point_id and retest.round_number > failed.round_number
          and retest.pass_fail_status::text = 'pass'
          and length(btrim(retest.corrective_action)) > 0 and length(btrim(retest.responsible_person)) > 0
      )
  ) then raise exception 'Resolve all failed points with a documented passing retest.'; end if;

  if exists (
    select 1 from public.factory_inspection_line failed
    where failed.factory_inspection_id = p_inspection_id and failed.vendor_purchase_order_line_id = p_po_line_id
      and failed.pass_fail_status::text = 'fail'
      and (failed.photo_required or lower(btrim(failed.checkpoint_name)) ~ '(^|\()(carton drop test|internal packaging secure)\)?$')
      and not exists (select 1 from public.factory_inspection_line_image image where image.factory_inspection_line_id = failed.id)
  ) then raise exception 'Attach the required photo to each failed inspection round.'; end if;

  update public.factory_inspection_product
  set finalized_at = now(), finalized_by_user_id = p_actor, finalized_checklist = p_checklist
  where id = selected.id;
end;
$$;

revoke all on function public.record_factory_inspection_not_applicable(uuid, text, uuid) from public, anon, authenticated;
revoke all on function public.finalize_factory_inspection_product(uuid, uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.record_factory_inspection_not_applicable(uuid, text, uuid) to service_role;
grant execute on function public.finalize_factory_inspection_product(uuid, uuid, uuid, jsonb) to service_role;
