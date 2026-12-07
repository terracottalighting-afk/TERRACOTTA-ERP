"use client";

import Link from "next/link";
import { Fragment, useActionState, useId, useState } from "react";

import { dateLabel, money, numberFormatter } from "@/lib/formatters";
import { AgencyLocalListPagination, useAgencyLocalPaging } from "@/components/customers/agency-local-paging";
import { commissionExcludedCharges, CommissionBaseBreakdown } from "./commission-base-breakdown";

export type CommissionReviewInvoice = {
  id: string;
  number: string;
  purchaseOrder: string;
  customer: string;
  date: string;
  brand: string;
  invoiceAmount: number;
  subtotal: number;
  freight: number;
  dropship: number;
  tax: number;
  creditApplied: number;
  creditReferences: string;
  allocations: { originalBase: number; base: number; rate: number; commission: number; paid: number }[];
};

const cents = (amount: number) => Math.round(amount * 100);

function adjustedCommissionCents(base: number, rate: number) {
  return Number((BigInt(cents(base)) * BigInt(Math.round(rate * 100)) + BigInt(5000)) / BigInt(10000));
}

export function CommissionStatementInvoiceReview({ agencyId, backUrl, confirmAction, invoices }: {
  agencyId: string;
  backUrl: string;
  confirmAction: (previousError: string, data: FormData) => Promise<string>;
  invoices: CommissionReviewInvoice[];
}) {
  const detailsId = useId();
  const paging = useAgencyLocalPaging();
  const [excluded, setExcluded] = useState<Record<string, boolean>>({});
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [rates, setRates] = useState<Record<string, string>>({});
  const [error, submit, pending] = useActionState(confirmAction, "");

  const rows = invoices.map((invoice) => {
    const defaultRates = [...new Set(invoice.allocations.map((line) => line.rate))];
    const defaultRate = defaultRates.length === 1 ? String(defaultRates[0]) : "";
    const rateText = rates[invoice.id] ?? defaultRate;
    const rateChanged = rateText !== "" && (defaultRates.length !== 1 || Number(rateText) !== defaultRates[0]);
    const validRate = !rateChanged || (/^\d{1,3}(?:\.\d{1,2})?$/.test(rateText) && Number(rateText) > 0 && Number(rateText) <= 100);
    const allocationAmounts = invoice.allocations.map((line) =>
      rateChanged && validRate && Number(rateText) !== line.rate
        ? adjustedCommissionCents(line.base, Number(rateText))
        : cents(line.commission)
    );
    return {
      invoice, selected: !excluded[invoice.id], rateText, rateChanged,
      allocationAmounts,
      commissionCents: allocationAmounts.reduce((sum, amount) => sum + amount, 0),
      validRate: validRate && allocationAmounts.every((amount) => amount > 0),
      originalBase: invoice.allocations.reduce((total, line) => total + cents(line.originalBase), 0) / 100,
      adjustedBase: invoice.allocations.reduce((total, line) => total + cents(line.base), 0) / 100,
    };
  });
  const page = paging.page(rows);
  const selectedRows = rows.filter((row) => row.selected);
  const total = selectedRows.reduce((sum, row) => sum + row.commissionCents, 0) / 100;
  const hasInvalidRate = selectedRows.some((row) => !row.validRate);
  const selectedCount = selectedRows.length;
  const selectionSummary = `${numberFormatter.format(selectedCount)} ${selectedCount === 1 ? "invoice" : "invoices"} selected`;

  return <form action={submit}>
    <input name="agency_id" type="hidden" value={agencyId} />
    {selectedRows.map(({ invoice, rateChanged, rateText, commissionCents }) => <Fragment key={invoice.id}>
      <input name="customer_invoice_ids" type="hidden" value={invoice.id} />
      <input name={`commission_cents:${invoice.id}`} type="hidden" value={commissionCents} />
      {rateChanged ? <input name={`rate:${invoice.id}`} type="hidden" value={rateText} /> : null}
    </Fragment>)}
    {error ? <p className="form-error" role="alert">{error}</p> : null}
    <div aria-label="Invoices selected for commission review" className="table-wrap commission-review-table-wrap" role="region" tabIndex={0}>
      <table className="data-table commission-review-table">
      <thead><tr>
        <th scope="col">Include</th><th scope="col">Invoice</th><th scope="col">PO #</th>
        <th scope="col">Customer</th><th scope="col">Invoice Date</th><th scope="col">Brand</th>
        <th className="commission-number" scope="col">Invoice Amount</th><th className="commission-number" scope="col">Credits Applied</th>
        <th className="commission-number" scope="col">Adjusted Commission Base</th><th scope="col">Commission Rate</th><th className="commission-number" scope="col">Commission</th>
      </tr></thead>
      <tbody>{page.rows.map(({ invoice, selected, rateText, rateChanged, validRate, originalBase, adjustedBase, allocationAmounts, commissionCents }) => {
        const isExpanded = Boolean(expanded[invoice.id]);
        const rowId = `${detailsId}-${invoice.id}`;
        const excludedCharges = commissionExcludedCharges(invoice);
        return <Fragment key={invoice.id}>
          <tr>
            <td><input aria-label={`Include invoice ${invoice.number}`} checked={selected} onChange={(event) => setExcluded({ ...excluded, [invoice.id]: !event.target.checked })} type="checkbox" value={invoice.id} /></td>
            <td><button aria-controls={rowId} aria-expanded={isExpanded} aria-label={`${isExpanded ? "Hide" : "Show"} base calculation for ${invoice.number}`} className="text-action text-action--button commission-review-toggle" onClick={() => setExpanded({ ...expanded, [invoice.id]: !isExpanded })} type="button">
              <span aria-hidden="true">{isExpanded ? "−" : "+"}</span> {invoice.number}
            </button></td>
            <td>{invoice.purchaseOrder}</td><td>{invoice.customer}</td><td className="commission-review-date">{dateLabel(invoice.date)}</td><td>{invoice.brand}</td>
            <td className="commission-number">
              {money(invoice.invoiceAmount)}
              <small className="commission-review-amount-detail">Products {money(invoice.subtotal)}</small>
              {excludedCharges.map(({ label, amount }) => <small className="commission-review-amount-detail" key={label}>{label} excluded {money(amount)}</small>)}
            </td>
            <td className="commission-number">{money(invoice.creditApplied)}</td><td className="commission-number">{money(adjustedBase)}</td>
            <td>
              <div className="commission-review-rate-field">
                <input aria-invalid={selected && !validRate} aria-label={`Commission rate in percent for ${invoice.number}`} className="commission-review-rate" disabled={!selected} inputMode="decimal" onChange={(event) => setRates({ ...rates, [invoice.id]: event.target.value })} placeholder="Mixed" value={rateText} />
                <span aria-hidden="true">%</span>
              </div>
              {selected && !validRate ? <small className="form-error">Enter a rate up to 100% that yields a positive commission.</small> : null}
            </td>
            <td className="commission-number">{validRate ? money(commissionCents / 100) : "—"}</td>
          </tr>
          <tr className="commission-review-breakdown" hidden={!isExpanded} id={rowId}>
            <td colSpan={11}>
              <CommissionBaseBreakdown
                originalBase={originalBase}
                adjustedBase={adjustedBase}
                subtotal={invoice.subtotal}
                charges={invoice}
                creditApplied={invoice.creditApplied}
                creditReferences={invoice.creditReferences}
              />
              {validRate ? <div className="commission-review-calculation">
                <strong>Calculated commission {money(commissionCents / 100)}</strong>
                <ul>{invoice.allocations.map((line, index) => {
                  const isOverridden = rateChanged && Number(rateText) !== line.rate;
                  const rate = isOverridden ? Number(rateText) : line.rate;
                  return <li key={index}>
                    {money(line.base)} × {rate}%
                    {!isOverridden && line.paid > 0 ? ` − ${money(line.paid)} already paid` : ""}
                    {" = "}{money(allocationAmounts[index] / 100)}
                  </li>;
                })}</ul>
              </div> : null}
            </td>
          </tr>
        </Fragment>;
      })}</tbody>
      <tfoot><tr><th colSpan={10} scope="row">Statement Total ({selectedCount} selected)</th><td className="commission-number">{hasInvalidRate ? "—" : money(total)}</td></tr></tfoot>
      </table>
    </div>
    {page.totalPages > 1
      ? <AgencyLocalListPagination noun="invoices" page={page} paging={paging} />
      : <p className="commission-review-invoice-count">{numberFormatter.format(page.total)} {page.total === 1 ? "invoice" : "invoices"}</p>}
    <div className="form-actions commission-review-actions">
      <p className="commission-selection-summary" role="status">
        {selectionSummary} · {hasInvalidRate ? "Correct the selected commission rates to see the estimate" : <><strong>{money(total)}</strong> estimated commission</>}
      </p>
      <button className="primary-action" disabled={pending || selectedCount === 0 || hasInvalidRate} type="submit">{pending ? "Creating…" : "Create Commission Statement"}</button>
      <Link className="secondary-action" href={backUrl}>Cancel</Link>
    </div>
  </form>;
}
