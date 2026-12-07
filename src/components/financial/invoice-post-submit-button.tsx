"use client";

import { useFormStatus } from "react-dom";

export function InvoicePostSubmitButton({ multipleBrands }: { multipleBrands: boolean }) {
  const { pending } = useFormStatus();
  const label = multipleBrands ? "Invoices" : "Invoice";
  return (
    <button aria-busy={pending} className="primary-action" disabled={pending} type="submit">
      {pending ? `Creating ${label}…` : `Create Brand-specific ${label}`}
    </button>
  );
}
