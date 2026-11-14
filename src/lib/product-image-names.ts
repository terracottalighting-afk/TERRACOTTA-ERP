export type ImageCategory = "stock" | "detail" | "lifestyle" | "drawing" | "other";

const categoryLabels: Record<ImageCategory, string> = {
  stock: "Main",
  detail: "Detail",
  lifestyle: "LFST",
  drawing: "Drawing",
  other: "Other",
};

export function generateImageDisplayName(
  sku: string,
  category: ImageCategory,
  existingNames: Iterable<string | null>,
  start = Math.floor(Math.random() * 1000),
): string {
  const used = new Set(Array.from(existingNames, (name) => name?.trim().toLowerCase()).filter(Boolean));
  for (let offset = 0; offset < 1000; offset += 1) {
    const suffix = String((start + offset) % 1000).padStart(3, "0");
    const candidate = `${sku} ${categoryLabels[category]} ${suffix}`;
    if (!used.has(candidate.toLowerCase())) return candidate;
  }
  throw new Error(`All 1,000 ${categoryLabels[category]} image names are in use for ${sku}.`);
}
