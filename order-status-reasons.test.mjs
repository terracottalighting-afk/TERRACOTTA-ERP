import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("Pending and Hold orders require and display a dedicated reason", () => {
  const fields = read("src/components/orders/order-status-fields.tsx");
  const entry = read("src/components/orders/order-entry-form.tsx");
  const editor = read("src/components/orders/edit-order-page.tsx");
  const detail = read("src/components/orders/order-detail-page.tsx");
  const router = read("src/app/erp-router.tsx");
  const migration = read("supabase/migrations/202611150002_order_status_reasons.sql");

  assert.match(fields, /status === "pending" \|\| status === "hold"/);
  assert.match(fields, /status === "pending" \? "Pending Reason" : "Hold Reason"/);
  assert.match(fields, /name="status_reason"[\s\S]*?required/);
  assert.match(entry, /<OrderStatusFields \/>/);
  assert.match(editor, /<OrderStatusFields allowCancelled/);
  assert.match(detail, /order\.status_reason \? <Metric labelText=\{order\.status === "pending" \? "Pending Reason" : "Hold Reason"\}/);
  assert.match(router, /\["pending", "hold"\]\.includes\(orderStatus\) && !statusReason/);
  assert.match(router, /\["pending", "hold"\]\.includes\(requestedStatus\) && !statusReason/);
  assert.match(migration, /sales_order_status_reason_check/);
  assert.match(migration, /nullif\(btrim\(status_reason\), ''\) is not null/);
});
