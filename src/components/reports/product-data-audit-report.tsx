import Link from "next/link";

import { auditFields, auditTabs, type AuditResult } from "@/lib/product-data-audit";

export function ProductDataAuditReport({ tab, field, searched, result, error }: {
  tab: string;
  field: string;
  searched: boolean;
  result: AuditResult | null;
  error: string | null;
}) {
  const selectedTab = auditTabs.find((item) => item.id === tab) ?? auditTabs[0];
  const fields = auditFields(selectedTab.id);
  const detailTab = selectedTab.id === "spec" ? "specs" : selectedTab.id === "box" ? "packing"
    : selectedTab.id === "image" ? "images" : selectedTab.id === "location" ? "inventory"
    : selectedTab.id === "documents" ? "documents" : selectedTab.id;

  return <section className="product-data-audit">
    <nav aria-label="Product data audit sections" className="tab-strip tab-strip--nested product-data-audit-tabs">
      {auditTabs.map((item) => <Link aria-current={selectedTab.id === item.id ? "page" : undefined}
        href={`/?module=reports&report_category=products&report_tab=data-audit&report_audit_tab=${item.id}`}
        key={item.id}>{item.label}</Link>)}
    </nav>
    <form action="/" className="product-data-audit-form">
      <input name="module" type="hidden" value="reports" />
      <input name="report_category" type="hidden" value="products" />
      <input name="report_tab" type="hidden" value="data-audit" />
      <input name="report_audit_tab" type="hidden" value={selectedTab.id} />
      <input name="report_audit_run" type="hidden" value="1" />
      <label htmlFor="report-audit-field">{selectedTab.id === "image" ? "Image type" : selectedTab.id === "documents" ? "Document type" : selectedTab.id === "box" ? "Packing check" : selectedTab.id === "location" ? "Location check" : "Data attribute"}</label>
      <div className="product-data-audit-controls">
        <select defaultValue={fields.some((item) => item.key === field) ? field : ""} id="report-audit-field" name="report_audit_field" required>
          <option value="">Select {selectedTab.id === "image" ? "an image type" : selectedTab.id === "documents" ? "a document type" : "a check or attribute"}</option>
          {fields.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
        </select>
        <button className="primary-action" type="submit">Search</button>
      </div>
    </form>
    {error ? <p className="form-alert" role="alert">{error}</p> : null}
    {result ? <>
      <p className="product-data-audit-summary"><strong>{result.products.length}</strong> of {result.totalScanned} non-deleted products {selectedTab.id === "location" && field === "unassigned" ? "have" : "are missing"} <strong>{result.fieldLabel}</strong>.</p>
      {result.products.length ? <div className="table-wrap"><table className="product-data-audit-table">
        <thead><tr><th>SKU</th><th>Product Name</th><th>Brand</th><th>Review</th></tr></thead>
        <tbody>{result.products.map((item) => <tr key={item.id}>
          <td><Link href={`/?module=products&product=${item.id}&product_tab=${detailTab}`}>{item.sku}</Link></td>
          <td>{item.name}</td><td>{item.brand}</td>
          <td><Link href={`/?module=products&product=${item.id}&product_tab=${detailTab}`}>Open {selectedTab.label}</Link></td>
        </tr>)}</tbody>
      </table></div> : <p className="reports-context-note">No matching products found.</p>}
    </> : !searched && !error ? <p className="reports-context-note">Select a check or attribute and click Search to find products that need attention.</p> : null}
  </section>;
}
