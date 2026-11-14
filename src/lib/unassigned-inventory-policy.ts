import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";

export const UNASSIGNED_INVENTORY_SETTING_KEY = "product_unassigned_inventory_hold";

export async function unassignedInventoryOnHold(): Promise<boolean> {
  const { data, error } = await createSupabaseUntypedAdminClient()
    .from("system_setting")
    .select("setting_value")
    .eq("setting_key", UNASSIGNED_INVENTORY_SETTING_KEY)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data?.setting_value !== false;
}
