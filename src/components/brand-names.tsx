import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function BrandNames() {
  const { data, error } = await createSupabaseAdminClient().from("brand").select("name").eq("is_active", true).order("name");
  if (error) throw new Error(error.message);
  return <>{(data ?? []).map((brand) => brand.name).join(" and ") || "Lighting ERP"}</>;
}
