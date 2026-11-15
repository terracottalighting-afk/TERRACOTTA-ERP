import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("draft packing-list rows show box and warehouse-location counts", () => {
  const page = read("src/components/shipping/shipment-create-page.tsx");
  const table = read("src/components/shipping/draft-packing-list-table.tsx");

  assert.match(page, /const draftPackingListLines = \(packingLines \?\? \[\]\)\.map/);
  assert.match(page, /boxCount: details\.reduce\(\(sum, detail\) => sum \+ detail\.quantity, 0\)/);
  assert.match(page, /locationCount: new Set\(/);
  assert.match(page, /<DraftPackingListTable lines=\{draftPackingListLines\} \/>/);
  assert.match(table, /<th>Packing Boxes<\/th>/);
  assert.match(table, /<th>Warehouse Locations<\/th>/);
  assert.match(table, /quantityFormatter\.format\(line\.boxCount\)/);
  assert.match(table, /quantityFormatter\.format\(line\.locationCount\)/);
});

test("draft packing-list rows expand to box and location details", () => {
  const table = read("src/components/shipping/draft-packing-list-table.tsx");

  assert.match(table, /aria-expanded=\{expanded\}/);
  assert.match(table, /toggleLine\(line\.id\)/);
  assert.match(table, /className="draft-packing-list-detail-row"/);
  assert.match(table, /<th>Box<\/th>/);
  assert.match(table, /<th>Box Quantity<\/th>/);
  assert.match(table, /<th>Warehouse<\/th>/);
  assert.match(table, /<th>Location<\/th>/);
});

test("shipment header reminder only appears when carrier or tracking is missing", () => {
  const page = read("src/components/shipping/shipment-create-page.tsx");

  assert.match(page, /const missingCarrier = !shipment\?\.carrier\?\.trim\(\)/);
  assert.match(page, /const missingMasterTrackingNumber = !shipment\?\.master_tracking_number\?\.trim\(\)/);
  assert.match(page, /\{missingCarrier \|\| missingMasterTrackingNumber \? \(/);
  assert.match(page, /missingCarrier && missingMasterTrackingNumber[\s\S]*?"both Carrier and Master Tracking No\."/);
});
