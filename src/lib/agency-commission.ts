type CommissionInvoiceStatus = { payment_status: string; invoice_status: string; commission_payable: boolean };
type CommissionBalance = { commission_status: string; commission_amount: number; paid_amount: number };

export type PendingCommissionInvoice = {
  id: string;
  number: string;
  customer: string;
  invoiceAmount: number;
  commissionPayableCents: number;
};

export function pendingCommissionCents(invoice: CommissionInvoiceStatus | undefined, snapshots: CommissionBalance[], hasActiveStatement: boolean) {
  if (invoice?.payment_status !== "paid" || invoice.invoice_status === "void" || !invoice.commission_payable || hasActiveStatement) return 0;

  return snapshots.reduce((sum, snapshot) => {
    if (snapshot.commission_status !== "commission_ready") return sum;
    const remainingCents = Math.round(Number(snapshot.commission_amount) * 100) - Math.round(Number(snapshot.paid_amount) * 100);
    return sum + Math.max(0, remainingCents);
  }, 0);
}
