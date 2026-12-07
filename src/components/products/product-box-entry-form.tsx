"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { parseProductBoxEntry, type ProductBoxSaveResult } from "@/lib/product-box-entry";
import { BoxMeasurementFields } from "./box-measurement-fields";
import { ProductEditorDraftGuard } from "./product-editor-draft-guard";

export function ProductBoxEntryForm({ action, cancelHref, children, sequence, setupFlow }: {
  action: (data: FormData) => Promise<ProductBoxSaveResult>;
  cancelHref: string;
  children: ReactNode;
  sequence: number;
  setupFlow?: boolean;
}) {
  const router = useRouter();
  const requiredHelpId = useId();
  const [pending, startTransition] = useTransition();
  const [navigating, setNavigating] = useState(false);
  const [error, setError] = useState("");
  const feedback = useRef<HTMLParagraphElement>(null);
  const saving = pending || navigating;
  const alternateSaveClass = setupFlow ? "primary-action" : "secondary-action secondary-action--light";

  function showError(message: string) {
    setError(message);
    requestAnimationFrame(() => feedback.current?.focus());
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const data = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
    const entry = parseProductBoxEntry(data);
    if (entry.error) {
      showError(entry.error);
      return;
    }
    setError("");
    startTransition(async () => {
      try {
        const result = await action(data);
        if ("error" in result) {
          showError(result.error);
          return;
        }
        setNavigating(true);
        router.replace(result.href);
      } catch {
        showError("Unable to save the box. Your entries are still here.");
      }
    });
  }

  return (
    <form className="customer-form product-editor-form product-box-entry-form" onSubmit={submit}>
      <ProductEditorDraftGuard section={`Box ${sequence}`} />
      {children}
      {error ? <p className="form-alert" ref={feedback} role="alert" tabIndex={-1}>{error}</p> : null}
      <fieldset>
        <legend>Add Box {sequence}</legend>
        <div className="form-grid">
          <label>Box No.<input readOnly value={`Box ${sequence}`} /></label>
          <label>Label<input autoComplete="off" name="new_box_label" placeholder="Optional box label" /></label>
          <BoxMeasurementFields prefix="new_" />
          <div>
            <label className="checkbox-label">
              <input aria-describedby={requiredHelpId} defaultChecked name="new_is_required_for_sale" type="checkbox" />
              Required Box
            </label>
            <small className="field-help" id={requiredHelpId}>Check if every complete product set needs this box.</small>
          </div>
          <label className="full-width-field">Notes<textarea name="new_notes" rows={3} /></label>
        </div>
      </fieldset>
      <div className="form-actions product-box-entry-actions">
        <div className="product-box-save-actions">
          <button className="primary-action" disabled={saving} name="box_action" type="submit" value="list">Save Box</button>
          <button className={alternateSaveClass} disabled={saving} name="box_action" type="submit" value="another">Save &amp; Add Another Box</button>
          <button className={alternateSaveClass} disabled={saving} name="box_action" type="submit" value="images">Save &amp; Continue to Images</button>
          <span className="sr-only" role="status">{saving ? "Saving box…" : ""}</span>
        </div>
        {saving
          ? <span aria-disabled="true" className="secondary-action secondary-action--light">Cancel</span>
          : <Link className="secondary-action secondary-action--light" href={cancelHref}>Cancel</Link>}
      </div>
    </form>
  );
}
