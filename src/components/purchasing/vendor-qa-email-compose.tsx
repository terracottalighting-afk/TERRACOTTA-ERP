"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import type { VendorQaEmailDraft, VendorQaEmailState } from "@/lib/vendor-qa-email";

export function VendorQaEmailCompose({ action, draft, recipientHint, previewHref, composeHref, attachmentHref, filename, blocked }: {
  action: (state: VendorQaEmailState, formData: FormData) => Promise<VendorQaEmailState>;
  draft: VendorQaEmailDraft;
  recipientHint: string;
  previewHref: string;
  composeHref: string;
  attachmentHref: string;
  filename: string;
  blocked: string[];
}) {
  const [state, submit, pending] = useActionState(action, {});
  const [recipients, setRecipients] = useState(draft.recipients);
  const [subject, setSubject] = useState(draft.subject);
  const [message, setMessage] = useState(draft.message);
  const [confirmed, setConfirmed] = useState(false);

  return <form action={submit} className="qa-email-form">
    {blocked.map((reason) => <p key={reason} className="form-alert">{reason}</p>)}
    {state.error ? <p className="form-alert" role="alert">{state.error}</p> : null}
    {state.notice ? <p className="form-success" role="status">{state.notice}</p> : null}
    <fieldset disabled={pending || state.locked}>
      <legend>Message</legend>
      <label>Recipients<input name="recipient_email" type="email" multiple required autoComplete="off" aria-describedby="qa-recipient-hint" value={recipients} onChange={(event) => {
        setRecipients(event.target.value);
        setConfirmed(false);
      }} /></label>
      <p id="qa-recipient-hint" className="fieldset-note">{recipientHint} Separate multiple addresses with commas.</p>
      <label>Subject<input name="subject" required maxLength={200} value={subject} onChange={(event) => setSubject(event.target.value)} /></label>
      <div className="qa-email-message">
        <label htmlFor="qa-email-message">Message</label>
        <textarea id="qa-email-message" name="message" rows={6} maxLength={10000} value={message} onChange={(event) => setMessage(event.target.value)} />
      </div>
      <div className="qa-email-attachment">
        <strong>Attached PDF</strong>
        <a className="table-link" href={attachmentHref} target="_blank" rel="noopener">{filename}</a>
      </div>
      <label className="qa-email-confirm"><input name="confirmed" type="checkbox" value="yes" required checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} /> I reviewed the recipients and the attached PDF.</label>
    </fieldset>
    <div className="form-actions">
      {state.locked ? <a className="secondary-action secondary-action--light" href={composeHref}>Review Another Email</a> :
        <button className="primary-action" type="submit" disabled={pending || blocked.length > 0}>{pending ? "Sending..." : "Send Email"}</button>}
      <Link className="secondary-action secondary-action--light" href={previewHref}>{state.locked ? "Back to Report" : "Cancel"}</Link>
    </div>
  </form>;
}
