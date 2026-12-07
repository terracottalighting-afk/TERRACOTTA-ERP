"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { label } from "@/lib/formatters";
import { PRODUCT_LIFECYCLE_CHOICES, PRODUCT_SELLABILITY_CHOICES, type ProductStatusAction } from "@/lib/product-lifecycle";
import { ProductSaveButton } from "./product-save-button";

type ProductLifecycleControlProps = {
  productId: string;
  status: string;
  sellability: string;
  saveAction: ProductStatusAction;
};

export function ProductLifecycleControl(props: ProductLifecycleControlProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button aria-haspopup="dialog" className="text-action text-action--button product-status-edit-link" onClick={() => setOpen(true)} type="button">
        Change Status
      </button>
      {open ? <ProductLifecycleDialog {...props} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function ProductLifecycleDialog({ productId, status, sellability, saveAction, onClose }: ProductLifecycleControlProps & { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const statusField = useRef<HTMLSelectElement>(null);
  const titleId = useId();
  const statusLabelId = useId();
  const sellabilityLabelId = useId();
  const errorId = useId();
  const [savedValues] = useState({ status, sellability });
  const [selectedStatus, setSelectedStatus] = useState(status);
  const [selectedSellability, setSelectedSellability] = useState(sellability);
  const [result, submit, pending] = useActionState(saveAction, null);
  const error = result && "error" in result ? result.error : null;

  useEffect(() => {
    dialog.current?.showModal();
    statusField.current?.focus();
  }, []);

  useEffect(() => {
    if (result && "saved" in result) dialog.current?.close();
  }, [result]);

  return (
    <dialog aria-labelledby={titleId} className="confirmation-dialog product-lifecycle-dialog" onCancel={(event) => {
      if (pending) event.preventDefault();
    }} onClose={onClose} ref={dialog}>
      <form action={submit} className="customer-form">
        <h3 id={titleId}>Change Product Status</h3>
        <input name="product_id" type="hidden" value={productId} />
        <input name="saved_status" type="hidden" value={savedValues.status} />
        <input name="saved_sellability_status" type="hidden" value={savedValues.sellability} />
        <div className="form-grid">
          <label className="full-width-field">
            <span id={statusLabelId}>Lifecycle Status</span>
            <select
              aria-describedby={error ? errorId : undefined}
              aria-labelledby={statusLabelId}
              disabled={pending}
              name="status"
              onChange={(event) => setSelectedStatus(event.target.value)}
              ref={statusField}
              required
              value={selectedStatus}
            >
              {PRODUCT_LIFECYCLE_CHOICES.map((choice) => <option key={choice} value={choice}>{label(choice)}</option>)}
              {savedValues.status === "deleted" ? <option value="deleted">Deleted</option> : null}
            </select>
          </label>
          <label className="full-width-field">
            <span id={sellabilityLabelId}>Sellability</span>
            <select
              aria-describedby={error ? errorId : undefined}
              aria-labelledby={sellabilityLabelId}
              disabled={pending}
              name="sellability_status"
              onChange={(event) => setSelectedSellability(event.target.value)}
              required
              value={selectedSellability}
            >
              {PRODUCT_SELLABILITY_CHOICES.map((choice) => <option key={choice} value={choice}>{label(choice)}</option>)}
            </select>
          </label>
        </div>
        {error ? <p className="form-alert" id={errorId} role="alert">{error}</p> : null}
        <div className="form-actions">
          <ProductSaveButton label="Save" pendingLabel="Saving…" />
          <button className="secondary-action secondary-action--light" disabled={pending} onClick={() => dialog.current?.close()} type="button">Cancel</button>
        </div>
      </form>
    </dialog>
  );
}
