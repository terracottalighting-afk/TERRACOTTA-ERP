"use client";

import { useRef, useState, type MouseEvent } from "react";
import { ShipmentAllocationDialog } from "./shipment-allocation-dialog";
import { validateShipmentAllocationForm } from "./shipment-allocation-validation";

export function ShippingPreparationSubmitButton() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [dialogMessage, setDialogMessage] = useState("");

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    const form = event.currentTarget.form;
    const validation = validateShipmentAllocationForm(form);

    if (validation.hasAllocation && !validation.error) return;

    event.preventDefault();
    setDialogMessage(
      validation.error ??
        "Allocate a quantity and warehouse location for at least one item before downloading the Shipping Preparation List.",
    );
    dialogRef.current?.showModal();
  };

  return (
    <>
      <button
        className="text-action text-action--button shipping-prepare-list-link"
        name="shipment_creation_destination"
        onClick={handleClick}
        type="submit"
        value="preparation_list"
      >
        Download Shipping Prepare List
      </button>
      <ShipmentAllocationDialog message={dialogMessage} ref={dialogRef} />
    </>
  );
}
