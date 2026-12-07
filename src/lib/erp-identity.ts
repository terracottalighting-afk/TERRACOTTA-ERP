import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";

export async function getBrandMarketLogoUrl(brandId: string): Promise<string | null> {
  try {
    const supabase = createSupabaseUntypedAdminClient();
    const { data, error } = await supabase.from("brand")
      .select("market_logo_path")
      .eq("id", brandId)
      .maybeSingle();
    const path = data?.market_logo_path;
    return !error && typeof path === "string" && path
      ? supabase.storage.from("brand-assets").getPublicUrl(path).data.publicUrl
      : null;
  } catch {
    return null;
  }
}

export async function getErpMarketLogos() {
  const brands = [
    { code: "TD", label: "Terracotta Designs" },
    { code: "KC", label: "Kanova & Co." },
  ];
  try {
    const supabase = createSupabaseUntypedAdminClient();
    const { data } = await supabase.from("brand")
      .select("brand_code, market_logo_path")
      .in("brand_code", brands.map(({ code }) => code));
    const assets = supabase.storage.from("brand-assets");
    return brands.map(({ code, label }) => {
      const path = data?.find((brand) => brand.brand_code === code)?.market_logo_path;
      return { code, label, url: path ? assets.getPublicUrl(path).data.publicUrl : null };
    });
  } catch {
    // The home page remains navigable if branding is unavailable.
    return brands.map((brand) => ({ ...brand, url: null }));
  }
}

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
