export function invoicePdfFilename(invoiceNumber: string) {
  return `${invoiceNumber.replace(/[^a-z0-9_-]/gi, "-")}.pdf`;
}

export function invoiceEmailHref(invoiceNumber: string, recipientEmail?: string | null) {
  const subject = encodeURIComponent(`Invoice ${invoiceNumber}`);
  const body = encodeURIComponent(`Please find invoice ${invoiceNumber} attached.`);
  const recipient = encodeURIComponent(recipientEmail?.trim() ?? "").replace(/%40/g, "@");
  return `mailto:${recipient}?subject=${subject}&body=${body}`;
}

export function invoicePdfHref(invoiceId: string) {
  return `/api/invoices/${encodeURIComponent(invoiceId)}/pdf`;
}

