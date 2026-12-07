export function CreditMemoDocumentControls({ creditMemoId, creditMemoNumber, recipientEmail }: {
  creditMemoId: string;
  creditMemoNumber: string;
  recipientEmail?: string | null;
}) {
  const subject = encodeURIComponent(`Credit Memo ${creditMemoNumber}`);
  const body = encodeURIComponent(`Please find credit memo ${creditMemoNumber} attached.`);
  const recipient = encodeURIComponent(recipientEmail ?? "").replace(/%40/g, "@");

  return (
    <div className="credit-memo-document-actions">
      <a className="primary-action" href={`/api/credit-memos/${encodeURIComponent(creditMemoId)}/pdf`}>Download Credit Memo</a>
      <a aria-describedby="credit-memo-email-note" className="secondary-action secondary-action--light" href={`mailto:${recipient}?subject=${subject}&body=${body}`}>Email Credit Memo</a>
      <p className="credit-memo-email-note" id="credit-memo-email-note">Email opens a draft. Attach the downloaded PDF before sending.</p>
    </div>
  );
}
