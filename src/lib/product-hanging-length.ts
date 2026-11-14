export function normalizeInchLength(value: string | null | undefined): string | null | undefined {
  const text = value?.trim();
  if (!text) return null;

  const match = /^(\d+(?:\.\d+)?)\s*(?:"|in(?:ch(?:es)?)?\.?)?$/i.exec(text);
  if (!match || !Number.isFinite(Number(match[1])) || Number(match[1]) <= 0) return undefined;
  return match[1];
}

export function formatInchLength(value: string | null | undefined): string {
  const normalized = normalizeInchLength(value);
  return normalized === undefined ? value?.trim() || "Not set" : normalized === null ? "Not set" : `${normalized} in`;
}
