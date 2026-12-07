"use client";

import Link from "next/link";
import { useState } from "react";
import { dateLabel, numberFormatter } from "@/lib/formatters";
import type { SupportMetrics, SupportRow, SupportSummary } from "@/lib/customer-support-overview";
import type { SalesActivityPeriod } from "@/lib/sales-activity-data";

type Props = { data: { brands: { id: string; name: string }[]; last12: SupportSummary; selected: SupportSummary;
  last12From: string; last12To: string } | null;
  error: string | null; period: SalesActivityPeriod; from: string; to: string; brandId: string };

function Amount({ values }: { values: SupportMetrics["rgaValue"] }) {
  return <span className="customer-support-amount">{values.length ? values.map((item) => <span key={item.currency}>{new Intl.NumberFormat("en-US", { style: "currency", currency: item.currency }).format(item.amount)}</span>) : "$0.00"}</span>;
}

function SummaryCards({ metrics, from, to }: { metrics: SupportMetrics; from: string; to: string }) {
  return <section className="customer-support-section">
    <div className="sales-activity-heading"><h4>Last 12 Months</h4><p>{dateLabel(from)} through {dateLabel(to)} · All brands</p></div>
    <p className="report-metric-note">The dates apply to RGA requests. Linked credits and shipped replacement pieces can fall outside this period.</p>
    <div className="customer-support-cards">
      <article><span>Total RGAs Filed</span><strong>{numberFormatter.format(metrics.rgas)}</strong><small>Claimed value: <Amount values={metrics.rgaValue} /></small></article>
      <article><span>Resolved RGAs</span><strong>{numberFormatter.format(metrics.resolved)}</strong><small className="report-metric-note">Currently resolved or closed</small></article>
      <article><span>Open RGAs</span><strong>{numberFormatter.format(metrics.open)}</strong><small className="report-metric-note">Currently in an open RGA status</small></article>
      <article><span>Credit Memos Issued</span><strong>{numberFormatter.format(metrics.creditMemos)}</strong><small>Issued amount: <Amount values={metrics.creditAmount} /></small></article>
      <article><span>Replacements Shipped</span><strong>{numberFormatter.format(metrics.replacementPieces)}</strong><small>Pieces</small></article>
    </div>
  </section>;
}

function Breakdown({ title, rows, kind }: { title: string; rows: SupportRow[]; kind: "product" | "customer" }) {
  return <section className="customer-support-section">
    <div className="sales-activity-heading"><h4>{title}</h4><p>Most RGAs filed first</p></div>
    <div className="table-wrap"><table className="data-table customer-support-table"><thead><tr>
      <th scope="col">{kind === "product" ? "SKU" : "Customer"}</th><th scope="col">RGAs Filed</th>
      <th scope="col">RGA Value</th><th scope="col">Resolved</th><th scope="col">Open</th>
      <th scope="col">Credit Memos</th><th scope="col">Credit Amount</th><th scope="col">Replacements Shipped</th>
    </tr></thead><tbody>
      {rows.length ? rows.map((row) => <tr key={row.id}>
        <th scope="row"><Link className="table-link" href={kind === "product" ? `/?module=products&product=${row.id}` : `/?customer=${row.id}`}>{row.name}</Link></th>
        <td>{numberFormatter.format(row.metrics.rgas)}</td><td><Amount values={row.metrics.rgaValue} /></td>
        <td>{numberFormatter.format(row.metrics.resolved)}</td><td>{numberFormatter.format(row.metrics.open)}</td>
        <td>{numberFormatter.format(row.metrics.creditMemos)}</td><td><Amount values={row.metrics.creditAmount} /></td>
        <td>{numberFormatter.format(row.metrics.replacementPieces)}</td>
      </tr>) : <tr><td colSpan={8}>No RGAs match this period and brand.</td></tr>}
    </tbody></table></div>
  </section>;
}

export function CustomerSupportOverviewReport({ data, error, period, from, to, brandId }: Props) {
  const [selectedPeriod, setSelectedPeriod] = useState(period);
  return <div className="customer-support-overview">
    {data ? <SummaryCards from={data.last12From} metrics={data.last12.metrics} to={data.last12To} /> : null}
    <form action="/" className="best-sellers-filters customer-support-filters" method="get">
      <input name="module" type="hidden" value="reports" /><input name="report_category" type="hidden" value="customer-support" />
      <input name="report_tab" type="hidden" value="overview" />
      <label>List period<select name="report_period" onChange={(event) => setSelectedPeriod(event.target.value as SalesActivityPeriod)} value={selectedPeriod}>
        <option value="12m">Last 12 months</option><option value="6m">Last 6 months</option>
        <option value="3m">Last 3 months</option><option value="1m">Last 1 month</option>
        <option value="ytd">Year to date</option><option value="custom">Custom period</option>
      </select></label>
      {selectedPeriod === "custom" ? <><label>From<input defaultValue={period === "custom" ? from : ""} name="report_from" required type="date" /></label>
        <label>Through<input defaultValue={period === "custom" ? to : ""} name="report_to" required type="date" /></label></> : null}
      <label>Brand<select defaultValue={brandId} name="report_brand"><option value="">All brands</option>
        {(data?.brands ?? []).map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}</select></label>
      <button className="secondary-action secondary-action--light" type="submit">Apply filters</button>
    </form>
    {error ? <p className="form-error" role="alert">{error}</p> : null}
    {data ? <>
      <p className="reports-context-note">SKU and customer lists: {dateLabel(from)} through {dateLabel(to)} · {data.brands.find((brand) => brand.id === brandId)?.name ?? "All brands"} · {numberFormatter.format(data.selected.metrics.rgas)} RGAs filed</p>
      <Breakdown kind="product" rows={data.selected.products} title="RGAs by SKU" />
      <Breakdown kind="customer" rows={data.selected.customers} title="RGAs by Customer" />
      <p className="fieldset-note">The lists use the selected RGA request dates and brand. Draft, cancelled, and rejected RGAs are excluded. RGA value is claimed quantity at the original order line’s discounted price. SKU credit amounts use linked credit memo product lines; customer and top card credit amounts include full memo totals, including shipping and tax adjustments. Different currencies are shown separately.</p>
    </> : null}
  </div>;
}
