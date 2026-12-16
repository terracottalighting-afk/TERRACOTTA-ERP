import type { ErpEditorAction } from "@/components/ui/erp-form";
import { CompactEditor } from "@/components/ui/compact-editor";
import Link from "next/link";
import { createSupabaseAdminClient, createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";

export async function AisleEditor({ createAction, error, saveAction, warehouseId, aisleId }: { createAction: ErpEditorAction; error?: string; saveAction: ErpEditorAction; warehouseId?: string; aisleId?: string }) {
  if (!warehouseId) return <section className="dashboard-panel"><p className="empty-state">Choose a warehouse before adding an aisle.</p></section>;
  const supabase = createSupabaseAdminClient();
  const [{ data: zones, error: zonesError }, { data: aisle, error: aisleError }] = await Promise.all([
    supabase.from("warehouse_zone").select("id, zone_code, name").eq("warehouse_id", warehouseId).eq("is_active", true).order("sort_order"),
    aisleId ? createSupabaseUntypedAdminClient().from("warehouse_aisle").select("id, warehouse_zone_id, aisle_code, name, description").eq("id", aisleId).maybeSingle() : Promise.resolve({ data: null, error: null }),
  ]);
  if (zonesError || aisleError) throw new Error(zonesError?.message ?? aisleError?.message);
  if (aisleId && (!aisle || !(zones ?? []).some((zone) => zone.id === aisle.warehouse_zone_id))) return <section className="dashboard-panel"><p className="empty-state">Aisle not found for this warehouse.</p></section>;
  const editing = Boolean(aisle);
  const { data: warehouse, error: warehouseError } = await createSupabaseAdminClient()
    .from("warehouse").select("warehouse_code, name").eq("id", warehouseId).maybeSingle();
  if (warehouseError) throw new Error(warehouseError.message);
  const back = `/?module=admin-warehouse&warehouse=${warehouseId}`;
  return <section className="warehouse-entry">
    <div className="warehouse-context">
      <strong>Warehouse · {warehouse ? warehouse.warehouse_code + " / " + warehouse.name : warehouseId}</strong>
      <Link className="secondary-action secondary-action--light" href={back}>Back to Warehouse</Link>
    </div>
    <CompactEditor layout="aisle" title="Aisle Information"
      key={warehouseId + ":" + (aisleId ?? "new")} error={error}
      errorField="aisle_code"
      saveAction={editing ? saveAction : createAction} submitLabel={editing ? "Save Changes" : "Create Aisle"} cancel={back}>
      <input name="warehouse_id" type="hidden" value={warehouseId} />{editing ? <input name="aisle_id" type="hidden" value={aisle?.id ?? ""} /> : null}
      <label>Zone<select defaultValue={aisle?.warehouse_zone_id ?? ""} name="warehouse_zone_id" required><option value="">Select a zone</option>{(zones ?? []).map((zone) => <option key={zone.id} value={zone.id}>{zone.zone_code} / {zone.name}</option>)}</select></label>
      <label>Aisle Code<input defaultValue={aisle?.aisle_code ?? ""} name="aisle_code" required /></label>
      <label>Aisle Name<input defaultValue={aisle?.name ?? ""} name="name" required /></label>
      <label className="full-width-field">Aisle Description<textarea defaultValue={aisle?.description ?? ""} name="description" /></label>
    </CompactEditor>
  </section>;
}
