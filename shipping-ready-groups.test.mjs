import assert from "node:assert/strict";
import test from "node:test";
import { groupReadyShippingOrders } from "./src/lib/shipping-ready-groups.ts";

const order = (customer, name, priority, createdAt, id) => ({
  created_at: createdAt,
  customer_account_id: customer,
  customer_name_snapshot: name,
  id,
  shipping_priority: priority,
});

test("ready-to-ship groups rank by highest-priority count then oldest order", () => {
  const groups = groupReadyShippingOrders([
    order("customer-b", "Beta", "highest", "2026-09-05T12:00:00Z", "b-new"),
    order("customer-a", "Alpha", "normal", "2026-09-01T12:00:00Z", "a-normal"),
    order("customer-c", "Gamma", "highest", "2026-09-03T12:00:00Z", "c-high-1"),
    order("customer-c", "Gamma", "highest", "2026-09-04T12:00:00Z", "c-high-2"),
    order("customer-a", "Alpha", "highest", "2026-09-02T12:00:00Z", "a-high"),
  ]);

  assert.deepEqual(groups.map((group) => group.customerAccountId), ["customer-c", "customer-a", "customer-b"]);
  assert.deepEqual(groups[1].orders.map((item) => item.id), ["a-high", "a-normal"]);
  assert.equal(groups[0].highestPriorityCount, 2);
  assert.equal(groups[1].oldestOrderDate, "2026-09-01T12:00:00Z");
});
