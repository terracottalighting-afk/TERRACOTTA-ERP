import assert from "node:assert/strict";
import test from "node:test";
import { hangingRodDiameterLabel, hangingRodLabel, parseHangingRods, sharedRodDiameter } from "./src/lib/product-hanging-rods.ts";

test("parses and labels repeatable rod lengths and quantities", () => {
  const rods = parseHangingRods([{ length_in: 16, quantity: 2 }, { length_in: 8, quantity: 1 }]);
  assert.deepEqual(rods, [{ length_in: 16, quantity: 2 }, { length_in: 8, quantity: 1 }]);
  assert.equal(hangingRodLabel(rods), "Rod 1: 16 in x 2; Rod 2: 8 in x 1");
});

test("rejects malformed saved rods without breaking the detail page", () => {
  assert.deepEqual(parseHangingRods([{ length_in: -1, quantity: 1 }]), []);
  assert.deepEqual(parseHangingRods(null), []);
  assert.equal(hangingRodLabel([]), null);
});

test("preserves optional rod diameters and exports only a shared diameter", () => {
  const rods = parseHangingRods([
    { length_in: 6, quantity: 2, diameter_in: 0.5 },
    { length_in: 12, quantity: 2, diameter_in: 0.5 },
  ]);
  assert.equal(hangingRodDiameterLabel(rods), "Rod 1: 0.5 in; Rod 2: 0.5 in");
  assert.equal(sharedRodDiameter(rods), 0.5);
  assert.equal(sharedRodDiameter([{ length_in: 6, quantity: 1 }]), null);
  assert.equal(sharedRodDiameter([{ length_in: 6, quantity: 1, diameter_in: 0.5 }, { length_in: 12, quantity: 1, diameter_in: 0.75 }]), null);
  assert.deepEqual(parseHangingRods([{ length_in: 6, quantity: 1, diameter_in: -0.5 }]), []);
});
