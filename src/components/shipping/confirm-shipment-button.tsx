"use client";

import { useFormStatus } from "react-dom";

export function ConfirmShipmentButton({ disabled, describedBy }: { disabled: boolean; describedBy?: string }) {
  const { pending } = useFormStatus();
  return <button aria-describedby={describedBy} className={disabled ? "secondary-action shipment-confirmation-unavailable" : "primary-action"} type="submit" disabled={disabled || pending}>
    {pending ? "Confirming Shipment…" : "Confirm Shipment"}
  </button>;
}

export function ConfirmPhysicalPicksButton() {
  const { pending } = useFormStatus();
  return <button className="secondary-action" type="submit" disabled={pending}>
    {pending ? "Confirming Physical Picks…" : "Confirm Physical Picks"}
  </button>;
}
