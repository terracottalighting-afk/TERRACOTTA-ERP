"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { label } from "@/lib/formatters";

export type CustomerStatusResult = { saved: true } | { error: string };

type CustomerStatusControlProps = {
  status: string;
  options: { id: string; name: string }[];
  saveAction: (previous: CustomerStatusResult | null, data: FormData) => Promise<CustomerStatusResult>;
};

export function CustomerStatusControl(props: CustomerStatusControlProps) {
  const [open, setOpen] = useState(false);
  return <>
    <button aria-haspopup="dialog" className="text-action text-action--button customer-status-trigger" onClick={() => setOpen(true)} type="button">Change Status</button>
    {open ? <CustomerStatusDialog {...props} onClose={() => setOpen(false)} /> : null}
  </>;
}

function CustomerStatusDialog({ status, options, saveAction, onClose }: CustomerStatusControlProps & { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const statusField = useRef<HTMLSelectElement>(null);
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
    if (result && "saved" in result) dialog.current?.close();
  }, [result]);

  return <dialog aria-labelledby={titleId} className="confirmation-dialog customer-status-dialog" onCancel={(event) => {
    if (pending) event.preventDefault();
  }} onClose={onClose} ref={dialog}>
    <form action={submit} className="confirmation-dialog__content customer-form">
      <h2 id={titleId}>Change Account Status</h2>
      <div className="form-grid">
        <label className="full-width-field">
          Account Status
          <select aria-describedby={error ? errorId : undefined} disabled={pending} name="status" onChange={(event) => setSelectedStatus(event.target.value)} ref={statusField} required value={selectedStatus}>
            {!options.some((option) => option.id === status) ? <option disabled value={status}>{label(status)}</option> : null}
            {options.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
          </select>
        </label>
      </div>
      {error ? <div className="form-alert" id={errorId} role="alert">{error}</div> : null}
      {options.length === 0 ? <p>Account status options could not be loaded. Reload the account and try again.</p> : null}
      <div className="form-actions">
        <button aria-busy={pending || undefined} className="primary-action" disabled={pending || options.length === 0} type="submit">{pending ? "Saving…" : "Save"}</button>
        <button className="secondary-action secondary-action--light" disabled={pending} onClick={() => dialog.current?.close()} type="button">Cancel</button>
      </div>
    </form>
  </dialog>;
}
