import assert from "node:assert/strict";
import test from "node:test";
import { generateImageDisplayName } from "./src/lib/product-image-names.ts";

test("generates category-specific display names and preserves leading zeroes", () => {
  assert.equal(generateImageDisplayName("H20107-5", "stock", [], 1), "H20107-5 Main 001");
  assert.equal(generateImageDisplayName("H20107-5", "detail", [], 109), "H20107-5 Detail 109");
  assert.equal(generateImageDisplayName("H20107-5", "lifestyle", [], 988), "H20107-5 LFST 988");
});

test("skips existing names case-insensitively and wraps after 999", () => {
  assert.equal(generateImageDisplayName("H20107-5", "stock", ["h20107-5 main 999", "H20107-5 Main 000"], 999), "H20107-5 Main 001");
});
