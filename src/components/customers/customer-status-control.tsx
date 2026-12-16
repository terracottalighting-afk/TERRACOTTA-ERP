"use client";

import { useUnsavedChanges } from "@/components/ui/use-unsaved-changes";

import { startTransition, useActionState, useEffect, useId, useRef, useState } from "react";
import { label } from "@/lib/formatters";

export type CustomerStatusResult = { saved: true } | { error: string };

type CustomerStatusControlProps = {
  accountName: string;
  accountNumber: string | null;
  status: string;
  options: { id: string; name: string }[];
  saveAction: (previous: CustomerStatusResult | null, data: FormData) => Promise<CustomerStatusResult>;
};

export function CustomerStatusControl(props: CustomerStatusControlProps) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return <>
    <button ref={trigger} aria-haspopup="dialog" className="text-action text-action--button customer-status-trigger" onClick={() => setOpen(true)} type="button">Change Status</button>
    {open ? <CustomerStatusDialog {...props} onClose={() => { setOpen(false); trigger.current?.focus(); }} /> : null}
  </>;
}

function CustomerStatusDialog({ accountName, accountNumber, status, options, saveAction, onClose }: CustomerStatusControlProps & { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const statusField = useRef<HTMLSelectElement>(null);
  const submitting = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const { canDiscard } = useUnsavedChanges(form, submitting);
  const titleId = useId();
  const errorId = useId();
  const [selectedStatus, setSelectedStatus] = useState(status);
  const [result, submit, pending] = useActionState(saveAction, null);
  const error = result && "error" in result ? result.error : null;

  useEffect(() => {
    dialog.current?.showModal();
    statusField.current?.focus();
  }, []);

  useEffect(() => {
    if (pending) return;
    submitting.current = false;
    if (result && "saved" in result) dialog.current?.close();
    else if (result) statusField.current?.focus();
  }, [result, pending]);

  return <dialog aria-labelledby={titleId} className="confirmation-dialog customer-status-dialog" onCancel={(event) => {
    if (!canDiscard()) event.preventDefault();
  }} onClose={onClose} ref={dialog}>
    <div className="erp-form-page compact-editor">
    <form ref={form} className="confirmation-dialog__content customer-form" onSubmit={event => {
      event.preventDefault();
      if (submitting.current || !options.length) return;
      submitting.current = true;
      const data = new FormData(event.currentTarget);
      startTransition(() => submit(data));
    }}>
      <h2 id={titleId}>Change Account Status</h2>
      <p><strong>{accountName}</strong>{accountNumber && " · " + accountNumber}</p>
      <p>Current status · {options.find(option => option.id === status)?.name ?? label(status)}</p>
      <div className="form-grid">
        <label className="full-width-field">
          New Status
          <select aria-invalid={!!error} aria-describedby={error ? errorId : undefined} disabled={pending} name="status" onChange={(event) => setSelectedStatus(event.target.value)} ref={statusField} required value={selectedStatus}>
            {!options.some((option) => option.id === status) ? <option disabled value={status}>{label(status)}</option> : null}
            {options.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
          </select>
          {error ? <span className="erp-field-error" id={errorId} role="alert">{error}</span> : null}
        </label>
      </div>
      {options.length === 0 ? <p>Account status options could not be loaded. Reload the account and try again.</p> : null}
      <div className="form-actions erp-form-actions">
        <button aria-busy={pending || undefined} className="primary-action" disabled={pending || options.length === 0} type="submit">{pending ? "Saving…" : "Update Status"}</button>
        <button className="secondary-action secondary-action--light" disabled={pending} onClick={() => { if (canDiscard()) dialog.current?.close(); }} type="button">Cancel</button>
      </div>
    </form>
    </div>
  </dialog>;
}
