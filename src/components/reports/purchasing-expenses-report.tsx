"use client";

import Link from "next/link";
import { useState } from "react";
import { dateLabel, numberFormatter } from "@/lib/formatters";
import type { ExpenseBreakdownRow, ExpenseMetrics, MoneyAmount, PurchasingExpensePeriod,
  ExpenseSummary } from "@/lib/purchasing-expense-summary";

type Props = { data: { last12: ExpenseSummary; selected: ExpenseSummary; last12From: string; last12To: string } | null;
  error: string | null; period: PurchasingExpensePeriod; from: string; to: string };

function Amount({ values }: { values: MoneyAmount[] }) {
  return <span className="purchasing-report-amount">{values.length ? values.map((value) => <span key={value.currency}>
    {new Intl.NumberFormat("en-US", { style: "currency", currency: value.currency }).format(value.amount)}
  </span>) : "$0.00"}</span>;
}

function Cards({ metrics, from, to }: { metrics: ExpenseMetrics; from: string; to: string }) {
  return <section className="purchasing-report-section">
    <div className="sales-activity-heading"><h4>Last 12 Months</h4><p>{dateLabel(from)} through {dateLabel(to)}</p></div>
    <div className="purchasing-report-cards">
      <article><span>Orders Placed</span><strong>{numberFormatter.format(metrics.orders)}</strong><small className="report-metric-note">Submitted or later, by PO date</small><small>Order amount: <Amount values={metrics.orderAmount} /></small></article>
      <article><span>Paid to Vendors</span><strong><Amount values={metrics.vendorPaid} /></strong></article>
      <article><span>Paid to Freight</span><strong><Amount values={metrics.freightPaid} /></strong><small>Sea freight and trucking</small></article>
      <article><span>Paid to Customs Brokers</span><strong><Amount values={metrics.customsPaid} /></strong></article>
      <article><span>Total Expenses Paid</span><strong><Amount values={metrics.totalPaid} /></strong><small className="report-metric-note">Vendor, freight, and customs payments by recorded paid date</small></article>
    </div>
  </section>;
}

function Breakdown({ title, rows, kind }: { title: string; rows: ExpenseBreakdownRow[]; kind: "vendor" | "agency" }) {
  return <section className="purchasing-report-section"><h4>{title}</h4>
    <div className="table-wrap"><table className="data-table purchasing-report-table"><thead><tr>
      <th scope="col">{kind === "vendor" ? "Vendor" : "Service Agency"}</th><th scope="col">Orders Placed</th>
      <th scope="col">Order Amount</th><th scope="col">Vendor Paid</th><th scope="col">Freight Paid</th>
      <th scope="col">Customs Paid</th><th scope="col">Total Expenses Paid</th>
    </tr></thead><tbody>{rows.length ? rows.map((row) => <tr key={row.id}>
      <th scope="row">{row.id.startsWith("name:") ? row.name : <Link className="table-link" href={kind === "vendor" ? `/?module=vendor&vendor=${row.id}` : `/?module=purchasing-agency&purchasing_agency=${row.id}`}>{row.name}</Link>}</th>
      <td>{numberFormatter.format(row.metrics.orders)}</td><td><Amount values={row.metrics.orderAmount} /></td>
      <td><Amount values={row.metrics.vendorPaid} /></td><td><Amount values={row.metrics.freightPaid} /></td>
      <td><Amount values={row.metrics.customsPaid} /></td><td><Amount values={row.metrics.totalPaid} /></td>
    </tr>) : <tr><td colSpan={7}>No {kind === "vendor" ? "vendor orders or payments" : "service payments"} in this period.</td></tr>}</tbody></table></div>
  </section>;
}

export function PurchasingExpensesReport({ data, error, period, from, to }: Props) {
  const [selectedPeriod, setSelectedPeriod] = useState(period);
  return <div className="purchasing-expense-overview">
    {data ? <Cards from={data.last12From} metrics={data.last12.totals} to={data.last12To} /> : null}
    <form action="/" className="best-sellers-filters purchasing-report-filters" method="get">
      <input name="module" type="hidden" value="reports" /><input name="report_category" type="hidden" value="purchasing" />
      <input name="report_tab" type="hidden" value="expenses" />
      <label>Breakdown period<select name="report_period" onChange={(event) => setSelectedPeriod(event.target.value as PurchasingExpensePeriod)} value={selectedPeriod}>
        <option value="ytd">Year to date</option><option value="6m">Last 6 months</option><option value="12m">Last 12 months</option>
        <option value="24m">Last 24 months</option><option value="custom">Custom period</option>
      </select></label>
      {selectedPeriod === "custom" ? <><label>From<input defaultValue={period === "custom" ? from : ""} name="report_from" required type="date" /></label>
        <label>Through<input defaultValue={period === "custom" ? to : ""} name="report_to" required type="date" /></label></> : null}
      <button className="secondary-action secondary-action--light" type="submit">Apply period</button>
    </form>
    {error ? <p className="form-error" role="alert">{error}</p> : null}
    {data ? <>
      <div className="sales-activity-heading"><h4>Selected Period</h4><p>{dateLabel(from)} through {dateLabel(to)}</p></div>
      <div className="purchasing-report-period-totals"><span>{numberFormatter.format(data.selected.totals.orders)} orders · <Amount values={data.selected.totals.orderAmount} /> ordered</span>
        <span>Vendor: <Amount values={data.selected.totals.vendorPaid} /></span><span>Freight: <Amount values={data.selected.totals.freightPaid} /></span>
        <span>Customs: <Amount values={data.selected.totals.customsPaid} /></span><strong>Total paid: <Amount values={data.selected.totals.totalPaid} /></strong></div>
      <Breakdown kind="vendor" rows={data.selected.vendors} title="By Vendor" />
      <Breakdown kind="agency" rows={data.selected.agencies} title="By Service Agency" />
      <p className="fieldset-note">Orders are counted by PO date after submission; draft and cancelled POs are excluded. When a PO header total is zero but priced lines exist, its amount uses line totals plus PO freight. Payments use the recorded paid date and amount on paid invoices. Freight includes shipping agency and container trucking invoices; customs includes tariff broker invoices. Total expenses add payments only, so PO commitments are not counted twice. Service invoices are recorded in USD; other currencies are displayed separately.</p>
    </> : null}
  </div>;
}
