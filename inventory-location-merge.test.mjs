import assert from "node:assert/strict";
import { test } from "node:test";
import { mergeNewInventoryLocationRows } from "./src/lib/inventory-location-merge.ts";

const row = (overrides = {}) => ({
  id: "balance-1", box_id: "box-1", location_id: "quarantine",
  condition: "damaged", on_hand: 1, is_deleted: false,
  allocated: 0, current_allocated: 0, ...overrides,
});

test("adds another damaged box to an existing quarantine balance", () => {
  const rows = [row(), row({ id: null })];
  const merged = mergeNewInventoryLocationRows(rows);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].id, "balance-1");
  assert.equal(merged[0].on_hand, 2);
  assert.equal(rows[0].on_hand, 1);
});

test("combines multiple new rows for the same box, section, and condition", () => {
  const merged = mergeNewInventoryLocationRows([
    row({ id: null, on_hand: 2 }), row({ id: null, on_hand: 3 }),
  ]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].on_hand, 5);
});

test("keeps different boxes, conditions, and sections separate", () => {
  const merged = mergeNewInventoryLocationRows([
    row(),
    row({ id: null, box_id: "box-2" }),
    row({ id: null, condition: "hold" }),
    row({ id: null, location_id: "other" }),
  ]);
  assert.equal(merged.length, 4);
});

test("does not merge into a balance being removed", () => {
  const merged = mergeNewInventoryLocationRows([
    row({ on_hand: 0, is_deleted: true }), row({ id: null, on_hand: 2 }),
  ]);
  assert.equal(merged.length, 2);
  assert.equal(merged[1].on_hand, 2);
});
