export type BoxDimensionUnit = "in" | "cm" | "mm";
export type BoxWeightUnit = "lb" | "kg";

const inchesPerUnit: Record<BoxDimensionUnit, number> = { in: 1, cm: 1 / 2.54, mm: 1 / 25.4 };
const poundsPerUnit: Record<BoxWeightUnit, number> = { lb: 1, kg: 2.2046226218 };

export function isBoxDimensionUnit(value: string): value is BoxDimensionUnit {
  return value === "in" || value === "cm" || value === "mm";
}

export function isBoxWeightUnit(value: string): value is BoxWeightUnit {
  return value === "lb" || value === "kg";
}

export function dimensionToInches(value: number | null, unit: BoxDimensionUnit): number | null {
  return value === null ? null : Math.round(value * inchesPerUnit[unit] * 1000) / 1000;
}

export function weightToPounds(value: number | null, unit: BoxWeightUnit): number | null {
  return value === null ? null : Math.round(value * poundsPerUnit[unit] * 1000) / 1000;
}

export function convertMeasurementInput(value: string, factor: number): string {
  if (value.trim() === "") return "";
  const converted = Number(value) * factor;
  return Number.isFinite(converted) ? String(Math.round(converted * 1000000) / 1000000) : value;
}

export function dimensionConversionFactor(from: BoxDimensionUnit, to: BoxDimensionUnit): number {
  return inchesPerUnit[from] / inchesPerUnit[to];
}

export function weightConversionFactor(from: BoxWeightUnit, to: BoxWeightUnit): number {
  return poundsPerUnit[from] / poundsPerUnit[to];
}
