"use client";

import Link from "next/link";
import { withPurchasingReturn } from "@/lib/purchasing-navigation";
import { Fragment, useState } from "react";
import { dateLabel, numberFormatter } from "@/lib/formatters";
import { filterPurchasingProductRows, type PurchasingProductRow, type PurchasingProductSort } from "@/lib/purchasing-products";

export type PurchasingProductsReportData = {
  from: string;
  to: string;
  sort: PurchasingProductSort;
  search: string;
  error: string | null;
  rows: PurchasingProductRow[];
};

function amountLabel(amount: number, currency: string) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(amount);
}

export function PurchasingProductsReport({ report }: { report: PurchasingProductsReportData }) {
  const [search, setSearch] = useState(report.search);
  const [expandedProduct, setExpandedProduct] = useState<string | null>(null);
  const visibleRows = filterPurchasingProductRows(report.rows, search);
  const sortHref = (sort: PurchasingProductSort) => `/?${new URLSearchParams({ module: "purchasing", purchasing_tab: "reports", purchasing_report: "products", purchasing_product_from: report.from, purchasing_product_to: report.to, purchasing_product_sort: sort, ...(search.trim() ? { purchasing_product_q: search.trim() } : {}) })}`;
  return <section className="purchasing-report">
    <article className="data-section">
      <div className="section-title"><h3>Products Purchased</h3><span>{numberFormatter.format(visibleRows.length)} products</span></div>
      <form action="/" className="purchasing-expenses-filters purchasing-products-filters" method="get">
        <input name="module" type="hidden" value="purchasing" />
        <input name="purchasing_tab" type="hidden" value="reports" />
        <input name="purchasing_report" type="hidden" value="products" />
        <input name="purchasing_product_sort" type="hidden" value={report.sort} />
        <input name="purchasing_product_q" type="hidden" value={search} />
        <label>PO Date From<input defaultValue={report.from} name="purchasing_product_from" required type="date" /></label>
        <label>PO Date Through<input defaultValue={report.to} name="purchasing_product_to" required type="date" /></label>
        <div className="purchasing-expenses-actions"><button className="small-action" type="submit">Apply</button><Link className="purchasing-expenses-reset" href="/?module=purchasing&purchasing_tab=reports&purchasing_report=products">Last 12 Months</Link></div>
      </form>
      {report.error ? <p className="form-error" role="alert">{report.error}</p> : null}
      <div className="purchasing-products-search"><label htmlFor="purchasing-product-search">Search Products</label><input autoComplete="off" id="purchasing-product-search" onChange={(event) => setSearch(event.target.value)} placeholder="SKU or product name" type="search" value={search} /></div>
      <div className="table-wrap"><table className="purchasing-products-table">
        <thead><tr><th>Rank</th><th>SKU</th><th>Product</th><th>Currency</th><th>Purchase Orders</th><th aria-sort={report.sort === "quantity" ? "descending" : "none"}><a className="purchasing-sort-link" href={sortHref("quantity")} title="Sort by quantity, highest first">Quantity Ordered</a></th><th aria-sort={report.sort === "amount" ? "descending" : "none"}><a className="purchasing-sort-link" href={sortHref("amount")} title="Sort by product cost, highest first">Product Cost</a></th></tr></thead>
        <tbody>{visibleRows.length ? visibleRows.map((row, index) => {
          const key = `${row.productId}:${row.currency}`;
          const expanded = expandedProduct === key;
          return <Fragment key={key}><tr>
          <td>{numberFormatter.format(index + 1)}</td>
          <td><Link className="text-action" href={`/?module=products&product=${row.productId}`}>{row.sku}</Link></td>
          <td>{row.name}</td><td>{row.currency}</td><td><button aria-controls={expanded ? `purchasing-orders-${row.productId}-${row.currency}` : undefined} aria-expanded={expanded} aria-label={`${expanded ? "Hide" : "Show"} purchase orders for ${row.sku}`} className="purchasing-order-count" onClick={() => setExpandedProduct(expanded ? null : key)} type="button">{numberFormatter.format(row.orderCount)}</button></td>
          <td>{numberFormatter.format(row.quantity)}</td><td>{amountLabel(row.amount, row.currency)}</td>
        </tr>{expanded ? <tr className="purchasing-product-orders-row"><td colSpan={7}><div className="purchasing-product-orders" id={`purchasing-orders-${row.productId}-${row.currency}`}><strong>Purchase Orders for {row.sku}</strong><div className="table-wrap"><table><thead><tr><th>PO Number</th><th>PO Date</th><th>Vendor</th><th>Quantity Ordered</th><th>Product Cost</th></tr></thead><tbody>{row.orders.map((order) => <tr key={order.id}><td><Link className="text-action" href={withPurchasingReturn(`/?module=vendor-purchase-order&purchase_order=${order.id}`, sortHref(report.sort))}>{order.number}</Link></td><td>{dateLabel(order.date)}</td><td>{order.vendor}</td><td>{numberFormatter.format(order.quantity)}</td><td>{amountLabel(order.amount, row.currency)}</td></tr>)}</tbody></table></div></div></td></tr> : null}</Fragment>;
        }) : <tr><td colSpan={7}>{report.error ? "Choose a valid PO-date range." : search.trim() ? "No products match your search." : "No purchased products in this PO-date range."}</td></tr>}</tbody>
      </table></div>
    </article>
  </section>;
}
