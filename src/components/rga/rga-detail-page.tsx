import { RgaResolutionDetails, loadRgaResolutionRecords } from "@/components/rga/rga-resolution-details";
import { RgaSupportingDocuments } from "@/components/rga/rga-supporting-documents";
import { RgaSubmitButton } from "@/components/rga/rga-submit-button";
import { RgaWorkflowFields, RgaWorkflowPage } from "@/components/rga/rga-workflow-header";
import { StatusBadge } from "@/components/ui";
import { dateLabel, label, numberFormatter } from "@/lib/formatters";
import { canCreateRgaReplacement, canIssueRgaCredit } from "@/lib/rga-dashboard";
import type { RgaWorkflowContext } from "@/lib/rga-workflow-navigation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function RgaDetailPage({
  context,
  error,
  issueCreditMemoAction,
  notice,
  prepareReplacementAction,
  reviewAction,
  rgaId,
}: {
  context: RgaWorkflowContext;
  error?: string;
  issueCreditMemoAction: (formData: FormData) => Promise<void>;
  notice?: string;
  prepareReplacementAction: (formData: FormData) => Promise<void>;
  reviewAction: (formData: FormData) => Promise<void>;
  rgaId?: string;
}) {
  if (!rgaId) return <RgaWorkflowPage context={context} title="RGA Details"><p className="empty-state">Select an RGA to view its details.</p></RgaWorkflowPage>;

  const supabase = createSupabaseAdminClient();
  const [rgaResult, linesResult, records] = await Promise.all([
    supabase.from("rga")
      .select("id, rga_number, customer_account_id, customer_name_snapshot, original_customer_po_number_snapshot, sales_order_id, request_date, authorized_date, rejected_at, rga_reason_category, requested_resolution_type, approved_resolution_type, return_required, customer_pays_return_freight, issue_description, resolution_notes, status")
      .eq("id", rgaId).maybeSingle(),
    supabase.from("rga_line")
      .select("id, product_sku_snapshot, product_name_snapshot, brand_name_snapshot, quantity_shipped_snapshot, previous_rga_quantity_snapshot, available_rga_quantity_snapshot, quantity_requested, quantity_authorized, quantity_credited, quantity_replaced, credit_required, status")
      .eq("rga_id", rgaId).order("product_sku_snapshot"),
    loadRgaResolutionRecords(supabase, [rgaId]),
  ]);
  if (rgaResult.error || linesResult.error) throw new Error(rgaResult.error?.message ?? linesResult.error?.message);
  const rga = rgaResult.data;
  if (!rga) return <RgaWorkflowPage context={context} title="RGA Details"><p className="empty-state">RGA not found.</p></RgaWorkflowPage>;

  const lines = linesResult.data ?? [];
  const approved = rga.approved_resolution_type;
  const isPendingReview = rga.status === "pending_review";
  const hasIssuedMemo = records.memos.some((memo) => ["posted", "partially_applied", "fully_applied"].includes(memo.status));
  const hasShippedReplacement = records.replacements.some((replacement) =>
    replacement.status !== "cancelled" && ["partially_shipped", "shipped", "closed"].includes(replacement.order?.status ?? ""));
  const resolved = approved === "credit" ? hasIssuedMemo : approved === "replacement" && hasShippedReplacement;
  const displayStatus = resolved && !["cancelled", "rejected"].includes(rga.status) ? "closed" : rga.status;
  const canIssueCredit = canIssueRgaCredit(rga.status, approved,
    records.memos.some((memo) => memo.status !== "void"),
    lines.some((line) => line.credit_required && line.quantity_authorized > line.quantity_credited));
  const canCreateReplacement = canCreateRgaReplacement(rga.status, approved,
    records.replacements.some((replacement) => replacement.status !== "cancelled"),
    Boolean(rga.sales_order_id) && lines.some((line) => line.status !== "cancelled" && line.quantity_authorized > line.quantity_replaced));

  return (
    <RgaWorkflowPage context={context} rga={rga} status={displayStatus} title="RGA Details">
      {error ? <p className="form-alert">{error}</p> : null}
      {notice ? <p className="form-notice" role="status">{notice}</p> : null}
      <section className="rga-review-overview">
        <article className="info-panel">
          <h3>Request Details</h3>
          <dl className="rga-fact-grid">
            <div>
              <dt>Request Date</dt>
              <dd>{dateLabel(rga.request_date)}</dd>
            </div>
            <div>
              <dt>Reason</dt>
              <dd>{label(rga.rga_reason_category)}</dd>
            </div>
            <div>
              <dt>Requested Solution</dt>
              <dd>{label(rga.requested_resolution_type)}</dd>
            </div>
            <div>
              <dt>Return Required</dt>
              <dd>{rga.return_required ? "Yes" : "No"}</dd>
            </div>
            <div>
              <dt>Customer Pays Return Freight</dt>
              <dd>{rga.customer_pays_return_freight ? "Yes" : "No"}</dd>
            </div>
          </dl>
          <h4 className="rga-summary-subheading">Issue Description</h4>
          <p className="long-text">{rga.issue_description || "No issue description was provided."}</p>
        </article>
        <article className="info-panel">
          <h3>Review Details</h3>
          <dl className="rga-fact-grid">
            <div><dt>Approved Solution</dt><dd>{approved ? label(approved) : "Not approved"}</dd></div>
            {rga.status === "rejected" && rga.rejected_at ? (
              <div><dt>Rejected Date</dt><dd>{dateLabel(rga.rejected_at)}</dd></div>
            ) : rga.status !== "rejected" && rga.authorized_date ? (
              <div><dt>Authorized Date</dt><dd>{dateLabel(rga.authorized_date)}</dd></div>
            ) : null}
          </dl>
          {rga.resolution_notes || !isPendingReview ? (
            <>
              <h4 className="rga-summary-subheading">Review Notes</h4>
              <p className="long-text">{rga.resolution_notes || "No review notes yet."}</p>
            </>
          ) : null}
          {isPendingReview ? (
            <form action={reviewAction} className="customer-form rga-review-decision">
              <input name="rga_id" type="hidden" value={rga.id} />
              <RgaWorkflowFields context={context} />
              <fieldset>
                <legend>Review Decision</legend>
                <div className="form-grid rga-decision-fields">
                  <label>
                    Approved Solution
                    <select
                      defaultValue={rga.requested_resolution_type}
                      name="approved_resolution_type"
                    >
                      <option value="credit">Credit</option>
                      <option value="replacement">Replacement</option>
                    </select>
                  </label>
                  <label className="full-width-field">
                    Review Notes
                    <textarea
                      name="review_notes"
                      rows={3}
                      placeholder="Required when rejecting. Add approval notes if useful."
                    />
                  </label>
                </div>
                <div className="form-actions">
                  <RgaSubmitButton decision="approve" label="Approve RGA" pendingLabel="Approving…" />
                  <RgaSubmitButton decision="reject" label="Reject RGA" pendingLabel="Rejecting…" />
                </div>
              </fieldset>
            </form>
          ) : null}
        </article>
      </section>
      <section className="info-panel rga-details-resolution">
        <h3>Resolution</h3>
        <RgaResolutionDetails rgaId={rga.id} status={rga.status} approvedResolution={approved} records={records} context={context} showApprovedResolution={false} />
        {canIssueCredit ? (
          <form action={issueCreditMemoAction} className="form-actions">
            <input type="hidden" name="rga_id" value={rga.id} />
            <RgaWorkflowFields context={context} />
            <button className="primary-action" type="submit">Issue Credit Memo</button>
          </form>
        ) : null}
        {canCreateReplacement ? (
          <form action={prepareReplacementAction} className="form-actions">
            <input type="hidden" name="rga_id" value={rga.id} />
            <RgaWorkflowFields context={context} />
            <button className="primary-action" type="submit">Create Replacement Order</button>
          </form>
        ) : null}
        {["rejected", "cancelled"].includes(rga.status) && !records.memos.length && !records.replacements.length ? (
          <p className="rga-summary-note">No resolution records were created for this RGA.</p>
        ) : null}
      </section>
      <section className="data-section">
        <div className="section-title">
          <h3>Affected Items</h3>
          <span className="section-count">{lines.length}</span>
        </div>
        <p className="rga-quantity-help">
          <strong>Previously Requested</strong> counts other requests for this order line, excluding cancelled lines and rejected or cancelled RGAs.
          {" "}<strong>Available When Filed</strong> is the shipped quantity minus those earlier requests, recorded when this RGA was filed.
        </p>
        <div className="table-wrap rga-items-table" role="region" aria-label="Affected items table" tabIndex={0}>
          <table className="data-table">
            <thead>
              <tr>
                <th>SKU</th><th>Item</th><th>Brand</th><th>Shipped</th><th>Previously Requested</th>
                <th>Available When Filed</th><th>Requested</th><th>Authorized</th><th>Credited</th><th>Replaced</th><th>Item Status</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => (
                <tr key={line.id}>
                  <td>{line.product_sku_snapshot}</td>
                  <td>{line.product_name_snapshot}</td>
                  <td>{line.brand_name_snapshot}</td>
                  <td>{numberFormatter.format(line.quantity_shipped_snapshot)}</td>
                  <td>{numberFormatter.format(line.previous_rga_quantity_snapshot)}</td>
                  <td>{numberFormatter.format(line.available_rga_quantity_snapshot)}</td>
                  <td>{numberFormatter.format(line.quantity_requested)}</td>
                  <td>{numberFormatter.format(line.quantity_authorized)}</td>
                  <td>{numberFormatter.format(line.quantity_credited)}</td>
                  <td>{numberFormatter.format(line.quantity_replaced)}</td>
                  <td><StatusBadge tone={line.status === "authorized" ? "primary" : "neutral"} value={line.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <RgaSupportingDocuments rgaId={rga.id} />
    </RgaWorkflowPage>
  );
}
