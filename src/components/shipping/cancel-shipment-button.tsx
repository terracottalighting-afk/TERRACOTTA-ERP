"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState, type FormEvent } from "react";

export function CancelShipmentButton({
  cancelAction,
  orderId,
  shipmentId,
  shipmentNumber,
}: {
  cancelAction: (formData: FormData) => Promise<{ error: string } | { redirectTo: string }>;
  orderId: string;
  shipmentId: string;
  shipmentNumber: string;
}) {
  const router = useRouter();
  const titleId = useId();
  const descriptionId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const keep = useRef<HTMLButtonElement>(null);
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setPending(true);
    setError("");
    try {
      const result = await cancelAction(new FormData(event.currentTarget));
      if ("redirectTo" in result) {
        router.replace(result.redirectTo);
        return;
      }
      setError(result.error);
    } catch {
      setError("The cancellation result could not be confirmed. Check the shipment before retrying.");
    }
    submitting.current = false;
    setPending(false);
    keep.current?.focus();
  }

  return (
    <>
      <button
        aria-haspopup="dialog"
        className="danger-action"
        onClick={() => {
          setError("");
          dialog.current?.showModal();
          keep.current?.focus();
        }}
        ref={trigger}
        type="button"
      >
        Cancel Shipment
      </button>
      <dialog
        aria-describedby={descriptionId}
        aria-labelledby={titleId}
        className="confirmation-dialog cancel-shipment-dialog"
        onCancel={(event) => { if (submitting.current) event.preventDefault(); }}
        onClose={() => trigger.current?.focus()}
        ref={dialog}
        role="alertdialog"
      >
        <form aria-busy={pending} className="confirmation-dialog__content" method="post" onSubmit={submit}>
          <h2 id={titleId}>Cancel pending shipment?</h2>
          <p id={descriptionId}>
            This will delete shipment <strong>{shipmentNumber}</strong> and its draft packing list and planned picks.
            Its shipment allocations will be released. The customer order will remain.
          </p>
          <input name="order_id" type="hidden" value={orderId} />
          <input name="shipment_id" type="hidden" value={shipmentId} />
          {error && <p className="form-alert" role="alert">{error}</p>}
          <div className="form-actions">
            <button
              aria-disabled={pending}
              className="secondary-action secondary-action--light"
              onClick={() => { if (!submitting.current) dialog.current?.close(); }}
              ref={keep}
              type="button"
            >
              Keep Shipment
            </button>
            <button aria-disabled={pending} className="danger-action" type="submit">
              {pending ? "Cancelling Shipment…" : "Cancel Shipment"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
