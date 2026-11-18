"use client";

export function CancelShipmentButton({
  cancelAction,
}: {
  cancelAction: (formData: FormData) => void | Promise<void>;
}) {
  return (
    <button
      className="danger-action"
      formAction={cancelAction}
      onClick={(event) => {
        if (
          !window.confirm(
            "Cancel this pending shipment? Its draft packing list and allocations will be permanently removed so a new shipment can be started.",
          )
        ) {
          event.preventDefault();
        }
      }}
      type="submit"
    >
      Cancel Shipment
    </button>
  );
}
