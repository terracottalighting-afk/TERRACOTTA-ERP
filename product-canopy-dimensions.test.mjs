import assert from "node:assert/strict";
import test from "node:test";
import { canopyParts } from "./src/lib/product-canopy-dimensions.ts";

test("separates legacy canopy shape and dimensions", () => {
  assert.deepEqual(canopyParts("Canopy Shape / Size", 'Disk / 5" Dia x 1"H'), {
    shape: "Disk",
    dimensions: '5" Dia x 1"H',
  });
});

test("leaves canonical dimensions and fractional measurements intact", () => {
  assert.deepEqual(canopyParts("Canopy Dimensions", '5 1/2" x 1"'), {
    shape: null,
    dimensions: '5 1/2" x 1"',
  });
});
