export const PRODUCT_LIFECYCLE_CHOICES = ["pending", "active", "inactive", "discontinued"] as const;
export const PRODUCT_SELLABILITY_CHOICES = ["hidden", "sellable", "blocked", "override_required"] as const;

export type ProductStatusResult = { saved: true } | { error: string };
export type ProductStatusAction = (previous: ProductStatusResult | null, formData: FormData) => Promise<ProductStatusResult>;

export function isProductLifecycleChoice(value: unknown): value is typeof PRODUCT_LIFECYCLE_CHOICES[number] {
  return PRODUCT_LIFECYCLE_CHOICES.some((status) => status === value);
}

export function isProductSellabilityChoice(value: unknown): value is typeof PRODUCT_SELLABILITY_CHOICES[number] {
  return PRODUCT_SELLABILITY_CHOICES.some((status) => status === value);
}
