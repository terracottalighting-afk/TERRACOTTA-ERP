"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useId, useState } from "react";
import { queueInvoicePaymentNotice } from "@/components/financial/invoice-payment-notice";
import { money } from "@/lib/formatters";

type PaymentAction = (previousError: string, data: FormData) => Promise<string>;
export type PaymentReceiptResult = string | { href: string; notice: string | null };

export function RecordPaymentForm({ action, invoiceId, balanceDue, cancelHref, defaultDate, allowed }: {
  action: (data: FormData) => Promise<PaymentReceiptResult>;
  invoiceId: string;
  balanceDue: number;
  cancelHref: string;
  defaultDate: string;
  allowed: boolean;
}) {
  const router = useRouter();
  const [error, submit, pending] = useActionState<string | null, FormData>(async (_, data) => {
    const result = await action(data);
    if (typeof result === "string") return result;
    if (result.notice) queueInvoicePaymentNotice(invoiceId, result.notice);
    router.replace(result.href);
    return null;
  }, "");
  const saving = pending || error === null;
  const amountId = useId();
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(defaultDate);
  const [method, setMethod] = useState("check");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const amountText = amount.trim();
  const enteredCents = Math.round(Number(amountText) * 100);
  const balanceCents = Math.round(balanceDue * 100);
  let amountError = "";
  if (amountText) {
    if (!/^-?\d+(?:\.\d{1,2})?$/.test(amountText)) {
      amountError = "Enter a number with up to two decimal places.";
    } else if (enteredCents <= 0) {
      amountError = "Enter an amount greater than zero.";
    } else if (enteredCents > balanceCents) {
      amountError = `Amount received cannot exceed the balance due of ${money(balanceDue)}.`;
    } else if (!/^\d{1,12}(?:\.\d{1,2})?$/.test(amountText)) {
      amountError = "Enter at most 12 digits before the decimal point.";
    }
  }
  const valid = Boolean(amountText) && !amountError;
  const referenceLabel = method === "check"
    ? "Check Number"
    : ["ach", "wire", "credit_card"].includes(method) ? "Transaction Reference" : "Reference Number";

  return (
    <form action={submit} className="customer-form record-payment-form">
      {error ? <p className="form-alert" role="alert">{error}</p> : null}
      {!allowed ? <p className="fieldset-note">Payment posting is unavailable for this session.</p> : null}
      <fieldset>
        <legend>Payment received</legend>
        <p className="fieldset-note">Record money already received from the customer. Saving does not initiate a transfer.</p>
        <div className="form-grid record-payment-grid">
          <div className="record-payment-amount">
            <div className="record-payment-amount-heading">
              <label htmlFor={amountId}>Amount Received</label>
              <button className="record-payment-use-balance" type="button" disabled={saving} onClick={() => setAmount(balanceDue.toFixed(2))}>
                Use full balance
              </button>
            </div>
            <input
              id={amountId}
              name="amount"
              inputMode="decimal"
              required
              aria-invalid={Boolean(amountError)}
              aria-describedby={amountError ? `${amountId}-error` : undefined}
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
            />
            {amountError ? <p className="record-payment-amount-error" id={`${amountId}-error`} role="alert">{amountError}</p> : null}
          </div>
          <label>Payment Date<input name="payment_date" type="date" required value={date} onChange={(event) => setDate(event.target.value)} /></label>
          <label>Payment Method<select name="payment_method" value={method} onChange={(event) => setMethod(event.target.value)}><option value="check">Check</option><option value="ach">ACH</option><option value="wire">Wire</option><option value="credit_card">Credit Card</option><option value="cash">Cash</option><option value="other">Other</option></select></label>
          <label>
            {referenceLabel}
            <input name="reference_number" maxLength={200} placeholder="Optional" value={reference} onChange={(event) => setReference(event.target.value)} />
          </label>
          <label className="full-width-field">Notes (optional)<textarea name="memo" rows={2} maxLength={2000} value={note} onChange={(event) => setNote(event.target.value)} /></label>
        </div>
      </fieldset>
      <div className="record-payment-footer">
        <p className="record-payment-result" role="status">
          <span>Resulting Balance</span>
          <strong>{amountError ? "—" : money((balanceCents - enteredCents) / 100)}</strong>
        </p>
        <div className="form-actions">
          <button className="primary-action record-payment-submit" type="submit" aria-busy={saving} disabled={saving || !valid || !date || !allowed}>{saving ? "Recording payment…" : "Record Payment"}</button>
          <Link className="secondary-action record-payment-cancel" href={cancelHref}>Cancel</Link>
        </div>
      </div>
    </form>
  );
}

export function ReverseInvoicePaymentForm({ action }: { action: PaymentAction }) {
  const [error, submit, pending] = useActionState(action, "");
  const [reason, setReason] = useState("");
  return (
    <details>
      <summary>Reverse recorded payment</summary>
      <form action={submit} className="customer-form">
        <p className="fieldset-note">The original payment stays in history. Reversing it restores the applied amount to the invoice balance.</p>
        {error ? <p className="form-alert" role="alert">{error}</p> : null}
        <label>Reason for reversal<textarea name="reason" required rows={2} maxLength={1000} value={reason} onChange={(event) => setReason(event.target.value)} /></label>
        <button className="secondary-action" type="submit" disabled={pending || !reason.trim()}>{pending ? "Reversing payment…" : "Confirm reversal"}</button>
      </form>
    </details>
  );
}
