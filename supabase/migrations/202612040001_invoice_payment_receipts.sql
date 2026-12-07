begin;

alter table public.customer_payment add column if not exists invoice_entry_request_id uuid unique;

create or replace function public.post_invoice_payment_receipt(
  p_request_id uuid, p_invoice_id uuid, p_payment_date date,
  p_method public.customer_payment_method, p_amount numeric,
  p_reference text, p_note text, p_actor uuid
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  receipt public.customer_payment%rowtype;
  prior_balance numeric;
  payment_id uuid;
begin
  if p_request_id is null or p_payment_date is null or p_method is null
    or p_amount is null or p_amount <= 0 or p_amount >= 1000000000000
    or p_amount <> round(p_amount, 2) then
    raise exception 'Enter a valid payment date, method, and positive amount in dollars and cents';
  end if;
  if not exists (select 1 from public.user_account where id = p_actor and is_active and user_type = 'internal') then
    raise exception 'An active staff account must record the payment';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_request_id::text, 0));
  select * into receipt from public.customer_payment where invoice_entry_request_id = p_request_id;
  if found then
    if receipt.amount_received <> p_amount or receipt.payment_date <> p_payment_date
      or receipt.payment_method <> p_method or receipt.created_by_user_id is distinct from p_actor
      or receipt.reference_number is distinct from nullif(btrim(p_reference), '')
      or receipt.memo is distinct from nullif(btrim(p_note), '')
      or not exists (select 1 from public.customer_payment_application a
        where a.customer_payment_id = receipt.id and a.customer_invoice_id = p_invoice_id) then
      raise exception 'This request already recorded a payment with different details. Reopen the invoice to start a new payment';
    end if;
    return receipt.id;
  end if;

  select balance_due into prior_balance from public.customer_invoice where id = p_invoice_id for update;
  payment_id := public.record_customer_payment_for_invoice(
    p_invoice_id, p_payment_date, p_method, p_amount, p_reference, p_note, p_actor
  );
  update public.customer_payment set invoice_entry_request_id = p_request_id where id = payment_id;

  insert into public.audit_log (entity_type, entity_id, action, changed_by_user_id, old_values_json, new_values_json)
  select 'customer_payment', payment_id, 'record_invoice_payment', p_actor,
    jsonb_build_object('balance_due', prior_balance),
    jsonb_build_object('invoice_id', id, 'amount', p_amount, 'balance_due', balance_due, 'payment_status', payment_status)
  from public.customer_invoice where id = p_invoice_id;
  return payment_id;
end;
$$;

create or replace function public.reverse_invoice_payment_receipt(
  p_invoice_id uuid, p_payment_id uuid, p_reason text, p_actor uuid
) returns void
language plpgsql security definer set search_path = public
as $$
declare
  receipt public.customer_payment%rowtype;
  application public.customer_payment_application%rowtype;
  prior_balance numeric;
  invoice_state public.customer_invoice_status;
begin
  p_reason := nullif(btrim(p_reason), '');
  if p_reason is null then raise exception 'Enter a reason for reversing this payment'; end if;
  if not exists (select 1 from public.user_account where id = p_actor and is_active and user_type = 'internal') then
    raise exception 'An active staff account must reverse the payment';
  end if;
  select balance_due, invoice_status into prior_balance, invoice_state
    from public.customer_invoice where id = p_invoice_id for update;
  if not found or invoice_state = 'void' then raise exception 'Only an active invoice can have its payment reversed here'; end if;
  select * into receipt from public.customer_payment where id = p_payment_id for update;
  if not found or receipt.invoice_entry_request_id is null then
    raise exception 'This payment requires a separate accounts receivable adjustment';
  end if;
  select * into application from public.customer_payment_application
    where customer_payment_id = p_payment_id and customer_invoice_id = p_invoice_id for update;
  if not found then raise exception 'This payment does not belong to the invoice'; end if;
  if receipt.status = 'voided' and application.application_status = 'reversed' then return; end if;
  if application.application_status <> 'posted' or application.amount_applied <> receipt.amount_received
    or exists (select 1 from public.customer_payment_application where customer_payment_id = p_payment_id and id <> application.id)
    or exists (select 1 from public.credit_memo_application where customer_payment_id = p_payment_id and application_status = 'posted')
    or exists (select 1 from public.commission_snapshot where customer_invoice_id = p_invoice_id and paid_amount > 0) then
    raise exception 'This payment has related activity and requires an accounts receivable adjustment';
  end if;

  update public.customer_payment_application
    set application_status = 'reversed', reversed_at = now(), reversed_by_user_id = p_actor
    where id = application.id;
  update public.customer_payment
    set status = 'voided', voided_at = now(), voided_by_user_id = p_actor,
        void_reason = p_reason, updated_by_user_id = p_actor, updated_at = now()
    where id = p_payment_id;

  insert into public.audit_log (entity_type, entity_id, action, changed_by_user_id, old_values_json, new_values_json)
  select 'customer_payment', p_payment_id, 'reverse_invoice_payment', p_actor,
    jsonb_build_object('balance_due', prior_balance),
    jsonb_build_object('invoice_id', id, 'amount', application.amount_applied, 'reason', p_reason,
      'balance_due', balance_due, 'payment_status', payment_status)
  from public.customer_invoice where id = p_invoice_id;
end;
$$;

revoke execute on function public.post_invoice_payment_receipt(uuid, uuid, date, public.customer_payment_method, numeric, text, text, uuid) from public, anon, authenticated;
revoke execute on function public.reverse_invoice_payment_receipt(uuid, uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.post_invoice_payment_receipt(uuid, uuid, date, public.customer_payment_method, numeric, text, text, uuid) to service_role;
grant execute on function public.reverse_invoice_payment_receipt(uuid, uuid, text, uuid) to service_role;
revoke execute on function public.record_customer_payment_for_invoice(uuid, date, public.customer_payment_method, numeric, text, text, uuid) from public, anon, authenticated;
revoke execute on function public.record_invoice_settlement_with_waiver(uuid, date, public.customer_payment_method, numeric, uuid, numeric, numeric, text, text, text, uuid) from public, anon, authenticated;

commit;
