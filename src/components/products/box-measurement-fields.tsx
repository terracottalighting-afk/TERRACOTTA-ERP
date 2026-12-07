"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  convertMeasurementInput,
  dimensionConversionFactor,
  parseBoxMeasurement,
  weightConversionFactor,
  type BoxDimensionUnit,
  type BoxWeightUnit,
} from "@/lib/box-measurements";

type Values = { width?: number | null; depth?: number | null; height?: number | null; grossWeight?: number | null };

function BoxMeasurementInput({ label, name, value, unit, onChange }: {
  label: string;
  name: string;
  value: string;
  unit: BoxDimensionUnit | BoxWeightUnit;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [touched, setTouched] = useState(false);
  const [badInput, setBadInput] = useState(false);
  const error = badInput ? "Enter a number greater than zero." : parseBoxMeasurement(value, unit).error;
  const showError = touched && Boolean(error);

  useEffect(() => {
    input.current?.setCustomValidity(error ?? "");
  }, [error]);

  return (
    <div className="box-measurement-input">
      <label>
        {label}
        <input
          aria-describedby={showError ? id : undefined}
          aria-invalid={showError || undefined}
          min="0"
          name={name}
          onBlur={() => setTouched(true)}
          onChange={(event) => {
            setBadInput(event.currentTarget.validity.badInput);
            onChange(event.currentTarget.value);
          }}
          onInvalid={(event) => {
            setBadInput(event.currentTarget.validity.badInput);
            setTouched(true);
          }}
          ref={input}
          step="any"
          type="number"
          value={value}
        />
      </label>
      {showError ? <span className="add-product-error" id={id}>{error}</span> : null}
    </div>
  );
}

export function BoxMeasurementFields({ prefix = "", suffix = "", values = {}, initialDimensionUnit = "in", initialWeightUnit = "lb" }: {
  prefix?: string;
  suffix?: string;
  values?: Values;
  initialDimensionUnit?: BoxDimensionUnit;
  initialWeightUnit?: BoxWeightUnit;
}) {
  const [dimensionUnit, setDimensionUnit] = useState(initialDimensionUnit);
  const [weightUnit, setWeightUnit] = useState(initialWeightUnit);
  const displayDimension = (value?: number | null) =>
    convertMeasurementInput(String(value ?? ""), dimensionConversionFactor("in", initialDimensionUnit));
  const displayWeight = (value?: number | null) =>
    convertMeasurementInput(String(value ?? ""), weightConversionFactor("lb", initialWeightUnit));
  const [dimensions, setDimensions] = useState({
    width: displayDimension(values.width),
    depth: displayDimension(values.depth),
    height: displayDimension(values.height),
  });
  const [grossWeight, setGrossWeight] = useState(displayWeight(values.grossWeight));
  const name = (field: string) => `${prefix}${field}${suffix}`;

  return <>
    <div className="form-grid box-dimension-fields full-width-field">
      <BoxMeasurementInput label="Width" name={name("box_width")} unit={dimensionUnit} value={dimensions.width} onChange={(width) => setDimensions({ ...dimensions, width })} />
      <BoxMeasurementInput label="Depth" name={name("box_length")} unit={dimensionUnit} value={dimensions.depth} onChange={(depth) => setDimensions({ ...dimensions, depth })} />
      <BoxMeasurementInput label="Height" name={name("box_height")} unit={dimensionUnit} value={dimensions.height} onChange={(height) => setDimensions({ ...dimensions, height })} />
      <label>Dimension Unit<select name={name("dimension_unit")} onChange={(event) => {
        const next = event.target.value as BoxDimensionUnit;
        const factor = dimensionConversionFactor(dimensionUnit, next);
        setDimensions({ width: convertMeasurementInput(dimensions.width, factor), depth: convertMeasurementInput(dimensions.depth, factor), height: convertMeasurementInput(dimensions.height, factor) });
        setDimensionUnit(next);
      }} value={dimensionUnit}><option value="in">Inches (in)</option><option value="cm">Centimeters (cm)</option><option value="mm">Millimeters (mm)</option></select></label>
    </div>
    <div className="form-grid box-weight-fields full-width-field">
      <BoxMeasurementInput label="Gross Weight" name={name("gross_weight")} unit={weightUnit} value={grossWeight} onChange={setGrossWeight} />
      <label>Weight Unit<select name={name("weight_unit")} onChange={(event) => {
        const next = event.target.value as BoxWeightUnit;
        const factor = weightConversionFactor(weightUnit, next);
        setGrossWeight(convertMeasurementInput(grossWeight, factor));
        setWeightUnit(next);
      }} value={weightUnit}><option value="lb">Pounds (lb)</option><option value="kg">Kilograms (kg)</option></select></label>
    </div>
  </>;
}
