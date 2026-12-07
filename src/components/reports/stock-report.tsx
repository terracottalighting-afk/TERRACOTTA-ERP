import Link from "next/link";
import { dateLabel, numberFormatter } from "@/lib/formatters";
import type { getStockReport, StockSort } from "@/lib/stock-report-data";

type Props = {
  data: Awaited<ReturnType<typeof getStockReport>> | null;
  error: string | null;
  sort: StockSort;
  threshold: number;
};

function days(value: number | null) {
  return value === null ? "—" : numberFormatter.format(Math.round(value * 10) / 10);
}

export function StockReport({ data, error, sort, threshold }: Props) {
  return <div className="stock-report">
    <form action="/" className="best-sellers-filters" method="get">
      <input name="module" type="hidden" value="reports" />
      <input name="report_category" type="hidden" value="products" />
      <input name="report_tab" type="hidden" value="stock" />
      <label>Stock below<input defaultValue={Number.isFinite(threshold) ? threshold : ""} min="1" name="report_threshold" required step="1" type="number" /></label>
      <label>Rank by<select defaultValue={sort} name="report_sort"><option value="stock">Current stock, lowest first</option><option value="sellout_days">Days to sell out, fewest first</option></select></label>
      <button className="secondary-action secondary-action--light" type="submit">Apply filters</button>
    </form>
    {error ? <p className="form-error" role="alert">{error}</p> : null}
    {data ? <>
      <div className="stock-heading"><h4>Products with fewer than {numberFormatter.format(threshold)} available pieces</h4><p>{numberFormatter.format(data.rows.length)} matching SKUs · {numberFormatter.format(data.outOfStockCount)} out of stock · Sales pace: {dateLabel(data.from)} – {dateLabel(data.to)}</p></div>
      <p className="report-metric-note">Stock counts use current sellable pieces after allocations, limited by the scarcest required box for boxed products. The dates apply to sales pace. Out of stock means zero sellable pieces.</p>
      <div className="table-wrap"><table className="stock-table"><thead><tr><th>SKU</th><th>Product</th><th>Status</th><th>Current stock</th><th>Net sold, 12 months</th><th>Days per piece</th><th>Days to sell out</th></tr></thead><tbody>
        {data.rows.length ? data.rows.map((row) => <tr key={row.productId}><td><Link href={`/?module=products&product=${row.productId}`}>{row.sku}</Link></td><td>{row.name}</td><td>{row.status.replaceAll("_", " ")}</td><td>{numberFormatter.format(row.stock)}</td><td>{numberFormatter.format(row.soldPieces)}</td><td>{days(row.daysPerPiece)}</td><td>{days(row.daysToSellOut)}</td></tr>) : <tr><td colSpan={7}>No SKUs fall below this stock threshold.</td></tr>}
      </tbody></table></div>
      <p className="product-performance-method">Sales pace uses regular sales by invoice date, less posted return and RGA-linked credited pieces by issue date. Days per piece = days in that period ÷ net pieces sold. Estimated days to sell out = current stock × days per piece. Zero stock shows zero days to sell out. When net sales are zero or negative, no pace or sellout estimate is available for positive stock. Estimates assume the past sales pace continues and do not include incoming stock.</p>
    </> : null}
  </div>;
}
