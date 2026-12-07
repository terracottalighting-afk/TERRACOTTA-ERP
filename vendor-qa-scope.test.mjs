import assert from "node:assert/strict";
import test from "node:test";
import { scopeVendorInspectionLines } from "./src/lib/vendor-qa-scope.ts";

const vendors = [{ id: "a" }, { id: "b" }];
const assignments = [
  { id: "a-1", vendor_id: "a", product_id: "shared-sku" },
  { id: "b-1", vendor_id: "b", product_id: "shared-sku" },
  { id: "missing-vendor", vendor_id: "unknown", product_id: "shared-sku" },
];
const row = (sku, assignment, observation, evidence) => ({
  line: { product_id: sku, vendor_product_id: assignment, rounds: [{ observation, evidence }] },
});
const a = row("shared-sku", "a-1", "Vendor A observation", "Vendor A photo");
const b = row("shared-sku", "b-1", "Vendor B observation", "Vendor B photo");
const noAssignment = row("shared-sku", null, "Unassigned observation", "Unassigned photo");
const wrongProduct = row("other-sku", "a-1", "Mismatched observation", "Mismatched photo");
const missingVendor = row("shared-sku", "missing-vendor", "Unknown vendor observation", "Unknown vendor photo");
const rows = [a, b, noAssignment, wrongProduct, missingVendor];

test("export scope follows the saved line assignment, even when vendors share a SKU", () => {
  const selection = scopeVendorInspectionLines(rows, assignments, vendors);
  assert.deepEqual(selection.assigned.map(({ vendor }) => vendor.id), ["a", "b"]);
  assert.deepEqual(selection.unassigned, [noAssignment, wrongProduct, missingVendor]);
  for (const [id, expected] of [["a", a], ["b", b]]) {
    const selected = scopeVendorInspectionLines(rows, assignments, vendors, id);
    assert.deepEqual(selected.assigned.map(({ line }) => line), [expected.line]);
  }
  assert.deepEqual(scopeVendorInspectionLines(rows, assignments, vendors, "forged").assigned, []);
});
