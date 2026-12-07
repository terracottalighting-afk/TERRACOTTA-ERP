import { isBoxDimensionUnit, isBoxWeightUnit, parseBoxMeasurement } from "./box-measurements";

export type ProductBoxSaveResult = { href: string } | { error: string };

export function parseProductBoxMeasurements(text: (key: string) => string) {
  const dimensionUnit = text("dimension_unit") || "in";
  const weightUnit = text("weight_unit") || "lb";
  if (!isBoxDimensionUnit(dimensionUnit)) return { error: "Select a valid box dimension unit." };
  if (!isBoxWeightUnit(weightUnit)) return { error: "Select a valid box weight unit." };

  const measurements = [
    ["box_width", "Width"],
    ["box_length", "Depth"],
    ["box_height", "Height"],
    ["gross_weight", "Gross Weight"],
  ] as const;
  const values: (number | null)[] = [];
  for (const [index, [key, label]] of measurements.entries()) {
    const measurement = parseBoxMeasurement(text(key), index < 3 ? dimensionUnit : weightUnit);
    if (measurement.error !== undefined) return { error: `${label}: ${measurement.error}` };
    values.push(measurement.amount);
  }
  const [width, depth, height, grossWeight] = values;
  const volume = width !== null && depth !== null && height !== null ? width * depth * height : null;
  if (volume !== null && volume >= 1e15) return { error: "The box dimensions exceed the supported volume." };
  return {
    measurements: {
      box_width: width,
      box_length: depth,
      box_height: height,
      gross_weight: grossWeight,
      cbm: volume === null ? null : volume / 61023.744095,
      display_dimension_unit: dimensionUnit,
      display_weight_unit: weightUnit,
    },
    hasMeasurement: values.some((value) => value !== null),
  };
}

export function parseProductBoxEntry(data: FormData) {
  const text = (key: string) => String(data.get(`new_${key}`) ?? "").trim();
  const parsed = parseProductBoxMeasurements(text);
  if (!parsed.measurements) return { error: parsed.error };
  const label = text("box_label");
  const notes = text("notes");
  if (!label && !notes && !parsed.hasMeasurement) {
    return { error: "Enter a box label, measurement, or notes before saving." };
  }
  return {
    box: {
      ...parsed.measurements,
      box_label: label || null,
      notes: notes || null,
      is_required_for_sale: data.get("new_is_required_for_sale") === "on",
    },
  };
}
