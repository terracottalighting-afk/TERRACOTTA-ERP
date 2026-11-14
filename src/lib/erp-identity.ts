import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";

export async function getErpLogoUrl(): Promise<string | null> {
  try {
    const supabase = createSupabaseUntypedAdminClient();
    const { data, error } = await supabase
      .from("system_setting")
      .select("setting_value")
      .eq("setting_key", "erp_identity")
      .maybeSingle();
    if (error) return null;

    const logoPath = data?.setting_value?.logoPath;
    return typeof logoPath === "string" && logoPath
      ? supabase.storage.from("brand-assets").getPublicUrl(logoPath).data.publicUrl
      : null;
  } catch {
    // Branding must never prevent an ERP page from loading.
    return null;
  }
}
