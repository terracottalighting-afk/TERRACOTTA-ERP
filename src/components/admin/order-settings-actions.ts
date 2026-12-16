"use server";

import { requireErpPermission } from "@/lib/erp-workspace-access";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { DEFAULT_ORDER_STATUS_SETTINGS, ORDER_STATUS_SETTING_KEY, type OrderStatusSetting } from "@/lib/order-status-settings";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";

const textValue = (formData: FormData, key: string) => String(formData.get(key) ?? "").trim();

export async function saveOrderStatusSettingsAction(formData: FormData) {
  await requireErpPermission("admin.settings");
  const fail = (message: string): never => redirect(`/?module=admin&admin_tab=orders&error=${encodeURIComponent(message)}`);
  const statuses: OrderStatusSetting[] = DEFAULT_ORDER_STATUS_SETTINGS.map((status) => {
    const label = textValue(formData, `label_${status.code}`);
    const sortOrder = Number(textValue(formData, `sort_order_${status.code}`));
    if (!label || !Number.isInteger(sortOrder) || sortOrder < 0) fail("Every order status needs a display name and a valid display order.");
    return { code: status.code, isActive: formData.has(`active_${status.code}`), label, sortOrder };
  });
  if (!statuses.some((status) => status.isActive)) fail("Keep at least one order status active for Advanced Search.");

  const { error } = await createSupabaseUntypedAdminClient().from("system_setting").upsert({
    category: "orders",
    default_value_json: DEFAULT_ORDER_STATUS_SETTINGS,
    description: "Order lifecycle statuses available in the Orders and Quotes Advanced Search filters.",
    setting_key: ORDER_STATUS_SETTING_KEY,
    setting_label: "Order Advanced Search Statuses",
    setting_value: statuses,
    validation_json: { type: "array" },
    value_type: "json",
  }, { onConflict: "setting_key" });
  if (error) fail(error.message);
  revalidatePath("/");
  redirect("/?module=admin&admin_tab=orders");
}
