import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const readSource = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("Admin navigation uses box tabs above menu-style configuration tabs", async () => {
  const [adminTabs, customerSettings, styles] = await Promise.all([
    readSource("./src/components/admin/admin-tabs.tsx"),
    readSource("./src/components/admin/customer-settings-manager.tsx"),
    readSource("./src/app/globals.css"),
  ]);

  assert.match(adminTabs, /className="admin-box-tabs"/);
  assert.match(adminTabs, /className="admin-box-tab"/);
  assert.doesNotMatch(adminTabs, /className="tab-strip"/);
  assert.match(customerSettings, /className="tab-strip customer-settings-menu"/);
  assert.match(customerSettings, /aria-current=\{settingType === type \? "page" : undefined\}/);
  assert.match(styles, /\.product-settings-tabs\.metric-grid,[\s\S]*\.warehouse-directory-tabs\.metric-grid/);
});
