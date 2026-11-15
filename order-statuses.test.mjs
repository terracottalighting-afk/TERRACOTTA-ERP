import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("sales orders expose one Cancelled status instead of Void", () => {
  const editor = read("src/components/orders/edit-order-page.tsx");
  const fields = read("src/components/orders/order-status-fields.tsx");
  const controls = read("src/components/orders/orders-overview-controls.tsx");
  const filterSettings = read("src/lib/order-status-settings.ts");
  const overview = read("src/components/orders/orders-overview.tsx");
  const router = read("src/app/erp-router.tsx");
  const migration = read("supabase/migrations/202611150001_consolidate_void_orders_as_cancelled.sql");

  assert.match(editor, /<OrderStatusFields allowCancelled/);
  assert.match(fields, /<option value="cancelled">Cancelled<\/option>/);
  assert.doesNotMatch(fields, /<option value="void">Void<\/option>/);
  assert.match(controls, /statusOptions\.map/);
  assert.match(filterSettings, /code: "cancelled"[\s\S]*label: "Cancelled"/);
  assert.doesNotMatch(filterSettings, /code: "void"/);
  assert.match(router, /validRequestedStatuses = \["open", "pending", "hold", "cancelled"\]/);
  assert.match(router, /A partially shipped order cannot be cancelled\./);
  assert.match(router, /\["closed", "cancelled", "void", "deleted"\]\.includes\(order\.status\)/);
  assert.match(overview, /status === "cancelled" \|\| status === "void"\) return \{ tone: "danger" as const, value: "cancelled" \}/);
  assert.match(migration, /set status = 'cancelled'::public\.sales_order_status[\s\S]*where status = 'void'::public\.sales_order_status/);
});
