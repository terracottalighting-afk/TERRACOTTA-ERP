import assert from "node:assert/strict";
import test from "node:test";
import { completedWarehouseReceivingLabel, containerScheduleSummary, warehouseReceiptDateLabel } from "./src/lib/container-schedule.ts";

test("keeps a finalized receiving date distinct from vessel dates when the chronology conflicts", () => {
  const schedule = containerScheduleSummary({
    container_status: "delivered",
    loaded_date: "2026-10-03",
    actual_loading_date: "2026-10-13",
    actual_vessel_departure_date: "2026-10-17",
    arrival_date: null,
    warehouse_delivery_date: "2026-10-14",
    eta: "2026-12-16",
  }, "2026-11-29");
  assert.deepEqual(schedule.primary, { label: warehouseReceiptDateLabel, date: "2026-10-14" });
  assert.equal(schedule.historicalEta, true);
  assert.equal(schedule.receiptBeforeDeparture, true);
  assert.deepEqual(schedule.warnings.map(({ targets }) => targets), [
    ["actual_vessel_departure_date", "receipt"],
    ["expected_arrival_date"],
    ["actual_loading_date", "loaded_milestone"],
  ]);
  assert.match(schedule.warnings[0].message, /2026-10-14.*2026-10-17/);
  assert.match(schedule.warnings[1].message, /2026-12-16.*2026-10-14/);
  assert.match(schedule.warnings[2].message, /2026-10-13.*2026-10-03/);
});

test("describes receiving as complete only with a completion record and a delivered status", () => {
  const completedAt = "2026-10-16T16:51:48Z";
  assert.equal(completedWarehouseReceivingLabel("delivered", completedAt), "Warehouse Receiving Complete");
  assert.equal(completedWarehouseReceivingLabel("delivered_with_exceptions", completedAt), "Warehouse Receiving Complete with Exceptions");
  assert.equal(completedWarehouseReceivingLabel("delivered", null), undefined);
  assert.equal(completedWarehouseReceivingLabel("in_transit", completedAt), undefined);
});
