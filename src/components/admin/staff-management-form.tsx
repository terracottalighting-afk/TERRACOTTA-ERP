"use client";

import { useRef, useState, type FormEvent } from "react";
import { manageStaff, type StaffFormState } from "./staff-management-actions";
import { notifyPermissionsChanged } from "./permission-refresh";

type Operation = "deactivate" | "send-password-reset" | "resend-invitation" | "resend-password-setup";
const labels = {
  deactivate: "Deactivate Account",
  "send-password-reset": "Send Password Reset Email",
  "resend-invitation": "Resend Invitation",
  "resend-password-setup": "Resend Password Setup Link",
};

export function StaffManagementForm({ operation, target, person, enabled = true }: {
  operation: Operation; target: string; person: string; enabled?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<StaffFormState>({});
  const deactivate = operation === "deactivate";
  const label = labels[operation];
  const button = deactivate ? "danger-action" : "secondary-action";

  function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!enabled || pending) return;
    setResult({});
    dialog.current?.showModal();
  }

  async function perform() {
    const form = dialog.current?.closest("form");
    if (!form || !enabled || pending) return;
    const data = new FormData(form);
    dialog.current?.close();
    setPending(true);
    try {
      const response = await manageStaff({}, data);
      setResult(response);
      if (response.notice && deactivate) notifyPermissionsChanged();
    } catch {
      setResult({ error: "The action could not be confirmed. Refresh the account before retrying." });
    } finally {
      setPending(false);
    }
  }

  return <>
    {enabled && <form onSubmit={confirm} className="security-operation">
      <input type="hidden" name="operation" value={operation} />
      <input type="hidden" name="target" value={target} />
      {deactivate && <label>Deactivation Reason
        <input name="reason" maxLength={300} required pattern=".*\S.*" title="Enter a reason for deactivation." disabled={pending} />
      </label>}
      <button className={button} disabled={pending}>{pending ? "Processing…" : label}</button>
      <dialog ref={dialog} className="confirmation-dialog" aria-labelledby={operation + "-title"}>
        <div className="confirmation-dialog__content">
          <h2 id={operation + "-title"}>{label}?</h2>
          <p>{deactivate ? `Block ERP access for ${person}? Business records and account history will be retained.`
            : operation === "resend-password-setup" ? `Send a password setup link to ${person}?`
            : operation === "resend-invitation" ? `Send a new invitation to ${person}?` : `Send a password reset link to ${person}?`}</p>
          <div className="form-actions">
            <button type="button" className="secondary-action" onClick={() => dialog.current?.close()}>Cancel</button>
            <button type="button" className={button} onClick={perform}>{label}</button>
          </div>
        </div>
      </dialog>
    </form>}
    {result.error && <p className="form-error" role="alert">{result.error}</p>}
    {result.notice && <p role="status" className="role-save-notice">{result.notice}</p>}
  </>;
}
