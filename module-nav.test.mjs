import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = readFileSync(new URL("src/app/module-nav.tsx", import.meta.url), "utf8");

test("Orders links directly to the combined dashboard without submenu items", () => {
  assert.match(source, /id: "orders", title: "Orders", description: "[^"]+", accessibleName: "Order & Quote Dashboard"/);
  assert.match(source, /const href = links\[id\]/);
  assert.match(source, /href=\{href\}/);
  assert.doesNotMatch(source, /title: "(Order List|Quotes)"/);
  assert.doesNotMatch(source, /toggleGroup\("orders"\)/);
});

test("Payments and AR are handled inside the Financial Dashboard", () => {
  assert.match(source, /id: "invoices", title: "Financial"/);
  assert.doesNotMatch(source, /id: "ar"|title: "Payments \/ AR"/);
});
