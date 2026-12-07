begin;

alter table public.commission_payment_line
  add column statement_base numeric(14,2) check (statement_base >= 0),
  add column statement_rate numeric(5,2) check (statement_rate between 0 and 100),
  add constraint commission_statement_basis_pair check (
    (statement_base is null) = (statement_rate is null)
  );

alter table public.commission_snapshot
  add column adjusted_settlement_amount numeric(14,2) check (adjusted_settlement_amount >= 0),
  drop constraint commission_snapshot_paid_limit,
  add constraint commission_snapshot_paid_limit check (
    paid_amount <= greatest(commission_amount, adjusted_settlement_amount)
  );

create or replace function public.validate_commission_payment_line()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  payment_agency_id uuid;
  snapshot_record commission_snapshot%rowtype;
  other_paid numeric(14,2);
begin
  select sales_rep_agency_id into payment_agency_id
  from commission_payment where id = new.commission_payment_id;

  select * into snapshot_record
  from commission_snapshot where id = new.commission_snapshot_id for update;
  if not found then raise exception 'Commission snapshot does not exist'; end if;
  if payment_agency_id is distinct from snapshot_record.sales_rep_agency_id then
    raise exception 'Commission payment agency must match commission snapshot agency';
  end if;

  select coalesce(sum(cpl.amount_paid), 0) into other_paid
  from commission_payment_line cpl
  join commission_payment cp on cp.id = cpl.commission_payment_id
  where cpl.commission_snapshot_id = new.commission_snapshot_id
    and cpl.id is distinct from new.id
    and cp.status <> 'voided';

  if new.statement_base is not null then
    if other_paid <> 0 or new.amount_paid <> round(new.statement_base * new.statement_rate / 100, 2) then
      raise exception 'An adjusted commission must match its base and rate and be paid on a single statement';
    end if;
  elsif other_paid + new.amount_paid > snapshot_record.commission_amount then
    raise exception 'Commission payment exceeds remaining commission amount';
  end if;
  return new;
end;
$$;

create or replace function public.refresh_commission_snapshot_paid_amount(target_commission_snapshot_id uuid)
returns void
language plpgsql
set search_path = public
as $$
declare
  settled_amount numeric(14,2);
  has_adjusted_settlement boolean;
begin
  select coalesce(sum(cpl.amount_paid), 0), coalesce(bool_or(cpl.statement_base is not null), false)
  into settled_amount, has_adjusted_settlement
  from commission_payment_line cpl
  join commission_payment cp on cp.id = cpl.commission_payment_id
  where cpl.commission_snapshot_id = target_commission_snapshot_id and cp.status = 'posted';

  update commission_snapshot
  set paid_amount = settled_amount,
      adjusted_settlement_amount = case when has_adjusted_settlement then settled_amount end,
      commission_status = case
        when commission_status = 'void' then commission_status
        when has_adjusted_settlement or settled_amount >= commission_amount then 'paid'::commission_snapshot_status
        when commission_status = 'paid' then 'commission_ready'::commission_snapshot_status
        else commission_status
      end,
      updated_at = now()
  where id = target_commission_snapshot_id;
end;
$$;

-- Each row is one commission allocation. Include all eligible allocations
-- together when selecting an invoice, including invoices split across lines.
create function public.commission_statement_candidates(p_agency_id uuid, p_statement_id uuid)
returns table (
  snapshot_id uuid, invoice_id uuid, invoice_number text, customer_name text,
  commission_base numeric, commission_rate numeric, commission_amount numeric, included boolean
)
language sql
stable
set search_path = public
as $$
  select cs.id, ci.id, ci.invoice_number::text, ci.customer_name_snapshot::text,
         coalesce(own.statement_base, cs.commission_base_amount),
         coalesce(own.statement_rate, cs.commission_percent),
         coalesce(own.amount_paid, cs.commission_amount - cs.paid_amount),
         own.id is not null
  from commission_snapshot cs
  join customer_invoice ci on ci.id = cs.customer_invoice_id
  left join commission_payment_line own
    on own.commission_snapshot_id = cs.id and own.commission_payment_id = p_statement_id
  where cs.sales_rep_agency_id = p_agency_id and (
    own.id is not null or (
      ci.payment_status = 'paid' and ci.invoice_status <> 'void'
      and cs.commission_status = 'commission_ready' and cs.commission_amount > cs.paid_amount
      and not exists (
        select 1 from commission_payment_line cpl
        join commission_payment cp on cp.id = cpl.commission_payment_id
        join commission_snapshot reserved on reserved.id = cpl.commission_snapshot_id
        where reserved.customer_invoice_id = cs.customer_invoice_id
          and reserved.sales_rep_agency_id = p_agency_id
          and cp.status <> 'voided' and cp.id is distinct from p_statement_id
      )
    )
  )
  order by ci.invoice_number, cs.id;
