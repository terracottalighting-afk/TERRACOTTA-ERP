"use client";

import { useEffect, useState } from "react";

function noticeKey(invoiceId: string) {
  return `invoice-payment-notice:${invoiceId}`;
}

export function queueInvoicePaymentNotice(invoiceId: string, notice: string) {
  try {
    window.sessionStorage.setItem(noticeKey(invoiceId), notice);
  } catch {
    // The invoice and its payment history remain accessible without browser storage.
  }
}

export function InvoicePaymentNotice({ invoiceId }: { invoiceId: string }) {
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const key = noticeKey(invoiceId);
        const savedNotice = window.sessionStorage.getItem(key);
        if (savedNotice) {
          window.sessionStorage.removeItem(key);
          setNotice(savedNotice);
        }
      } catch {
        // Storage may be disabled by the browser.
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [invoiceId]);

  return <div role="status">{notice ? <p className="invoice-payment-notice">{notice}</p> : null}</div>;
}
