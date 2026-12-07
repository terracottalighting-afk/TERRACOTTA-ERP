"use client";

import { useState } from "react";
import { dateLabel, numberFormatter } from "@/lib/formatters";

type FormAction = (formData: FormData) => void | Promise<void>;
const claimMoney = (amount: number, currency: string) => new Intl.NumberFormat("en-US", { style: "currency", currency }).format(amount);

export type VendorCreditDemand = {
  id: string;
  demand_number: string;
  import_container_id: string;
  vendor_id: string;
  container_number_snapshot: string;
  vendor_name_snapshot: string;
  issue_date: string;
  status: "pending" | "accepted" | "rejected" | "cancelled";
  notes: string | null;
  status_note: string | null;
  lines: {
    id: string;
    sku_snapshot: string;
    expected_quantity: number;
    delivered_quantity: number;
    shortage_quantity: number;
    delivery_date: string;
    unit_price: number;
    currency: string;
    invoice_number_snapshot: string;
  }[];
};

export function VendorCreditDemands({ demands, issueAction, statusAction, filing, candidates = [], vendorEmailById = {} }: {
  demands: VendorCreditDemand[];
  issueAction?: FormAction;
  statusAction: FormAction;
  filing?: { receivingComplete: boolean; deliveryReportHref: string };
  candidates?: { containerId: string; containerNumber: string; vendorId: string; vendorName: string; shortageCount: number; hasInvoice: boolean }[];
  vendorEmailById?: Record<string, string | null>;
}) {
  const filingNote = !filing?.receivingComplete ? "Complete warehouse receiving before filing."
    : candidates.length ? "Choose the responsible vendor below."
    : "No unclaimed delivery shortages are available for this container.";

  return <section className="stacked-sections">
    {filing && issueAction ? <details className="data-section credit-demand-filing" open={candidates.length > 0}>
      <summary className="credit-demand-filing-summary">
        <strong>File Credit Demand</strong>
        <small>{filingNote}</small>
      </summary>
      {candidates.length ? <div className="table-wrap"><table><thead><tr><th>Container</th><th>Responsible Vendor</th><th>Shortage Lines</th><th>Action</th></tr></thead><tbody>
        {candidates.map((candidate) => <tr key={`${candidate.containerId}:${candidate.vendorId}`}><td>{candidate.containerNumber}</td><td>{candidate.vendorName}</td><td>{candidate.shortageCount}</td><td>{candidate.hasInvoice ? <form action={issueAction}><input name="container_id" type="hidden" value={candidate.containerId} /><input name="vendor_id" type="hidden" value={candidate.vendorId} /><button className="small-action" type="submit">Issue Credit Demand</button></form> : <a className="text-action" href={`/?module=container-detail&container=${candidate.containerId}&container_tab=vendor_invoices&container_invoice_vendor=${candidate.vendorId}`}>Create Vendor Invoice First</a>}</td></tr>)}
      </tbody></table></div> : <div className="credit-demand-filing-help">
        <p>Credit demands use recorded delivery shortages. Damaged units are recorded in Warehouse Receiving, and damage alone is currently ineligible here.</p>
        <a className="table-link" href={filing.deliveryReportHref}>Review Delivery Report</a>
      </div>}
    </details> : null}
    <article className="data-section"><div className="section-title"><div><h3>Credit Demands</h3><p className="invoice-section-description">Claims against the responsible vendor for shortages found at delivery. Paid invoices remain unchanged.</p></div><span>{demands.length}</span></div>
      {demands.length ? demands.map((demand) => <CreditDemandRecord demand={demand} key={demand.id} statusAction={statusAction} vendorEmail={vendorEmailById[demand.vendor_id] ?? null} />) : <p className="fieldset-note">No credit demands have been issued.</p>}
    </article>
  </section>;
}

