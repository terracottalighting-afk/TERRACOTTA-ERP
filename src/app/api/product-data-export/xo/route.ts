import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";
import { createXoLogicWorkbook } from "@/lib/xo-logic-export";
import { parseSavedXoMapping, XO_MAPPING_SETTING_KEY } from "@/lib/xo-logic-mapping";
import { parseProductExportFilters } from "@/lib/product-export-filters";

export const runtime = "nodejs";

import { denyUnlessStaffMayUse } from "@/lib/erp-workspace-access";

export async function GET(request: Request) {
  const denied = await denyUnlessStaffMayUse("export.workbooks");
  if (denied) return denied;
  let filters;
  try {
    filters = parseProductExportFilters(new URL(request.url).searchParams);
  } catch (cause) {
    return new Response(cause instanceof Error ? cause.message : "Invalid export filters.", { status: 400 });
  }
  const { data, error } = await createSupabaseUntypedAdminClient()
    .from("system_setting").select("setting_value").eq("setting_key", XO_MAPPING_SETTING_KEY).maybeSingle();
  if (error) return new Response(error.message, { status: 500 });
  const mapping = parseSavedXoMapping(data?.setting_value);
  if (!mapping) return new Response("Upload a valid XO Logic mapping workbook first.", { status: 409 });
  const review = mapping.columns.filter((column) => column.status === "Review");
  if (review.length) return new Response(`Resolve ${review.length} Review fields and upload the workbook again.`, { status: 409 });
  try {
    const bytes = await createXoLogicWorkbook(mapping, filters, new URL(request.url).origin);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="XO-Logic-Products-${new Date().toISOString().slice(0, 10)}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (cause) {
    return new Response(cause instanceof Error ? cause.message : "The XO product sheet could not be generated.", { status: 500 });
  }
}
