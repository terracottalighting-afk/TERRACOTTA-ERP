import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";
import { createMappingWorkbook, DATA_MAPPING_PREFIX, parseDataMapping, seedFromLegacy, seedFromXo } from "@/lib/data-mapping";
import { PRODUCT_EXPORT_SETTING_PREFIX } from "@/lib/product-data-export-workspace";
import { parseProductExportProfile } from "@/lib/product-data-export";
import { parseSavedXoMapping, XO_MAPPING_SETTING_KEY } from "@/lib/xo-logic-mapping";
import { parseExportMappingDraft, XO_PRODUCT_DRAFT_KEY } from "@/lib/export-mapping-draft";

export const runtime = "nodejs";

import { denyUnlessStaffMayUse } from "@/lib/erp-workspace-access";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = await denyUnlessStaffMayUse("export.workbooks");
  if (denied) return denied;
  const { id } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Invalid mapping ID.", { status: 400 });
  const db = createSupabaseUntypedAdminClient();
  const { data, error } = await db.from("system_setting").select("setting_value").eq("setting_key", `${DATA_MAPPING_PREFIX}${id}`).maybeSingle();
  if (error) return new Response(error.message, { status: 500 });
  let mapping = parseDataMapping(data?.setting_value);
  if (!mapping) {
    const { data: legacy, error: legacyError } = await db.from("system_setting").select("setting_value").eq("setting_key", `${PRODUCT_EXPORT_SETTING_PREFIX}${id}`).maybeSingle();
    if (legacyError) return new Response(legacyError.message, { status: 500 });
    const profile = parseProductExportProfile(legacy?.setting_value);
    if (profile) {
      mapping = seedFromLegacy(profile);
      if (profile.name.trim().toLowerCase() === "xo logic") {
        const [xoResult, draftResult] = await Promise.all([
          db.from("system_setting").select("setting_value").eq("setting_key", XO_MAPPING_SETTING_KEY).maybeSingle(),
          db.from("system_setting").select("setting_value").eq("setting_key", XO_PRODUCT_DRAFT_KEY).maybeSingle(),
        ]);
        if (xoResult.error || draftResult.error) return new Response(xoResult.error?.message ?? draftResult.error?.message, { status: 500 });
        const xo = parseSavedXoMapping(xoResult.data?.setting_value);
        if (xo) mapping = seedFromXo(profile.id, xo, parseExportMappingDraft(draftResult.data?.setting_value));
      }
    }
  }
  if (!mapping) return new Response("Mapping not found.", { status: 404 });
  const name = `${mapping.platform || mapping.dataset}-${mapping.dataset}-mapping`.replace(/[^A-Za-z0-9._-]/g, "_");
  return new Response(new Uint8Array(createMappingWorkbook(mapping)), { headers: {
    "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Content-Disposition": `attachment; filename="${name}.xlsx"`,
    "Cache-Control": "no-store",
  } });
}
