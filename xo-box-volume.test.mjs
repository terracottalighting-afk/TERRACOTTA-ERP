import assert from "node:assert/strict";
import test from "node:test";
import { totalCubicFeet } from "./src/lib/xo-box-volume.ts";

test("converts the sum of all box inch volumes to cubic feet", () => {
  assert.equal(totalCubicFeet([{ inch_volume: 1728 }, { inch_volume: 864 }]), 1.5);
  assert.equal(totalCubicFeet([{ inch_volume: 1 }, { inch_volume: 1 }]), 0.001);
});

test("does not export an incomplete carton volume", () => {
  assert.equal(totalCubicFeet([]), null);
  assert.equal(totalCubicFeet([{ inch_volume: 1728 }, { inch_volume: null }]), null);
  assert.equal(totalCubicFeet([{ inch_volume: "bad" }]), null);
});
