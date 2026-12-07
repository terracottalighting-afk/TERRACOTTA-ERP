import assert from "node:assert/strict";
import test from "node:test";
import { hasPackingBoxDetails, packingBoxLabel, preparationBoxLabel, summarizePreparationBoxPicks, summarizePreparationMeasurements } from "./src/lib/packing-list-allocation.ts";

const requiredBoxes = [
  { id: "main", label: "Main" },
  { id: "glass", label: "Glass" },
];

test("preparation box labels omit redundant box numbers and keep descriptions", () => {
  assert.equal(preparationBoxLabel(1, "Box 1"), "Box 1");
  assert.equal(preparationBoxLabel(1, "  box  1  "), "Box 1");
  assert.equal(preparationBoxLabel(2, "Glass Box"), "Box 2 — Glass Box");
  assert.equal(preparationBoxLabel(1, null), "Box 1");
});

test("preparation counts a multi-box set across all selected locations", () => {
  const summary = summarizePreparationBoxPicks(3, requiredBoxes, [
    { boxId: "main", quantity: 1 },
    { boxId: "main", quantity: 2 },
    { boxId: "glass", quantity: 3 },
  ]);
  assert.equal(summary.completeSets, 3);
  assert.equal(summary.incomplete, false);
});

test("preparation shows a missing required box and flags incomplete sets", () => {
  const summary = summarizePreparationBoxPicks(3, requiredBoxes, [
    { boxId: "main", quantity: 3 },
    { boxId: "other", quantity: 3 },
  ]);
  assert.equal(summary.completeSets, 0);
  assert.equal(summary.incomplete, true);
  assert.deepEqual(summary.boxes.map(({ label, selected, required }) => [label, selected, required]), [
    ["Main", 3, 3],
    ["Glass", 0, 3],
  ]);
});

test("a blank required box with a full pick quantity stays incomplete", () => {
  const label = packingBoxLabel(1, "No packing box");
  assert.equal(label, "Box 1");
  const box = { box_label: null, box_length: null, box_width: null, box_height: null, gross_weight: null };
  const picks = [{ boxId: "box", quantity: 1 }];
  const summary = summarizePreparationBoxPicks(1, [{ id: "box", label, hasDetails: hasPackingBoxDetails(box) }], picks);
  assert.equal(summary.incomplete, true);
  assert.deepEqual(summary.missingBoxDetails, ["Box 1"]);

  assert.equal(hasPackingBoxDetails({ ...box, box_label: "No packing box" }), false);
  assert.equal(hasPackingBoxDetails({ ...box, notes: "Hardware carton" }), true);
  assert.equal(hasPackingBoxDetails({ ...box, gross_weight: 3 }), true);
  const recordedBox = [{ id: "box", label, hasDetails: hasPackingBoxDetails({ ...box, box_label: "Fixture carton" }) }];
  assert.equal(summarizePreparationBoxPicks(1, recordedBox, picks).incomplete, false);
});

test("a SKU allocation counts as units and cannot stand in for a required box", () => {
  const picks = [{ boxId: null, quantity: 2 }];
  assert.equal(summarizePreparationBoxPicks(2, [], picks).missingBoxSetup, true);
  const optional = summarizePreparationBoxPicks(2, [], picks, true);
  assert.equal(optional.incomplete, false);
  assert.equal(optional.completeSets, 0);
  assert.deepEqual(optional.boxes, []);
});

const measuredBox = {
  product_packing_box_id: "box",
  box_quantity_shipped: 1,
  gross_weight_snapshot: 118,
  box_length_snapshot: 64,
  box_width_snapshot: 20,
  box_height_snapshot: 19,
};

test("preparation totals count quantities with missing weight and volume independently", () => {
  const summary = summarizePreparationMeasurements([
    measuredBox,
    { ...measuredBox, product_packing_box_id: "other-box", box_quantity_shipped: 3, gross_weight_snapshot: null, box_width_snapshot: 0 },
    { ...measuredBox, product_packing_box_id: null, box_quantity_shipped: 2, gross_weight_snapshot: null },
    { ...measuredBox, box_quantity_shipped: 0, gross_weight_snapshot: null, box_width_snapshot: null },
  ]);
  assert.deepEqual(summary.weight, { known: 118, missingBoxes: 3, missingItems: 2 });
  assert.deepEqual(summary.volume, { known: 72960, missingBoxes: 3, missingItems: 0 });
});

test("all included quantities can have weight even when volume is incomplete", () => {
  const summary = summarizePreparationMeasurements([{ ...measuredBox, box_quantity_shipped: 2, box_height_snapshot: null }]);
  assert.deepEqual(summary.weight, { known: 236, missingBoxes: 0, missingItems: 0 });
  assert.deepEqual(summary.volume, { known: 0, missingBoxes: 2, missingItems: 0 });
  assert.deepEqual(summarizePreparationMeasurements([measuredBox]).volume, { known: 24320, missingBoxes: 0, missingItems: 0 });
});
