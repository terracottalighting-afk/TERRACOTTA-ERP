import assert from "node:assert/strict";
import test from "node:test";
import { isActivePurchaseOrder, isIncomingContainer } from "./src/lib/purchasing-dashboard-filters.ts";

test("incoming containers require factory loading and exclude final statuses", () => {
  for (const status of ["loaded", "on_water", "customs_cleared", "arrived", "partially_received"]) {
    assert.equal(isIncomingContainer({ loaded_date: "2026-10-16", container_status: status }), true);
  }
  for (const status of ["draft", "booked", "delivered", "delivered_with_exceptions", "cancelled", "closed"]) {
    assert.equal(isIncomingContainer({ loaded_date: "2026-10-16", container_status: status }), false);
  }
  assert.equal(isIncomingContainer({ loaded_date: null, container_status: "on_water" }), false);
});

test("active POs are confirmed production orders with outstanding factory exits", () => {
  const incomplete = { ordered: 12, exited: 5 };
  assert.equal(isActivePurchaseOrder({ status: "in_production", vendor_confirmed_at: "2026-10-01", loading: incomplete }), true);
  assert.equal(isActivePurchaseOrder({ status: "open", vendor_confirmed_at: "2026-10-01", loading: incomplete }), true);
  assert.equal(isActivePurchaseOrder({ status: "open", vendor_confirmed_at: null, loading: incomplete }), false);
  assert.equal(isActivePurchaseOrder({ status: "draft", vendor_confirmed_at: null, loading: incomplete }), false);
  assert.equal(isActivePurchaseOrder({ status: "in_production", vendor_confirmed_at: "2026-10-01", loading: { ordered: 12, exited: 12 } }), false);
});
