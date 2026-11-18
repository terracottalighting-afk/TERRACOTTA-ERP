"use client";

import { useRef, type MouseEvent } from "react";

export function ShippingPreparationSubmitButton() {
  const dialogRef = useRef<HTMLDialogElement>(null);

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    const form = event.currentTarget.form;
    const hasAllocatedItem = Array.from(
      form?.querySelectorAll<HTMLInputElement>(
        'input[name^="shipment_balance_"]',
      ) ?? [],
    ).some((input) => Number(input.value) > 0);

    if (hasAllocatedItem) return;

    event.preventDefault();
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
      <dialog
        aria-label="Allocation required"
        className="confirmation-dialog"
        ref={dialogRef}
      >
        <div className="confirmation-dialog__content">
          <p>
            Allocate a quantity and warehouse location for at least one item
            before downloading the Shipping Preparation List.
          </p>
          <div className="form-actions">
            <button
              className="primary-action"
              onClick={() => dialogRef.current?.close()}
              type="button"
            >
              OK
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
