"use client";

import { useState } from "react";
import { numberFormatter } from "@/lib/formatters";

type AvailableLine = { id: string; sku: string; name: string; quantity_ordered: number };

export function QaProductPicker({ action, lines, orderId }: { action: (formData: FormData) => Promise<void>; lines: AvailableLine[]; orderId: string }) {
  const [lineId, setLineId] = useState("");
  const selectedLine = lines.find((line) => line.id === lineId);
  const maxSample = Math.floor(selectedLine?.quantity_ordered ?? 0);

  return <form action={action} className="customer-form">
    <input name="purchase_order_id" type="hidden" value={orderId} />
    <div className="form-grid">
      <label>PO Product<select name="purchase_order_line_id" onChange={(event) => setLineId(event.target.value)} required value={lineId}><option disabled value="">Select a product to inspect</option>{lines.map((line) => <option key={line.id} value={line.id}>{line.sku} · {line.name}</option>)}</select></label>
      <label>Total in PO<input readOnly value={selectedLine ? numberFormatter.format(selectedLine.quantity_ordered) : ""} /></label>
      <label>Pieces to Sample<input disabled={!selectedLine || maxSample < 1} key={lineId} max={maxSample || undefined} min="1" name="sampled_quantity" required step="1" type="number" /></label>
    </div>
    <div className="form-actions"><button className="primary-action" disabled={!selectedLine || maxSample < 1} type="submit">Add Product for Inspection</button></div>
    {!lines.length ? <p className="fieldset-note">All eligible PO products are already in the QA list.</p> : null}
  </form>;
}
