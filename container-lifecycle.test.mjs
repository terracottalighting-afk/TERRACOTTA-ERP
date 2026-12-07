import assert from "node:assert/strict";
import test from "node:test";
import { availableContainerStatusOptions, configuredContainerStatusOptions, DEFAULT_CONTAINER_STATUSES } from "./src/lib/purchasing.ts";
import { containerScheduleSummary } from "./src/lib/container-schedule.ts";

const expected = ["draft", "booked", "loaded", "on_water", "customs_cleared", "arrived", "delivered", "delivered_with_exceptions", "cancelled"];

test("default container lifecycle has system-owned delivery outcomes", () => {
  assert.deepEqual(configuredContainerStatusOptions(DEFAULT_CONTAINER_STATUSES).map((status) => status.code), expected);
});

test("previously saved statuses gain the port-arrival stage without changing stored codes", () => {
  const previous = ["Draft", "Booked", "Loaded", "On Water", "Customs Cleared", "Delivered", "Cancelled"];
  assert.deepEqual(configuredContainerStatusOptions(previous), [
    { code: "draft", label: "Draft" },
    { code: "booked", label: "Booked" },
    { code: "loaded", label: "Loaded" },
    { code: "on_water", label: "On Water" },
    { code: "customs_cleared", label: "Customs Clear" },
    { code: "arrived", label: "Arrived at Port" },
    { code: "delivered", label: "Delivered" },
    { code: "delivered_with_exceptions", label: "Delivered with Exceptions" },
    { code: "cancelled", label: "Cancelled" },
  ]);
});

test("staff cannot manually select either terminal delivery outcome", () => {
  const options = configuredContainerStatusOptions(DEFAULT_CONTAINER_STATUSES);
  assert.deepEqual(availableContainerStatusOptions(options, "loaded").map((status) => status.code), ["on_water", "customs_cleared", "arrived", "cancelled"]);
  assert.deepEqual(availableContainerStatusOptions(options, "delivered"), []);
  assert.deepEqual(availableContainerStatusOptions(options, "delivered_with_exceptions"), []);
  assert.deepEqual(availableContainerStatusOptions(options, "partially_received"), []);
  assert.deepEqual(availableContainerStatusOptions(options, "cancelled"), []);
});

const schedule = {
  container_status: "on_water",
  loaded_date: "2026-10-03",
  actual_loading_date: "2026-10-03",
  actual_vessel_departure_date: "2026-10-05",
  eta: "2026-12-16",
  arrival_date: null,
  warehouse_delivery_date: null,
};
const today = "2026-11-29";

test("delivered container leads with the saved warehouse date and retains its ETA for review", () => {
  const container = { ...schedule, container_status: "delivered", actual_vessel_departure_date: "2026-10-17", warehouse_delivery_date: "2026-10-14" };
  const summary = containerScheduleSummary(container, today);
  assert.deepEqual(summary.primary, { label: "Warehouse Delivery Date", date: "2026-10-14" });
  assert.equal(summary.historicalEta, true);
  assert(summary.warnings.some((warning) => warning.includes("historical ETA")));
  assert(summary.warnings.some((warning) => warning.includes("before actual vessel departure")));
  assert.equal(container.eta, "2026-12-16");
  assert.equal(container.arrival_date, null);
});

test("in-transit container features its ETA and flags an overdue estimate", () => {
  const incoming = containerScheduleSummary(schedule, today);
  assert.deepEqual(incoming.primary, { label: "Expected Arrival", date: "2026-12-16" });
  assert.deepEqual(incoming.warnings, []);
  assert.match(containerScheduleSummary({ ...schedule, eta: "2026-11-25" }, today).warnings.join(" "), /Expected arrival has passed/);
});

test("port arrival is a labeled fallback and a missing warehouse date stays missing", () => {
  const container = { ...schedule, container_status: "delivered_with_exceptions", eta: "2026-10-17" };
  const arrived = containerScheduleSummary({ ...container, arrival_date: "2026-10-12" }, today);
  assert.deepEqual(arrived.primary, { label: "Actual Port Arrival", date: "2026-10-12" });
  assert.match(arrived.warnings.join(" "), /without a warehouse delivery date/);
  const missing = containerScheduleSummary(container, today);
  assert.deepEqual(missing.primary, { label: "Warehouse Delivery Date", date: null });
});