$$;

create or replace function public.create_draft_commission_statement(
  p_sales_rep_agency_id uuid,
  p_customer_invoice_ids uuid[]
)
returns table (commission_payment_id uuid, commission_payment_number text)
language plpgsql
security definer
set search_path = public
as $$
declare
  new_payment_id uuid;
  new_payment_number text;
  selected_count integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('commission-statement:' || p_sales_rep_agency_id::text, 0));
  select count(distinct invoice_id) into selected_count
  from unnest(p_customer_invoice_ids) as selected(invoice_id);
  if selected_count = 0 then raise exception 'Select at least one ready invoice'; end if;

  perform cs.id from commission_snapshot cs
  where cs.sales_rep_agency_id = p_sales_rep_agency_id and cs.customer_invoice_id = any(p_customer_invoice_ids)
  order by cs.id for update;

  if selected_count <> (
    select count(distinct candidate.invoice_id)
    from commission_statement_candidates(p_sales_rep_agency_id, null) candidate
    where candidate.invoice_id = any(p_customer_invoice_ids)
  ) then
    raise exception 'One or more selected invoices are no longer ready for a new commission statement';
  end if;

  for attempt in 1..20 loop
    new_payment_number := 'CMS' || to_char(current_date, 'YYMM') || (floor(random() * 900 + 100)::integer)::text;
    insert into commission_payment (commission_payment_number, sales_rep_agency_id, notes)
    values (new_payment_number, p_sales_rep_agency_id, 'Created from commission-ready invoices.')
    on conflict on constraint commission_payment_commission_payment_number_key do nothing
    returning id into new_payment_id;
    exit when new_payment_id is not null;
  end loop;
  if new_payment_id is null then raise exception 'Unable to generate a unique commission statement number'; end if;

  insert into commission_payment_line (commission_payment_id, commission_snapshot_id, amount_paid)
  select new_payment_id, candidate.snapshot_id, candidate.commission_amount
  from commission_statement_candidates(p_sales_rep_agency_id, null) candidate
  where candidate.invoice_id = any(p_customer_invoice_ids);

  return query select new_payment_id, new_payment_number;
end;
$$;

