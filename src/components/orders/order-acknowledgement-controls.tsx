"use client";

export function OrderAcknowledgementControls({
  orderNumber,
  recipientEmail,
}: {
  orderNumber: string;
  recipientEmail?: string | null;
}) {
  const subject = encodeURIComponent(`Order Status ${orderNumber}`);
  const body = encodeURIComponent(
    `Please find the order status for ${orderNumber} attached.`,
  );
  const mailto = `mailto:${recipientEmail ?? ""}?subject=${subject}&body=${body}`;

  return (
    <div className="record-hero-actions print-hidden">
      <button className="primary-action" onClick={() => window.print()} type="button">
        Print / Save PDF
      </button>
      <a className="secondary-action" href={mailto}>
        Open email draft
      </a>
      <small className="order-document-email-note">Save the PDF, then attach it to the email draft before sending.</small>
    </div>
  );
}
