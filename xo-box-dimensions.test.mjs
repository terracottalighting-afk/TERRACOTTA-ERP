import assert from "node:assert/strict";
import test from "node:test";
import { box2Dimensions } from "./src/lib/xo-box-dimensions.ts";

test("exports only Box 2 in width, depth, height order", () => {
  assert.equal(box2Dimensions([
    { box_width: 1, box_length: 2, box_height: 3 },
    { box_width: 12, box_length: 13, box_height: 30 },
    { box_width: 40, box_length: 50, box_height: 60 },
  ]), '12" x 13" x 30"');
});

test("leaves missing or incomplete Box 2 blank", () => {
  assert.equal(box2Dimensions([]), null);
  assert.equal(box2Dimensions([{ box_width: 1, box_length: 2, box_height: 3 }]), null);
  assert.equal(box2Dimensions([{}, { box_width: 12, box_length: null, box_height: 30 }]), null);
});
