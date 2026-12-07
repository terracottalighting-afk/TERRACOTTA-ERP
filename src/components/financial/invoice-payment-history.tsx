import Link from "next/link";

import { ReverseInvoicePaymentForm } from "@/components/financial/record-payment-form";
import { developmentPaymentActorId } from "@/lib/invoice-payment-access";
import { dateLabel, money, paymentMethodLabel } from "@/lib/formatters";
import type { InvoicePaymentHistory as PaymentHistory } from "@/lib/invoice-payment-history";

export function InvoicePaymentHistory({ history, reversalAccess, reverseAction }: {
  history: PaymentHistory;
  reversalAccess: "staff" | "development" | null;
  reverseAction: (paymentId: string, previousError: string, data: FormData) => Promise<string>;
}) {
  return (
    <section className="dashboard-panel invoice-payment-history print-hidden" id="payment-history" aria-labelledby="invoice-payment-history-heading">
      <h2 id="invoice-payment-history-heading">Payment History</h2>
      {history.length === 0 ? <p>No customer payments have been recorded for this invoice.</p> : (
        <ul className="invoice-payment-history-list">
          {history.map(({ id, amount_applied, application_status, customer_payment: payment }) => payment && (
            <li key={id}>
              <div>
                <Link className="table-link" href={`/?module=payment-detail&payment=${payment.id}`}>{payment.payment_number}</Link>
                <strong>{money(Number(amount_applied))}</strong>
              </div>
              <dl className="invoice-payment-facts">
                <div><dt>Payment Date</dt><dd>{dateLabel(payment.payment_date)}</dd></div>
                <div><dt>Method</dt><dd>{paymentMethodLabel(payment.payment_method)}</dd></div>
                <div><dt>Reference</dt><dd>{payment.reference_number || "Not set"}</dd></div>
                <div><dt>Status</dt><dd>{application_status === "reversed" || payment.status === "voided" ? "Reversed" : "Applied"}</dd></div>
                {payment.memo?.trim() ? (
                  <div className="invoice-payment-internal-note"><dt>Internal Note</dt><dd className="preserve-lines">{payment.memo}</dd></div>
                ) : null}
              </dl>
              {payment.posted_by_user_id === developmentPaymentActorId ? <p>Recorded by Development test</p> : null}
              {payment.void_reason ? <p>Reversed {dateLabel(payment.voided_at)} · {payment.void_reason}</p> : null}
              {(reversalAccess === "staff" || (reversalAccess === "development" && payment.posted_by_user_id === developmentPaymentActorId))
                && application_status === "posted" && payment.status !== "voided" && payment.invoice_entry_request_id
                ? <ReverseInvoicePaymentForm action={reverseAction.bind(null, payment.id)} />
                : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
