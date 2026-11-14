import assert from "node:assert/strict";
import { test } from "node:test";
import { distributeSkuAllocation } from "./src/lib/inventory-allocation.ts";

const row = (overrides = {}) => ({
  id: "balance-1", boxId: null, onHand: 10, currentAllocated: 0,
  committedAllocated: 0, eligible: true, ...overrides,
});

test("distributes one SKU allocation across locations without exceeding each count", () => {
  const rows = [row({ onHand: 3 }), row({ id: "balance-2", onHand: 7 })];
  assert.deepEqual(distributeSkuAllocation(rows, [], true, 6), [3, 3]);
});

test("allocates the same complete-set count for each required box", () => {
  const rows = [row({ boxId: "box-1", onHand: 5 }), row({ id: "balance-2", boxId: "box-2", onHand: 8 })];
  assert.deepEqual(distributeSkuAllocation(rows, ["box-1", "box-2"], false, 4), [4, 4]);
});

test("preserves committed reservations when the target is reduced", () => {
  const rows = [row({ currentAllocated: 4, committedAllocated: 3 }), row({ id: "balance-2" })];
  assert.deepEqual(distributeSkuAllocation(rows, [], true, 3), [3, 0]);
  assert.throws(() => distributeSkuAllocation(rows, [], true, 2), /order reservations/);
});

test("does not allocate from nonregular stock", () => {
  assert.throws(() => distributeSkuAllocation([row({ eligible: false })], [], true, 1), /exceeds regular stock/);
  assert.deepEqual(distributeSkuAllocation([row({ eligible: false, currentAllocated: 2 })], [], true, 1), [1]);
});

test("keeps legacy unassigned allocation separate from required box allocation", () => {
  const rows = [row({ currentAllocated: 2 }), row({ id: "balance-2", boxId: "box-1", onHand: 8 })];
  assert.deepEqual(distributeSkuAllocation(rows, ["box-1"], false, 3), [2, 3]);
});
