import Link from "next/link";
import { Fragment } from "react";
import { money, numberFormatter } from "@/lib/formatters";
import { PurchaseOrderStatus } from "./purchase-order-status";
import { SubmitPurchaseOrderForReviewButton } from "./submit-purchase-order-for-review-button";
import { QaProductPicker } from "./qa-product-picker";
import { StatusBadge } from "@/components/ui";
import { inspectionAreaSummary, type PurchaseOrderQaStatus } from "@/lib/purchasing";

type PurchaseOrderTab = "profile" | "order_products" | "ex_factory_qa";
type PurchaseOrder = { id: string; vendor_id: string; vendor_po_number: string; vendor_name: string; vendor_address: string; vendor_contact_name: string | null; vendor_email: string | null; currency: string; status: string; po_date: string; expected_ready_date: string | null; expected_ship_date: string | null; expected_arrival_date: string | null; expected_available_date: string | null; freight_amount: number };
type ProductOption = { id: string; sku: string; name: string; vendor_item_number: string; unit_cost: number };
type Line = { id: string; product_id: string; sku: string; name: string; vendor_item_number: string; quantity_ordered: number; unit_cost: number; line_total: number; expected_ready_date: string | null; notes: string | null; production_status: string; qa_status: PurchaseOrderQaStatus };
type QaPoint = { id: string; area_id: string; point_name: string; expected_result: string | null; sort_order: number };
type QaArea = { id: string; area_name: string; sort_order: number; points: QaPoint[] };
type QaResult = { id: string; vendor_purchase_order_line_id: string; inspection_area_id: string | null; inspection_point_id: string | null; actual_result: string | null; pass_fail_status: "pass" | "fail" | "na"; notes: string | null; round_number: number };
type QaImage = { id: string; factory_inspection_line_id: string; display_name: string | null; original_file_name: string; uploaded_at: string; signed_url: string | null };
type QaWorkspace = { areas: QaArea[]; images: QaImage[]; inspection: { id: string; inspection_number: string; inspection_status: string } | null; productDetails: { lineId: string; sampledQuantity: number | null; inspectionDate: string | null }[]; productLineIds: string[]; results: QaResult[]; samplingSetupMissing: boolean; setupMissing: boolean };

const dateValue = (value: string | null) => value || "Not set";

