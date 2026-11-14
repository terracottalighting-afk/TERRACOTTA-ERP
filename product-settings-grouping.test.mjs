import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("product taxonomy settings are grouped by their direct parent", () => {
  const settings = read("src/components/admin/product-settings-manager.tsx");
  const styles = read("src/app/globals.css");

  assert.match(settings, /groupSettingRecords\(settingType, visibleRecords, categories, subcategories, suites\)/);
  assert.match(settings, /type === "subcategory" \? \(record as Subcategory\)\.product_category_id/);
  assert.match(settings, /subcategories\.find\(\(item\) => item\.id === \(record as ProductType\)\.product_subcategory_id\)/);
  assert.match(settings, /type === "product_type" && category \? category\.name : null/);
  assert.match(settings, /Category unavailable/);
  assert.match(settings, /Subcategory unavailable/);
  assert.match(settings, /rowSpan=\{parentGroup\.rowSpan\}/);
  assert.match(settings, /className="product-setting-group-spacer"/);
  assert.match(settings, /parentColumnLabel = settingType === "subcategory" \? "Category"/);
  assert.match(settings, /settingType === "product_type" \? "Subcategory" : "Signature Suite"/);
  assert.match(settings, /"Subcategory Code"/);
  assert.match(settings, /"Product Type Code"/);
  assert.match(settings, /"Signature Suite"/);
  assert.match(settings, /"Style Code"/);
  assert.match(settings, /suite\?\.name \?\? "Not assigned to a Signature Suite"/);
  assert.match(settings, /group\.records\.length \+ \(groupHasOpenEditor \? 1 : 0\)/);
  assert.match(styles, /\.product-settings-table \.product-setting-parent-cell/);
  assert.match(styles, /max-width: 230px/);
  assert.match(styles, /overflow-wrap: anywhere/);
  assert.match(styles, /white-space: normal/);
  assert.match(styles, /\.product-settings-table--grouped \.product-setting-detail-cell/);
  assert.match(styles, /\.product-settings-table \.product-setting-group-spacer td/);
});
