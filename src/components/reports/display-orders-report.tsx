"use client";

import Link from "next/link";
import { useState } from "react";
import { dateLabel, numberFormatter } from "@/lib/formatters";
import type { DisplayOrderGroup } from "@/lib/display-orders";
import type { SalesActivityPeriod } from "@/lib/sales-activity-data";

type Props = { groups: DisplayOrderGroup[] | null; error: string | null;
  period: SalesActivityPeriod; from: string; to: string };

function money(value: number, currency: string) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(value);
}

export function DisplayOrdersReport({ groups, error, period, from, to }: Props) {
  const [selectedPeriod, setSelectedPeriod] = useState(period);
  const orderCount = groups?.reduce((sum, group) => sum + group.orders.length, 0) ?? 0;
  return <div className="display-orders-report">
    <form action="/" className="best-sellers-filters display-orders-filters" method="get">
      <input name="module" type="hidden" value="reports" />
      <input name="report_category" type="hidden" value="sales-orders" />
      <input name="report_tab" type="hidden" value="display-orders" />
      <label>Time period<select name="report_period" onChange={(event) => setSelectedPeriod(event.target.value as SalesActivityPeriod)} value={selectedPeriod}>
        <option value="12m">Last 12 months</option><option value="6m">Last 6 months</option>
        <option value="3m">Last 3 months</option><option value="1m">Last 1 month</option>
        <option value="ytd">Year to date</option><option value="custom">Custom period</option>
      </select></label>
      {selectedPeriod === "custom" ? <><label>From<input defaultValue={period === "custom" ? from : ""} name="report_from" required type="date" /></label>
        <label>Through<input defaultValue={period === "custom" ? to : ""} name="report_to" required type="date" /></label></> : null}
      <button className="secondary-action secondary-action--light" type="submit">Apply period</button>
    </form>
    {error ? <p className="form-error" role="alert">{error}</p> : null}
    {groups ? <>
      <p className="reports-context-note">{dateLabel(from)} through {dateLabel(to)} · {numberFormatter.format(orderCount)} display {orderCount === 1 ? "order" : "orders"} from {numberFormatter.format(groups.length)} {groups.length === 1 ? "customer" : "customers"}</p>
      <p className="report-metric-note">Counts non-deleted display orders by order date. Includes open, partially shipped, shipped, and closed orders.</p>
      <div className="table-wrap"><table className="data-table display-orders-table"><thead><tr>
        <th scope="col">PO #</th><th scope="col">Customer Name</th><th scope="col">Order Date</th>
        <th scope="col">Ordered Pieces</th><th scope="col">Shipped Pieces</th><th scope="col">Discount Rate</th>
        <th scope="col">Value Before Discount</th><th scope="col">Value After Discount</th>
      </tr></thead>
      {groups.length ? groups.map((group) => <tbody key={group.customerId}>
        <tr className="display-orders-group"><th colSpan={8} scope="rowgroup">{group.customerName} · {group.orders.length} {group.orders.length === 1 ? "order" : "orders"}</th></tr>
        {group.orders.map((order) => <tr key={order.id}>
          <td><Link className="table-link" href={`/?module=orders&order=${order.id}`}>{order.customerPo}</Link><small>{order.salesOrderNumber}</small></td>
          <td><Link className="table-link" href={`/?customer=${group.customerId}`}>{order.customerName}</Link></td>
          <td>{dateLabel(order.orderDate)}</td>
          <td>{numberFormatter.format(order.orderedPieces)}</td><td>{numberFormatter.format(order.shippedPieces)}</td>
          <td>{order.discountRate === null ? "—" : `${order.discountRate.toFixed(1)}%`}</td>
          <td>{money(order.beforeDiscount, order.currency)}</td><td>{money(order.afterDiscount, order.currency)}</td>
        </tr>)}
      </tbody>) : <tbody><tr><td colSpan={8}>No display orders in this period.</td></tr></tbody>}
      </table></div>
      <p className="fieldset-note">Orders are grouped by customer; customer groups and their orders are sorted by the earliest order date. Ordered pieces and values exclude cancelled or cleared quantities. Shipped pieces come from order lines. Discount Rate is the effective rate across all active lines, so it reflects different line discounts. Values exclude freight and tax.</p>
    </> : null}
  </div>;
}
