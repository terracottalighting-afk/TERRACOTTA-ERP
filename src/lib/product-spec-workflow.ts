export const PRODUCT_NET_WEIGHT_SPEC_NAMES = ["Net Weight", "Product Net Weight"];

export const PRODUCT_SPEC_SECTIONS = [
  { key: "dimensions", label: "Dimensions and Weight" },
  { key: "electrical", label: "Electrical / Bulbs" },
  { key: "hanging", label: "Hanging / Suspension", optional: true },
  { key: "led", label: "Integrated LED" },
  { key: "safety", label: "Safety / Identifiers" },
  { key: "packing", label: "Packing Specification", optional: true },
  { key: "other", label: "Other Specs", optional: true },
] as const;

export type ProductSpecSectionKey = (typeof PRODUCT_SPEC_SECTIONS)[number]["key"];

export function productSpecStep(key: string) {
  const index = Math.max(0, PRODUCT_SPEC_SECTIONS.findIndex((section) => section.key === key));
  return {
    current: PRODUCT_SPEC_SECTIONS[index],
    previous: index > 0 ? PRODUCT_SPEC_SECTIONS[index - 1] : undefined,
    next: PRODUCT_SPEC_SECTIONS.at(index + 1),
  };
}
