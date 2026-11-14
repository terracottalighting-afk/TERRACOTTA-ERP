export const BULB_CATEGORIES = ["Xenon", "Halogen", "Incandescent", "LED", "Fluorescent"] as const;

export function isBulbCategory(value: string): value is (typeof BULB_CATEGORIES)[number] {
  return BULB_CATEGORIES.some((category) => category === value);
}
