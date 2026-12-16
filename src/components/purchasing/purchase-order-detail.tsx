import {Overview,OrderProgress,BatchList,Movement} from "./po-overview";
import {progress,type Operations} from "@/lib/po-progress";
import {InlineEdit,ProductLineEdit} from "./po-inline-edit";
import {Revision} from "./purchase-order-review-decision";
import {poStage} from "./po-history";
import {PoNotice, PoHistory, type PoActivity} from "./po-history";
import { PurchaseOrderEditor } from "./purchase-order-editor";
import type { Defaults } from "@/lib/po-schedule";
import type { ErpEditorAction } from "@/components/ui/erp-form";
import { ProductionBatches } from "./production-batches";
import Link from "next/link";
import { vendorPurchasingHref, withPurchasingReturn } from "@/lib/purchasing-navigation";
import { numberFormatter } from "@/lib/formatters";
import { formatVendorPrice } from "@/lib/vendor-price-currency";
import { PurchaseOrderAmounts, type PurchaseOrderAmountsData } from "./purchase-order-amounts";
import type { QaLoadedLine, QaLoadingDecision } from "@/lib/container-qa-exceptions";
import { PurchaseOrderStatus } from "./purchase-order-status";
import { SubmitPurchaseOrderForReviewButton } from "./submit-purchase-order-for-review-button";
import { StatusBadge } from "@/components/ui";
import type { PurchaseOrderQaStatus } from "@/lib/purchasing";
import { ExFactoryQaPanel, type QaWorkspace } from "./ex-factory-qa-panel";

import {InternalNote} from "./po-inline-edit";
type PurchaseOrderTab = string;
type PurchaseOrder = PurchaseOrderAmountsData & { updated_at:string; notes?:string|null; id: string; vendor_id: string; vendor_po_number: string; vendor_name: string; vendor_address: string; vendor_contact_name: string | null; vendor_email: string | null; status: string; po_date: string; expected_ready_date: string | null; expected_ship_date: string | null; expected_arrival_date: string | null; expected_available_date: string | null };
import { ProductPicker } from "./po-product-picker";
import type { CatalogProduct, SaveProducts } from "@/lib/po-products";
type Line = {internal_line_notes?:string|null;legacyNote?:string|null; quantity_received?:number|null; line_status?:string; id: string; product_id: string; sku: string; name: string; vendor_item_number: string; quantity_ordered: number; quantity_exited_factory: number; unit_cost: number; line_total: number; expected_ready_date: string | null; notes: string | null; production_status: string; qa_status: PurchaseOrderQaStatus };


