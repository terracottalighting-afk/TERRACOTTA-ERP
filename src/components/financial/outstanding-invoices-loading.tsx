"use client";

import { useLinkStatus } from "next/link";

export function OutstandingInvoicesLoading() {
  const { pending } = useLinkStatus();

  return <small role="status">{pending ? "Loading outstanding invoices…" : null}</small>;
}
