"use client";

import { useState } from "react";
import {
  convertMeasurementInput,
  dimensionConversionFactor,
  weightConversionFactor,
  type BoxDimensionUnit,
  type BoxWeightUnit,
} from "@/lib/box-measurements";

type Values = { width?: number | null; depth?: number | null; height?: number | null; netWeight?: number | null; grossWeight?: number | null };

export function BoxMeasurementFields({ prefix = "", suffix = "", values = {}, compact = false }: { prefix?: string; suffix?: string; values?: Values; compact?: boolean }) {
  const [dimensionUnit, setDimensionUnit] = useState<BoxDimensionUnit>("in");
  const [weightUnit, setWeightUnit] = useState<BoxWeightUnit>("lb");
  const [dimensions, setDimensions] = useState({
    width: values.width?.toString() ?? "",
    depth: values.depth?.toString() ?? "",
    height: values.height?.toString() ?? "",
  });
  const [weights, setWeights] = useState({
    net: values.netWeight?.toString() ?? "",
    gross: values.grossWeight?.toString() ?? "",
  });
  const fieldClass = compact ? "box-field--number" : undefined;
  const name = (field: string) => `${prefix}${field}${suffix}`;

  return <>
    <label className={fieldClass}>Width<input min="0" name={name("box_width")} onChange={(event) => setDimensions({ ...dimensions, width: event.target.value })} step="any" type="number" value={dimensions.width} /></label>
    <label className={fieldClass}>Depth<input min="0" name={name("box_length")} onChange={(event) => setDimensions({ ...dimensions, depth: event.target.value })} step="any" type="number" value={dimensions.depth} /></label>
    <label className={fieldClass}>Height<input min="0" name={name("box_height")} onChange={(event) => setDimensions({ ...dimensions, height: event.target.value })} step="any" type="number" value={dimensions.height} /></label>
    <label>Dimension Unit<select name={name("dimension_unit")} onChange={(event) => {
      const next = event.target.value as BoxDimensionUnit;
      const factor = dimensionConversionFactor(dimensionUnit, next);
      setDimensions({ width: convertMeasurementInput(dimensions.width, factor), depth: convertMeasurementInput(dimensions.depth, factor), height: convertMeasurementInput(dimensions.height, factor) });
      setDimensionUnit(next);
    }} value={dimensionUnit}><option value="in">Inches (in)</option><option value="cm">Centimeters (cm)</option><option value="mm">Millimeters (mm)</option></select></label>
    <label className={fieldClass}>Net Weight<input min="0" name={name("net_weight")} onChange={(event) => setWeights({ ...weights, net: event.target.value })} step="any" type="number" value={weights.net} /></label>
    <label className={fieldClass}>Gross Weight<input min="0" name={name("gross_weight")} onChange={(event) => setWeights({ ...weights, gross: event.target.value })} step="any" type="number" value={weights.gross} /></label>
    <label>Weight Unit<select name={name("weight_unit")} onChange={(event) => {
      const next = event.target.value as BoxWeightUnit;
      const factor = weightConversionFactor(weightUnit, next);
      setWeights({ net: convertMeasurementInput(weights.net, factor), gross: convertMeasurementInput(weights.gross, factor) });
      setWeightUnit(next);
    }} value={weightUnit}><option value="lb">Pounds (lb)</option><option value="kg">Kilograms (kg)</option></select></label>
  </>;
}
