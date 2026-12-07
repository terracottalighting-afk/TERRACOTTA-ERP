import { numberFormatter } from "@/lib/formatters";
import type { DistributionRow, PriceBasis, ProductDistributionsData } from "@/lib/product-distributions-data";

type Props = {
  brandId: string;
  brands: { id: string; name: string }[];
  data: ProductDistributionsData | null;
  error: string | null;
  priceBasis: PriceBasis;
};

function DistributionSection({ title, rows, total }: { title: string; rows: DistributionRow[]; total: number }) {
  return <section className="product-distribution-section"><h4>{title}</h4><div className="table-wrap"><table><thead><tr><th>Group</th><th>SKUs</th><th>Share of SKUs</th></tr></thead><tbody>
    {rows.length ? rows.map((row) => <tr key={row.label}><th scope="row">{row.label}</th><td>{numberFormatter.format(row.count)}</td><td><div className="product-distribution-share"><span>{numberFormatter.format(Math.round(row.percent * 10) / 10)}%</span><div aria-hidden="true" className="product-distribution-meter"><i style={{ width: `${row.percent}%` }} /></div></div></td></tr>) : <tr><td colSpan={3}>No SKUs in this selection.</td></tr>}
  </tbody><tfoot><tr><th scope="row">Total</th><td>{numberFormatter.format(total)}</td><td>{total ? "100%" : "0%"}</td></tr></tfoot></table></div></section>;
}

export function ProductDistributionsReport({ brandId, brands, data, error, priceBasis }: Props) {
  return <div className="product-distributions-report">
    <form action="/" className="best-sellers-filters" method="get">
      <input name="module" type="hidden" value="reports" />
      <input name="report_category" type="hidden" value="products" />
      <input name="report_tab" type="hidden" value="distributions" />
      <label>Brand<select defaultValue={brandId} name="report_brand"><option value="">All brands</option>{brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}</select></label>
      <label>Price basis<select defaultValue={priceBasis} name="report_price_basis"><option value="default_price">DN Base Price</option><option value="imap_price">IMAP</option><option value="msrp_price">MSRP</option></select></label>
      <button className="secondary-action secondary-action--light" type="submit">Apply filters</button>
    </form>
    {error ? <p className="form-error" role="alert">{error}</p> : null}
    {data ? <>
      <p className="product-distributions-summary">{numberFormatter.format(data.total)} non-deleted SKUs in the current catalog · {brands.find((brand) => brand.id === brandId)?.name ?? "All brands"}</p>
      <div className="product-distribution-grid">
        <DistributionSection rows={data.types} title="Product type distribution" total={data.total} />
        <DistributionSection rows={data.styles} title="Style / Suite distribution" total={data.total} />
        <DistributionSection rows={data.prices} title="Price distribution" total={data.total} />
      </div>
      <p className="product-performance-method">Each SKU counts once in each section. Product type uses the ERP subcategory, such as Chandelier; Style / Suite uses Signature Suite. Unassigned values remain in the totals. Price ranges use the selected price basis in USD, with separate rows for unpriced and non-USD products. Each section’s percentage denominator is the {numberFormatter.format(data.total)} selected SKUs.</p>
    </> : null}
  </div>;
}
