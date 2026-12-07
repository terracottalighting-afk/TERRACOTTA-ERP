"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode, type SubmitEvent } from "react";

export type InventorySaveResult = { href: string } | { error: string };

export function InventorySaveForm({ action, children, formId, returnHref }: {
  action: (data: FormData) => Promise<InventorySaveResult>;
  children: ReactNode;
  formId: string;
  returnHref: string;
}) {
  const router = useRouter();
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    if (event.defaultPrevented) return;
    event.preventDefault();
    if (inFlight.current) return;

    const data = new FormData(event.currentTarget, event.nativeEvent.submitter);
    inFlight.current = true;
    setPending(true);
    setError(null);
    try {
      const result = await action(data);
      if ("href" in result) {
        router.push(result.href);
        return;
      }
      setError(result.error);
    } catch {
      setError("The save could not be confirmed. Check your connection and try again.");
    }
    inFlight.current = false;
    setPending(false);
  }

  return (
    <form aria-busy={pending} aria-label="Inventory balances" className="customer-form product-editor-form" id={formId} method="post" onSubmit={handleSubmit}>
      <fieldset aria-label="Inventory inputs" className="inventory-save-fields" disabled={pending}>
        {children}
      </fieldset>
      {error ? <p className="form-alert" role="alert">{error} Your entered values are still here.</p> : null}
      {pending ? <p className="fieldset-note" role="status">Saving inventory balances…</p> : null}
      <div className="form-actions">
        <button className="primary-action" disabled={pending} type="submit">
          {pending ? "Saving inventory…" : "Save Inventory / Locations"}
        </button>
        {pending ? <span className="secondary-action secondary-action--light" aria-disabled="true">Cancel</span> : (
          <Link className="secondary-action secondary-action--light" href={returnHref}>Cancel</Link>
        )}
      </div>
    </form>
  );
}
