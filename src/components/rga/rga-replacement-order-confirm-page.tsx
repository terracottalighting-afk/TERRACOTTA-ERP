import Link from "next/link";
import { ModulePlaceholder } from "@/components/ui";
import { RgaReplacementShipToFields } from "@/components/rga/rga-replacement-ship-to-fields";
import { RgaSubmitButton } from "@/components/rga/rga-submit-button";
import { RgaWorkflowFields } from "@/components/rga/rga-workflow-header";
import { canCreateRgaReplacement } from "@/lib/rga-dashboard";
import { rgaWorkflowHref, type RgaWorkflowContext } from "@/lib/rga-workflow-navigation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function RgaReplacementOrderConfirmPage({ context, rgaId, createAction, error }: {
  context: RgaWorkflowContext;
  rgaId?: string;
  createAction: (formData: FormData) => Promise<void>;
  error?: string;
}) {
  if (!rgaId) return <ModulePlaceholder moduleName="Select an approved replacement RGA" />;
  const supabase = createSupabaseAdminClient();
  const { data: rga, error: rgaError } = await supabase.from("rga")
    .select("id, customer_account_id, customer_name_snapshot, original_customer_po_number_snapshot, sales_order_id, approved_resolution_type, status")
    .eq("id", rgaId).maybeSingle();
  if (rgaError) throw new Error(rgaError.message);
  if (!rga || rga.approved_resolution_type !== "replacement") return <ModulePlaceholder moduleName="Replacement RGA not found" />;

  const [source, locations, lines, existingOrder] = await Promise.all([
    rga.sales_order_id ? supabase.from("sales_order").select("customer_location_id").eq("id", rga.sales_order_id).maybeSingle() : { data: null, error: null },
    supabase.from("customer_location").select("id, location_name, address_line_1, city, state_province, postal_code, country, receiver_name, email, phone").eq("customer_account_id", rga.customer_account_id).eq("is_shipping_address", true).eq("status", "active").order("is_default_ship_to", { ascending: false }),
    supabase.from("rga_line").select("id, product_sku_snapshot, product_name_snapshot, quantity_authorized, quantity_replaced").eq("rga_id", rga.id).neq("status", "cancelled").order("product_sku_snapshot"),
    supabase.from("rga_replacement_order").select("id").eq("rga_id", rga.id).neq("status", "cancelled").limit(1).maybeSingle(),
  ]);
  const failure = [source, locations, lines, existingOrder].find((result) => result.error);
  if (failure?.error) throw new Error(failure.error.message);
  const remainingLines = (lines.data ?? []).filter((line) => line.quantity_authorized > line.quantity_replaced);
  const canCreate = canCreateRgaReplacement(rga.status, rga.approved_resolution_type, Boolean(existingOrder.data), Boolean(source.data) && remainingLines.length > 0);
  const backHref = rgaWorkflowHref("rga-detail", rga.id, context);

  return (
    <section className="dashboard-panel">
      <section className="record-hero">
        <div>
          <Link className="context-parent-link" href={backHref}>Back to RGA Details</Link>
          <span className="eyebrow">Replacement Order</span>
          <h2>Confirm Replacement Order</h2>
          <p>{rga.customer_name_snapshot} | Original PO {rga.original_customer_po_number_snapshot ?? "Not set"}</p>
        </div>
      </section>
      {error ? <p className="form-alert">{error}</p> : null}
      {canCreate ? (
        <form action={createAction} className="customer-form">
          <input name="rga_id" type="hidden" value={rga.id} />
          <RgaWorkflowFields context={context} />
          <fieldset>
            <legend>Replacement Items</legend>
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>SKU</th><th>Item</th><th>Qty to Replace</th></tr></thead>
                <tbody>
                  {remainingLines.map((line) => (
                    <tr key={line.id}>
                      <td>{line.product_sku_snapshot}</td><td>{line.product_name_snapshot}</td><td>{line.quantity_authorized - line.quantity_replaced}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </fieldset>
          <fieldset>
            <legend>Ship-to Address</legend>
            <p className="fieldset-note">Choose the original or another saved customer address, or enter a direct-to-customer shipping address.</p>
            <RgaReplacementShipToFields defaultLocationId={source.data?.customer_location_id ?? ""} locations={locations.data ?? []} />
          </fieldset>
          <div className="form-actions">
            <RgaSubmitButton label="Confirm and Create Replacement Order" pendingLabel="Creating Replacement Order…" />
            <Link className="secondary-action secondary-action--light" href={backHref}>Cancel</Link>
          </div>
        </form>
      ) : <p className="empty-state">{existingOrder.data ? "This RGA already has a replacement order." : "This RGA is not available for replacement order creation."}</p>}
    </section>
  );
}
