import assert from "node:assert/strict";
import test from "node:test";
import { completeSkuOnHand, inventoryLocationSavePlan, isDemolishedBalance, isQuarantineZone, isUnassignedInventoryBalance, physicalSkuOnHand, sellableSkuOnHand, skuAllocatedQuantity, unassignedStockNeeded } from "./src/lib/inventory-quantity.ts";

test("places missing single-box stock at an unassigned location without making it sellable", () => {
  const rows = [{ product_packing_box_id: "box-1", quantity_on_hand: 10, inventory_condition: "regular", zone_code: "N" }];
  assert.deepEqual(unassignedStockNeeded(rows, ["box-1"], false, 20), [{ boxId: "box-1", quantity: 10 }]);
  assert.equal(isUnassignedInventoryBalance({ inventory_condition: "hold", location_code: "UNSPECIFIED-PICK" }), true);
  assert.equal(sellableSkuOnHand([...rows.map((row) => ({ ...row, location_is_pickable: true })), { product_packing_box_id: "box-1", quantity_on_hand: 10, inventory_condition: "hold", location_is_pickable: true }], ["box-1"], false), 10);
});

test("unassigned regular stock remains flagged and is sellable when pickable", () => {
  assert.equal(isUnassignedInventoryBalance({ inventory_condition: "regular", location_code: "UNSPECIFIED-PICK" }), true);
  assert.equal(sellableSkuOnHand([
    { product_packing_box_id: "box-1", quantity_on_hand: 10, inventory_condition: "regular", location_is_pickable: true },
  ], ["box-1"], false), 10);
});

test("fills only missing required boxes and rejects a lower physical total", () => {
  const rows = [
    { product_packing_box_id: "box-1", quantity_on_hand: 10, inventory_condition: "regular" },
    { product_packing_box_id: "box-2", quantity_on_hand: 15, inventory_condition: "regular" },
  ];
  assert.deepEqual(unassignedStockNeeded(rows, ["box-1", "box-2"], false, 20), [
    { boxId: "box-1", quantity: 10 },
    { boxId: "box-2", quantity: 5 },
  ]);
  assert.throws(() => unassignedStockNeeded(rows, ["box-1", "box-2"], false, 9), /Location quantities total 10/);
});

test("unboxed stock can be held with no physical location rows", () => {
  assert.deepEqual(unassignedStockNeeded([], [], true, 12), [{ boxId: null, quantity: 12 }]);
});

test("identifies quarantine by zone rather than inventory condition", () => {
  assert.equal(isQuarantineZone("QUARANTINE ZONE"), true);
  assert.equal(isQuarantineZone(" quarantine_zone "), true);
  assert.equal(isQuarantineZone("N"), false);
  assert.equal(isQuarantineZone(null), false);
});

test("identifies demolished records by condition or zone", () => {
  assert.equal(isDemolishedBalance({ inventory_condition: "demolished_trash", zone_code: "N" }), true);
  assert.equal(isDemolishedBalance({ inventory_condition: "regular", zone_code: "DEMOLISHED ZONE" }), true);
  assert.equal(isDemolishedBalance({ inventory_condition: "damaged", zone_code: "QUARANTINE ZONE" }), false);
});

test("sums on-hand quantities across locations for an unboxed SKU", () => {
  assert.equal(completeSkuOnHand([
    { product_packing_box_id: null, quantity_on_hand: 5 },
    { product_packing_box_id: null, quantity_on_hand: 7 },
  ], [], true), 12);
});

test("counts complete sets without adding different required boxes together", () => {
  assert.equal(completeSkuOnHand([
    { product_packing_box_id: "box-1", quantity_on_hand: 5 },
    { product_packing_box_id: "box-1", quantity_on_hand: 5 },
    { product_packing_box_id: "box-2", quantity_on_hand: 8 },
    { product_packing_box_id: null, quantity_on_hand: 4 },
  ], ["box-1", "box-2"], false), 8);
});

