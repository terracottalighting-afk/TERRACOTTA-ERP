import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { adminAreaGroups } from "./src/components/admin/admin-tab-config.ts";

const readSource = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("Admin navigation groups every destination exactly once", () => {
  assert.deepEqual(adminAreaGroups.flatMap(({ areas }) => areas.map(({ id }) => id)).sort(), [
    "brands", "customers", "data_export", "data_import", "ex_factory_qa", "freight", "orders", "products",
    "purchasing", "reports", "roles", "sign_in_appearance", "territory", "users", "warehouse",
  ]);
});

test("Admin navigation exposes a grouped list and a compact mobile disclosure", async () => {
  const [adminTabs, customerSettings, styles] = await Promise.all([
    readSource("./src/components/admin/admin-tabs.tsx"),
    readSource("./src/components/admin/customer-settings-manager.tsx"),
    readSource("./src/app/globals.css"),
  ]);

  assert.match(adminTabs, /aria-current=\{activeArea.id === area.id \? "page" : undefined\}/);
  assert.match(adminTabs, /module=admin&admin_tab=\$\{area.id\}/);
  assert.match(adminTabs, /<details className="admin-area-mobile">/);
  assert.match(adminTabs, /<summary>[\s\S]*\{activeArea.label\}[\s\S]*<\/summary>/);
  assert.match(customerSettings, /className="tab-strip customer-settings-menu"/);
  assert.match(customerSettings, /aria-current=\{settingType === type \? "page" : undefined\}/);
  assert.match(styles, /\.product-settings-tabs\.metric-grid,[\s\S]*\.warehouse-directory-tabs\.metric-grid/);
});
