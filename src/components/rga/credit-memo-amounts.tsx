"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { money, numberFormatter } from "@/lib/formatters";

type CreditLine = {
  id: string;
  product_sku_snapshot: string;
  product_name_snapshot: string;
  brand_name_snapshot: string | null;
  quantity: number;
  amount: number;
};

export function CreditMemoAmounts({ lines, defaultTotal }: { lines: CreditLine[]; defaultTotal: number }) {
  const { pending } = useFormStatus();
  const [amounts, setAmounts] = useState(() => Object.fromEntries(lines.map((line) => [line.id, line.amount.toFixed(2)])));
  const total = lines.reduce((cents, line) => cents + Math.round(Number(amounts[line.id]) * 100), 0) / 100;

  return (
    <section className="data-section credit-memo-amounts" aria-labelledby="credit-memo-amount-heading">
      <div className="section-title">
        <h3 id="credit-memo-amount-heading">Credit Amounts</h3>
        <span className="section-count">{lines.length}</span>
      </div>
      <p className="credit-memo-amount-help">Adjust a line amount only when the authorized credit differs from the calculated default.</p>
      <div className="table-wrap" role="region" aria-label="Credit amounts by item" tabIndex={0}>
        <table className="data-table">
          <thead><tr><th>SKU</th><th>Item</th><th>Brand</th><th>Authorized Qty</th><th>Default Amount</th><th>Credit Amount</th></tr></thead>
          <tbody>
            {lines.map((line) => (
              <tr key={line.id}>
                <td>{line.product_sku_snapshot}</td>
                <td>{line.product_name_snapshot}</td>
                <td>{line.brand_name_snapshot}</td>
                <td>{numberFormatter.format(line.quantity)}</td>
                <td>{money(line.amount)}</td>
                <td><input
                  aria-label={`Credit amount for ${line.product_sku_snapshot}`}
                  min="0"
                  name={`credit_amount_${line.id}`}
                  onChange={(event) => {
                    const value = event.target.value;
                    setAmounts((current) => ({ ...current, [line.id]: value }));
                  }}
                  readOnly={pending}
                  step="0.01"
                  type="number"
                  value={amounts[line.id]}
                /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="credit-memo-confirmation">
        <dl>
          <div><dt>Calculated Default Total</dt><dd>{money(defaultTotal)}</dd></div>
          <div><dt>Credit Total to Confirm</dt><dd><output aria-live="polite">{money(total)}</output></dd></div>
        </dl>
        <button className="primary-action" disabled={pending} type="submit">{pending ? "Creating Credit Memo…" : "Create Credit Memo"}</button>
      </div>
    </section>
  );
}