test("a missing required box contributes zero complete sets", () => {
  assert.equal(completeSkuOnHand([
    { product_packing_box_id: "box-1", quantity_on_hand: 4 },
  ], ["box-1", "box-2"], false), 0);
});

test("multi-box inventory saves only counted boxes even with a legacy expected total", () => {
  const required = ["box-1", "box-2"];
  const box1 = { product_packing_box_id: "box-1", quantity_on_hand: 20, inventory_condition: "regular" };
  const box2 = { product_packing_box_id: "box-2", quantity_on_hand: 20, inventory_condition: "regular" };
  assert.deepEqual(inventoryLocationSavePlan([box1], required, false, 20), {
    expectedOnHand: 0, unassignedNeeds: [],
  });
  assert.deepEqual(inventoryLocationSavePlan([box1, box2], required, false, null), {
    expectedOnHand: 20, unassignedNeeds: [],
  });
  assert.deepEqual(inventoryLocationSavePlan([box1, { ...box2, inventory_condition: "hold", quantity_on_hand: 6 }], required, false, 20), {
    expectedOnHand: 6, unassignedNeeds: [],
  });
});

test("quarantined and non-pickable stock is excluded from sellable on-hand", () => {
  const rows = [
    { product_packing_box_id: "box-1", quantity_on_hand: 20, inventory_condition: "regular", location_is_pickable: true },
    { product_packing_box_id: "box-1", quantity_on_hand: 1, inventory_condition: "damaged", location_is_pickable: false },
  ];
  assert.equal(completeSkuOnHand(rows, ["box-1"], false), 21);
  assert.equal(sellableSkuOnHand(rows, ["box-1"], false), 20);
  assert.equal(sellableSkuOnHand(rows.map((row) => ({ ...row, inventory_condition: "regular" })), ["box-1"], false), 20);
  assert.equal(sellableSkuOnHand(rows.map((row) => ({ ...row, inventory_condition: "regular", location_is_pickable: true })), ["box-1"], false), 21);
});

test("demolished zone records remain documented but are not physical or sellable stock", () => {
  const rows = [
    { product_packing_box_id: "box-1", quantity_on_hand: 19, inventory_condition: "regular", location_is_pickable: true, zone_code: "N" },
    { product_packing_box_id: "box-1", quantity_on_hand: 2, inventory_condition: "damaged", location_is_pickable: false, zone_code: "QUARANTINE ZONE" },
    { product_packing_box_id: "box-1", quantity_on_hand: 1, inventory_condition: "demolished_trash", location_is_pickable: true, zone_code: "DEMOLISHED ZONE" },
  ];
  assert.equal(completeSkuOnHand(rows, ["box-1"], false), 22);
  assert.equal(physicalSkuOnHand(rows, ["box-1"], false), 21);
  assert.equal(sellableSkuOnHand(rows, ["box-1"], false), 19);
  assert.equal(physicalSkuOnHand(rows.map((row) => ({ ...row, inventory_condition: "regular" })), ["box-1"], false), 21);
  assert.equal(sellableSkuOnHand(rows.map((row) => ({ ...row, inventory_condition: "regular" })), ["box-1"], false), 19);
});

test("demolished box counts are excluded before counting complete multi-box sets", () => {
  const rows = [
    { product_packing_box_id: "box-1", quantity_on_hand: 8, inventory_condition: "regular", zone_code: "N" },
    { product_packing_box_id: "box-1", quantity_on_hand: 2, inventory_condition: "demolished_trash", zone_code: "DEMOLISHED ZONE" },
    { product_packing_box_id: "box-2", quantity_on_hand: 9, inventory_condition: "regular", zone_code: "N" },
  ];
  assert.equal(physicalSkuOnHand(rows, ["box-1", "box-2"], false), 8);
});

test("shows one SKU-level allocation count for required boxes", () => {
  assert.equal(skuAllocatedQuantity([
    { product_packing_box_id: "box-1", quantity_on_hand: 8, quantity_allocated: 3 },
    { product_packing_box_id: "box-2", quantity_on_hand: 8, quantity_allocated: 3 },
  ], ["box-1", "box-2"], false), 3);
});

