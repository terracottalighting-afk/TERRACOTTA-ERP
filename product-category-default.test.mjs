import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("new products default to the indoor fixtures category", () => {
  const forms = read("src/components/products/product-edit-forms.tsx");

  assert.match(forms, /category\.name\.trim\(\)\.toLowerCase\(\)\.startsWith\("all indoor fixtures"\)/);
  assert.match(forms, /initialCategoryId=\{defaultCategoryId\}/);
  assert.match(forms, /initialCategoryId=\{product\.category_id \?\? ""\}/);
});
