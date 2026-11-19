import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("Outstanding Invoices box opens the active receivables list", () => {
  const dashboard = read(
    "src/components/financial/financial-dashboard-tabs.tsx",
  );
  const styles = read("src/app/globals.css");

  assert.match(
    dashboard,
    /href="\/\?module=invoices&financial_section=invoices&financial_tab=active"[\s\S]*?<span>Outstanding Invoices<\/span>/,
  );
  assert.match(dashboard, /<small>Total Number<\/small>[\s\S]*?activeInvoices\.length/);
  assert.match(dashboard, /<small>Total Amount<\/small>[\s\S]*?money\(outstandingInvoiceAmount\)/);
  assert.match(dashboard, /<small>Number Overdue<\/small>[\s\S]*?overdueInvoices\.length/);
  assert.match(
    styles,
    /\.metric \.financial-outstanding-summary strong\s*\{[^}]*font-size:\s*11px;[^}]*font-weight:\s*400;/,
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
  const outstandingBoxIndex = dashboard.indexOf(
    "<span>Outstanding Invoices</span>",
  );
  const tabsDefinition = dashboard.slice(
    dashboard.indexOf("const tabs = ["),
    dashboard.indexOf("const selectedTab"),
  );

  assert.ok(pendingBoxIndex >= 0);
  assert.ok(outstandingBoxIndex > pendingBoxIndex);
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
