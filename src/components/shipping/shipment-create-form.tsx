"use client";
import { submitTest } from "@/lib/test-submit";

import { createContext, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { money, numberFormatter } from "@/lib/formatters";
import { shipmentTrackingReference } from "@/lib/order-shipping-policy";
import { reviewShipmentAllocation, type ShipmentPickProgress } from "./shipment-allocation-validation";
import { ShipmentPickProgressText } from "./shipment-pick-progress";

export type ShipmentCreationFailure = { error: string; itemErrors?: Record<string, string> };
export type ShipmentCreationResult = ShipmentCreationFailure | { redirectTo: string };

function readShipmentDraft(form: HTMLFormElement, allowPartialShipping: boolean) {
  const useCustomerCarrier = form.querySelector<HTMLInputElement>('[name="use_customer_carriers"]')?.checked;
  const selection = form.querySelector<HTMLSelectElement>(useCustomerCarrier ? '[name="customer_carrier_selection"]' : '[name="freight_carrier_id"]');
  const option = selection?.selectedOptions[0];
  const fieldValue = (name: string) => form.querySelector<HTMLInputElement>(`[name="${name}"]`)?.value.trim() ?? "";
  const freightCost = fieldValue("freight_cost");
  const carrier = option?.dataset.carrierName;
  const freight = form.querySelector<HTMLInputElement>("[data-shipment-freight-type]")?.dataset;
  const reference = shipmentTrackingReference({
    shipping_type: freight?.shippingType,
    master_tracking_number: fieldValue("master_tracking_number"),
    pro_number: fieldValue("pro_number"),
    bol_number: fieldValue("bol_number"),
  });

  return {
    ...reviewShipmentAllocation(form, allowPartialShipping),
    carrier, freightType: freight?.shipmentFreightType, pickup: freight?.shippingType === "will_call", reference,
    freightCost: freightCost === "" ? null : Number(freightCost),
  };
}

const ShipmentFormContext = createContext<{
  pending: boolean;
  itemErrors: Record<string, string>;
  draft: ReturnType<typeof readShipmentDraft> | null;
}>({ pending: false, itemErrors: {}, draft: null });

export function ShipmentCreateForm({ action, allowPartialShipping, children }: {
  action: (data: FormData) => Promise<ShipmentCreationResult>;
  allowPartialShipping: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const reviewFrame = useRef(0);
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<ShipmentCreationFailure | null>(null);
  const [draft, setDraft] = useState<ReturnType<typeof readShipmentDraft> | null>(null);

  useEffect(() => {
    reviewFrame.current = requestAnimationFrame(() => {
      if (formRef.current) setDraft(readShipmentDraft(formRef.current, allowPartialShipping));
    });
    return () => cancelAnimationFrame(reviewFrame.current);
  }, [allowPartialShipping]);

  function updateReview() {
    setFailure(null);
    cancelAnimationFrame(reviewFrame.current);
    // Carrier controls are conditional. Read their committed values after the change renders.
    reviewFrame.current = requestAnimationFrame(() => {
      if (formRef.current) setDraft(readShipmentDraft(formRef.current, allowPartialShipping));
    });
  }

  function showFailure(form: HTMLFormElement, result: ShipmentCreationFailure) {
    setFailure(result);
    const line = Object.keys(result.itemErrors ?? {})[0];
    const row = line ? form.querySelector(`[data-shipment-pick-line="${CSS.escape(line)}"]`) : null;
    const picker = row?.querySelector("details");
    if (picker) picker.open = true;
    requestAnimationFrame(() => {
      (row?.querySelector<HTMLInputElement>('[name^="shipment_balance_"]') ?? form.querySelector<HTMLElement>("[data-shipment-create-error]"))?.focus();
    });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const form = event.currentTarget;
    const submittedDraft = readShipmentDraft(form, allowPartialShipping);
    if (submittedDraft.failure) {
      showFailure(form, submittedDraft.failure);
      return;
    }
    setFailure(null);
    if (!form.reportValidity()) return;

    const data = new FormData(form);
    submitting.current = true;
    setPending(true);
    let result: ShipmentCreationResult;
    try {
      result = data.has("order_id") && !data.has("shipment_id") ? await submitTest("shipment",data) : await action(data);
    } catch {
      result = { error: "The shipment response could not be received. Check the order for a pending shipment before retrying." };
    }
    if ("redirectTo" in result) {
      router.replace(result.redirectTo);
      return;
    }
    showFailure(form, result);
    submitting.current = false;
    setPending(false);
  }

  const itemErrors = failure?.itemErrors ?? (draft?.rows.length ? draft.failure?.itemErrors : null) ?? {};
  return <ShipmentFormContext.Provider value={{ pending, itemErrors, draft }}>
    <form ref={formRef} className="customer-form" aria-busy={pending} method="post" noValidate onChange={updateReview} onSubmit={submit}>
      <p className="shipment-create-error form-alert" data-shipment-create-error role="alert" tabIndex={-1}>{failure?.error}</p>
      {children}
    </form>
  </ShipmentFormContext.Provider>;
}

function ShipmentPickError({ lineId }: { lineId: string }) {
  const message = useContext(ShipmentFormContext).itemErrors[lineId];
  return <p className="shipment-pick-error" id={`shipment-pick-error-${lineId}`} role="alert">{message}</p>;
}

export function ShipmentPickControl({ lineId, available, initialProgress, hasLocations }: {
  lineId: string;
  available: number;
  initialProgress: ShipmentPickProgress;
  hasLocations: boolean;
}) {
  const { draft } = useContext(ShipmentFormContext);
  const liveProgress = draft?.progressByLine.get(lineId);
  const progress = liveProgress ?? initialProgress;
  return <>
    {hasLocations ? <details className="shipment-pick-toggle">
      <summary aria-controls={"shipment-pick-panel-" + lineId}>
        <span className="shipment-pick-open-label">{progress.hasPicks ? "Edit Qty and Locations" : "Allocate Qty and Locations"}</span>
        <span className="shipment-pick-close-label">Hide Qty and Locations</span>
      </summary>
    </details> : <span>Set up packing boxes before shipping</span>}
    <small className="shipment-pick-available" aria-live="polite">
      <ShipmentPickProgressText progress={progress} emptyLabel={numberFormatter.format(available) + " available"} limit={available} />
      {liveProgress?.changed ? <span className="shipment-pick-unsaved">Unsaved changes</span> : null}
    </small>
    <ShipmentPickError lineId={lineId} />
  </>;
}

export function ShipmentCreateSubmit() {
  const { pending, draft } = useContext(ShipmentFormContext);
  const disabled = pending || !draft || Boolean(draft.failure);
  return <button aria-describedby="shipment-draft-status shipment-save-destination" className="primary-action" disabled={disabled} type="submit">
    {pending ? "Saving Pending Shipment…" : "Save Pending Shipment"}
  </button>;
}

export function ShipmentDraftReview() {
  const { draft } = useContext(ShipmentFormContext);
  return <section className="shipment-draft-review" aria-labelledby="shipment-draft-review-title">
    <h3 id="shipment-draft-review-title">Shipment draft review</h3>
    <dl className="shipment-draft-freight">
      <div><dt>Carrier</dt><dd>{draft?.carrier || "Not set"}</dd></div>
      <div><dt>Freight type</dt><dd>{draft?.freightType || "Not set"}</dd></div>
      <div><dt>{draft?.reference?.label ?? "Tracking"}</dt><dd>{draft?.reference?.value ?? (draft?.pickup ? "Not required" : "Not set")}</dd></div>
      <div><dt>Freight cost</dt><dd>{draft?.freightCost != null ? money(draft.freightCost) : <>
        Not set <small className="fieldset-note">(saves as {money(0)})</small>
      </>}</dd></div>
    </dl>
    {draft?.rows.length ? <table className="shipment-draft-picks" aria-label="Selected picks" role="table">
      <thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">SKU</th><th scope="col" role="columnheader">Box type</th><th scope="col" role="columnheader">Location</th><th scope="col" role="columnheader">Planned pick qty</th></tr></thead>
      <tbody role="rowgroup">{draft.rows.map((row) => <tr key={row.field} role="row">
        <th scope="row" role="rowheader">{row.sku}</th><td role="cell">{row.box}</td><td role="cell">{row.location}</td><td role="cell">{numberFormatter.format(row.quantity)}</td>
      </tr>)}</tbody>
    </table> : null}
    <p className="shipment-draft-totals" aria-live="polite">
      <span>Total planned <strong>{numberFormatter.format(draft?.totalPicked ?? 0)}</strong> boxes / unboxed units</span>
      <span>Shipment units <strong>{numberFormatter.format(draft?.shipmentUnits ?? 0)}</strong></span>
    </p>
    <p className="fieldset-note" id="shipment-draft-status">
      {!draft?.rows.length ? "Enter a pick quantity at a warehouse location to create the shipment."
        : draft.failure ? "Review the pick errors beside the affected items before creating the shipment." : null}
    </p>
  </section>;
}
