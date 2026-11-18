"use client";

import { useRef, useState, type MouseEvent } from "react";
import { useFormStatus } from "react-dom";
import { ShipmentAllocationDialog } from "./shipment-allocation-dialog";
import { validateShipmentAllocationForm } from "./shipment-allocation-validation";

export function ShipmentSubmitButton() {
  const { pending } = useFormStatus();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [dialogMessage, setDialogMessage] = useState("");

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    const validation = validateShipmentAllocationForm(event.currentTarget.form);
    if (!validation.error) return;

    event.preventDefault();
    setDialogMessage(validation.error);
    dialogRef.current?.showModal();
  };

  return (
    <>
      <button
        className="primary-action"
        disabled={pending}
        onClick={handleClick}
        type="submit"
      >
        {pending
          ? "Creating Shipment..."
          : "Create Pending Shipment and Packing List"}
      </button>
      <ShipmentAllocationDialog message={dialogMessage} ref={dialogRef} />
    </>
  );
}
