"use client";

import Link from "next/link";
import { useState } from "react";
import { dateLabel, numberFormatter } from "@/lib/formatters";
import type { ProductPerformancePeriod } from "@/lib/product-performance";
import type { getWorstSellers } from "@/lib/worst-sellers-data";

type Props = {
  brandId: string;
  brands: { id: string; name: string }[];
  data: Awaited<ReturnType<typeof getWorstSellers>> | null;
  error: string | null;
  from: string;
  period: ProductPerformancePeriod;
  threshold: number;
  to: string;
};

export function WorstSellersReport({ brandId, brands, data, error, from, period, threshold, to }: Props) {
  const [selectedPeriod, setSelectedPeriod] = useState(period);
  return <div className="worst-sellers-report">
    <form action="/" className="best-sellers-filters" method="get">
      <input name="module" type="hidden" value="reports" />
      <input name="report_category" type="hidden" value="products" />
      <input name="report_tab" type="hidden" value="worst-sellers" />
      <label>Time period<select name="report_period" onChange={(event) => setSelectedPeriod(event.target.value as ProductPerformancePeriod)} value={selectedPeriod}>
        <option value="2y">2 years</option><option value="1y">1 year</option><option value="6m">6 months</option><option value="3m">3 months</option><option value="custom">Custom</option>
      </select></label>
      {selectedPeriod === "custom" ? <><label>From<input defaultValue={period === "custom" ? from : ""} name="report_from" required type="date" /></label><label>Through<input defaultValue={period === "custom" ? to : ""} name="report_to" required type="date" /></label></> : null}
      <label>Brand<select defaultValue={brandId} name="report_brand"><option value="">All brands</option>{brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}</select></label>
      <label>Fewer than (pieces)<input defaultValue={Number.isFinite(threshold) ? threshold : ""} min="1" name="report_threshold" required step="1" type="number" /></label>
      <button className="secondary-action secondary-action--light" type="submit">Apply filters</button>
    </form>
    {error ? <p className="form-error" role="alert">{error}</p> : null}
    {data ? <>
      <div className="worst-sellers-heading"><h4>SKUs sold fewer than {numberFormatter.format(threshold)} pieces</h4><p>{dateLabel(from)} – {dateLabel(to)} · {brands.find((item) => item.id === brandId)?.name ?? "All brands"} · {numberFormatter.format(data.rows.length)} matching SKUs · {numberFormatter.format(data.zeroCount)} with zero net sales</p></div>
      {data.unlinkedCredits ? <p className="form-error" role="alert">{numberFormatter.format(data.unlinkedCredits)} credit {data.unlinkedCredits === 1 ? "line was" : "lines were"} excluded because the original regular sale could not be verified.</p> : null}
      <div className="table-wrap"><table className="worst-sellers-table"><thead><tr><th>SKU</th><th>Product</th><th>Status</th><th>Net pieces sold</th></tr></thead><tbody>
        {data.rows.length ? data.rows.map((row) => <tr key={row.productId}><td><Link href={`/?module=products&product=${row.productId}`}>{row.sku}</Link></td><td>{row.name}</td><td>{row.status.replaceAll("_", " ")}</td><td>{numberFormatter.format(row.pieces)}</td></tr>) : <tr><td colSpan={4}>No SKUs fall below this threshold in the selected period.</td></tr>}
      </tbody></table></div>
      <p className="product-performance-method">Includes every non-deleted SKU, including those with no qualifying sales. Net pieces use issued invoices from regular orders dated within the period, less posted return credits dated within the period; display orders are excluded. Zero net sales appear first, followed by negative net pieces when returns exceed period sales, then positive counts in ascending order. A zero count can also mean the item was not yet offered for sale during the full period.</p>
    </> : null}
  </div>;
}
