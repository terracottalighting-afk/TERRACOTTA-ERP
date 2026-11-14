import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";
import { parseProductExportProfile, type ProductExportProfile, type ProductExportSample } from "@/lib/product-data-export";
import { parseSavedXoMapping, XO_MAPPING_SETTING_KEY } from "@/lib/xo-logic-mapping";
import { parseExportMappingDraft, XO_PRODUCT_DRAFT_KEY } from "@/lib/export-mapping-draft";
import { DATA_MAPPING_PREFIX, parseDataMapping, type DataMapping } from "@/lib/data-mapping";

export const PRODUCT_EXPORT_SETTING_PREFIX = "product_export_profile:";

export async function getProductDataExportWorkspace(brands: { id: string; name: string }[], categories: { id: string; name: string }[]) {
  const supabase = createSupabaseUntypedAdminClient();
  const [profilesResult, productsResult, xoMappingResult, draftResult, definitionsResult] = await Promise.all([
    supabase.from("system_setting").select("setting_key, setting_value").like("setting_key", `${PRODUCT_EXPORT_SETTING_PREFIX}%`).order("setting_label"),
    supabase.from("product").select("id, sku, name, description, brand_id, product_category_id, collection, status, sellability_status, customer_eligibility_tag, default_price, currency, default_vendor_item_number, pieces_per_carton, legacy_product_id, notes").order("sku").limit(30),
    supabase.from("system_setting").select("setting_value").eq("setting_key", XO_MAPPING_SETTING_KEY).maybeSingle(),
    supabase.from("system_setting").select("setting_value").eq("setting_key", XO_PRODUCT_DRAFT_KEY).maybeSingle(),
    supabase.from("system_setting").select("setting_value").like("setting_key", `${DATA_MAPPING_PREFIX}%`),
  ]);
  if (profilesResult.error) throw new Error(profilesResult.error.message);
  if (productsResult.error) throw new Error(productsResult.error.message);
  if (xoMappingResult.error) throw new Error(xoMappingResult.error.message);
  if (draftResult.error) throw new Error(draftResult.error.message);
  if (definitionsResult.error) throw new Error(definitionsResult.error.message);
  const definitions = (definitionsResult.data ?? []).map((row) => parseDataMapping(row.setting_value)).filter((item): item is DataMapping => Boolean(item)).sort((a, b) => `${a.platform} ${a.dataset} ${a.fileName}`.localeCompare(`${b.platform} ${b.dataset} ${b.fileName}`));
  const profiles = (profilesResult.data ?? []).map((row) => parseProductExportProfile(row.setting_value)).filter((profile): profile is ProductExportProfile => Boolean(profile)).sort((a, b) => a.name.localeCompare(b.name));
  const products = productsResult.data ?? [];
  const productIds = products.map((product) => product.id);
  const specsResult = productIds.length ? await supabase.from("product_spec_attribute").select("product_id, attribute_name, attribute_value").in("product_id", productIds).eq("is_active", true) : { data: [], error: null };
  if (specsResult.error) throw new Error(specsResult.error.message);
  const specs = new Map<string, Record<string, string>>();
  for (const spec of specsResult.data ?? []) {
    const values = specs.get(spec.product_id) ?? {};
    values[`product_spec:${spec.attribute_name}`] = spec.attribute_value;
    const attributeName = spec.attribute_name.toLocaleLowerCase();
    if (attributeName.includes("hs") && attributeName.includes("code")) values.product_hs_code = spec.attribute_value;
    specs.set(spec.product_id, values);
  }
  const brandNames = new Map(brands.map((brand) => [brand.id, brand.name]));
  const categoryNames = new Map(categories.map((category) => [category.id, category.name]));
  const value = (item: unknown) => item == null ? "" : String(item);
  const samples: ProductExportSample[] = products.map((product) => ({ id: product.id, sku: product.sku, values: {
    product_sku: value(product.sku), product_name: value(product.name), product_description: value(product.description),
    product_brand_name: brandNames.get(product.brand_id) ?? "", product_category_name: categoryNames.get(product.product_category_id) ?? "",
    product_collection: value(product.collection), product_lifecycle_status: value(product.status), product_sellability_status: value(product.sellability_status),
    product_customer_eligibility: value(product.customer_eligibility_tag), product_default_price: value(product.default_price), product_currency: value(product.currency),
    product_default_vendor_item_number: value(product.default_vendor_item_number), product_pieces_per_carton: value(product.pieces_per_carton),
    product_legacy_product_id: value(product.legacy_product_id), product_notes: value(product.notes),
    ...specs.get(product.id),
  } }));
  return { profiles, definitions, samples, xoMapping: parseSavedXoMapping(xoMappingResult.data?.setting_value), xoDraft: parseExportMappingDraft(draftResult.data?.setting_value) };
}
