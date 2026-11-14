import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("product taxonomy settings are grouped by their direct parent", () => {
  const settings = read("src/components/admin/product-settings-manager.tsx");
  const styles = read("src/app/globals.css");

  assert.match(settings, /groupProductHierarchyRecords\(settingType, visibleRecords, categories, subcategories\)/);
  assert.match(settings, /type === "subcategory" \? \(record as Subcategory\)\.product_category_id/);
  assert.match(settings, /subcategories\.find\(\(item\) => item\.id === \(record as ProductType\)\.product_subcategory_id\)/);
  assert.match(settings, /Product Category/);
  assert.match(settings, /Product Subcategory/);
  assert.match(settings, /type === "product_type" && category \? category\.name : null/);
  assert.match(settings, /Category unavailable/);
  assert.match(settings, /Subcategory unavailable/);
  assert.match(styles, /\.product-setting-group-row td/);
});
