import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("Receivable Invoices box opens the active receivables list", () => {
  const dashboard = read(
    "src/components/financial/financial-dashboard-tabs.tsx",
  );

  assert.match(
    dashboard,
    /href="\/\?module=invoices&financial_section=invoices&financial_tab=active"[\s\S]*?<span>Receivable Invoices<\/span>/,
  );
  assert.doesNotMatch(
    dashboard,
    /href=\{`\/\?module=invoices&financial_section=invoices&financial_tab=\$\{selectedTab\}`\}/,
  );
});