export function PurchaseOrderDetail({ activeTab = "profile", addLineAction, addQaProductAction, deleteLineAction, editingLineId, editingSchedule, error, lines, order, products, qa, qaAddProduct, saveQaProductDetailsAction, saveQaResultAction, selectedQaLineId, submitForReviewAction, updateLineAction, updateScheduleAction, uploadQaImageAction }: { activeTab?: PurchaseOrderTab; addLineAction: (formData: FormData) => Promise<void>; addQaProductAction: (formData: FormData) => Promise<void>; deleteLineAction: (formData: FormData) => Promise<void>; editingLineId?: string; editingSchedule: boolean; error?: string; lines: Line[]; order: PurchaseOrder | null; products: ProductOption[]; qa: QaWorkspace; qaAddProduct?: boolean; saveQaProductDetailsAction: (formData: FormData) => Promise<void>; saveQaResultAction: (formData: FormData) => Promise<void>; selectedQaLineId?: string; submitForReviewAction: (formData: FormData) => Promise<{ destination?: string; error?: string }>; updateLineAction: (formData: FormData) => Promise<void>; updateScheduleAction: (formData: FormData) => Promise<void>; uploadQaImageAction: (formData: FormData) => Promise<void> }) {
  if (!order) return <section className="dashboard-panel"><div className="form-alert">Purchase order was not found.</div><Link className="secondary-action secondary-action--light" href="/?module=purchasing">Back to Purchasing</Link></section>;

  const editable = ["draft", "ready_for_review", "for_vendor_confirmation"].includes(order.status);
  const canSubmitForReview = order.status === "draft";
  const reviewHref = `/?module=vendor-purchase-order-review&purchase_order=${order.id}`;
  const workspaceHref = `/?module=vendor-purchase-order&purchase_order=${order.id}`;
  const tabHref = (tab: PurchaseOrderTab) => `${workspaceHref}&po_tab=${tab}`;
  const displayedTab = editingSchedule ? "profile" : activeTab;

  return <section className="dashboard-panel">
    <section className="form-header"><div><span className="eyebrow">Purchase Order</span><h2>{order.vendor_po_number}</h2><p><Link className="text-action" href={`/?module=vendor&vendor=${order.vendor_id}`}>{order.vendor_name}</Link> · {order.currency}</p></div><Link className="secondary-action secondary-action--light" href="/?module=purchasing">Back to Purchasing</Link></section>
    <PurchaseOrderStatus status={order.status} />
    {error ? <div className="form-alert">{decodeURIComponent(error)}</div> : null}
    <section aria-label="Purchase order sections" className="tab-strip container-detail-tabs" role="tablist">
      <Link aria-current={displayedTab === "profile" ? "page" : undefined} href={tabHref("profile")} role="tab">Profile</Link>
      <Link aria-current={displayedTab === "order_products" ? "page" : undefined} href={tabHref("order_products")} role="tab">Order Products</Link>
      <Link aria-current={displayedTab === "ex_factory_qa" ? "page" : undefined} href={tabHref("ex_factory_qa")} role="tab">Ex-Factory QA</Link>
    </section>

    {displayedTab === "profile" ? <section className="detail-grid" role="tabpanel">
      <article className="info-panel"><div className="section-title"><h3>Vendor Details</h3></div><dl><div><dt>Name</dt><dd><Link className="text-action" href={`/?module=vendor&vendor=${order.vendor_id}`}>{order.vendor_name}</Link></dd></div><div><dt>Address</dt><dd className="preserve-lines">{order.vendor_address || "Not set"}</dd></div><div><dt>Contact Name</dt><dd>{order.vendor_contact_name || "Not set"}</dd></div><div><dt>Contact Email</dt><dd>{order.vendor_email || "Not set"}</dd></div></dl></article>
      <article className="info-panel"><div className="section-title"><h3>Order Schedule</h3>{editingSchedule ? <Link className="text-action" href={tabHref("profile")}>Cancel</Link> : <Link className="text-action" href={`${tabHref("profile")}&po_edit=schedule`}>Edit</Link>}</div>{editingSchedule ? <form action={updateScheduleAction} className="customer-form"><input name="purchase_order_id" type="hidden" value={order.id} /><div className="form-grid"><label>PO Date<input defaultValue={order.po_date} name="po_date" required type="date" /></label><label>Expected Ready<input defaultValue={order.expected_ready_date ?? ""} name="expected_ready_date" type="date" /></label><label>Expected Ship<input defaultValue={order.expected_ship_date ?? ""} name="expected_ship_date" type="date" /></label><label>Expected Arrival<input defaultValue={order.expected_arrival_date ?? ""} name="expected_arrival_date" type="date" /></label><label>Expected Available<input defaultValue={order.expected_available_date ?? ""} name="expected_available_date" type="date" /></label><label>Expected Freight Cost<input defaultValue={order.freight_amount} min="0" name="freight_amount" step="0.01" type="number" /></label></div><div className="form-actions"><button className="primary-action" type="submit">Save Schedule</button></div></form> : <dl><div><dt>PO Date</dt><dd>{dateValue(order.po_date)}</dd></div><div><dt>Expected Ready</dt><dd>{dateValue(order.expected_ready_date)}</dd></div><div><dt>Expected Ship</dt><dd>{dateValue(order.expected_ship_date)}</dd></div><div><dt>Expected Arrival</dt><dd>{dateValue(order.expected_arrival_date)}</dd></div><div><dt>Expected Available</dt><dd>{dateValue(order.expected_available_date)}</dd></div><div><dt>Expected Freight Cost</dt><dd>{money(order.freight_amount)} {order.currency}</dd></div></dl>}</article>
    </section> : null}

    {displayedTab === "order_products" ? <section className="section-stack" role="tabpanel">
      {editable ? <form action={addLineAction} className="customer-form"><input name="purchase_order_id" type="hidden" value={order.id} /><fieldset><legend>Add Product</legend><div className="form-grid"><label>Vendor Product<select name="vendor_product_id" required defaultValue=""><option disabled value="">Select a vendor product</option>{products.map(product => <option key={product.id} value={product.id}>{product.sku} · {product.name} · {money(product.unit_cost)} {order.currency}</option>)}</select></label><label>Quantity<input min="0.001" name="quantity_ordered" required step="0.001" type="number" /></label><label>Expected Ready Date<input defaultValue={order.expected_ready_date ?? ""} name="expected_ready_date" type="date" /></label><label>Line Notes<input name="notes" /></label></div></fieldset><div className="form-actions"><button className="primary-action" disabled={!products.length} type="submit">Add Product</button></div>{!products.length ? <div className="form-alert">This vendor has no active vendor products yet.</div> : null}</form> : null}
      <article className="data-section">
        <div className="section-title"><h3>Order Products</h3><span>{lines.length}</span></div>
        {lines.length ? <div className="table-wrap"><table><thead><tr><th>SKU</th><th>Vendor Code</th><th>Product</th><th>Quantity</th><th>QA Status</th><th>Unit Cost</th><th>Line Total</th>{editable ? <th>Action</th> : null}</tr></thead><tbody>{lines.map((line) => editingLineId === line.id && editable ? <tr className="po-line-editor-row" key={line.id}><td colSpan={8}><form action={updateLineAction} className="po-line-editor"><input name="purchase_order_id" type="hidden" value={order.id} /><input name="line_id" type="hidden" value={line.id} /><div className="po-line-editor-heading"><div><span className="eyebrow">Edit Product Line</span><strong>{line.sku} · {line.name}</strong></div><span>{line.vendor_item_number}</span></div><div className="po-line-editor-grid"><label>Quantity<input defaultValue={line.quantity_ordered} min="0.001" name="quantity_ordered" required step="0.001" type="number" /></label><label>Expected Ready Date<input defaultValue={line.expected_ready_date ?? ""} name="expected_ready_date" type="date" /></label><label>Line Notes<input defaultValue={line.notes ?? ""} name="notes" /></label></div><div className="form-actions"><button className="primary-action" type="submit">Save Product</button><Link className="secondary-action secondary-action--light" href={tabHref("order_products")}>Cancel</Link></div></form></td></tr> : <tr key={line.id}><td>{line.sku}</td><td>{line.vendor_item_number}</td><td>{line.name}</td><td>{numberFormatter.format(line.quantity_ordered)}</td><td><StatusBadge tone={line.qa_status === "pass" ? "good" : line.qa_status === "failed" ? "danger" : "neutral"} value={line.qa_status} /></td><td>{money(line.unit_cost)} {order.currency}</td><td>{money(line.line_total)} {order.currency}</td>{editable ? <td><Link className="text-action" href={`${tabHref("order_products")}&po_line=${line.id}`}>Edit</Link><form action={deleteLineAction} className="inline-form"><input name="purchase_order_id" type="hidden" value={order.id} /><input name="line_id" type="hidden" value={line.id} /><button className="text-action text-action--button text-action--danger" type="submit">Delete</button></form></td> : null}</tr>)}</tbody></table></div> : <p className="fieldset-note">Add products to begin building this purchase order.</p>}
      </article>
      {editable ? <div className="form-actions">{canSubmitForReview ? (lines.length ? <SubmitPurchaseOrderForReviewButton label="Proceed to Confirm" purchaseOrderId={order.id} submitAction={submitForReviewAction} /> : <span className="fieldset-note">Add at least one product before proceeding to confirmation.</span>) : <Link className="secondary-action secondary-action--light" href={reviewHref}>Return to Review</Link>}</div> : <div className="form-actions"><Link className="secondary-action secondary-action--light" href={reviewHref}>View Review</Link></div>}
    </section> : null}

    {displayedTab === "ex_factory_qa" ? <ExFactoryQaPanel addProductAction={addQaProductAction} addingProduct={qaAddProduct} areas={qa.areas} images={qa.images} inspection={qa.inspection} lines={lines} orderId={order.id} productDetails={qa.productDetails} productLineIds={qa.productLineIds} results={qa.results} samplingSetupMissing={qa.samplingSetupMissing} saveProductDetailsAction={saveQaProductDetailsAction} saveResultAction={saveQaResultAction} selectedLineId={selectedQaLineId} setupMissing={qa.setupMissing} uploadImageAction={uploadQaImageAction} /> : null}
  </section>;
}

