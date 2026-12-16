"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import { dateLabel, numberFormatter } from "@/lib/formatters";
import type { PurchasedMoney, PurchasedRow, PurchasedSummary } from "@/lib/purchasing-products-overview";
import type { PurchasingExpensePeriod } from "@/lib/purchasing-expense-summary";

type Props = { data: { summary: PurchasedSummary; rows: PurchasedRow[]; last12From: string; last12To: string } | null;
  error: string | null; period: PurchasingExpensePeriod; from: string; to: string };

function Value({ values }: { values: PurchasedMoney[] }) {
  return <span className="purchasing-report-amount">{values.length ? values.map((value) => <span key={value.currency}>
    {new Intl.NumberFormat("en-US", { style: "currency", currency: value.currency }).format(value.amount)}
  </span>) : "$0.00"}</span>;
}

function RelatedRecords({ row, kind }: { row: PurchasedRow; kind: "orders" | "containers" }) {
  return <div className="purchased-related-records">
    <strong>{kind === "orders" ? `Purchase Orders for ${row.sku}` : `Containers for ${row.sku}`}</strong>
    <div className="table-wrap"><table><thead><tr>{kind === "orders" ? <>
      <th scope="col">PO Number</th><th scope="col">PO Date</th><th scope="col">Vendor</th>
      <th scope="col">Pieces Ordered</th><th scope="col">Value</th>
    </> : <><th scope="col">Container</th><th scope="col">Status</th><th scope="col">Factory Exit Date</th><th scope="col">Delivered</th></>}</tr></thead><tbody>
      {kind === "orders" ? row.orders.map((order) => <tr key={order.id}>
        <td><Link className="table-link" href={`/?module=vendor-purchase-order&purchase_order=${order.id}`}>{order.number}</Link></td>
        <td>{dateLabel(order.date)}</td><td>{order.vendor}</td><td>{numberFormatter.format(order.quantity)}</td>
        <td><Value values={order.values} /></td></tr>) : row.containers.map((container) => <tr key={container.id}>
        <td><Link className="table-link" href={`/?module=container-detail&container=${container.id}`}>{container.number}</Link></td>
        <td>{container.status === "loaded" ? "Loaded / Factory Exited" : container.status.replaceAll("_", " ")}</td><td>{dateLabel(container.loadedDate)}</td>
        <td>{dateLabel(container.deliveredDate)}</td></tr>)}
    </tbody></table></div>
  </div>;
}

export function ProductsPurchasedReport({ data, error, period, from, to }: Props) {
  const [selectedPeriod, setSelectedPeriod] = useState(period);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<{ productId: string; kind: "orders" | "containers" } | null>(null);
  const rows = (data?.rows ?? []).filter((row) => `${row.sku} ${row.name}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  return <div className="products-purchased-overview">
    {data ? <section className="purchasing-report-section">
      <div className="sales-activity-heading"><h4>Last 12 Months</h4><p>{dateLabel(data.last12From)} through {dateLabel(data.last12To)}</p></div>
      <div className="products-purchased-cards">
        <article><span>SKUs Ordered</span><strong>{numberFormatter.format(data.summary.skuCount)}</strong><small className="report-metric-note">Distinct SKUs on qualifying PO lines by PO date</small></article>
        <article><span>POs Placed</span><strong>{numberFormatter.format(data.summary.poCount)}</strong><small className="report-metric-note">Distinct qualifying purchase orders by PO date</small></article>
        <article><span>Containers Delivered</span><strong>{numberFormatter.format(data.summary.deliveredContainers)}</strong><small className="report-metric-note">Tracked containers by warehouse delivery date</small></article>
        <article><span>Containers on Road</span><strong>{numberFormatter.format(data.summary.onRoadContainers)}</strong><small>Loaded in this period, awaiting delivery</small></article>
      </div>
    </section> : null}
    <form action="/" className="best-sellers-filters purchased-products-filters" method="get">
      <input name="module" type="hidden" value="reports" /><input name="report_category" type="hidden" value="purchasing" />
      <input name="report_tab" type="hidden" value="products-purchased" />
      <label>PO date period<select name="report_period" onChange={(event) => setSelectedPeriod(event.target.value as PurchasingExpensePeriod)} value={selectedPeriod}>
        <option value="ytd">Year to date</option><option value="6m">Last 6 months</option><option value="12m">Last 12 months</option>
        <option value="24m">Last 24 months</option><option value="custom">Custom period</option>
      </select></label>
      {selectedPeriod === "custom" ? <><label>From<input defaultValue={period === "custom" ? from : ""} name="report_from" required type="date" /></label>
        <label>Through<input defaultValue={period === "custom" ? to : ""} name="report_to" required type="date" /></label></> : null}
      <button className="secondary-action secondary-action--light" type="submit">Apply period</button>
    </form>
    {error ? <p className="form-error" role="alert">{error}</p> : null}
    {data ? <>
      <div className="purchased-products-list-heading"><div className="sales-activity-heading"><h4>Purchased SKUs</h4><p>{dateLabel(from)} through {dateLabel(to)} · {numberFormatter.format(rows.length)} SKUs</p></div>
        <label>SKU or item name<input aria-label="SKU or item name" autoComplete="off" onChange={(event) => setQuery(event.target.value)} placeholder="All SKUs" type="search" value={query} /></label></div>
      <div className="table-wrap"><table className="data-table products-purchased-table"><thead><tr>
        <th scope="col">SKU</th><th scope="col">Item Name</th><th scope="col">Related POs</th>
        <th scope="col">Pieces Ordered</th><th scope="col">Total Value</th><th scope="col">Related Containers</th>
      </tr></thead><tbody>{rows.length ? rows.map((row) => {
        const openKind = expanded?.productId === row.productId ? expanded.kind : null;
        const expand = (kind: "orders" | "containers") => setExpanded(openKind === kind ? null : { productId: row.productId, kind });
        return <Fragment key={row.productId}><tr>
          <th scope="row"><Link className="table-link" href={`/?module=products&product=${row.productId}`}>{row.sku}</Link></th>
          <td>{row.name}</td><td><button aria-expanded={openKind === "orders"} aria-label={`Show purchase orders for ${row.sku}`} className="purchasing-order-count" onClick={() => expand("orders")} type="button">{numberFormatter.format(row.poCount)}</button></td>
          <td>{numberFormatter.format(row.quantity)}</td><td><Value values={row.values} /></td>
          <td>{row.containers.length ? <button aria-expanded={openKind === "containers"} aria-label={`Show containers for ${row.sku}`} className="purchasing-order-count" onClick={() => expand("containers")} type="button">{numberFormatter.format(row.containers.length)}</button> : "0"}</td>
        </tr>{openKind ? <tr className="purchased-related-row"><td colSpan={6}><RelatedRecords kind={openKind} row={row} /></td></tr> : null}</Fragment>;
      }) : <tr><td colSpan={6}>{query.trim() ? "No SKUs match this search." : "No purchased SKUs in this period."}</td></tr>}</tbody></table></div>
      <p className="fieldset-note">SKU rows use the selected PO dates. POs awaiting submission and cancelled orders or lines are excluded. A container appears for a SKU when its active container line links to a selected PO line.</p>
    </> : null}
  </div>;
}
