import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const router = readFileSync(new URL("src/app/erp-router.tsx", import.meta.url), "utf8");
const page = readFileSync(
  new URL("src/components/financial/invoice-confirmation-page.tsx", import.meta.url),
  "utf8",
);
const styles = readFileSync(new URL("src/app/globals.css", import.meta.url), "utf8");

test("invoice confirmation and completion use the financial dashboard workspace header", () => {
  assert.match(
    router,
    /activeModule === "invoice-confirm" \|\| activeModule === "invoice-created"[\s\S]*?eyebrow: "ERP Dashboard",[\s\S]*?title: "Financial Dashboard"/,
  );
});

test("invoice confirmation uses compact outer and inner header spacing", () => {
  assert.match(router, /\["invoice-confirm", "invoice-created"\]\.includes\(activeModule\) \? " erp-workspace--financial-flow"/);
  assert.match(page, /className="dashboard-panel invoice-confirmation-panel"/);
  assert.match(styles, /\.erp-workspace--financial-flow \{[\s\S]*?align-content: start;[\s\S]*?gap: 4px;[\s\S]*?padding-top: 6px;/);
  assert.match(styles, /\.invoice-confirmation-panel \.record-hero \{[\s\S]*?padding-bottom: 12px;/);
  assert.match(styles, /\.invoice-confirmation-panel \.invoice-confirmation-summary \{[\s\S]*?margin-top: 0;/);
});
