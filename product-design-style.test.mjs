import assert from "node:assert/strict";
import test from "node:test";
import { designStylesForSuite, suitesForBrand } from "./src/lib/product-design-style.ts";

test("style choices stay within the selected brand and suite", () => {
  const suites = [
    { id: "terracotta-suite", name: "Signature", brand_id: "terracotta", is_active: true },
    { id: "kanova-suite", name: "Signature", brand_id: "kanova", is_active: true },
  ];
  const styles = [
    { id: "terracotta-style", name: "Modern", brand_id: "terracotta", signature_suite_id: "terracotta-suite", is_active: true },
    { id: "kanova-style", name: "Modern", brand_id: "kanova", signature_suite_id: "kanova-suite", is_active: true },
    { id: "unassigned", name: "Other", brand_id: "terracotta", signature_suite_id: null, is_active: true },
  ];
  assert.deepEqual(suitesForBrand(suites, "terracotta").map((suite) => suite.id), ["terracotta-suite"]);
  assert.deepEqual(designStylesForSuite(styles, "terracotta", "terracotta-suite").map((style) => style.id), ["terracotta-style"]);
});

test("an inactive assigned style remains visible during editing", () => {
  const style = { id: "old", name: "Legacy", brand_id: "terracotta", signature_suite_id: "suite", is_active: false };
  assert.deepEqual(designStylesForSuite([style], "terracotta", "suite"), []);
  assert.deepEqual(designStylesForSuite([style], "terracotta", "suite", "old"), [style]);
});
