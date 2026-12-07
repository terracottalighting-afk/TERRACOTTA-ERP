export type AddProductFieldName =
  | "sku"
  | "name"
  | "brand_id"
  | "product_subcategory_id"
  | "product_type_id"
  | "signature_suite_id"
  | "design_style_id"
  | "counts_toward_primary_showroom_default"
  | "primary_showroom_exclusion_reason";

export type AddProductErrors = Partial<Record<AddProductFieldName | "form", string>>;

export function validateNewProductFields(data: FormData, marketingMaterials = false): AddProductErrors {
  const errors: AddProductErrors = {};
  if (!String(data.get("sku") ?? "").trim()) errors.sku = "Enter a SKU.";
  if (!String(data.get("name") ?? "").trim()) errors.name = "Enter a product name.";
  if (!String(data.get("brand_id") ?? "").trim()) errors.brand_id = "Select a brand.";
  if (marketingMaterials) return errors;

  const showroom = data.get("counts_toward_primary_showroom_default");
  if (showroom !== "yes" && showroom !== "no") {
    errors.counts_toward_primary_showroom_default = "Choose Included or Excluded.";
  } else if (showroom === "no" && !String(data.get("primary_showroom_exclusion_reason") ?? "").trim()) {
    errors.primary_showroom_exclusion_reason = "Enter an exclusion reason.";
  }
  return errors;
}
