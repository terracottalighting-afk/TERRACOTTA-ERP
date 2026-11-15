import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { configuredOrderStatusSettings } from "./src/lib/order-status-settings.ts";

test("order status settings include every supported filter status without obsolete Void", () => {
  const statuses = configuredOrderStatusSettings(null);
  assert.deepEqual(statuses.map((status) => status.code), [
    "draft",
    "open",
    "pending",
    "hold",
    "partially_shipped",
    "shipped",
    "pending_invoicing",
    "partial_closed",
    "closed",
    "cancelled",
    "deleted",
    "converted",
  ]);
  assert.equal(statuses.some((status) => status.code === "void"), false);
});

test("Advanced Search receives its status options from Admin Order Settings", async () => {
  const [overview, controls, admin] = await Promise.all([
    readFile(new URL("./src/components/orders/orders-overview.tsx", import.meta.url), "utf8"),
    readFile(new URL("./src/components/orders/orders-overview-controls.tsx", import.meta.url), "utf8"),
    readFile(new URL("./src/components/admin/order-settings-manager.tsx", import.meta.url), "utf8"),
  ]);
  assert.match(overview, /configuredOrderStatusSettings/);
  assert.match(overview, /statusOptions=\{orderStatusOptions/);
  assert.match(controls, /statusOptions\.map/);
  assert.doesNotMatch(controls, /<option value="open">Open<\/option>/);
  assert.match(admin, />Order Statuses</);
  assert.match(admin, /saveStatusesAction/);
});
