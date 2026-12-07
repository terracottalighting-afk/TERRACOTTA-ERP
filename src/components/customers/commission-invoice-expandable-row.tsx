"use client";

import { useId, useState, type ReactNode } from "react";

export function CommissionInvoiceExpandableRow({ children, details, invoiceNumber, selection }: {
  children: ReactNode;
  details: ReactNode;
  invoiceNumber: string;
  selection: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();

  return <>
    <tr>
      <td>
        <div className="section-actions">
          <button aria-controls={detailsId} aria-expanded={expanded} aria-label={`${expanded ? "Hide" : "Show"} base calculation for ${invoiceNumber}`} className="text-action text-action--button" onClick={() => setExpanded(!expanded)} type="button">
            {expanded ? "−" : "+"}
          </button>
          {selection}
        </div>
      </td>
      {children}
    </tr>
    <tr className="commission-review-breakdown" hidden={!expanded} id={detailsId}>
      <td colSpan={12}>{details}</td>
    </tr>
  </>;
}
