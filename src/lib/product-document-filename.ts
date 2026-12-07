export function possibleOtherDocumentSkus(fileName: string, productSku: string) {
  const normalize = (value: string) => value.toUpperCase().replace(/[‐‑‒–—−]/g, "-").trim();
  const sku = normalize(productSku);
  const stem = normalize(fileName.replace(/\.[^./\\]+$/, ""));
  // Require a SKU-like model number and a numeric variant to avoid flagging ordinary filenames.
  const candidates = stem.match(/(?<![A-Z0-9])[A-Z]{1,10}\d{3,}[A-Z]{0,4}(?:-\d[A-Z0-9]{0,8})+(?![A-Z0-9])/g) ?? [];
  return [...new Set(candidates)].filter((candidate) =>
    candidate !== sku && !/^(?:REV(?:ISION)?|VER(?:SION)?)\d/.test(candidate),
  );
}
