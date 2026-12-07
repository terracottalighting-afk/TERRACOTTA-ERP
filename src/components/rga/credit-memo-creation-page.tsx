import { RgaWorkflowFields, RgaWorkflowPage } from "@/components/rga/rga-workflow-header";
import { CreditMemoAmounts } from "@/components/rga/credit-memo-amounts";
import { rgaWorkflowHref, type RgaWorkflowContext } from "@/lib/rga-workflow-navigation";
import Link from "next/link";

import { dateLabel } from "@/lib/formatters";
import { canIssueRgaCredit } from "@/lib/rga-dashboard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function CreditMemoCreationPage({
  createAction,
  context,
  error,
  rgaId,
}: {
  context: RgaWorkflowContext;
  createAction: (formData: FormData) => Promise<void>;
  error?: string;
  rgaId?: string;
}) {
  if (!rgaId) return <RgaWorkflowPage context={context} title="Credit Memo Creation"><p className="empty-state">Select an authorized RGA</p></RgaWorkflowPage>;

  const supabase = createSupabaseAdminClient();
  const [rgaResult, linesResult, existingMemosResult] = await Promise.all([
    supabase
      .from("rga")
      .select("id, rga_number, customer_name_snapshot, customer_account_id, sales_order_id, original_customer_po_number_snapshot, status, approved_resolution_type")
      .eq("id", rgaId)
      .maybeSingle(),
    supabase
      .from("rga_line")
      .select("id, brand_id_snapshot, brand_name_snapshot, product_name_snapshot, product_sku_snapshot, quantity_authorized, quantity_credited, sales_order_line_id")
      .eq("rga_id", rgaId)
      .eq("credit_required", true)
      .order("product_sku_snapshot"),
    supabase
      .from("credit_memo")
      .select("id")
      .eq("rga_id", rgaId)
      .neq("status", "void")
      .limit(1),
  ]);
  if (rgaResult.error) throw new Error(rgaResult.error.message);
  if (linesResult.error) throw new Error(linesResult.error.message);
  if (existingMemosResult.error) throw new Error(existingMemosResult.error.message);
  if (!rgaResult.data) return <RgaWorkflowPage context={context} title="Credit Memo Creation"><p className="empty-state">RGA not found</p></RgaWorkflowPage>;

  const rga = rgaResult.data;
  const lines = linesResult.data ?? [];
  const salesOrderLineIds = lines.map((line) => line.sales_order_line_id);
  const salesOrderLinesResult = salesOrderLineIds.length
    ? await supabase
        .from("sales_order_line")
        .select("id, discount_percent, unit_price")
        .in("id", salesOrderLineIds)
    : { data: [], error: null };
  if (salesOrderLinesResult.error) throw new Error(salesOrderLinesResult.error.message);

  const salesOrderLineById = new Map(
    (salesOrderLinesResult.data ?? []).map((line) => [line.id, line]),
  );
  const creditLines = lines
    .map((line) => {
      const orderLine = salesOrderLineById.get(line.sales_order_line_id);
      const quantity = Math.max(
        0,
        Number(line.quantity_authorized) - Number(line.quantity_credited),
      );
      const amount = orderLine
        ? Math.round(
            quantity *
              Number(orderLine.unit_price) *
              (1 - Number(orderLine.discount_percent) / 100) *
              100,
          ) / 100
        : 0;
      return { ...line, amount, quantity };
    })
    .filter((line) => line.quantity > 0);
  const defaultTotal = creditLines.reduce((total, line) => total + line.amount, 0);
  const canCreate = canIssueRgaCredit(rga.status, rga.approved_resolution_type, Boolean(existingMemosResult.data?.length), creditLines.length > 0);

  const detailsHref = rgaWorkflowHref("rga-detail", rga.id, context);
  return (
    <RgaWorkflowPage context={context} rga={rga} title="Credit Memo Creation" actions={
      <Link className="secondary-action secondary-action--light" href={detailsHref}>{canCreate ? "Cancel" : "Back to RGA Details"}</Link>
    }>
      {error ? <p className="form-alert">{error}</p> : null}
      {!canCreate ? (
        <p className="empty-state">This RGA is not available for credit memo creation.</p>
      ) : (
        <form action={createAction} className="detail-section">
          <input name="rga_id" type="hidden" value={rga.id} />
          <RgaWorkflowFields context={context} />
          <article className="info-panel">
            <h3>Credit Memo Details</h3>
            <dl className="rga-fact-grid">
              <div><dt>Customer</dt><dd>{rga.customer_name_snapshot}</dd></div>
              <div><dt>Issue Date</dt><dd>{dateLabel(new Date().toISOString().slice(0, 10))}</dd></div>
              <div><dt>Reason</dt><dd>Product Defect</dd></div>
            </dl>
          </article>
          <CreditMemoAmounts key={rga.id} defaultTotal={defaultTotal} lines={creditLines} />
        </form>
      )}
    </RgaWorkflowPage>
  );
}
