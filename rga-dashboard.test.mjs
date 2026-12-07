import assert from "node:assert/strict";
import test from "node:test";
import { canCreateRgaReplacement, canIssueRgaCredit, rgaDashboardStatus, rgaDashboardView, rgaResolutionMessage, rgaResolutionType } from "./src/lib/rga-dashboard.ts";

function rga(number, requested, status, { approved = null, memo = false, replacement } = {}) {
  return {
    rga_number: `RGA-${number}`,
    customer_name_snapshot: number % 2 ? "North Lighting" : "South Lighting",
    original_customer_po_number_snapshot: `PO-${number}`,
    requested_resolution_type: requested,
    approved_resolution_type: approved,
    status: rgaDashboardStatus(status, approved, memo, replacement),
  };
}

const rows = [
  rga(1, "credit", "pending_review"),
  rga(2, "replacement", "awaiting_return", { approved: "replacement" }),
  rga(3, "credit", "authorized", { approved: "credit" }),
  rga(4, "replacement", "authorized", { approved: "replacement", replacement: "open" }),
  rga(5, "credit", "authorized", { approved: "credit", memo: true }),
  rga(6, "replacement", "rejected"),
  rga(7, "replacement", "authorized", { approved: "replacement", replacement: "partially_shipped" }),
  rga(8, "replacement", "authorized", { approved: "replacement" }),
];

test("All RGAs includes history and preserves existing operational queues", () => {
  const { queueRows, selectedQueue } = rgaDashboardView(rows);
  assert.equal(selectedQueue.key, "all");
  assert.deepEqual([...queueRows].map(([key, items]) => [key, items.map((item) => item.rga_number)]), [
    ["all", rows.map((item) => item.rga_number)],
    ["pending", ["RGA-1"]],
    ["approved", ["RGA-2"]],
    ["closed", ["RGA-5", "RGA-6", "RGA-7"]],
    ["credit-memo", ["RGA-3"]],
    ["replacement-orders", ["RGA-4", "RGA-8"]],
  ]);
});

test("resolution and search narrow rows and counts across status and work queues", () => {
  const credit = rgaDashboardView(rows, "closed", "credit", " north LIGHTING ");
  assert.equal(credit.selectedQueue.key, "closed");
  assert.deepEqual(credit.queueRows.get("closed").map((item) => item.rga_number), ["RGA-5"]);
  assert.equal(credit.queueRows.get("pending").length, 1);
  assert.equal(credit.queueRows.get("credit-memo").length, 1);
  assert.equal(credit.queueRows.get("replacement-orders").length, 0);
  assert.equal(rgaDashboardView(rows, "all", undefined, "rga-2").queueRows.get("all").length, 1);
  assert.equal(rgaDashboardView(rows, "all", "replacement", "po-6").queueRows.get("closed").length, 1);
  assert.equal(rgaDashboardView(rows, "all", "credit", "po-6").queueRows.get("all").length, 0);
});

test("expanded resolution messages follow approval, issued records and shipment progress", () => {
  const noRecords = { hasIssuedMemo: false, hasReplacementOrder: false, awaitingShipment: false };
  assert.equal(rgaResolutionMessage("pending_review", null, noRecords), "Pending RGA review");
  assert.equal(rgaResolutionMessage("authorized", "credit", noRecords), "Credit memo pending");
  assert.equal(rgaResolutionMessage("awaiting_credit_memo", "credit", noRecords), "Credit memo pending");
  assert.equal(rgaResolutionMessage("authorized", "replacement", noRecords), "Replacement order pending");
  assert.equal(rgaResolutionMessage("authorized", "replacement", { ...noRecords, hasReplacementOrder: true, awaitingShipment: true }), "Shipment pending");
  assert.equal(rgaResolutionMessage("authorized", "replacement", { ...noRecords, hasReplacementOrder: true }), null);
  assert.equal(rgaResolutionMessage("closed", "credit", { ...noRecords, hasIssuedMemo: true }), null);
  assert.match(rgaResolutionMessage("closed", "credit", noRecords), /^Review needed/);
  assert.match(rgaResolutionMessage("resolved", "replacement", noRecords), /^Review needed/);
  assert.match(rgaResolutionMessage("closed", null, noRecords), /^Review needed/);
  assert.equal(rgaResolutionMessage("rejected", null, noRecords), null);
});

test("the filter matches the displayed resolution type when approval differs from the request", () => {
  const changedResolution = rga(9, "credit", "authorized", { approved: "replacement" });
  const pendingReview = rows[0];
  assert.equal(rgaResolutionType(changedResolution), "replacement");
  assert.equal(rgaResolutionType(pendingReview), "credit");
  assert.deepEqual(rgaDashboardView([changedResolution, pendingReview], "all", "credit").queueRows.get("all"), [pendingReview]);
  assert.deepEqual(rgaDashboardView([changedResolution, pendingReview], "all", "replacement").queueRows.get("all"), [changedResolution]);
});

test("RGA Details offers only available resolution actions", () => {
  assert.equal(canIssueRgaCredit("pending_review", null, false, true), false);
  assert.equal(canIssueRgaCredit("rejected", null, false, true), false);
  assert.equal(canIssueRgaCredit("authorized", "credit", false, true), true);
  assert.equal(canIssueRgaCredit("awaiting_credit_memo", "credit", false, true), true);
  assert.equal(canIssueRgaCredit("authorized", "credit", true, true), false);
  assert.equal(canIssueRgaCredit("authorized", "credit", false, false), false);
  assert.equal(canIssueRgaCredit("closed", "credit", false, true), false);
  assert.equal(canCreateRgaReplacement("authorized", "replacement", false, true), true);
  assert.equal(canCreateRgaReplacement("received", "replacement", false, true), true);
  assert.equal(canCreateRgaReplacement("authorized", "replacement", true, true), false);
  assert.equal(canCreateRgaReplacement("authorized", "replacement", false, false), false);
  assert.equal(canCreateRgaReplacement("closed", "replacement", false, true), false);
});