function ExFactoryQaPanel({ addProductAction, addingProduct, areas, images, inspection, lines, orderId, productDetails, productLineIds, results, samplingSetupMissing, saveProductDetailsAction, saveResultAction, selectedLineId, setupMissing, uploadImageAction }: { addProductAction: (formData: FormData) => Promise<void>; addingProduct?: boolean; areas: QaArea[]; images: QaImage[]; inspection: QaWorkspace["inspection"]; lines: Line[]; orderId: string; productDetails: QaWorkspace["productDetails"]; productLineIds: string[]; results: QaResult[]; samplingSetupMissing: boolean; saveProductDetailsAction: (formData: FormData) => Promise<void>; saveResultAction: (formData: FormData) => Promise<void>; selectedLineId?: string; setupMissing: boolean; uploadImageAction: (formData: FormData) => Promise<void> }) {
  const qaLines = lines.filter((line) => productLineIds.includes(line.id));
  const availableLines = lines.filter((line) => !productLineIds.includes(line.id) && line.production_status !== "cancelled");
  const selectedLine = qaLines.find((line) => line.id === selectedLineId) ?? qaLines[0] ?? null;
  const selectedProductDetails = productDetails.find((product) => product.lineId === selectedLine?.id);
  const baseHref = `/?module=vendor-purchase-order&purchase_order=${orderId}&po_tab=ex_factory_qa`;
  const addProductButton = availableLines.length && !addingProduct
    ? <Link className="primary-action qa-add-product-button" href={`${baseHref}&qa_add=1`}>Add a Product</Link>
    : <button className="primary-action qa-add-product-button" disabled title={addingProduct ? "Product picker is open" : "All eligible PO SKUs have been added for inspection"} type="button">Add a Product</button>;
  if (setupMissing) return <article className="data-section" role="tabpanel"><div className="section-title"><h3>Ex-Factory QA</h3><button className="primary-action qa-add-product-button" disabled type="button">Add a Product</button></div><p className="form-alert">Run the Ex-Factory QA SQL migrations, including 202610140004_factory_inspection_rounds.sql, to enable inspection rounds.</p></article>;
  if (!lines.length) return <article className="data-section" role="tabpanel"><div className="section-title"><h3>Ex-Factory QA</h3>{addProductButton}</div><p className="fieldset-note">Add products to this purchase order before recording inspections.</p></article>;

  const selectedResults = results.filter((result) => result.vendor_purchase_order_line_id === selectedLine?.id);
  const roundsFor = (pointId: string) => selectedResults.filter((result) => result.inspection_point_id === pointId).sort((a, b) => a.round_number - b.round_number);
  const areaSummaries = areas.map((area) => ({
    area,
    summary: inspectionAreaSummary(area.points.map((point) => point.id), selectedResults),
  }));
  return <section className="qa-inspection-workspace" role="tabpanel">
    <div className="section-title qa-inspection-heading"><div><h3>Ex-Factory QA</h3><p>{inspection ? `${inspection.inspection_number} · ${inspection.inspection_status.replaceAll("_", " ")}` : "Inspection results have not been started."}</p></div><div className="qa-inspection-heading-actions"><Link className="text-action" href={`/inspection-reports/${orderId}/overall`}>Overall Inspection Report</Link>{addProductButton}{addingProduct ? <Link className="text-action" href={baseHref}>Cancel</Link> : null}</div></div>
    {addingProduct ? <QaProductPicker action={addProductAction} lines={availableLines} orderId={orderId} /> : null}
    {!qaLines.length ? <p className="fieldset-note">No products have been added for inspection yet.</p> : null}
    {!areas.length ? <p className="fieldset-note">No active QA inspection areas have been configured in Admin Settings.</p> : null}
    {qaLines.length && areas.length ? <>
    <section aria-label="Purchase order SKU inspections" className="tab-strip tab-strip--nested qa-sku-tabs" role="tablist">{qaLines.map((line) => <Link aria-current={selectedLine?.id === line.id ? "page" : undefined} href={`${baseHref}&qa_line=${line.id}`} key={line.id} role="tab">{line.sku}</Link>)}</section>
    <div className="qa-selected-sku"><strong>{selectedLine?.sku}</strong><span>{selectedLine?.name}</span><span>{numberFormatter.format(selectedLine?.quantity_ordered ?? 0)} ordered</span><span>Sampled Num: {selectedProductDetails?.sampledQuantity === null || selectedProductDetails?.sampledQuantity === undefined ? "Not recorded" : numberFormatter.format(selectedProductDetails.sampledQuantity)}</span><a className="text-action qa-report-link" href={`/inspection-reports/${orderId}/${selectedLine?.id}`}>Item Inspection Report</a></div>
    <div className="qa-inspection-result"><strong>Status</strong><StatusBadge tone={selectedLine?.qa_status === "pass" ? "good" : selectedLine?.qa_status === "failed" ? "danger" : "neutral"} value={selectedLine?.qa_status === "pass" ? "Pass" : selectedLine?.qa_status === "failed" ? "Failed" : "Pending"} /></div>
    {!samplingSetupMissing ? <form action={saveProductDetailsAction} className="qa-sample-details"><input name="purchase_order_id" type="hidden" value={orderId} /><input name="purchase_order_line_id" type="hidden" value={selectedLine?.id} /><label>Sampled Number<input defaultValue={selectedProductDetails?.sampledQuantity ?? ""} max={selectedLine?.quantity_ordered} min="1" name="sampled_quantity" required step="1" type="number" /></label><label>Inspection Date<input defaultValue={selectedProductDetails?.inspectionDate ?? ""} name="inspection_date" required type="date" /></label><button className="small-action" type="submit">Save Sample Details</button></form> : null}
    <div aria-hidden="true" className="qa-section-divider" />
    <article aria-label="Inspection area summary" className="data-section qa-summary-section">
      <div className="section-title"><h3>Inspection Summary</h3></div>
      <div className="table-wrap"><table className="qa-summary-table">
        <thead><tr><th>Inspection Area</th><th>Total Inspection Points</th><th>Inspected Num</th><th>Passed Num</th><th>Failed Num</th><th>Overall</th></tr></thead>
        <tbody>{areaSummaries.map(({ area, summary }) => <tr key={area.id}>
          <td><a className="text-action" href={`#qa-area-${area.id}`}>{area.area_name}</a></td>
          <td>{summary.total}</td><td>{summary.inspected}</td><td>{summary.passed}</td><td>{summary.failed}</td>
          <td className="qa-summary-overall" data-result={summary.overall.toLowerCase()}>{summary.overall}</td>
        </tr>)}</tbody>
      </table></div>
    </article>
    <div aria-hidden="true" className="qa-section-divider" />
    <div className="section-title qa-details-heading"><h3>Inspection Details</h3></div>
    <div className="stacked-sections qa-inspection-areas">{areaSummaries.map(({ area, summary }, index) => {
      return <Fragment key={area.id}>
        {index > 0 ? <div aria-hidden="true" className="qa-section-divider" /> : null}
        <article className="data-section qa-inspection-area" id={`qa-area-${area.id}`}>
        <div className="section-title qa-area-title">
          <h3>{area.area_name}</h3>
          <dl className="qa-area-summary" aria-label={`Inspection summary for ${area.area_name}`}>
            <div><dt>Total Inspection Points:</dt><dd>{summary.total}</dd></div>
            <div><dt>Inspected Num:</dt><dd>{summary.inspected}</dd></div>
            <div><dt>Passed Num:</dt><dd>{summary.passed}</dd></div>
            <div><dt>Failed Num:</dt><dd>{summary.failed}</dd></div>
            <div><dt>Overall:</dt><dd data-result={summary.overall.toLowerCase()}>{summary.overall}</dd></div>
          </dl>
        </div>
        <div className="table-wrap"><table className="qa-inspection-table">
          <thead><tr><th>Inspection Point</th><th>Observed Result</th><th>Round</th><th>Result</th><th>Images</th></tr></thead>
          <tbody>{area.points.flatMap((point) => {
            const rounds = roundsFor(point.id);
            return (rounds.length ? rounds : [null]).map((result, index) => {
              const roundNumber = result?.round_number ?? 1;
              const historical = index < rounds.length - 1;
              const formId = `qa-result-${selectedLine?.id}-${point.id}-${roundNumber}`;
              const pointImages = images.filter((image) => image.factory_inspection_line_id === result?.id);
              return <tr data-result={result?.pass_fail_status === "fail" ? "fail" : undefined} key={`${point.id}-${roundNumber}`}>
                <td><strong>{point.point_name}</strong><div className="qa-expected-result">{point.expected_result || "Not set"}</div></td>
                <td>{historical ? <div className="qa-readonly-result">{result?.actual_result}</div> : <form action={saveResultAction} id={formId}><input name="purchase_order_id" type="hidden" value={orderId} /><input name="purchase_order_line_id" type="hidden" value={selectedLine?.id} /><input name="inspection_point_id" type="hidden" value={point.id} /><input name="round_number" type="hidden" value={roundNumber} /><textarea aria-label={`Observed result for ${point.point_name}, round ${roundNumber}`} defaultValue={result?.actual_result ?? ""} name="actual_result" required /></form>}</td>
                <td>{roundNumber}</td>
                <td>{historical ? <strong className="qa-historical-fail">FAIL</strong> : <><select aria-label={`PASS or FAIL for ${point.point_name}, round ${roundNumber}`} defaultValue={result?.pass_fail_status === "pass" || result?.pass_fail_status === "fail" ? result.pass_fail_status : ""} form={formId} name="pass_fail_status" required><option disabled value="">Select</option><option value="pass">PASS</option><option value="fail">FAIL</option></select><button className="text-action text-action--button qa-save-result" form={formId} type="submit">Save</button></>}</td>
                <td>{pointImages.length ? <div className="qa-image-links">{pointImages.map((image) => image.signed_url ? <a className="text-action" href={image.signed_url} key={image.id} rel="noreferrer" target="_blank">{image.display_name || image.original_file_name}</a> : <span key={image.id}>{image.display_name || image.original_file_name}</span>)}</div> : <span className="fieldset-note">No images</span>}{!historical ? <details className="qa-image-upload"><summary className="text-action">Upload Image</summary><form action={uploadImageAction}><input name="purchase_order_id" type="hidden" value={orderId} /><input name="purchase_order_line_id" type="hidden" value={selectedLine?.id} /><input name="inspection_point_id" type="hidden" value={point.id} /><input name="round_number" type="hidden" value={roundNumber} /><input accept="image/*" aria-label={`Image for ${point.point_name}, round ${roundNumber}`} name="inspection_image" required type="file" /><input name="display_name" placeholder="Image note (optional)" /><button className="small-action" type="submit">Upload</button></form></details> : null}</td>
              </tr>;
            });
          })}</tbody>
        </table></div>
        </article>
      </Fragment>;
    })}</div>
    </> : null}
  </section>;
}