export function PurchaseOrderDetail({ access,saveNote,operations,batches=false,warehouse=false,canEmail,canReview,today,page=1,pick,activity, loadDefaults, activeTab = "profile", saveProducts, addQaProductAction, deleteLineAction, editingLineId, editingSchedule, error, lines, order, products, purchasingOrigin, qa, qaLoadedLines, qaDecisions, qaFirstResultDates, resolveQaExceptionAction, qaAddProduct, saveQaProductDetailsAction, saveQaResultAction, finalizeQaAction, selectedQaLineId, submitForReviewAction, updateLineAction, updateScheduleAction, uploadQaImageAction }: { access?:import("@/lib/po-visibility").PoAccess;saveNote?:(form:FormData)=>Promise<{error:string}>;operations?:Operations|null;batches?:boolean;warehouse?:boolean;canEmail?:boolean;canReview?:boolean;today?:string;page?:number;pick?:boolean;activity?:PoActivity|null; loadDefaults: (id: string) => Promise<Defaults | null>; activeTab?: PurchaseOrderTab; saveProducts?:SaveProducts; addQaProductAction: (formData: FormData) => Promise<void>; deleteLineAction: (formData: FormData) => Promise<void>; editingLineId?: string; editingSchedule: boolean; error?: string; purchasingOrigin?: string; lines: Line[]; order: PurchaseOrder | null; products: CatalogProduct[]; qa: QaWorkspace; qaLoadedLines: QaLoadedLine[]; qaDecisions: QaLoadingDecision[]; qaFirstResultDates: Record<string, string>; resolveQaExceptionAction?: (formData: FormData) => Promise<void>; qaAddProduct?: boolean; saveQaProductDetailsAction: (formData: FormData) => Promise<void>; saveQaResultAction: (formData: FormData) => Promise<void>; finalizeQaAction: (formData: FormData) => Promise<void>; selectedQaLineId?: string; submitForReviewAction: (formData: FormData) => Promise<{ destination?: string; error?: string }>; updateLineAction: (formData: FormData) => Promise<{error:string}>; updateScheduleAction: ErpEditorAction; uploadQaImageAction: (formData: FormData) => Promise<void> }) {
  if (!order) return <section className="dashboard-panel"><div className="form-alert">Purchase order was not found.</div><Link className="secondary-action secondary-action--light" href="/?module=purchasing">Back to Purchasing</Link></section>;


  const editable = !!saveProducts && order.status==="draft";

  const reviewHref = withPurchasingReturn(`/?module=vendor-purchase-order-review&purchase_order=${order.id}`, purchasingOrigin);
  const workspaceHref = withPurchasingReturn(`/?module=vendor-purchase-order&purchase_order=${order.id}`, purchasingOrigin);
  const tabHref = (tab: PurchaseOrderTab) => `${workspaceHref}&po_tab=${tab}`;
  editingSchedule=(!!saveProducts&&order.status==="draft"||!!access?.schedule||(!access&&!!saveProducts)) && editingSchedule && ["draft","ready_for_review","for_vendor_confirmation"].includes(order.status);
  const displayedTab = editingSchedule ? "profile" : activeTab;

  const result=progress(lines,operations);
  // Prefer actual scope results over older line labels. Preserve historical exceptions.
  if (operations?.coverage) lines=lines.map(line=>{
    const coverage=operations.coverage?.[line.id];
    if(!coverage)return line;
    if(coverage.failed>0)return {...line,qa_status:"failed"};
    if(!coverage.partial&&coverage.passed===line.quantity_ordered&&coverage.passed>0)return {...line,qa_status:"pass"};
    if(coverage.passed>0&&line.qa_status==="pass")return {...line,qa_status:"not_inspected"};
    return line;
  });
  const {status}=order;
  const official=activity?.valid && !order.financialMismatch;
  const accepted=activity?.events.some(e=>e.action==="confirm");
  const waiting=status==="for_vendor_confirmation";
  const writing=!!saveProducts;
  const commercial=access?.cost!==false;
  const draft=status==="draft";
  const exportHref=withPurchasingReturn("/?module=vendor-purchase-order-document&purchase_order="+order.id+"&po_revision="+activity?.revision+"&po_version="+encodeURIComponent(order.updated_at),purchasingOrigin);
  const tabs=[["profile","Overview"],["order_products","Order Products ("+lines.length+")"],
   ...(batches?[["batches","Production Batches"+(result.batches==null?"":" ("+result.batches+")")]]:[]),
   ["ex_factory_qa","Ex-Factory QA"],["containers","Containers"+(result.containers?" ("+result.containers.length+")":"")],["receiving","Receiving"],["history","History"]];
  const secondary="secondary-action secondary-action--light";
  const failed=lines.filter(l=>l.qa_status==="failed"&&l.production_status!=="cancelled");
  return <section className={"pod"+(displayedTab==="order_products"?" po-product-page":"")}>
    <div className="pod-top">
      <div className="pod-id"><Link href={vendorPurchasingHref(order.vendor_id,"profile",purchasingOrigin)}>{order.vendor_name}</Link>
        <span>{order.currency}</span><span className={"po-stage "+status}>{poStage(status)}</span>
        {accepted && !["in_production","confirmed"].includes(status)&&<span className="po-stage in_production">Vendor Confirmed</span>}
        {activity?.revision&&<span>Rev. {activity.revision}</span>}</div>
      {!editingSchedule && !editingLineId && <div className="pod-actions">
        {(draft?writing||access?.schedule:access?.schedule??writing) && ["draft","ready_for_review","for_vendor_confirmation"].includes(status) && displayedTab==="profile" &&
          <Link className={secondary} href={tabHref("profile")+"&po_edit=schedule"}>{draft&&writing?"Edit PO":"Edit Schedule"}</Link>}
        {editable && displayedTab!=="order_products" && <>
          <Link className={lines.length?secondary:"primary-action"} href={tabHref("order_products")+"&po_pick=1"}>Add Products</Link>
          {access?.submit!==false&&!!lines.length&&!order.financialMismatch&&<SubmitPurchaseOrderForReviewButton label="Submit for Approval" purchaseOrderId={order.id} submitAction={submitForReviewAction}/>}</>}
        {draft&&!editable&&access?.submit&&!!lines.length&&!order.financialMismatch&&<SubmitPurchaseOrderForReviewButton label="Submit for Approval" purchaseOrderId={order.id} submitAction={submitForReviewAction}/>}
        {(writing||canReview) && status==="ready_for_review" && <Link className={canReview?"primary-action":secondary} href={reviewHref}>{canReview?"Review PO":"View Submission"}</Link>}
        {official&&access?.download!==false&&<details className="pod-more"><summary className={secondary}>More Actions</summary><div><Link className={secondary} href={exportHref+"&po_delivery=download"}>Download PO</Link>
          {canEmail&&<Link className={secondary} href={exportHref+"&po_delivery=email"}>Email PO</Link>}</div></details>}
        {waiting&&(access?.revise??writing)&&!lines.some(l=>l.quantity_exited_factory>0||Number(l.quantity_received)>0)&&<Revision action={submitForReviewAction}/>}
        {waiting&&official&&(access?.confirm??writing)&&<Link className="primary-action" href={reviewHref+"&po_vendor_confirmation=1"}>Record Vendor Confirmation</Link>}
        {status==="in_production"&&(access?.production??writing)&&displayedTab!=="batches"&&<Link className="primary-action" href={withPurchasingReturn("/?module=vendor-purchase-order-production&purchase_order="+order.id,purchasingOrigin)}>Production Update</Link>}
      </div>}
    </div>
    <OrderProgress result={result} href={tabHref} enabled={batches}/>
    {commercial&&<PurchaseOrderAmounts compact order={order} tariffRatePercent={order.tariffRatePercent}/>}
    {!operations&&order.updated_at&&<p className="po-correction">Container and batch details unavailable. Check the purchasing read service.</p>}
    {draft&&<PoNotice activity={activity} status={status}/>}
    {commercial&&waiting&&!official&&!order.financialMismatch&&<p role="alert" className="form-alert">Approval evidence unavailable. Review the revision before issuing or confirming this PO.</p>}
    {result.issues.length>0&&<details className="form-alert"><summary>Quantity reconciliation required ({result.issues.length})</summary>{result.issues.map(message=><p key={message}>{message}</p>)}</details>}
    {access?.qa!==false&&failed.length>0&&<Link className="po-correction" href={tabHref("ex_factory_qa")}>Review failed QA results on {failed.length} lines</Link>}
    {status==="in_production"&&result.sum.factory>0&&today&&order.expected_ship_date&&order.expected_ship_date<today&&<p className="po-correction">Shipment date has passed with merchandise still at the factory.</p>}
    {result.sum.transit>0 && displayedTab==="receiving"&&<p className="pod-info">Awaiting warehouse receipt · {numberFormatter.format(result.sum.transit/1000)} units</p>}
    <PurchaseOrderStatus exceptionsOnly status={order.status} workflow={{ lines, inspectionRecorded: Boolean(qa.inspection), qaUnavailable: qa.setupMissing, loadedLines: qaLoadedLines, decisions: qaDecisions, firstResultDates: qaFirstResultDates, purchasingOrigin:tabHref(displayedTab), resolution: resolveQaExceptionAction ? { purchaseOrderId: order.id, action: resolveQaExceptionAction } : undefined }} />
    {error && <div className="form-alert">{error}</div>}
    <nav className="pod-tabs" aria-label="Purchase order sections">{tabs.filter(([key])=>!(access&&((key==="history"&&!access.history)||(key==="ex_factory_qa"&&!access.qa)||(key==="receiving"&&!warehouse)))).map(([key,name])=><Link key={key} aria-current={displayedTab===key?"page":undefined} href={tabHref(key)}>{name}</Link>)}</nav>
    {displayedTab==="profile"&&!editingSchedule&&<Overview order={order} result={result} activity={activity} page={page} href={tabHref}/>}
    {access?.editInternal&&saveNote&&displayedTab==="profile"&&!editingSchedule&&["draft","ready_for_review","for_vendor_confirmation"].includes(status)&&
      <details className="pod-section"><summary>Update internal notes · Internal Only</summary>
        {[{id:"",sku:"Purchase order",internal_line_notes:order.notes},...lines].map(row=><InternalNote key={row.id} row={row} save={saveNote}/>)}
      </details>}
    {displayedTab==="history"&&<PoHistory expanded activity={activity}/>}
    {(displayedTab==="containers"||displayedTab==="receiving")&&<Movement result={result} tab={displayedTab} warehouse={warehouse} operations={operations} origin={tabHref(displayedTab)}/>}
    {batches&&(displayedTab==="batches"||displayedTab==="ex_factory_qa")&&<BatchList operations={operations} lines={lines} qa={displayedTab==="ex_factory_qa"}/>}
    {displayedTab==="profile"&&editingSchedule ? <section className={draft?"po-draft-schedule":"purchasing-inline-editor"}>
      {editingSchedule && order.status === "draft" && editable ? <PurchaseOrderEditor internal={access?.editInternal} key={order.id} saved={{...order,vendor_instructions:activity?.instructions}} today={order.po_date} loadDefaults={loadDefaults} saveAction={updateScheduleAction} returnHref={tabHref("profile")} /> :
      <article className="info-panel"><div className="section-title"><h3>Order Schedule</h3><Link className="text-action" href={tabHref("profile")}>Cancel</Link></div><InlineEdit action={updateScheduleAction as (formData: FormData) => Promise<void>} className="customer-form customer-account-editor-form"><input name="purchase_order_id" type="hidden" value={order.id} /><div className="form-grid"><label>PO Date<input defaultValue={order.po_date} name="po_date" readOnly required type="date" /></label><label>Expected Ready<input defaultValue={order.expected_ready_date ?? ""} name="expected_ready_date" type="date" /></label><label>Expected Ship<input defaultValue={order.expected_ship_date ?? ""} name="expected_ship_date" type="date" /></label><label>Expected Arrival<input defaultValue={order.expected_arrival_date ?? ""} name="expected_arrival_date" type="date" /></label><label>Expected Available<input defaultValue={order.expected_available_date ?? ""} name="expected_available_date" type="date" /></label></div><div className="form-actions"><button className="primary-action" type="submit">Save Schedule</button></div></InlineEdit></article>}
    </section> : null}

    {displayedTab === "order_products" ? <section className="section-stack" role="tabpanel">
      <ProductPicker internal={access?.editInternal} pick={pick} key={order.id+String(pick)} save={editable && !editingLineId ? saveProducts : undefined} products={products} order={order} lines={lines}>
      <article className="data-section">
        <div className="section-title"><h3>Current Order Products</h3><span>{lines.length}</span></div>
        {lines.length ? <div className="table-wrap"><table><thead><tr><th>SKU</th><th>Vendor SKU</th><th>Product</th><th>Quantity</th><th>QA Status</th>{commercial&&<><th>Unit Cost</th><th>Line Total</th></>}{editable ? <th>Action</th> : null}</tr></thead><tbody>{lines.map((line) => editingLineId === line.id && editable ? <tr className="po-line-editor-row" key={line.id}><td colSpan={8}><ProductLineEdit save={updateLineAction}><input name="purchase_order_id" type="hidden" value={order.id} /><input name="line_id" type="hidden" value={line.id} /><div className="po-line-editor-heading"><div><span className="eyebrow">Edit Product Line</span><strong>{line.sku} · {line.name}</strong></div><span>{line.vendor_item_number}</span></div><div className="po-line-editor-grid"><label>Quantity<input defaultValue={line.quantity_ordered} min="0.001" name="quantity_ordered" required step="0.001" type="number" /></label><label>Expected Ready Date<input defaultValue={line.expected_ready_date ?? ""} name="expected_ready_date" type="date" /></label><label>Vendor Line Instructions <small>Included on Vendor PO</small><textarea defaultValue={line.notes ?? ""} name="notes" /></label>{access?.editInternal&&<label>Internal Line Notes <small>Internal Only</small><textarea defaultValue={line.internal_line_notes??""} name="internal_line_notes"/></label>}</div><div className="form-actions"><button className="primary-action" type="submit">Save Product</button><Link className="secondary-action secondary-action--light" href={tabHref("order_products")}>Cancel</Link></div></ProductLineEdit></td></tr> : <tr id={"line-"+line.id} key={line.id}><td data-label="SKU">{line.sku}{(line.line_status==="cancelled"||line.production_status==="cancelled")&&" · Cancelled"}</td><td data-label="Vendor SKU">{line.vendor_item_number}</td><td data-label="Product">{line.name}
          {(line.notes||line.internal_line_notes||line.legacyNote)&&<details><summary>Instructions and notes</summary>
            {line.notes&&<p>Included on Vendor PO · {line.notes}</p>}
            {line.internal_line_notes&&<p>Internal Only · {line.internal_line_notes}</p>}
            {line.legacyNote&&<p>Historical note · Review before re-entering vendor instructions · {line.legacyNote}</p>}
          </details>}</td><td data-label="Ordered Qty">{numberFormatter.format(line.quantity_ordered)}</td><td data-label="QA Status"><StatusBadge tone={line.qa_status === "pass" ? "good" : line.qa_status === "failed" ? "danger" : "neutral"} value={line.qa_status} /></td>{commercial&&<><td data-label="Unit Cost">{formatVendorPrice(line.unit_cost, order.currency)}</td><td data-label="Line Total">{formatVendorPrice(line.line_total, order.currency)}</td></>}{editable ? <td data-label="Actions"><Link className="text-action" href={`${tabHref("order_products")}&po_line=${line.id}`}>Edit</Link><form action={deleteLineAction} className="inline-form"><input name="purchase_order_id" type="hidden" value={order.id} /><input name="line_id" type="hidden" value={line.id} /><button className="text-action text-action--button text-action--danger" type="submit">Delete</button></form></td> : null}</tr>)}</tbody><tfoot><tr><td colSpan={3}>{lines.length} product lines</td><td>{numberFormatter.format(result.sum.ordered/1000)}</td>{commercial&&<><td colSpan={2}>Saved subtotal</td><td>{order.financialMismatch?"Check amounts":formatVendorPrice(order.subtotal_amount,order.currency)}</td></>}{editable && <td/>}</tr></tfoot></table></div> : <p className="fieldset-note">Add products to begin building this purchase order.</p>}
      </article>
      {editingLineId && editable ? <p className="fieldset-note">Save or cancel the line edit before submitting for approval.</p> :
        <div data-po-approval className="form-actions">
          {editable && access?.submit!==false && !order.financialMismatch && (lines.length ? <SubmitPurchaseOrderForReviewButton label="Submit for Approval" purchaseOrderId={order.id} submitAction={submitForReviewAction}/> : <span>Add at least one product before submitting for approval.</span>)}
        </div>}
      </ProductPicker>

    </section> : null}

    {displayedTab === "batches" && batches && <ProductionBatches order={order} lines={lines} qaLine={selectedQaLineId} />}
    {batches && displayedTab==="ex_factory_qa" && operations?.batches?.some(b=>b.scopes?.length) && <p className="fieldset-note">For inspections recorded by production batch, <Link href={tabHref("batches")}>open batch checklists and QA reports</Link>.</p>}
    {displayedTab === "ex_factory_qa" ? <ExFactoryQaPanel purchasingOrigin={purchasingOrigin} addProductAction={addQaProductAction} addingProduct={qaAddProduct} qa={qa} lines={lines} orderId={order.id} orderClosed={order.status === "closed"} saveProductDetailsAction={saveQaProductDetailsAction} saveResultAction={saveQaResultAction} finalizeAction={finalizeQaAction} selectedLineId={selectedQaLineId} uploadImageAction={uploadQaImageAction} /> : null}
  </section>;
}
