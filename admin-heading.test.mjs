import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("admin headings identify the dashboard and selected menu item", () => {
  const router = read("src/app/erp-router.tsx");
  const dashboard = read("src/components/admin/admin-dashboard.tsx");
  const tabConfig = read("src/components/admin/admin-tab-config.ts");
  const styles = read("src/app/globals.css");

  assert.match(router, /admin: "Admin Dashboard"/);
  assert.match(dashboard, /const activeTabLabel = adminTabs\.find/);
  assert.match(dashboard, /<h2>\{activeTabLabel\}<\/h2>/);
  assert.match(tabConfig, /\{ id: "products", label: "Product Settings" \}/);
  assert.match(router, /activeModule === "admin" \? " erp-workspace--admin"/);
  assert.match(styles, /\.erp-workspace--admin \{\s+align-content: start;/);
});
