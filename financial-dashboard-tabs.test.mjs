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

test("pending packing lists are the first top-level financial box", () => {
  const dashboard = read(
    "src/components/financial/financial-dashboard-tabs.tsx",
  );
  const pendingBoxIndex = dashboard.indexOf(
    "<span>Packing Lists Pending for Invoicing</span>",
  );
  const receivablesBoxIndex = dashboard.indexOf(
    "<span>Receivable Invoices</span>",
  );
  const tabsDefinition = dashboard.slice(
    dashboard.indexOf("const tabs = ["),
    dashboard.indexOf("const selectedTab"),
  );

  assert.ok(pendingBoxIndex >= 0);
  assert.ok(receivablesBoxIndex > pendingBoxIndex);
  assert.match(
    dashboard,
    /href="\/\?module=invoices&financial_section=pending-invoicing"/,
  );
  assert.match(
    dashboard,
    /selectedSection === "pending-invoicing"[\s\S]*?<PendingInvoicePackingLists packingLists=\{newestUninvoiced\} \/>/,
  );
  assert.doesNotMatch(tabsDefinition, /uninvoiced/i);
  assert.doesNotMatch(dashboard, /Uninvoiced Packing Lists/);
});
