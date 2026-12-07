"use client";

import { useId, useState } from "react";
import { calculateReservationRelease } from "@/lib/order-allocation";

export function ReservationReleaseForm({ action, sku, warehouse, reserved, awaiting, authorizationError }: {
  action: (formData: FormData) => Promise<void>;
  sku: string;
  warehouse: string;
  reserved: number;
  awaiting: number;
  authorizationError: string | null;
}) {
  const fieldId = useId();
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const preview = calculateReservationRelease(reserved, awaiting, Number(quantity));
  const quantityRange = reserved === 1 ? "Enter 1 set." : `Enter a whole number from 1 to ${reserved} sets.`;
  const blockers = [
    !preview && (quantity ? "The release quantity is outside the allowed range or is not a whole number." : "Enter the quantity to release."),
    !reason.trim() && "Enter a release reason.",
    authorizationError,
  ].filter(Boolean);

  return <form action={action} className="order-reservation-release-form">
    <label>Sets to release
      <input aria-label={`Sets to release for ${sku}`} aria-describedby={`${fieldId}-range`} aria-invalid={Boolean(quantity && !preview)} type="number" name="release_sets" min={1} max={reserved} step={1} required value={quantity} onChange={(event) => setQuantity(event.target.value)} />
      <span id={`${fieldId}-range`} className="order-reservation-help">{quantityRange}</span>
    </label>
    <label>Release reason
      <textarea name="release_reason" maxLength={500} rows={2} required value={reason} onChange={(event) => setReason(event.target.value)} />
    </label>
    <dl className="order-release-preview" aria-live="polite">
      <div><dt>SKU</dt><dd>{sku}</dd></div>
      <div><dt>Fulfillment warehouse</dt><dd>{warehouse}</dd></div>
      <div><dt>Sets to release</dt><dd>{preview?.quantity ?? "—"}</dd></div>
      <div><dt>Reserved after release</dt><dd>{preview?.reservedAfter ?? "—"}</dd></div>
      <div><dt>Awaiting allocation after release</dt><dd>{preview?.awaitingAfter ?? "—"}</dd></div>
    </dl>
    <p id={`${fieldId}-release-status`} className="order-reservation-help" aria-live="polite">{blockers.join(" ")}</p>
    <button aria-describedby={`${fieldId}-release-status`} className="primary-action" type="submit" disabled={blockers.length > 0}>Confirm release</button>
  </form>;
}
