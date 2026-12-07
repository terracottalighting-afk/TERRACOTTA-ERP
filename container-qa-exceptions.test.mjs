import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { approvedQaLoadingQuantity } from "./src/lib/container-qa-exceptions.ts";

const source = new URL("./src/components/purchasing/purchase-order-status.tsx", import.meta.url);
const { outputText } = ts.transpileModule(readFileSync(source, "utf8"), {
  compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const componentExports = {};
const require = createRequire(import.meta.url);
new Function("exports", "require", outputText)(componentExports, (id) => (
  id.startsWith("@/lib/") ? require(id.replace("@/lib/", "./src/lib/") + ".ts") : require(id)
));
const { PurchaseOrderStatus } = componentExports;

const override = {
  container_id: "container", po_line_id: "line", decision: "override", qa_status: "failed",
  approved_quantity: 2, reason: "Approved with vendor corrective action", recorded_at: "2026-10-12",
};

test("loading overrides are scoped to the container, PO line, QA state, and approved quantity", () => {
  const decisions = [
    override,
    { ...override, container_id: "other", approved_quantity: 20 },
    { ...override, po_line_id: "other", approved_quantity: 20 },
    { ...override, qa_status: "not_inspected", approved_quantity: 10 },
    { ...override, decision: "resolve", approved_quantity: null },
  ];
  assert.equal(approvedQaLoadingQuantity(decisions, "container", "line", "failed"), 2);
  assert.equal(approvedQaLoadingQuantity(decisions, "container", "line", "not_inspected"), 10);
  assert.equal(approvedQaLoadingQuantity(decisions, "container", "missing", "failed"), 0);
  assert.equal(approvedQaLoadingQuantity(decisions.slice(-1), "container", "line", "failed"), 0);
});

function renderStatus(qaStatus, firstResult, decisions = []) {
  return renderToStaticMarkup(React.createElement(PurchaseOrderStatus, {
    status: "closed",
    workflow: {
      lines: [{ id: "line", sku: "H21123-16BR", production_status: "completed", quantity_ordered: 2, quantity_exited_factory: 2, qa_status: qaStatus }],
      inspectionRecorded: true,
      qaUnavailable: false,
      loadedLines: [{ id: "packed", vendor_purchase_order_line_id: "line", quantity_packed: 2,
        container: { id: "container", container_number: "MSMU4090565", loaded_date: "2026-10-03", actual_loading_date: "2026-10-13" } }],
      firstResultDates: { line: firstResult },
      decisions,
    },
  }));
}

test("a closed, fully loaded PO with failed QA shows an unresolved exception and both loading dates", () => {
  const html = renderStatus("failed", "2026-10-14");
  assert.match(html, /<dd>Closed<\/dd>/);
  assert.match(html, /<dd>Fully Loaded<\/dd>/);
  assert.match(html, /<dd>Failed<\/dd>/);
  assert.match(html, /PO line 1 · H21123-16BR.*Unresolved.*Actual loading: Oct 13, 2026.*Recorded Loaded date: Oct 03, 2026/);
});

test("passing QA has no exception when already recorded before loading and resolves a known late inspection", () => {
  const passedBeforeLoading = renderStatus("pass", "2026-10-02");
  assert.match(passedBeforeLoading, /<dd>Passed<\/dd>/);
  assert.doesNotMatch(passedBeforeLoading, /QA Loading Exceptions/);
  assert.match(renderStatus("pass", "2026-10-14"), /QA Loading Exceptions.*Resolved.*Current QA Pass/);
});

test("a recorded resolution closes the exception while the inspection still shows failed", () => {
  const html = renderStatus("failed", "2026-10-14", [
    { ...override, decision: "resolve", approved_quantity: null, reason: "Accepted vendor corrective action" },
  ]);
  assert.match(html, /<dd>Failed<\/dd>/);
  assert.match(html, /QA Loading Exceptions.*Resolved.*QA Failed.*Accepted vendor corrective action/);
});
