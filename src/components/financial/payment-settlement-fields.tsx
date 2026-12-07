"use client";

import { useMemo, useState } from "react";

type CreditMemoOption = {
  id: string;
  creditMemoNumber: string;
  availableAmount: number;
  brandName: string;
  issueDate: string;
};

type PaymentSettlementFieldsProps = {
  balanceDue: number;
  creditMemos: CreditMemoOption[];
};

function currency(value: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);
}

export function PaymentSettlementFields({ balanceDue, creditMemos }: PaymentSettlementFieldsProps) {
  const [creditMemoId, setCreditMemoId] = useState("");
  const [creditAmountInput, setCreditAmountInput] = useState("0.00");
  const [waiverAmountInput, setWaiverAmountInput] = useState("0.00");
  const [paymentAmountReceivedInput, setPaymentAmountReceivedInput] = useState(balanceDue.toFixed(2));
  const [paymentAmountReceivedEdited, setPaymentAmountReceivedEdited] = useState(false);
  const selectedMemo = useMemo(
    () => creditMemos.find((memo) => memo.id === creditMemoId),
    [creditMemoId, creditMemos]
  );
  const maximumCredit = Math.min(balanceDue, selectedMemo?.availableAmount ?? 0);
  const enteredCredit = Number(creditAmountInput);
  const normalizedCredit = Number.isFinite(enteredCredit)
    ? Math.max(0, Math.min(enteredCredit, maximumCredit))
    : 0;
  const maximumWaiver = Math.max(0, balanceDue - normalizedCredit);
  const enteredWaiver = Number(waiverAmountInput);
  const normalizedWaiver = Number.isFinite(enteredWaiver)
    ? Math.max(0, Math.min(enteredWaiver, maximumWaiver))
    : 0;
  const expectedCustomerPaymentAmount = Math.max(0, balanceDue - normalizedCredit - normalizedWaiver);
  const displayedPaymentAmountReceived = paymentAmountReceivedEdited
    ? paymentAmountReceivedInput
    : expectedCustomerPaymentAmount.toFixed(2);
  const enteredPaymentAmountReceived = Number(displayedPaymentAmountReceived);
  const customerPaymentAmountReceived = Number.isFinite(enteredPaymentAmountReceived)
    ? Math.max(0, enteredPaymentAmountReceived)
    : 0;

  function selectCreditMemo(nextId: string) {
    const nextMemo = creditMemos.find((memo) => memo.id === nextId);
    setCreditMemoId(nextId);
    setCreditAmountInput(
      nextMemo
        ? Math.min(balanceDue, nextMemo.availableAmount).toFixed(2)
        : "0.00",
    );
  }

  return <>
    <fieldset>
      <legend>Credit Memo Application</legend>
      <p className="fieldset-note">Apply an available credit memo before recording the customer payment. You can use all or part of the available credit.</p>
      <div className="form-grid payment-settlement-grid">
        <label className="full-width-field">Available Credit Memo
          <select name="credit_memo_id" onChange={(event) => selectCreditMemo(event.target.value)} value={creditMemoId}>
            <option value="">Do not apply a credit memo</option>
            {creditMemos.map((memo) => <option key={memo.id} value={memo.id}>{memo.creditMemoNumber} - {memo.brandName} - Available {currency(memo.availableAmount)} - Issued {memo.issueDate}</option>)}
          </select>
        </label>
        {selectedMemo ? <>
          <div className="settlement-available-credit"><span>Available credit</span><strong>{currency(selectedMemo.availableAmount)}</strong></div>
          <label>Credit Amount to Apply
            <input inputMode="decimal" name="credit_memo_amount" onChange={(event) => setCreditAmountInput(event.target.value)} pattern="[0-9]*[.]?[0-9]{0,2}" type="text" value={creditAmountInput} />
          </label>
        </> : <input name="credit_memo_amount" type="hidden" value="0" />}
      </div>
    </fieldset>
    <fieldset>
      <legend>Waiver</legend>
      <p className="fieldset-note">Use a waiver only when part of the invoice balance will not be collected. A reason is required and will be saved in the AR adjustment record.</p>
      <div className="form-grid payment-settlement-grid">
        <label>Amount to Waive
          <input inputMode="decimal" name="waiver_amount" onChange={(event) => setWaiverAmountInput(event.target.value)} pattern="[0-9]*[.]?[0-9]{0,2}" type="text" value={waiverAmountInput} />
        </label>
        <label>Waiver Reason
          <textarea name="waiver_reason" placeholder="Explain why this amount is being waived" required={normalizedWaiver > 0} rows={3} />
        </label>
      </div>
    </fieldset>
    <fieldset>
      <legend>Customer Payment</legend>
      <p className="fieldset-note">The expected amount is the invoice balance remaining after any credit memo and waiver amounts. Enter the amount actually received; that amount will be recorded and any unpaid balance will remain outstanding.</p>
      <div className="form-grid payment-settlement-grid">
        <label>Payment Date<input defaultValue={new Date().toISOString().slice(0, 10)} name="payment_date" required type="date" /></label>
        <label>Expected Customer Payment Amount<input readOnly value={expectedCustomerPaymentAmount.toFixed(2)} /></label>
        <label>Customer Payment Amount Received
          <input
            inputMode="decimal"
            max={expectedCustomerPaymentAmount.toFixed(2)}
            min="0"
            name="customer_payment_amount_received"
            onChange={(event) => {
              setPaymentAmountReceivedEdited(true);
              setPaymentAmountReceivedInput(event.target.value);
            }}
            pattern="[0-9]*[.]?[0-9]{0,2}"
            required
            step="0.01"
            type="number"
            value={displayedPaymentAmountReceived}
          />
        </label>
        <label>Payment Method<select defaultValue="check" disabled={customerPaymentAmountReceived === 0} name="payment_method"><option value="check">Check</option><option value="ach">ACH</option><option value="wire">Wire</option><option value="credit_card">Credit Card</option><option value="cash">Cash</option><option value="other">Other</option></select></label>
        <label>Reference No.<input disabled={customerPaymentAmountReceived === 0} name="reference_number" placeholder="Check, ACH, wire, or card reference" /></label>
        <label className="full-width-field">Memo<textarea name="memo" placeholder="Optional settlement note" rows={3} /></label>
      </div>
    </fieldset>
    <fieldset>
      <legend>Supporting Documents</legend>
      <p className="fieldset-note">{customerPaymentAmountReceived > 0 ? "Optional: attach a check image, credit-card confirmation, ACH receipt, or other proof of payment." : "No customer payment is being recorded."}</p>
      {customerPaymentAmountReceived > 0 ? <div className="form-grid payment-settlement-grid"><label className="full-width-field">Payment Documents<input accept="image/*,application/pdf" multiple name="payment_document_files" type="file" /></label></div> : null}
    </fieldset>
    <section className="record-section">
      <h3>Settlement Summary</h3>
      <p>Invoice balance: {currency(balanceDue)} | Credit memo: {currency(normalizedCredit)} | Waiver: {currency(normalizedWaiver)} | Expected customer payment: {currency(expectedCustomerPaymentAmount)} | Customer payment received: {currency(customerPaymentAmountReceived)}</p>
    </section>
  </>;
}
