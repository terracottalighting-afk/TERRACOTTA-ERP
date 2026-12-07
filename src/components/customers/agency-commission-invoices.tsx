"use client";

import Link from "next/link";
import { useState } from "react";
import { CommissionBaseBreakdown } from "@/components/customers/commission-base-breakdown";
import { CommissionInvoiceExpandableRow } from "@/components/customers/commission-invoice-expandable-row";
import { AgencyLocalListPagination, useAgencyLocalPaging } from "@/components/customers/agency-local-paging";
import { commissionStatementStatusLabel, dateLabel, numberFormatter } from "@/lib/formatters";

export type CommissionInvoice = { balance_due: number | null; brand_name_snapshot: string; commission_payable: boolean; customer_name_snapshot: string; id: string; invoice_date: string; invoice_number: string; invoice_status: string; payment_status: string; total_amount: number | null; subtotal_amount: number; freight_amount: number; dropship_fee_amount: number; tax_amount: number };
export type CommissionStatementReference = { id: string; commission_payment_number: string; status: string };
const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const labelize = (value: string) => value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

type CommissionInvoiceRow = {
  invoiceId: string;
  amount: number;
  base: number;
  hasActiveStatement: boolean;
  invoice: CommissionInvoice | undefined;
  invoiceAmount: number;
  originalBase: number;
  percent: number;
  purchaseOrder: string;
  repName: string | null;
  orderRepName: string | null;
  readyForCommission: boolean;
  status: string;
  statements: CommissionStatementReference[];
  territoryLabel: string;
};

export function PaidCommissionInvoiceForm({ agencyId, rows, action }: {
  agencyId: string;
  rows: CommissionInvoiceRow[];
  action: (formData: FormData) => void | Promise<void>;
}) {
  const paging = useAgencyLocalPaging();
  const [excluded, setExcluded] = useState<string[]>([]);
  const page = paging.page(rows);
  const selected = rows.filter((row) => row.readyForCommission && !excluded.includes(row.invoiceId));

  return <form action={action}>
    <input name="agency_id" type="hidden" value={agencyId} />
    {selected.map((row) => <input key={row.invoiceId} name="customer_invoice_ids" type="hidden" value={row.invoiceId} />)}
    <div className="section-title">
      <div><h3>Paid Invoices</h3><p>Review eligible invoices and choose which to include on the statement.</p></div>
      <div className="section-actions agency-section-actions">
        <span role="status">{numberFormatter.format(selected.length)} selected{page.totalPages > 1 ? " across all pages" : ""}</span>
        <button className="primary-action" disabled={!selected.length} type="submit">Create Commission Statement</button>
      </div>
    </div>
    <CommissionInvoiceTable rows={page.rows} selection={(row) =>
      row.readyForCommission && row.invoice ? <input
        aria-label={`Select ${row.invoice.invoice_number}`}
        checked={!excluded.includes(row.invoiceId)}
        onChange={(event) => {
          const checked = event.target.checked;
          setExcluded((ids) => checked ? ids.filter((id) => id !== row.invoiceId) : [...ids, row.invoiceId]);
        }}
        type="checkbox"
      /> : null} />
    <AgencyLocalListPagination noun="invoices" page={page} paging={paging} />
  </form>;
}

export function CommissionInvoiceTable({ rows, selection }: {
  rows: CommissionInvoiceRow[];
  selection?: (row: CommissionInvoiceRow) => React.ReactNode;
}) {
  if (!rows.length) return <p className="fieldset-note">No invoices match this list.</p>;

  const isPaidTable = Boolean(selection);
  return <div aria-label={isPaidTable ? "Paid invoice table" : "Commission invoice table"} className="table-wrap agency-table-wrap" role="region" tabIndex={0}><table className="data-table agency-table">
    <thead><tr>
      {isPaidTable ? <th aria-label="Expand or select invoice" /> : null}
      <th>Invoice</th>{isPaidTable ? <th>PO #</th> : null}
      <th>Customer</th><th>Invoice Date</th><th>Brand</th>
      {isPaidTable ? <th className="agency-number">Invoice Amount</th> : <><th>Territory</th><th>Commission Rep</th></>}
      {!isPaidTable ? <><th>Customer Payment</th><th className="agency-number">Balance Due</th></> : null}
      <th className="agency-number">Commission Base</th><th className="agency-number">Rate</th><th className="agency-number">Commission</th><th>{isPaidTable ? "Status" : "Commission Status"}</th><th>Statement</th>
    </tr></thead>
    <tbody>{rows.map((row) => {
      const key = row.invoiceId;
      const cells = <>
      <td>{row.invoice ? <Link className="table-link" href={`/?module=invoice-document&invoice=${row.invoice.id}`}>{row.invoice.invoice_number}</Link> : "Invoice not found"}</td>
      {isPaidTable ? <td>{row.purchaseOrder}</td> : null}
      <td>{row.invoice?.customer_name_snapshot ?? "Not set"}</td>
      <td>{dateLabel(row.invoice?.invoice_date)}</td>
      <td>{row.invoice?.brand_name_snapshot ?? "Not set"}</td>
      {isPaidTable ? <td className="agency-number">{currency.format(row.invoiceAmount)}</td> : <><td>{row.territoryLabel}</td><td>
        {row.repName ?? "No rep on commission snapshot"}
        {row.orderRepName && row.orderRepName !== row.repName ? <small className="agency-table-note">{row.orderRepName} on order</small> : null}
      </td></>}
      {!isPaidTable ? <><td>{row.invoice ? labelize(row.invoice.payment_status) : "Not set"}</td><td className="agency-number">{currency.format(Number(row.invoice?.balance_due ?? 0))}</td></> : null}
      <td className="agency-number">{currency.format(row.base)}</td><td className="agency-number">{row.percent}%</td><td className="agency-number">{currency.format(row.amount)}</td>
      <td>{isPaidTable ? (
        row.readyForCommission ? "Ready for Commission" : row.hasActiveStatement ? "On Statement" : "Not Ready"
      ) : labelize(row.status)}</td>
      <td>{row.statements.length ? row.statements.map((statement) => <div key={statement.id}>
        <Link className="table-link" href={`/?module=commission-statement&commission_payment=${statement.id}&commission_tab=${isPaidTable ? "ready" : "awaiting-payment"}`}>{statement.commission_payment_number}</Link>
        {" ("}{commissionStatementStatusLabel(statement.status)}{")"}
      </div>) : "Not included"}</td>
      </>;
      if (!isPaidTable || !row.invoice) return <tr key={key}>{cells}</tr>;
      return <CommissionInvoiceExpandableRow
        details={<CommissionBaseBreakdown
          originalBase={row.originalBase}
          adjustedBase={row.base}
          subtotal={Number(row.invoice.subtotal_amount)}
          charges={{
            freight: Number(row.invoice.freight_amount),
            dropship: Number(row.invoice.dropship_fee_amount),
            tax: Number(row.invoice.tax_amount),
          }}
        />}
        invoiceNumber={row.invoice.invoice_number}
        key={key}
        selection={selection?.(row)}
      >{cells}</CommissionInvoiceExpandableRow>;
    })}</tbody>
  </table></div>;
}
