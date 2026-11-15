import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("order territory selection defaults its assigned sales agency", () => {
  const coverageEditor = read("src/components/orders/edit-order-sales-coverage.tsx");
  const orderEntry = read("src/components/orders/order-entry-form.tsx");
  const router = read("src/app/erp-router.tsx");

  assert.match(coverageEditor, /initialAgencyId \?\? initialTerritory\?\.agencyId/);
  assert.match(coverageEditor, /setSalesRepSelection\(territory\?\.agencyId \? `\|\$\{territory\.agencyId\}` : ""\)/);
  assert.match(coverageEditor, /Agency default - \{selectedAgencyName/);
  assert.match(coverageEditor, /salesRepOptions\.filter\(\(rep\) => rep\.agency_id === selectedAgencyId\)/);
  assert.match(orderEntry, /agencyId: territory\?\.agencyId \?\? ""/);
  assert.match(router, /from\("territory_assignment"\).*sales_rep_agency_id/);
  assert.match(router, /The selected sales agency does not cover this territory/);
});
