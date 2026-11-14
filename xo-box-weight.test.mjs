import assert from "node:assert/strict";
import test from "node:test";
import { totalGrossWeightLb } from "./src/lib/xo-box-weight.ts";

test("sums all active-box gross weights in pounds", () => {
  assert.equal(totalGrossWeightLb([{ gross_weight: 10, weight_unit: "lb" }, { gross_weight: 2, weight_unit: "kg" }]), 14.41);
  assert.equal(totalGrossWeightLb([{ gross_weight: 0, weight_unit: "lb" }]), 0);
});

test("does not export a partial packed weight", () => {
  assert.equal(totalGrossWeightLb([]), null);
  assert.equal(totalGrossWeightLb([{ gross_weight: 10 }, { gross_weight: null }]), null);
  assert.equal(totalGrossWeightLb([{ gross_weight: 10 }, { gross_weight: "bad" }]), null);
});
