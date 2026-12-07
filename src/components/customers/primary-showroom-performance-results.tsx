import { EmptyState } from "@/components/ui";
import { dateLabel, money, numberFormatter } from "@/lib/formatters";
import type { ShowroomPerformance, ShowroomPerformanceType } from "@/lib/primary-showroom-performance";

export function PrimaryShowroomPerformanceResults({ customerName, locationName, locationAddress, performance, reportType }: {
  customerName: string;
  locationName: string;
  locationAddress: string;
  performance: ShowroomPerformance;
  reportType: ShowroomPerformanceType;
}) {
  if (performance.error) return <p className="form-alert" role="alert">{performance.error}</p>;

  return <section className="primary-showroom-performance" aria-label="Performance results">
    <section className="info-panel showroom-performance-scope" aria-label="Applied report filters">
      <dl>
        <div><dt>Applied date range</dt><dd><time dateTime={performance.startDate}>{dateLabel(performance.startDate)}</time> through <time dateTime={performance.endDate}>{dateLabel(performance.endDate)}</time></dd></div>
        <div><dt>Customer account</dt><dd>{customerName}</dd></div>
        <div><dt>Attributed ship-to location</dt><dd>{locationName}{locationAddress ? <small>{locationAddress}</small> : null}</dd></div>
      </dl>
      <p>Regular orders only. Display orders and other order types are excluded. Orders use the saved order ship-to; shipments use the saved packing list ship-to.</p>
      <p>Included order statuses are Open, Partially Shipped, Shipped, Pending Invoicing, Partially Closed, and Closed. Deleted orders are excluded.</p>
    </section>
    {reportType === "total" ? <>
      <dl className="metric-grid showroom-performance-metrics">
        <div className="metric"><dt>Orders placed</dt><dd>{numberFormatter.format(performance.orderCount)}</dd><small>Order records dated in range, including orders yet to ship.</small></div>
        <div className="metric"><dt>Ordered product subtotal</dt><dd>{money(performance.orderAmount)}</dd><small>Full product subtotal by order date, including shipped and unshipped items. Excludes freight and tax.</small></div>
        <div className="metric"><dt>Shipped product amount</dt><dd>{money(performance.shippedAmount)}</dd><small>Product line totals after discounts by confirmed ship date, including shipments from earlier orders. Excludes freight and tax.</small></div>
        <div className="metric"><dt>Distinct SKUs shipped</dt><dd>{numberFormatter.format(performance.itemized.length)}</dd><small>Unique SKUs in those confirmed shipments.</small></div>
      </dl>
      <article className="data-section">
        <div className="section-title"><h3>Shipped SKUs</h3></div>
        {performance.itemized.length ? <div className="sku-chip-list">{performance.itemized.map((item) => <span key={item.sku}>{item.sku}</span>)}</div> : <EmptyState text="No regular-order products were shipped to this location during the applied period." />}
      </article>
    </> : <article className="data-section showroom-performance-itemized">
      <div className="section-title"><div><h3>Shipped Sales by SKU</h3><p>Pieces and product amounts use confirmed ship dates, including shipments from earlier orders. Amounts reflect line discounts and exclude freight and tax. Display history reflects showroom records at the time of viewing.</p></div></div>
      {performance.itemized.length ? <div className="table-wrap"><table>
        <thead><tr><th>SKU</th><th>Brand</th><th>Pieces Shipped</th><th>Shipped Product Amount</th><th>Display History</th></tr></thead>
        <tbody>{performance.itemized.map((item) => <tr key={item.sku}><th scope="row">{item.sku}</th><td>{item.brandName}</td><td>{numberFormatter.format(item.quantityShipped)}</td><td>{money(item.salesAmount)}</td><td>{item.displayStatus === "current" ? "Current display" : item.displayStatus === "past" ? "Past display" : "No display record"}</td></tr>)}</tbody>
        <tfoot><tr><th scope="row" colSpan={2}>Shipment totals</th><td>{numberFormatter.format(performance.itemized.reduce((total, item) => total + item.quantityShipped, 0))}</td><td>{money(performance.shippedAmount)}</td><td /></tr></tfoot>
      </table></div> : <EmptyState text="No regular-order products were shipped to this location during the applied period." />}
    </article>}
  </section>;
}
