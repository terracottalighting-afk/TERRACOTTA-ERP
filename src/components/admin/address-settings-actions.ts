"use server";

import { requireErpPermission } from "@/lib/erp-workspace-access";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { configuredAddressCountries, type AddressCountry } from "@/lib/address-region-settings";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";

const textValue = (formData: FormData, key: string) => String(formData.get(key) ?? "").trim();
const regionsFromText = (value: string) => value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
  const [rawCode, ...nameParts] = line.split("|");
  return { code: rawCode.trim().toUpperCase(), name: nameParts.join("|").trim() };
});

export async function saveAddressRegionSettingsAction(formData: FormData) {
  await requireErpPermission("admin.settings");
  const fail = (message: string): never => redirect(`/?module=admin&admin_tab=customers&error=${encodeURIComponent(message)}`);
  const codes = textValue(formData, "country_codes").split(",").map((code) => code.trim().toUpperCase()).filter(Boolean);
  const countries: AddressCountry[] = [];
  for (const code of codes) {
    const name = textValue(formData, `country_name_${code}`);
    const regions = regionsFromText(textValue(formData, `country_regions_${code}`));
    if (!/^[A-Z]{2,3}$/.test(code) || !name) fail("Each country needs a two- or three-letter code and a name.");
    if (regions.some((region) => !region.code || !region.name)) fail(`Use CODE | Name for every ${name} state or province.`);
    countries.push({ code, isActive: textValue(formData, `country_status_${code}`) !== "inactive", name, regions });
  }
  const newCode = textValue(formData, "new_country_code").toUpperCase();
  const newName = textValue(formData, "new_country_name");
  if (newCode || newName) {
    if (!/^[A-Z]{2,3}$/.test(newCode) || !newName) fail("A new country needs a two- or three-letter code and a name.");
    if (countries.some((country) => country.code === newCode)) fail("That country code already exists.");
    const regions = regionsFromText(textValue(formData, "new_country_regions"));
    if (regions.some((region) => !region.code || !region.name)) fail(`Use CODE | Name for every ${newName} state or province.`);
    countries.push({ code: newCode, isActive: true, name: newName, regions });
  }
  if (!countries.some((country) => country.isActive)) fail("Keep at least one country active.");
  const { error } = await createSupabaseUntypedAdminClient().from("system_setting").upsert({ category: "shipping", default_value_json: configuredAddressCountries(null), description: "Countries and state/province choices used by shipping and billing addresses.", setting_key: "shipping_address_regions", setting_label: "Shipping Address Countries and Regions", setting_value: countries, validation_json: { type: "array" }, value_type: "json" }, { onConflict: "setting_key" });
  if (error) fail(error.message);
  revalidatePath("/");
  redirect("/?module=admin&admin_tab=customers");
}
