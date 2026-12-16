import type { ErpEditorAction } from "@/components/ui/erp-form";
import { CompactEditor } from "@/components/ui/compact-editor";
import Link from "next/link";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export function ZoneEditor({
  createAction,
  error,
  saveAction,
  warehouseId,
  zoneId,
}: {
  createAction: ErpEditorAction;
  error?: string;
  saveAction: ErpEditorAction;
  warehouseId?: string;
  zoneId?: string;
}) {
  if (!warehouseId) return <section className="dashboard-panel"><p className="empty-state">Choose a warehouse before adding a zone.</p></section>;
  return <ZoneEditorForm createAction={createAction} error={error} saveAction={saveAction} warehouseId={warehouseId} zoneId={zoneId} />;
}

async function ZoneEditorForm({ createAction, error, saveAction, warehouseId, zoneId }: { createAction: ErpEditorAction; error?: string; saveAction: ErpEditorAction; warehouseId: string; zoneId?: string }) {
  const { data: zone, error: zoneError } = zoneId ? await createSupabaseAdminClient().from("warehouse_zone").select("id, zone_code, name, description").eq("id", zoneId).eq("warehouse_id", warehouseId).maybeSingle() : { data: null, error: null };
  if (zoneError) throw new Error(zoneError.message);
  if (zoneId && !zone) return <section className="dashboard-panel"><p className="empty-state">Zone not found for this warehouse.</p></section>;
  const editing = Boolean(zone);
  const { data: warehouse, error: warehouseError } = await createSupabaseAdminClient()
    .from("warehouse").select("warehouse_code, name").eq("id", warehouseId).maybeSingle();
  if (warehouseError) throw new Error(warehouseError.message);
  const back = `/?module=admin-warehouse&warehouse=${warehouseId}`;
  return <section className="warehouse-entry">
    <div className="warehouse-context">
      <strong>Warehouse · {warehouse ? warehouse.warehouse_code + " / " + warehouse.name : warehouseId}</strong>
      <Link className="secondary-action secondary-action--light" href={back}>Back to Warehouse</Link>
    </div>
    <CompactEditor layout="code" title="Zone Information"
      key={warehouseId + ":" + (zoneId ?? "new")} error={error}
      errorField="zone_code"
      saveAction={editing ? saveAction : createAction} submitLabel={editing ? "Save Changes" : "Create Zone"} cancel={back}>
      <input name="warehouse_id" type="hidden" value={warehouseId} />{editing ? <input name="zone_id" type="hidden" value={zone?.id ?? ""} /> : null}
      <label>Zone Code<input defaultValue={zone?.zone_code ?? ""} name="zone_code" required /></label>
      <label>Zone Name<input defaultValue={zone?.name ?? ""} name="name" required /></label>
      <label className="full-width-field">Zone Description<textarea defaultValue={zone?.description ?? ""} name="description" /></label>
    </CompactEditor>
  </section>;
}
