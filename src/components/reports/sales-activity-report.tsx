"use client";

import { useState } from "react";
import { dateLabel, numberFormatter } from "@/lib/formatters";
import type { SalesActivityData, SalesActivityMetric, SalesActivityPeriod, SalesActivityRow, SalesActivityTotals } from "@/lib/sales-activity-data";

type Props = {
  data: SalesActivityData | null;
  error: string | null;
  period: SalesActivityPeriod;
  from: string;
  to: string;
};

const columns = [
  { key: "orders", label: "Orders", singular: "order", note: "Regular orders by order date. Amounts are product subtotals." },
  { key: "shipped", label: "Shipped", singular: "packing list", note: "Shipped or invoiced packing lists for regular orders, by ship date. Amounts are packing list line totals." },
  { key: "credits", label: "Credit Memos Issued", singular: "credit memo", note: "Posted or applied credit memos by issue date. Amounts are full memo totals." },
] as const;

function money(amount: number, currency: string) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(amount);
}

function Amounts({ metric, showShare = false, fallbackCurrency = "USD" }: { metric: SalesActivityMetric; showShare?: boolean; fallbackCurrency?: string }) {
  const amounts = metric.amounts.length ? metric.amounts : [{ currency: fallbackCurrency, amount: 0, percent: 0 }];
  return <span className="sales-activity-amounts">{amounts.map((item) => <span key={item.currency}>
    <strong>{money(item.amount, item.currency)}</strong>{showShare ? <small>{item.percent.toFixed(1)}% of {item.currency} total</small> : null}
  </span>)}</span>;
}

function MetricCards({ title, subtitle, totals }: { title: string; subtitle: string; totals: SalesActivityTotals }) {
  return <section className="sales-activity-section"><div className="sales-activity-heading"><h4>{title}</h4><p>{subtitle}</p></div>
    <div className="sales-activity-metrics">{columns.map((column) => <article key={column.key}>
      <span>{column.label}</span><Amounts metric={totals[column.key]} /><small>{numberFormatter.format(totals[column.key].count)} {totals[column.key].count === 1 ? column.singular : `${column.singular}s`}</small>
      <small className="report-metric-note">{column.note}</small>
    </article>)}</div>
  </section>;
}

function BreakdownTable({ title, rows, totals }: { title: string; rows: SalesActivityRow[]; totals: SalesActivityTotals }) {
  return <section className="sales-activity-section"><div className="sales-activity-heading"><h4>{title}</h4><p>Share of selected-period amount and document count</p></div>
    {rows.length ? <div className="table-wrap"><table className="sales-activity-table data-table"><thead><tr><th scope="col">Group</th>{columns.map((column) => <th key={column.key} scope="col">{column.label}</th>)}</tr></thead><tbody>
      {rows.map((row) => <tr key={row.id}><th scope="row">{row.name}</th>{columns.map((column) => <td key={column.key}>
        <Amounts fallbackCurrency={totals[column.key].amounts[0]?.currency ?? "USD"} metric={row.totals[column.key]} showShare />
        <small>{numberFormatter.format(row.totals[column.key].count)} {row.totals[column.key].count === 1 ? column.singular : `${column.singular}s`} · {row.totals[column.key].countPercent.toFixed(1)}% of count</small>
      </td>)}</tr>)}
    </tbody></table></div> : <p className="reports-context-note">No orders, shipments, or issued credit memos in this period.</p>}
  </section>;
}

export function SalesActivityReport({ data, error, period, from, to }: Props) {
  const [selectedPeriod, setSelectedPeriod] = useState(period);
  return <div className="sales-activity-report">
    {data ? <MetricCards subtitle={`${dateLabel(data.last12From)} through ${dateLabel(data.last12To)}`} title="Last 12 Months" totals={data.last12Months} /> : null}
    <form action="/" className="best-sellers-filters sales-activity-filters" method="get">
      <input name="module" type="hidden" value="reports" />
      <input name="report_category" type="hidden" value="sales-orders" />
      <input name="report_tab" type="hidden" value="sales-activity" />
      <label>Time period<select name="report_period" onChange={(event) => setSelectedPeriod(event.target.value as SalesActivityPeriod)} value={selectedPeriod}>
        <option value="ytd">Year to date</option><option value="1m">Last 1 month</option><option value="3m">Last 3 months</option><option value="6m">Last 6 months</option><option value="12m">Last 12 months</option><option value="custom">Custom period</option>
      </select></label>
      {selectedPeriod === "custom" ? <><label>From<input defaultValue={period === "custom" ? from : ""} name="report_from" required type="date" /></label><label>Through<input defaultValue={period === "custom" ? to : ""} name="report_to" required type="date" /></label></> : null}
      <button className="secondary-action secondary-action--light" type="submit">Apply period</button>
    </form>
    {error ? <p className="form-error" role="alert">{error}</p> : null}
    {data ? <>
      <MetricCards subtitle={`${dateLabel(data.from)} through ${dateLabel(data.to)}`} title="Selected Period" totals={data.periodTotals} />
      <div className="sales-activity-breakdowns">
        <BreakdownTable rows={data.territories} title="By Sales Rep Territory" totals={data.periodTotals} />
        <BreakdownTable rows={data.accountTypes} title="By Account Type" totals={data.periodTotals} />
      </div>
      <p className="fieldset-note">Draft, cancelled, and deleted orders are excluded from order and shipment totals. Amounts in different currencies remain separate. Account type uses each customer’s current classification; territory uses the recorded order or invoice territory.</p>
    </> : null}
  </div>;
}
