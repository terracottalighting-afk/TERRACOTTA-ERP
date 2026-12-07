"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode, type SubmitEvent } from "react";

import { invoiceDraftHref, invoiceDraftFromForm, readInvoiceDraftQuery } from "@/lib/invoice-setup-draft";

export function InvoiceSetupForm({
  action,
  children,
  draftHref,
  packingListId,
}: {
  action: (formData: FormData) => void | Promise<void>;
  children: ReactNode;
  draftHref: string;
  packingListId: string;
}) {
  const router = useRouter();
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("module") !== "invoice-create" || params.get("packing_list") !== packingListId) return;
    const draft = readInvoiceDraftQuery(params);
    // Browser Back can reuse a cached setup view from before submission.
    if (draft.invoice_date && invoiceDraftHref("invoice-create", packingListId, draft) !== draftHref) {
      router.refresh();
    }
  }, [draftHref, packingListId, router]);

  function rememberDraft(event: SubmitEvent<HTMLFormElement>) {
    // Keep the submitted values on the setup history entry for browser Back.
    const draft = invoiceDraftFromForm(new FormData(event.currentTarget));
    window.history.replaceState(null, "", invoiceDraftHref("invoice-create", packingListId, draft));
  }

  return (
    <form action={action} className="customer-form invoice-create-form" onSubmit={rememberDraft}>
      {children}
    </form>
  );
}