create function public.update_commission_statement(
  p_statement_id uuid, p_expected_updated_at timestamptz, p_lines jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  statement commission_payment%rowtype;
  entry record;
  selected_ids uuid[];
  released_invoice_ids uuid[];
  released_invoice_id uuid;
  next_amount numeric(14,2);
begin
  select * into statement from commission_payment where id = p_statement_id for update;
  if not found or statement.status <> 'draft' then
    raise exception 'Only statements marked Ready for Payment can be edited';
  end if;
  if statement.updated_at is distinct from p_expected_updated_at then
    raise exception 'This statement changed. Review the latest details and try again';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('commission-statement:' || statement.sales_rep_agency_id::text, 0));

  select array_agg(line.snapshot_id) into selected_ids
  from jsonb_to_recordset(p_lines) as line(snapshot_id uuid);
  if coalesce(cardinality(selected_ids), 0) = 0 then
    raise exception 'Select at least one invoice, or use Void to release every invoice';
  end if;
  if cardinality(selected_ids) <> (select count(distinct id) from unnest(selected_ids) as selected(id)) then
    raise exception 'Each commission allocation can be included only once';
  end if;

  perform cs.id from commission_snapshot cs
  where cs.id = any(selected_ids) or exists (
    select 1 from commission_payment_line cpl
    where cpl.commission_payment_id = p_statement_id and cpl.commission_snapshot_id = cs.id
  )
  order by cs.id for update;

  if cardinality(selected_ids) <> (
    select count(*) from commission_statement_candidates(statement.sales_rep_agency_id, p_statement_id)
    where snapshot_id = any(selected_ids)
  ) or exists (
    select 1 from commission_statement_candidates(statement.sales_rep_agency_id, p_statement_id) missing
    where not (missing.snapshot_id = any(selected_ids)) and exists (
      select 1 from commission_snapshot selected where selected.id = any(selected_ids)
      and selected.customer_invoice_id = missing.invoice_id
    )
  ) then
    raise exception 'Invoice availability changed. Review the latest invoice list and try again';
  end if;

  select array_agg(distinct cs.customer_invoice_id) into released_invoice_ids
  from commission_payment_line cpl
  join commission_snapshot cs on cs.id = cpl.commission_snapshot_id
  where cpl.commission_payment_id = p_statement_id and not (cs.id = any(selected_ids));

  delete from commission_payment_line
  where commission_payment_id = p_statement_id and not (commission_snapshot_id = any(selected_ids));

  for entry in
    select candidate.*, input.base, input.rate
    from commission_statement_candidates(statement.sales_rep_agency_id, p_statement_id) candidate
    join jsonb_to_recordset(p_lines) as input(snapshot_id uuid, base numeric, rate numeric)
      on input.snapshot_id = candidate.snapshot_id
  loop
    if entry.base is null or entry.rate is null or entry.base < 0 or entry.rate not between 0 and 100
      or entry.base <> round(entry.base, 2) or entry.rate <> round(entry.rate, 2) then
      raise exception 'Enter a valid commission base and a rate from 0 to 100 with up to two decimal places';
    end if;
    if entry.included and entry.base = entry.commission_base and entry.rate = entry.commission_rate then
      continue;
    end if;
    if entry.base = entry.commission_base and entry.rate = entry.commission_rate then
      insert into commission_payment_line (commission_payment_id, commission_snapshot_id, amount_paid)
      values (p_statement_id, entry.snapshot_id, entry.commission_amount);
    else
      next_amount := round(entry.base * entry.rate / 100, 2);
      if next_amount <= 0 then raise exception 'Each included allocation must have a positive commission amount'; end if;
      if entry.included then
        update commission_payment_line
        set amount_paid = next_amount, statement_base = entry.base, statement_rate = entry.rate
        where commission_payment_id = p_statement_id and commission_snapshot_id = entry.snapshot_id;
      else
        insert into commission_payment_line (commission_payment_id, commission_snapshot_id, amount_paid, statement_base, statement_rate)
        values (p_statement_id, entry.snapshot_id, next_amount, entry.base, entry.rate);
      end if;
    end if;
  end loop;

  foreach released_invoice_id in array coalesce(released_invoice_ids, '{}'::uuid[]) loop
    perform refresh_invoice_commission_credit_bases(released_invoice_id);
  end loop;
  update commission_payment set updated_at = now() where id = p_statement_id;
end;
$$;

