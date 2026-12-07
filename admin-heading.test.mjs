import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("admin uses the shared outer header and keeps settings tabs", () => {
  const router = read("src/app/erp-router.tsx");
  const dashboard = read("src/components/admin/admin-dashboard.tsx");
  const tabConfig = read("src/components/admin/admin-tab-config.ts");
  const styles = read("src/app/globals.css");

  assert.match(router, /admin: "Admin Dashboard"/);
  assert.match(router, /admin: moduleLabels\.admin/);
  assert.match(dashboard, /<AdminTabs activeArea=\{activeArea\} \/>/);
  assert.doesNotMatch(dashboard, /System Administration/);
  assert.match(tabConfig, /\{ id: "products", label: "Product Settings" \}/);
  assert.match(router, /activeModule === "admin" \? " erp-workspace--admin"/);
  assert.match(styles, /\.erp-workspace--admin \{\s+align-content: start;/);
});
