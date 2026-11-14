import assert from "node:assert/strict";
import test from "node:test";
import {
  convertMeasurementInput,
  dimensionConversionFactor,
  dimensionToInches,
  weightConversionFactor,
  weightToPounds,
} from "./src/lib/box-measurements.ts";

test("box dimensions are stored in inches and weights in pounds", () => {
  assert.equal(dimensionToInches(25.4, "mm"), 1);
  assert.equal(dimensionToInches(2.54, "cm"), 1);
  assert.equal(weightToPounds(1, "kg"), 2.205);
  assert.equal(dimensionToInches(null, "cm"), null);
});

test("changing the displayed unit converts existing box inputs", () => {
  assert.equal(convertMeasurementInput("10", dimensionConversionFactor("in", "cm")), "25.4");
  assert.equal(convertMeasurementInput("2.2046226218", weightConversionFactor("lb", "kg")), "1");
  assert.equal(convertMeasurementInput("", dimensionConversionFactor("in", "mm")), "");
});