create or replace function public.refresh_invoice_commission_credit_bases(
  p_customer_invoice_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  credit_amount numeric(14,2);
  original_base_total numeric(14,2);
  adjusted_base_total numeric(14,2);
  remaining_base numeric(14,2);
  snapshot_count integer;
  snapshot_index integer := 0;
  adjusted_line_base numeric(14,2);
  snapshot_record record;
begin
  select coalesce(credit_applied_amount, 0)
    into credit_amount
  from customer_invoice
  where id = p_customer_invoice_id;

  if not found then
    return;
  end if;

  -- Active statements reserve their basis. Voided statements are history.
  if exists (
    select 1
    from commission_snapshot cs
    join commission_payment_line cpl on cpl.commission_snapshot_id = cs.id
    join commission_payment cp on cp.id = cpl.commission_payment_id
    where cs.customer_invoice_id = p_customer_invoice_id and cp.status <> 'voided'
  ) then
    return;
  end if;

  select
    coalesce(sum(original_commission_base_amount), 0),
    count(*)
  into original_base_total, snapshot_count
  from commission_snapshot
  where customer_invoice_id = p_customer_invoice_id;

  if snapshot_count = 0 or original_base_total <= 0 then
    return;
  end if;

  adjusted_base_total := greatest(original_base_total - credit_amount, 0);
  remaining_base := adjusted_base_total;

  for snapshot_record in
    select id, original_commission_base_amount
    from commission_snapshot
    where customer_invoice_id = p_customer_invoice_id
    order by id
  loop
    snapshot_index := snapshot_index + 1;
    if snapshot_index = snapshot_count then
      adjusted_line_base := remaining_base;
    else
      adjusted_line_base := round(
        snapshot_record.original_commission_base_amount
          / original_base_total
          * adjusted_base_total,
        2
      );
      remaining_base := remaining_base - adjusted_line_base;
    end if;

    update commission_snapshot
    set commission_base_amount = adjusted_line_base,
        updated_at = now()
    where id = snapshot_record.id;
  end loop;
end;
$$;

create function public.void_commission_statement(
  p_statement_id uuid, p_expected_updated_at timestamptz, p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  statement commission_payment%rowtype;
  acting_user_id uuid;
  released_invoice_id uuid;
begin
  select * into statement from commission_payment where id = p_statement_id for update;
  if not found or statement.status <> 'draft' then
    raise exception 'Only statements marked Ready for Payment can be voided';
  end if;
  if statement.updated_at is distinct from p_expected_updated_at then
    raise exception 'This statement changed. Review the latest details and try again';
  end if;
  if nullif(btrim(p_reason), '') is null then raise exception 'Enter a reason for voiding this statement'; end if;
  perform pg_advisory_xact_lock(hashtextextended('commission-statement:' || statement.sales_rep_agency_id::text, 0));

  select id into acting_user_id from user_account
  where is_active and user_type in ('internal', 'system') order by created_at limit 1;
  if acting_user_id is null then raise exception 'No active internal user is available to void the statement'; end if;

  -- Freeze the displayed basis before the released invoices can be adjusted again.
  update commission_payment_line cpl
  set statement_base = cs.commission_base_amount, statement_rate = cs.commission_percent
  from commission_snapshot cs
  where cpl.commission_payment_id = p_statement_id and cpl.commission_snapshot_id = cs.id
    and cpl.statement_base is null and cpl.amount_paid = cs.commission_amount;

  update commission_payment
  set status = 'voided', voided_at = now(), void_reason = btrim(p_reason),
      voided_by_user_id = acting_user_id, updated_by_user_id = acting_user_id
  where id = p_statement_id;

  for released_invoice_id in
    select distinct cs.customer_invoice_id
    from commission_payment_line cpl join commission_snapshot cs on cs.id = cpl.commission_snapshot_id
    where cpl.commission_payment_id = p_statement_id
  loop
    perform refresh_invoice_commission_credit_bases(released_invoice_id);
  end loop;
end;
$$;

create function public.post_reviewed_commission_statement(
  p_statement_id uuid, p_expected_updated_at timestamptz, p_payment_date date,
  p_payment_type commission_payment_type, p_payment_reference text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  statement commission_payment%rowtype;
begin
  select * into statement from commission_payment where id = p_statement_id for update;
  if not found or statement.status <> 'draft' then
    raise exception 'Only statements marked Ready for Payment can be paid';
  end if;
  if statement.updated_at is distinct from p_expected_updated_at then
    raise exception 'This statement changed. Review the latest total before posting payment';
  end if;
  perform post_commission_statement_payment(p_statement_id, p_payment_date, p_payment_type, p_payment_reference);
end;
$$;

revoke execute on function public.commission_statement_candidates(uuid, uuid),
  public.create_draft_commission_statement(uuid, uuid[]),
  public.update_commission_statement(uuid, timestamptz, jsonb),
  public.void_commission_statement(uuid, timestamptz, text),
  public.post_reviewed_commission_statement(uuid, timestamptz, date, commission_payment_type, text)
  from public, anon, authenticated;
grant execute on function public.commission_statement_candidates(uuid, uuid),
  public.update_commission_statement(uuid, timestamptz, jsonb),
  public.void_commission_statement(uuid, timestamptz, text),
  public.post_reviewed_commission_statement(uuid, timestamptz, date, commission_payment_type, text)
  to service_role;

notify pgrst, 'reload schema';
commit;
