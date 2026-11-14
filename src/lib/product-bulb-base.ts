export const BULB_BASE_OPTIONS = [
  { code: "E12", label: "Candelabra (E12)" },
  { code: "E17", label: "Intermediate (E17)" },
  { code: "E26", label: "Medium (E26)" },
  { code: "E39", label: "Mogul (E39)" },
  { code: "G9", label: "G9" },
  { code: "G4", label: "G4" },
  { code: "GU10", label: "GU10" },
  { code: "GU5.3", label: "GU5.3" },
  { code: "GU24", label: "GU24" },
] as const;

export function isBulbBaseCode(value: string): boolean {
  return BULB_BASE_OPTIONS.some((option) => option.code === value);
}

export function bulbBaseLabel(value: string): string {
  return BULB_BASE_OPTIONS.find((option) => option.code === value)?.label ?? value;
}
