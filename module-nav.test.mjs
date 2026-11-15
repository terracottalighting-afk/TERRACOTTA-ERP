import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = readFileSync(new URL("src/app/module-nav.tsx", import.meta.url), "utf8");

test("Orders links directly to the combined dashboard without submenu items", () => {
  assert.match(source, /<a aria-label="Order & Quote Dashboard"[\s\S]*href="\/\?module=orders">Orders<\/a>/);
  assert.doesNotMatch(source, />Order List<\/a>/);
  assert.doesNotMatch(source, />Quotes<\/a>/);
  assert.doesNotMatch(source, /toggleGroup\("orders"\)/);
});
