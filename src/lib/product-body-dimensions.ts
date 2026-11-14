export const BODY_DIMENSION_UNITS = ["in", "cm", "mm", "m", "ft"] as const;

export type BodyDimensionUnit = (typeof BODY_DIMENSION_UNITS)[number];

export type BodyDimensions = {
  width: number;
  depth: number;
  height: number;
  unit: BodyDimensionUnit;
};

export function parseBodyDimensions(values: {
  width: string;
  depth: string;
  height: string;
  unit: string;
}): { dimensions: BodyDimensions | null; error: string | null } {
  if (!BODY_DIMENSION_UNITS.some((unit) => unit === values.unit)) {
    return { dimensions: null, error: "Choose a valid body dimension unit." };
  }
  const parsed = [values.width, values.depth, values.height].map((value) =>
    /^\d+(?:\.\d{1,3})?$/.test(value.trim()) ? Number(value) : NaN,
  );
  if (parsed.some((value) => !Number.isFinite(value) || value <= 0 || value > 999999999.999)) {
    return { dimensions: null, error: "Enter positive Width, Depth, and Height values with up to three decimal places." };
  }
  return {
    dimensions: {
      width: parsed[0],
      depth: parsed[1],
      height: parsed[2],
      unit: values.unit as BodyDimensionUnit,
    },
    error: null,
  };
}

export function formatBodyDimensions(dimensions: BodyDimensions): string {
  const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 });
  const suffix = dimensions.unit === "in" ? '"' : ` ${dimensions.unit}`;
  return `${number.format(dimensions.width)}${suffix} W x ${number.format(dimensions.depth)}${suffix} D x ${number.format(dimensions.height)}${suffix} H`;
}
