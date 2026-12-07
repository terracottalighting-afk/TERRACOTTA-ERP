import assert from "node:assert/strict";
import test from "node:test";
import { weightToPounds } from "./src/lib/box-measurements.ts";
import { summarizePackingListVolume, summarizePackingListWeight, summarizeSavedPackingBoxes } from "./src/lib/packing-list-allocation.ts";

const boxLabelsAndQuantities = (rows) => rows.map(({ description, quantity }) => ({ description, quantity }));

const legacyAllocation = {
  product_packing_box_id: "box-id",
  box_sequence_snapshot: 1,
  box_label_snapshot: "No packing box",
  box_quantity_shipped: 1,
  box_length_snapshot: null,
  box_width_snapshot: null,
  box_height_snapshot: null,
  gross_weight_snapshot: null,
};

test("a legacy placeholder allocation is not counted as a verified box", () => {
  const result = summarizeSavedPackingBoxes([legacyAllocation]);
  assert.deepEqual(boxLabelsAndQuantities(result.displayRows), [{ description: "Packing details unavailable", quantity: null }]);
  assert.equal(result.verifiedQuantity, 0);
  assert.equal(result.hasUnavailableDetails, true);
  assert.deepEqual(summarizePackingListVolume(result.displayRows), { volumeCbm: null, isComplete: false });
});

test("multi-box quantities come only from documented allocations", () => {
  const result = summarizeSavedPackingBoxes([
    { ...legacyAllocation, box_label_snapshot: "Main", box_quantity_shipped: 1 },
    { ...legacyAllocation, box_label_snapshot: "Main", box_quantity_shipped: 3 },
    { ...legacyAllocation, product_packing_box_id: "glass", box_sequence_snapshot: 2, box_label_snapshot: "Glass", box_quantity_shipped: 4 },
    { ...legacyAllocation, product_packing_box_id: "unknown", box_sequence_snapshot: 3 },
  ]);
  assert.equal(result.verifiedQuantity, 8);
  assert.deepEqual(boxLabelsAndQuantities(result.displayRows), [
    { description: "Box 1: Main", quantity: 4 },
    { description: "Box 2: Glass", quantity: 4 },
    { description: "Packing details unavailable", quantity: null },
  ]);
});

test("an unlabelled box with saved measurements uses its recorded sequence", () => {
  const result = summarizeSavedPackingBoxes([{ ...legacyAllocation, gross_weight_snapshot: 118 }]);
  assert.deepEqual(boxLabelsAndQuantities(result.displayRows), [{ description: "Box 1", quantity: 1 }]);
  assert.equal(result.verifiedQuantity, 1);
});

test("explicitly unboxed units are distinct from missing packing records", () => {
  const unboxed = summarizeSavedPackingBoxes([{ ...legacyAllocation, product_packing_box_id: null }]);
  assert.deepEqual(boxLabelsAndQuantities(unboxed.displayRows), [{ description: "Unboxed", quantity: null }]);
  assert.equal(unboxed.verifiedQuantity, 0);
  assert.equal(unboxed.hasUnavailableDetails, false);
  assert.equal(summarizeSavedPackingBoxes([]).hasUnavailableDetails, true);
});

test("converts stored inches and sums measured volume across box types and quantities", () => {
  const { displayRows } = summarizeSavedPackingBoxes([
    { ...legacyAllocation, box_label_snapshot: "Main", box_length_snapshot: 30, box_width_snapshot: 28, box_height_snapshot: 24, box_quantity_shipped: 2 },
    { ...legacyAllocation, product_packing_box_id: "glass", box_sequence_snapshot: 2, box_label_snapshot: "Glass", box_length_snapshot: 23, box_width_snapshot: 12, box_height_snapshot: 15, box_quantity_shipped: 2 },
  ]);
  assert.deepEqual(displayRows.map((box) => box.dimensionsInches), [[30, 28, 24], [23, 12, 15]]);
  assert.ok(Math.abs(displayRows[0].volumePerBoxCbm - 0.33036321024) < 1e-12);
  assert.ok(Math.abs(displayRows[1].lineVolumeCbm - 0.13568488992) < 1e-12);
  const total = summarizePackingListVolume(displayRows);
  assert.equal(total.isComplete, true);
  assert.ok(Math.abs(total.volumeCbm - 0.7964113104) < 1e-12);
});

test("volume is rounded after summing and missing snapshots stay separate", () => {
  const measured = { ...legacyAllocation, box_label_snapshot: "Small box", box_length_snapshot: 2, box_width_snapshot: 2, box_height_snapshot: 2 };
  const { displayRows } = summarizeSavedPackingBoxes([
    measured,
    { ...measured, product_packing_box_id: "other", box_sequence_snapshot: 2 },
    { ...measured, box_height_snapshot: null },
  ]);
  assert.equal(displayRows.length, 3);
  assert.deepEqual(displayRows.map((box) => box.lineVolumeCbm?.toFixed(4) ?? null), ["0.0001", "0.0001", null]);
  assert.equal(displayRows[2].missingDimensionsNote, "Dimensions not recorded");
  const total = summarizePackingListVolume(displayRows);
  assert.equal(total.isComplete, false);
  assert.equal(total.volumeCbm.toFixed(4), "0.0003");
});

test("gross weight uses each saved pounds value and box quantity without display rounding", () => {
  const poundsFromKg = weightToPounds(10, "kg");
  assert.equal(poundsFromKg, 22.046);
  const main = { ...legacyAllocation, box_label_snapshot: "Main", gross_weight_snapshot: poundsFromKg };
  const { displayRows } = summarizeSavedPackingBoxes([
    main,
    { ...main, box_quantity_shipped: 2 },
    { ...main, product_packing_box_id: "glass", box_sequence_snapshot: 2, box_label_snapshot: "Glass", gross_weight_snapshot: 4.734, box_quantity_shipped: 2 },
  ]);
  assert.deepEqual(displayRows.map((box) => box.grossWeightPerBoxLb), [22.046, 4.734]);
  assert.deepEqual(displayRows.map((box) => box.lineWeightLb?.toFixed(3)), ["66.138", "9.468"]);
  const total = summarizePackingListWeight(displayRows);
  assert.equal(total.isComplete, true);
  assert.equal(total.weightLb.toFixed(2), "75.61");
});

test("missing weights stay distinct from weighted snapshots of the same box", () => {
  const measured = { ...legacyAllocation, box_label_snapshot: "Main", gross_weight_snapshot: 118 };
  const { displayRows } = summarizeSavedPackingBoxes([
    measured,
    { ...measured, gross_weight_snapshot: 0, box_quantity_shipped: 2 },
    { ...legacyAllocation, product_packing_box_id: "legacy-placeholder" },
  ]);
  assert.equal(displayRows[1].missingGrossWeightNote, "Gross weight not recorded");
  assert.equal(displayRows[1].quantity, 2);
  assert.equal(displayRows[2].missingGrossWeightNote, "No verified box gross weight");
  assert.deepEqual(summarizePackingListWeight(displayRows), { weightLb: 118, isComplete: false, hasMissingWeight: true });
  assert.deepEqual(summarizePackingListWeight(displayRows.slice(1)), { weightLb: null, isComplete: false, hasMissingWeight: true });
});
