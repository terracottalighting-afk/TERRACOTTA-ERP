"use client";

import { useState } from "react";

export function VendorPurchaseOrderDocumentControls({ canEmail,delivery, orderNumber, recipientEmail, verify }: {
  canEmail:boolean;delivery?:string; orderNumber: string; recipientEmail: string | null; verify: (email:boolean) => Promise<boolean>;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function distribute(email: boolean) {
    if (email) return setError("External email is disabled during employee testing.");
    if (pending) return;
    setPending(true);
    setError("");
    try {
      if (!await verify(email)) {
        setError("This PO changed or its totals could not be verified. Reload and review before continuing.");
        return;
      }
      if (email) {
        const subject = encodeURIComponent(`Purchase Order ${orderNumber}`);
        const body = encodeURIComponent(`Please find purchase order ${orderNumber} attached.`);
        window.location.href = `mailto:${recipientEmail ?? ""}?subject=${subject}&body=${body}`;
      } else window.print();
    } catch {
      setError("Could not verify the PO. Reload and try again.");
    } finally {
      setPending(false);
    }
  }
  return <div className="record-hero-actions print-hidden">{delivery==="email" && <small>Save the PO PDF and attach it to the email draft.</small>}
    <button disabled={pending} className="primary-action" onClick={() => distribute(false)} type="button">Download PO</button>
    {canEmail && <button disabled className="secondary-action" onClick={() => distribute(true)} type="button">Email PO</button>}
    {error && <span role="alert">{error}</span>}
  </div>;
}
