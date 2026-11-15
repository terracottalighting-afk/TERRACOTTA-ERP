import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("sales orders expose one Cancelled status instead of Void", () => {
  const editor = read("src/components/orders/edit-order-page.tsx");
  const controls = read("src/components/orders/orders-overview-controls.tsx");
  const overview = read("src/components/orders/orders-overview.tsx");
  const router = read("src/app/erp-router.tsx");
  const migration = read("supabase/migrations/202611150001_consolidate_void_orders_as_cancelled.sql");

  assert.match(editor, /<option value="cancelled">Cancelled<\/option>/);
  assert.doesNotMatch(editor, /<option value="void">Void<\/option>/);
  assert.match(controls, /<option value="cancelled">Cancelled<\/option>/);
  assert.match(router, /\["open", "pending", "hold", "cancelled"\]\.includes\(requestedStatus\)/);
  assert.match(router, /A partially shipped order cannot be cancelled\./);
  assert.match(router, /\["closed", "cancelled", "void", "deleted"\]\.includes\(order\.status\)/);
  assert.match(overview, /status === "cancelled" \|\| status === "void"\) return \{ tone: "danger" as const, value: "cancelled" \}/);
  assert.match(migration, /set status = 'cancelled'::public\.sales_order_status[\s\S]*where status = 'void'::public\.sales_order_status/);
});
