import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { deriveOrderLifecycleStatus } from "./src/lib/order-lifecycle.ts";

test("order lifecycle separates shipping completion from invoicing completion", () => {
  assert.equal(deriveOrderLifecycleStatus({ invoiced: 0, invoiceRequired: true, required: 10, shipped: 4 }), "pending_invoicing");
  assert.equal(deriveOrderLifecycleStatus({ invoiced: 4, invoiceRequired: true, required: 10, shipped: 4 }), "partial_closed");
  assert.equal(deriveOrderLifecycleStatus({ invoiced: 8, invoiceRequired: true, required: 10, shipped: 10 }), "pending_invoicing");
  assert.equal(deriveOrderLifecycleStatus({ invoiced: 10, invoiceRequired: true, required: 10, shipped: 10 }), "closed");
  assert.equal(deriveOrderLifecycleStatus({ invoiced: 0, invoiceRequired: false, required: 10, shipped: 10 }), "closed");
});

test("Supabase lifecycle migration recalculates orders after shipment and invoice changes", async () => {
  const [enumMigration, lifecycleMigration] = await Promise.all([
    readFile(new URL("./supabase/migrations/202611150004_add_order_invoice_lifecycle_statuses.sql", import.meta.url), "utf8"),
    readFile(new URL("./supabase/migrations/202611150005_sync_order_shipping_and_invoicing_status.sql", import.meta.url), "utf8"),
  ]);
  assert.match(enumMigration, /add value if not exists 'pending_invoicing'/);
  assert.match(enumMigration, /add value if not exists 'partial_closed'/);
  assert.match(lifecycleMigration, /invoiced_quantity >= shipped_quantity[\s\S]*'partial_closed'/);
  assert.match(lifecycleMigration, /refresh_sales_order_after_invoice_line_change/);
  assert.match(lifecycleMigration, /refresh_sales_order_after_invoice_status_change/);
});
