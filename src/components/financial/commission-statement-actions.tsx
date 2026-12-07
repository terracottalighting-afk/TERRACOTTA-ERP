"use client";

import Link from "next/link";
import { useActionState, useId, useRef, useState } from "react";

export function CommissionStatementActions({
  statementId, statementNumber, statementVersion, voidAction,
}: {
  statementId: string;
  statementNumber: string;
  statementVersion: string;
  voidAction: (previousError: string, data: FormData) => Promise<string>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const warningId = useId();
  const [action, setAction] = useState("payment");
  const [reason, setReason] = useState("");
  const [error, submit, pending] = useActionState(voidAction, "");
  const destination = action === "edit" ? "commission-statement-edit" : "commission-payment";

  return <>
    <select
      aria-label={`Action for commission statement ${statementNumber}`}
      onChange={(event) => setAction(event.target.value)}
      value={action}
    >
      <option value="payment">Make Payment</option>
      <option value="edit">Edit</option>
      <option value="void">Void</option>
    </select>
    {action === "void" ? (
      <button aria-label={`Void statement ${statementNumber}`} className="text-action text-action--button" onClick={() => dialog.current?.showModal()} type="button">Go</button>
    ) : (
      <Link
        aria-label={`${action === "edit" ? "Edit" : "Make payment for"} statement ${statementNumber}`}
        className="text-action"
        href={`/?module=${destination}&commission_payment=${encodeURIComponent(statementId)}`}
      >Go</Link>
    )}
    <dialog
      aria-describedby={warningId}
      aria-labelledby={titleId}
      className="confirmation-dialog"
      onCancel={(event) => { if (pending) event.preventDefault(); }}
      ref={dialog}
    >
      <form action={submit}>
        <div className="confirmation-dialog__content">
          <h2 id={titleId}>Void commission statement?</h2>
          <p id={warningId}>Voiding <strong>{statementNumber}</strong> returns eligible invoices to Ready for Commission so they can be included in a new statement.</p>
          <input name="commission_payment_id" type="hidden" value={statementId} />
          <input name="statement_version" type="hidden" value={statementVersion} />
          <div className="form-grid">
            <label className="form-grid-span">
              Reason for voiding
              <textarea maxLength={500} name="void_reason" onChange={(event) => setReason(event.target.value)} required value={reason} />
            </label>
          </div>
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <div className="form-actions">
            <button className="secondary-action secondary-action--light" disabled={pending} onClick={() => dialog.current?.close()} type="button">Cancel</button>
            <button className="danger-action" disabled={pending || !reason.trim()} type="submit">{pending ? "Voiding…" : "Confirm Void"}</button>
          </div>
        </div>
      </form>
    </dialog>
  </>;
}
