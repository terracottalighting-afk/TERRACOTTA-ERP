export function isMarketingMaterialsCategory(name: string | null | undefined) {
  const heading = name?.trim().split(/\s+[-–—]\s*/, 1)[0].toLowerCase();
  return heading === "marketing materials" || heading === "all marketing related products";
}

export function productSetupAfterProfile(marketingMaterials: boolean) {
  return marketingMaterials ? "edit-product-description" : "edit-product-pricing-finishes";
}

export function productSetupAfterContent(marketingMaterials: boolean) {
  return marketingMaterials ? "edit-product-images" : "edit-product-specs";
}

export function marketingSetupReplacement(module: string) {
  if (module === "edit-product-pricing-finishes") return productSetupAfterProfile(true);
  if (["edit-product-specs", "edit-product-boxes", "add-product-box"].includes(module)) return productSetupAfterContent(true);
}
