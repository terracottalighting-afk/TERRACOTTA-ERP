import { money } from "@/lib/formatters";

type InvoiceCharges = {
  freight: number;
  dropship: number;
  tax: number;
};

export function commissionExcludedCharges({ freight, dropship, tax }: InvoiceCharges) {
  return [
    { label: "Freight", amount: freight },
    { label: "Drop-ship fee", amount: dropship },
    { label: "Tax", amount: tax },
  ].filter(({ amount }) => amount !== 0);
}

export function CommissionBaseBreakdown({ originalBase, adjustedBase, subtotal, charges, creditApplied, creditReferences }: {
  originalBase: number;
  adjustedBase: number;
  subtotal: number;
  charges: InvoiceCharges;
  creditApplied?: number;
  creditReferences?: string;
}) {
  const excludedCharges = commissionExcludedCharges(charges);

  return <dl className="commission-breakdown-facts">
    <div><dt>Product amount</dt><dd>{money(subtotal)}</dd></div>
    {excludedCharges.map(({ label, amount }) => <div key={label}><dt>{label} excluded</dt><dd>{money(amount)}</dd></div>)}
    {creditApplied !== undefined ? <div>
      <dt>Credits applied to invoice</dt>
      <dd>{money(creditApplied)}{creditReferences ? <small>{creditReferences}</small> : null}</dd>
    </div> : null}
    <div><dt>Original eligible product base</dt><dd>{money(originalBase)}</dd></div>
    <div><dt>Adjusted commission base</dt><dd>{money(adjustedBase)}</dd></div>
  </dl>;
}
