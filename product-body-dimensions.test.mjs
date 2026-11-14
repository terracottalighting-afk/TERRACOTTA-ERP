import assert from "node:assert/strict";
import test from "node:test";
import { formatBodyDimensions, parseBodyDimensions } from "./src/lib/product-body-dimensions.ts";

test("body measurements require three positive values and a supported unit", () => {
  assert.deepEqual(parseBodyDimensions({ width: "36", depth: "36.5", height: "26", unit: "in" }), {
    dimensions: { width: 36, depth: 36.5, height: 26, unit: "in" },
    error: null,
  });
  assert.match(parseBodyDimensions({ width: "36", depth: "", height: "26", unit: "in" }).error, /positive Width/);
  assert.match(parseBodyDimensions({ width: "36", depth: "0", height: "26", unit: "in" }).error, /positive Width/);
  assert.match(parseBodyDimensions({ width: "36", depth: "36", height: "26", unit: "yard" }).error, /valid body dimension unit/);
});

test("generated body dimension retains axes and does not duplicate the unit", () => {
  assert.equal(formatBodyDimensions({ width: 36, depth: 36, height: 26, unit: "in" }), '36" W x 36" D x 26" H');
  assert.equal(formatBodyDimensions({ width: 91.5, depth: 91.5, height: 66, unit: "cm" }), "91.5 cm W x 91.5 cm D x 66 cm H");
});
