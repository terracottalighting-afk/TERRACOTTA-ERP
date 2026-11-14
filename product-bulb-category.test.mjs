import assert from "node:assert/strict";
import test from "node:test";
import { BULB_CATEGORIES, isBulbCategory } from "./src/lib/product-bulb-category.ts";

test("bulb category accepts only the five ERP choices", () => {
  assert.deepEqual(BULB_CATEGORIES, ["Xenon", "Halogen", "Incandescent", "LED", "Fluorescent"]);
  for (const category of BULB_CATEGORIES) assert.equal(isBulbCategory(category), true);
  for (const category of ["", "Bulb Type", "led", "Other"]) assert.equal(isBulbCategory(category), false);
});