function CreditDemandRecord({ demand, statusAction, vendorEmail }: { demand: VendorCreditDemand; statusAction: FormAction; vendorEmail: string | null }) {
  const [showStatusForm, setShowStatusForm] = useState(false);
  const total = demand.lines.reduce((sum, line) => sum + line.shortage_quantity * line.unit_price, 0);
  const emailBody = [
    `Credit Demand ${demand.demand_number}`,
    `Container: ${demand.container_number_snapshot}`,
    `Delivery date: ${dateLabel(demand.lines[0]?.delivery_date ?? null)}`,
    `Vendor invoice: ${demand.lines[0]?.invoice_number_snapshot ?? "Not set"}`,
    "",
    ...demand.lines.map((line) => `${line.sku_snapshot}: expected ${numberFormatter.format(line.expected_quantity)}, delivered ${numberFormatter.format(line.delivered_quantity)}, shortage ${numberFormatter.format(line.shortage_quantity)} at ${claimMoney(line.unit_price, line.currency)} each`),
    "",
    `Credit demanded: ${claimMoney(total, demand.lines[0]?.currency ?? "USD")}`,
    demand.notes ?? "",
  ].join("\n");
  const emailHref = vendorEmail ? `mailto:${encodeURIComponent(vendorEmail)}?subject=${encodeURIComponent(`Credit Demand ${demand.demand_number} - ${demand.container_number_snapshot}`)}&body=${encodeURIComponent(emailBody)}` : null;
  return <section className="credit-demand-record">
    <div className="section-title"><div><h4>{demand.demand_number} · {demand.vendor_name_snapshot}</h4><p>Container <a className="text-action" href={`/?module=container-detail&container=${demand.import_container_id}&container_tab=credit_demands`}>{demand.container_number_snapshot}</a> · Issued {dateLabel(demand.issue_date)}</p></div><div className="section-title-actions"><strong className={`container-status-highlight ${demand.status === "accepted" ? "container-status-highlight--delivered" : demand.status === "rejected" ? "container-status-highlight--exception" : "container-status-highlight--active"}`}>{demand.status}</strong>{emailHref ? <a className="text-action" href={emailHref}>Open Email Draft</a> : null}</div></div>
    <div className="table-wrap"><table><thead><tr><th>SKU</th><th>Expected</th><th>Delivered</th><th>Shortage</th><th>Delivery Date</th><th>Invoice</th><th>Unit Price</th><th>Credit</th></tr></thead><tbody>{demand.lines.map((line) => <tr key={line.id}><td>{line.sku_snapshot}</td><td>{numberFormatter.format(line.expected_quantity)}</td><td>{numberFormatter.format(line.delivered_quantity)}</td><td><strong>{numberFormatter.format(line.shortage_quantity)}</strong></td><td>{dateLabel(line.delivery_date)}</td><td>{line.invoice_number_snapshot}</td><td>{claimMoney(line.unit_price, line.currency)}</td><td>{claimMoney(line.shortage_quantity * line.unit_price, line.currency)}</td></tr>)}</tbody><tfoot><tr><th colSpan={7}>Total Credit Demand</th><th>{claimMoney(total, demand.lines[0]?.currency ?? "USD")}</th></tr></tfoot></table></div>
    {demand.notes ? <p className="fieldset-note">Note: {demand.notes}</p> : null}
    {demand.status_note ? <p className="fieldset-note">Status note: {demand.status_note}</p> : null}
    {demand.status === "pending" ? <div className="credit-demand-actions">{!showStatusForm ? <button className="text-action text-action--button" onClick={() => setShowStatusForm(true)} type="button">Record Vendor Response</button> : <form action={statusAction} className="credit-demand-status-form"><input name="credit_demand_id" type="hidden" value={demand.id} /><input name="container_id" type="hidden" value={demand.import_container_id} /><input name="vendor_id" type="hidden" value={demand.vendor_id} /><label>Status<select name="status" required><option value="accepted">Accepted</option><option value="rejected">Rejected</option><option value="cancelled">Cancelled</option></select></label><label>Response or Reason<input name="status_note" required /></label><button className="small-action" type="submit">Save Status</button><button className="text-action text-action--button" onClick={() => setShowStatusForm(false)} type="button">Cancel</button></form>}</div> : null}
  </section>;
}
