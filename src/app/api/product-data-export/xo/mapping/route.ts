import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";
import { createSavedXoMappingWorkbook, parseSavedXoMapping, XO_MAPPING_SETTING_KEY } from "@/lib/xo-logic-mapping";

export const runtime = "nodejs";

import { denyUnlessStaffMayUse } from "@/lib/erp-workspace-access";

export async function GET() {
  const denied = await denyUnlessStaffMayUse("export.workbooks");
  if (denied) return denied;
  const { data, error } = await createSupabaseUntypedAdminClient()
    .from("system_setting").select("setting_value").eq("setting_key", XO_MAPPING_SETTING_KEY).maybeSingle();
  if (error) return new Response(error.message, { status: 500 });
  const mapping = parseSavedXoMapping(data?.setting_value);
  if (!mapping) return new Response("No XO Logic mapping is saved.", { status: 404 });
  const name = mapping.fileName?.replace(/[^A-Za-z0-9._ -]/g, "_").replace(/\.xlsx$/i, "") || "XO-Logic-Saved-Mapping";
  const bytes = createSavedXoMappingWorkbook(mapping);
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${name}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
