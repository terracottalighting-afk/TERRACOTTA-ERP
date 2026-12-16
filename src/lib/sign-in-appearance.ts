import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const SIGN_IN_APPEARANCE_KEY = "erp_sign_in_appearance";
export const BRAND_ASSET_BUCKET = "brand-assets";
export const SIGN_IN_ARTWORK_PREFIX = "erp/sign-in/chandelier-";

export function signInArtworkUrl(db: ReturnType<typeof createSupabaseAdminClient>, path: string | null) {
  return path ? db.storage.from(BRAND_ASSET_BUCKET).getPublicUrl(path).data.publicUrl : null;
}

export async function readSignInAppearance(db: ReturnType<typeof createSupabaseAdminClient>) {
  const { data, error } = await db.from("system_setting")
    .select("setting_value, updated_at")
    .eq("setting_key", SIGN_IN_APPEARANCE_KEY)
    .maybeSingle();
  const setting = data?.setting_value;
  const savedPath = setting && typeof setting === "object" && !Array.isArray(setting) ? setting.artworkPath : null;
  const path = typeof savedPath === "string" && /^erp\/sign-in\/chandelier-[\da-f-]{36}\.webp$/i.test(savedPath) ? savedPath : null;
  return { error, path, revision: data?.updated_at ?? null, artworkUrl: signInArtworkUrl(db, path) };
}

export async function getSignInAppearance() {
  try {
    const appearance = await readSignInAppearance(createSupabaseAdminClient());
    if (!appearance.error) return appearance;
  } catch {
    // Public sign-in remains available if the artwork setting cannot be read.
  }
  return { error: true, path: null, revision: null, artworkUrl: null };
}
