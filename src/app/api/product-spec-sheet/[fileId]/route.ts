import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { specSheetFileHref, specSheetFileId } from "@/lib/product-channel-data";

import { denyUnlessStaffMayUse } from "@/lib/erp-workspace-access";

export async function GET(request: Request, { params }: { params: Promise<{ fileId: string }> }) {
  const denied = await denyUnlessStaffMayUse("products.spec_sheet");
  if (denied) return denied;
  const { fileId } = await params;
  if (!specSheetFileId(specSheetFileHref(fileId))) return new Response("Spec sheet not found.", { status: 404 });

  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase.from("attachment")
    .select("storage_path, original_file_name, category, entity_id")
    .eq("id", fileId).eq("entity_type", "product")
    .eq("storage_bucket", "product-documents").eq("is_active", true).maybeSingle();
  if (error) return new Response("Unable to open the spec sheet.", { status: 503 });
  if (!data?.entity_id) return new Response("Spec sheet not found.", { status: 404 });
  if (data.category !== "spec_sheet") {
    const linked = await supabase.from("product_document").select("id").eq("product_id", data.entity_id)
      .eq("file_id", fileId).eq("document_type", "spec_sheet").eq("is_active", true).limit(1).maybeSingle();
    if (linked.error) return new Response("Unable to open the spec sheet.", { status: 503 });
    if (!linked.data) return new Response("Spec sheet not found.", { status: 404 });
  }

  const download = new URL(request.url).searchParams.get("download") === "1";
  const signed = await supabase.storage.from("product-documents")
    .createSignedUrl(data.storage_path, 60, download ? { download: data.original_file_name } : undefined);
  if (!signed.data?.signedUrl) return new Response("Unable to open the spec sheet.", { status: 503 });

  return new Response(null, {
    status: 307,
    headers: { Location: signed.data.signedUrl, "Cache-Control": "private, no-store" },
  });
}
