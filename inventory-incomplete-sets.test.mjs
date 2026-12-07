import assert from "node:assert/strict";
import test from "node:test";
import { inventorySetsByWarehouse } from "./src/lib/inventory-incomplete-sets.ts";

const box = (id, quantityPerSet = 1) => ({ id, label: id, quantityPerSet });
const stock = (boxId, onHand, overrides = {}) => ({
  boxId, onHand, warehouseId: "1", warehouseName: "Leander", warehouseInactive: false, usableForSets: true, ...overrides,
});

test("calculates 6 complete sets and 6 extra boxes from 10, 6, and 8 boxes across bins", () => {
  const [warehouse] = inventorySetsByWarehouse([
    stock("Box 1", 4, { location: "A" }), stock("Box 1", 6, { location: "B" }), stock("Box 2", 6), stock("Box 3", 8),
  ], [box("Box 1"), box("Box 2"), box("Box 3")]);
  assert.equal(warehouse.completeSets, 6);
  assert.equal(warehouse.unmatched, 6);
  assert.deepEqual(warehouse.requiredBoxes.map((item) => [item.total, item.used, item.unmatched, item.shortageForNextSet]), [
    [10, 6, 4, 0], [6, 6, 0, 1], [8, 6, 2, 0],
  ]);
  assert.deepEqual(warehouse.requiredBoxes[0].locations.map((row) => row.location), ["A", "B"]);
});

test("uses each box quantity per set and detects when a balance becomes fully matched", () => {
  const requirements = [box("Box 1", 2), box("Box 2")];
  const counts = [stock("Box 1", 7), stock("Box 2", 3)];
  const [partial] = inventorySetsByWarehouse(counts, requirements);
  assert.equal(partial.completeSets, 3);
  assert.equal(partial.unmatched, 1);
  assert.equal(partial.requiredBoxes[0].shortageForNextSet, 1);
  const [balanced] = inventorySetsByWarehouse([stock("Box 1", 8), stock("Box 2", 4)], requirements);
  assert.equal(balanced.completeSets, 4);
  assert.equal(balanced.unmatched, 0);
});

test("does not pair cartons across warehouses, even under All Warehouses", () => {
  const warehouses = inventorySetsByWarehouse([
    stock("Box 1", 5), stock("Box 2", 5, { warehouseId: "2", warehouseName: "Main", warehouseInactive: true }),
  ], [box("Box 1"), box("Box 2")]);
  assert.deepEqual(warehouses.map((warehouse) => [warehouse.completeSets, warehouse.unmatched]), [[0, 5], [0, 5]]);
  assert.equal(warehouses[0].requiredBoxes[1].total, 0);
  assert.equal(warehouses[1].warehouseInactive, true);
});

test("keeps held, damaged, quarantine and unassigned stock visible without treating it as usable", () => {
  const [warehouse] = inventorySetsByWarehouse([
    stock("Box 1", 5), stock("Box 2", 2),
    stock("Box 2", 1, { usableForSets: false, condition: "hold" }),
    stock("Box 2", 2, { usableForSets: false, condition: "damaged" }),
    stock("Box 2", 3, { usableForSets: false, condition: "regular", location: "quarantine" }),
    stock(null, 9),
  ], [box("Box 1"), box("Box 2")]);
  assert.equal(warehouse.completeSets, 2);
  assert.equal(warehouse.unmatched, 3);
  assert.equal(warehouse.requiredBoxes[1].excluded, 6);
  assert.equal(warehouse.requiredBoxes[1].total, 8);
  assert.equal(warehouse.otherBalances[0].onHand, 9);
});
