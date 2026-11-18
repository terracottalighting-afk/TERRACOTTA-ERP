"use client";

import { forwardRef } from "react";

export const ShipmentAllocationDialog = forwardRef<
  HTMLDialogElement,
  { message: string }
>(function ShipmentAllocationDialog({ message }, ref) {
  return (
    <dialog
      aria-label="Shipment allocation needs attention"
      className="confirmation-dialog"
      ref={ref}
    >
      <div className="confirmation-dialog__content">
        <p>{message}</p>
        <div className="form-actions">
          <button
            className="primary-action"
            onClick={(event) =>
              event.currentTarget.closest("dialog")?.close()
            }
            type="button"
          >
            OK
          </button>
        </div>
      </div>
    </dialog>
  );
});
