-- Correct the legacy customer field reference used by the RGA and credit memo
-- snapshot triggers. Customer accounts use `name`, not `account_name`.
create or replace function set_rga_snapshots()
returns trigger
language plpgsql
as $$
declare
  account_record customer_account%rowtype;
  order_record sales_order%rowtype;
  invoice_record customer_invoice%rowtype;
begin
  select * into account_record from customer_account where id = new.customer_account_id;
  if not found then
    raise exception 'Customer account % does not exist', new.customer_account_id;
  end if;

  if new.sales_order_id is not null then
    select * into order_record from sales_order where id = new.sales_order_id;
    if not found then
      raise exception 'Sales order % does not exist', new.sales_order_id;
    end if;
    if order_record.customer_account_id <> new.customer_account_id then
      raise exception 'RGA sales order customer does not match RGA customer';
    end if;
    new.original_customer_po_number_snapshot := coalesce(nullif(new.original_customer_po_number_snapshot, ''), order_record.customer_po_number);
    new.customer_location_id := coalesce(new.customer_location_id, order_record.customer_location_id);
    new.order_contact_snapshot_json := coalesce(new.order_contact_snapshot_json, order_record.order_contact_snapshot_json);
    new.approval_email_to_snapshot := coalesce(nullif(new.approval_email_to_snapshot, ''), order_record.order_contact_snapshot_json ->> 'email');
  end if;

  if new.customer_invoice_id is not null then
    select * into invoice_record from customer_invoice where id = new.customer_invoice_id;
    if not found then
      raise exception 'Customer invoice % does not exist', new.customer_invoice_id;
    end if;
    if invoice_record.customer_account_id <> new.customer_account_id then
      raise exception 'RGA invoice customer does not match RGA customer';
    end if;
  end if;

  new.customer_name_snapshot := coalesce(nullif(new.customer_name_snapshot, ''), account_record.name);
  new.customer_account_number_snapshot := coalesce(nullif(new.customer_account_number_snapshot, ''), account_record.account_number);
  new.legacy_account_id_snapshot := coalesce(nullif(new.legacy_account_id_snapshot, ''), account_record.legacy_account_id);

  if new.approved_resolution_type is null and new.status in ('authorized', 'awaiting_return', 'received', 'awaiting_credit_memo', 'resolved', 'closed') then
    new.approved_resolution_type := new.requested_resolution_type;
  end if;
  if new.authorized_date is null and new.status in ('authorized', 'awaiting_return', 'received', 'awaiting_credit_memo', 'resolved', 'closed') then
    new.authorized_date := current_date;
  end if;
  if new.received_date is null and new.status in ('received', 'awaiting_credit_memo', 'resolved', 'closed') then
    new.received_date := current_date;
  end if;
  if new.closed_date is null and new.status = 'closed' then
    new.closed_date := current_date;
  end if;

  return new;
end;
$$;

create or replace function set_credit_memo_snapshots_and_validate()
returns trigger
language plpgsql
as $$
declare
  account_record customer_account%rowtype;
  brand_record brand%rowtype;
  invoice_record customer_invoice%rowtype;
begin
  select * into account_record from customer_account where id = new.customer_account_id;
  if not found then
    raise exception 'Customer account % does not exist', new.customer_account_id;
  end if;
  select * into brand_record from brand where id = new.brand_id;
  if not found then
    raise exception 'Brand % does not exist', new.brand_id;
  end if;

  if new.customer_invoice_id is not null then
    select * into invoice_record from customer_invoice where id = new.customer_invoice_id;
    if not found then
      raise exception 'Customer invoice % does not exist', new.customer_invoice_id;
    end if;
    if invoice_record.customer_account_id <> new.customer_account_id then
      raise exception 'Credit memo invoice customer does not match original invoice customer';
    end if;
    if invoice_record.brand_id <> new.brand_id then
      raise exception 'Credit memo brand must match original invoice brand';
    end if;
  end if;

  if new.status in ('posted', 'partially_applied', 'fully_applied') and new.posted_at is null then
    new.posted_at := now();
  end if;

  new.customer_name_snapshot := coalesce(nullif(new.customer_name_snapshot, ''), account_record.name);
  new.customer_account_number_snapshot := coalesce(nullif(new.customer_account_number_snapshot, ''), account_record.account_number);
  new.legacy_account_id_snapshot := coalesce(nullif(new.legacy_account_id_snapshot, ''), account_record.legacy_account_id);
  new.brand_name_snapshot := coalesce(nullif(new.brand_name_snapshot, ''), brand_record.brand_name);

  return new;
end;
$$;
