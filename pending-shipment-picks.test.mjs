import assert from "node:assert/strict";
import test from "node:test";
import { reviewPendingShipmentPicks, summarizeSavedShipmentPicks } from "./src/lib/pending-shipment-picks.ts";

const bin = (id, quantity, available = 8) => ({ id, label: id, available, quantity });
const box = (label, ...bins) => ({ label, bins });
const line = (id, boxes, limits = {}) => ({ id, boxes, remaining: 4, reserved: 4, ...limits });

test("four valid picks against a four-unit order are four ready to ship", () => {
  const [result] = reviewPendingShipmentPicks([line("KCH3104-24BS", [box("Main", bin("B", 4))])]);
  assert.equal(result.ready, 4);
  assert.equal(result.planned, 4);
  assert.deepEqual(result.errors, []);
});

test("picks at several bins combine by required box type", () => {
  const main = box("Main", bin("A", 1), bin("B", 3));
  const [complete, partial, missing] = [
    box("Glass", bin("C", 2), bin("D", 2)),
    box("Glass", bin("C", 2)),
    box("Glass"),
  ].map((glass) => reviewPendingShipmentPicks([line("multi", [main, glass])])[0]);
  assert.deepEqual([complete.ready, partial.ready, missing.ready], [4, 2, 0]);
  assert.deepEqual([complete.incomplete, partial.incomplete, missing.incomplete], [false, true, true]);
  assert.equal(partial.planned, 4);
  assert.deepEqual(partial.errors, []);
  assert.deepEqual(partial.boxes.map(({ unmatched }) => unmatched), [2, 0]);
});

test("over-picks are rejected instead of being counted or clamped", () => {
  const invalid = [
    line("order-overage", [box("Main", bin("A", 5))]),
    line("bin-overage", [box("Main", bin("B", 4, 3))]),
    line("reserved-overage", [box("Main", bin("C", 4))], { reserved: 3 }),
    line("invalid-quantity", [box("Main", bin("D", -1))]),
  ];
  for (const result of reviewPendingShipmentPicks(invalid)) {
    assert.equal(result.ready, null);
    assert.ok(result.errors.length);
  }
});

test("a shared bin has one stock limit across lines", () => {
  const result = reviewPendingShipmentPicks([
    line("first", [box("Main", bin("shared", 2, 3))]),
    line("second", [box("Main", bin("shared", 2, 3))]),
  ]);
  assert.ok(result.every((entry) => entry.ready === null && entry.errors[0].includes("only 3 available")));
});

test("clearing a stale pick removes its error without creating a required box type", () => {
  const main = box("Main", bin("A", 2));
  const stale = { ...box("Unavailable", bin("old", 2, 0)), required: false };
  const [blocked] = reviewPendingShipmentPicks([line("single", [main, stale])]);
  const [corrected] = reviewPendingShipmentPicks([line("single", [main, { ...stale, bins: [bin("old", 0, 0)] }])]);
  assert.equal(blocked.ready, null);
  assert.equal(corrected.ready, 2);
  assert.equal(corrected.incomplete, false);
});

test("confirmation readiness distinguishes saved picks, valid bins, and complete box sets", () => {
  const progress = reviewPendingShipmentPicks([
    line("valid", [box("Main", bin("A", 2)), box("Glass", bin("B", 2))]),
    line("missing", [box("Main")]),
    line("partial", [box("Main", bin("C", 2)), box("Glass")]),
    line("invalid", [box("Main", bin("D", 2, 1))]),
  ]);
  const rows = progress.map((entry) => ({
    sku: entry.id,
    hasLocatedPicks: entry.id !== "missing",
    expectedSets: 2,
    progress: entry,
  }));
  const combined = summarizeSavedShipmentPicks(rows);
  assert.deepEqual(combined.missing, ["missing"]);
  assert.deepEqual(combined.invalid, ["invalid"]);
  assert.deepEqual(combined.incomplete, ["partial"]);
  assert.equal(combined.allPicksSaved, false);
  assert.equal(combined.allSetsComplete, false);
  assert.equal(summarizeSavedShipmentPicks(rows.slice(0, 1)).allSetsComplete, true);
  assert.equal(summarizeSavedShipmentPicks(rows.slice(2, 3)).allPicksSaved, true);
  assert.equal(summarizeSavedShipmentPicks([]).allPicksSaved, false);
});
