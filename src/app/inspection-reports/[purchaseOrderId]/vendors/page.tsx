import { notFound } from "next/navigation";
import { PurchasingDetailHeader } from "@/components/purchasing/purchasing-detail-header";
import { ProductSaveButton } from "@/components/products/product-save-button";
import { loadVendorQaReport } from "@/lib/vendor-qa-report-data";
import { vendorQaReturnLinks } from "@/lib/vendor-qa-report-navigation";
import { openVendorQaReportAction } from "../../actions";

export default async function VendorQaSelectionPage({ params, searchParams }: {
  params: Promise<{ purchaseOrderId: string }>;
  searchParams: Promise<{ purchasing_return?: string; qa_line?: string; error?: string }>;
}) {
  const { purchaseOrderId } = await params;
  const { purchasing_return: origin, qa_line: line, error } = await searchParams;
  const selection = await loadVendorQaReport(purchaseOrderId);
  if (!selection) notFound();
  const links = vendorQaReturnLinks(purchaseOrderId, origin, line);
  return <main className="erp-workspace erp-workspace--module-dashboard qa-vendor-selection-page">
    <PurchasingDetailHeader title="Select a Vendor for QA Export" breadcrumbLabel="Export QA Report"
      section={{ label: selection.poNumber, href: links.order }} parent={{ label: "Ex-Factory QA", href: links.qa }} />
    <section className="dashboard-panel qa-export-selection">
      {error ? <p className="form-alert" role="alert">{error}</p> : null}
      {selection.unassigned.length ? <section className="form-alert" aria-labelledby="qa-unassigned">
        <h2 id="qa-unassigned">Vendor assignment required</h2>
        <p>Assign these PO lines to a vendor before exporting them. Assigned lines can be exported separately.</p>
        <ul>{selection.unassigned.map((product) => <li key={product.lineId}><strong>{product.sku}</strong> · {product.name}</li>)}</ul>
      </section> : null}
      {!selection.vendors.length ? <p>No inspected PO products are assigned to a vendor.</p> :
        <div className="data-section"><div className="section-title"><h2>Vendors</h2></div><div className="table-wrap"><table>
          <thead><tr><th>Vendor</th><th>PO Lines in Inspection</th><th>QA Status</th><th>Report</th></tr></thead>
          <tbody>{selection.vendors.map((vendor) => <tr key={vendor.id}>
            <th scope="row">{vendor.name}</th><td>{vendor.count}</td><td>{vendor.status}</td>
            <td><form action={openVendorQaReportAction}>
              <input name="purchase_order_id" type="hidden" value={purchaseOrderId} />
              <input name="vendor_id" type="hidden" value={vendor.id} />
              <input name="purchasing_return" type="hidden" value={origin ?? ""} />
              <input name="qa_line" type="hidden" value={line ?? ""} />
              <ProductSaveButton label="Open Report" pendingLabel="Preparing report..." disabled={!vendor.count} secondary />
            </form></td>
          </tr>)}</tbody>
        </table></div></div>}
    </section>
  </main>;
}
