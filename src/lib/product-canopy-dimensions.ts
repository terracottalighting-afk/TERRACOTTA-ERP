const combinedCanopyNames = new Set(["canopy shape / size", "canopy shape and size"]);

export function canopyParts(attributeName: string, attributeValue: string): { shape: string | null; dimensions: string } {
  if (!combinedCanopyNames.has(attributeName.toLowerCase())) {
    return { shape: null, dimensions: attributeValue };
  }

  const separator = attributeValue.indexOf(" / ");
  return separator > 0
    ? { shape: attributeValue.slice(0, separator).trim(), dimensions: attributeValue.slice(separator + 3).trim() }
    : { shape: null, dimensions: attributeValue };
}
