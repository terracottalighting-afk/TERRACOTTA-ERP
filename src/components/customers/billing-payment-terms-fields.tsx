"use client";

import { useState } from "react";
import { customerPaymentTerms } from "@/lib/customer-payment-terms";

export function BillingPaymentTermsFields({
  defaultPaymentDays,
  defaultPaymentTerms,
}: {
  defaultPaymentDays: number;
  defaultPaymentTerms: string;
}) {
  const [paymentTerms, setPaymentTerms] = useState(defaultPaymentTerms);
  const [paymentDays, setPaymentDays] = useState(defaultPaymentDays);

  function selectPaymentTerms(nextPaymentTerms: string) {
    setPaymentTerms(nextPaymentTerms);

    const mappedDays = customerPaymentTerms.find(term => term.name === nextPaymentTerms)?.days;
    if (mappedDays != null) {
      setPaymentDays(mappedDays);
    }
  }

  return (
    <>
      <label>
        Payment Terms
        <select
          name="payment_terms"
          onChange={(event) => selectPaymentTerms(event.target.value)}
          value={paymentTerms}
        >
          {customerPaymentTerms.map(term => (
            <option key={term.name} value={term.name}>{term.name}</option>
          ))}
        </select>
      </label>
      <label>
        Payment Days
        <input
          min="0"
          name="payment_days"
          onChange={(event) => setPaymentDays(Number(event.target.value) || 0)}
          step="1"
          type="number"
          value={paymentDays}
        />
      </label>
    </>
  );
}
