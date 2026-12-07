type ProductSubcategory = { name?: string | null; subcategory_code?: string | null };

type RelatedProductRecord = {
  sku: string;
  product_subcategory?: ProductSubcategory | ProductSubcategory[] | null;
};

export function isRelatedProductPart({ sku, product_subcategory: value }: RelatedProductRecord) {
  // The part SKU generator reserves PT followed by a space, including for legacy parts.
  if (/^PT\s+/i.test(sku.trimStart())) return true;

  const subcategory = Array.isArray(value) ? value[0] : value;
  const name = subcategory?.name?.trim().toLowerCase() ?? "";
  const code = subcategory?.subcategory_code?.trim().toLowerCase() ?? "";
  return ["fixture part", "part", "parts"].includes(name) || ["fixture-part", "part", "parts"].includes(code);
}
