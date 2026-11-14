import assert from "node:assert/strict";
import test from "node:test";
import { productExportPreview, validateProductExportProfile } from "./src/lib/product-data-export.ts";

const column = (id, sourceCode, header, order, overrides = {}) => ({ id, sourceCode, header, order, required: false, fallback: "", custom: false, ...overrides });

test("platform settings validate names, sources, and unique output order", () => {
  const sources = new Set(["product_sku", "product_name"]);
  assert.deepEqual(validateProductExportProfile({ name: "Store", sheetName: "Products", columns: [column("sku", "product_sku", "Item #", 1), column("name", "product_name", "Title", 2)] }, sources), []);
  const errors = validateProductExportProfile({ name: "Store", sheetName: "Bad/Sheet", columns: [column("a", "unknown", "Title", 1), column("b", "product_name", "title", 1)] }, sources);
  assert.ok(errors.some((error) => error.includes("Excel sheet name")));
  assert.ok(errors.some((error) => error.includes("available ERP attribute")));
  assert.ok(errors.some((error) => error.includes("used more than once")));
});

test("preview respects output order, defaults, and required fields", () => {
  const result = productExportPreview([column("title", "product_name", "Title", 2, { required: true }), column("sku", "product_sku", "Item #", 1), column("type", "constant", "Type", 3, { fallback: "Lighting", custom: true })], { id: "one", sku: "A", values: { product_sku: "A", product_name: "" } });
  assert.deepEqual(result, [{ header: "Item #", value: "A", missing: false }, { header: "Title", value: "", missing: true }, { header: "Type", value: "Lighting", missing: false }]);
});
