import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("approved replacement RGAs expose one no-charge replacement-order action", () => {
  const router = read("src/app/erp-router.tsx");
  const dashboard = read("src/components/rga/rga-dashboard-page.tsx");
  const solution = read("src/components/rga/rga-solution-page.tsx");
  const migration = read("supabase/migrations/202608240002_create_rga_replacement_order.sql");
  const ambiguityFix = read("supabase/migrations/202608240003_fix_rga_replacement_order_sales_order_number_ambiguity.sql");

  assert.match(router, /createReplacementOrderAction=\{prepareRgaReplacementOrderAction\}/);
  assert.match(router, /createAction=\{createRgaReplacementOrderAction\}/);
  assert.match(solution, /action=\{createReplacementOrderAction\}/);
  assert.match(solution, />\s*Create Replacement Order\s*</);
  assert.match(router, /module=orders&order=\$\{encodeURIComponent\(replacementOrder\.sales_order_id\)\}/);
  assert.match(dashboard, /label: "Credit Memo"/);
  assert.match(dashboard, /label: "Replacement Orders"/);
  assert.match(dashboard, /approved_resolution_type === tab\.solution/);
  assert.match(migration, /create or replace function public\.create_rga_replacement_order\(p_rga_id uuid\)/i);
  assert.match(migration, /public\.generate_sales_order_number\(\)/);
  assert.match(migration, /'rga_replacement'/);
  assert.match(migration, /invoice_required,[\s\S]*?false,/);
  assert.match(migration, /'-R' \|\| lpad\(floor\(random\(\) \* 100\)::int::text, 2, '0'\)/);
  assert.match(migration, /quantity_authorized > rga_line\.quantity_replaced/);
  assert.match(migration, /insert into public\.rga_replacement_order/i);
  assert.match(migration, /grant execute on function public\.create_rga_replacement_order\(uuid\) to service_role/i);
  assert.match(ambiguityFix, /insert into public\.sales_order as created_order/i);
  assert.match(ambiguityFix, /returning created_order\.id, created_order\.sales_order_number into v_new_order_id, v_new_order_number/i);
});

test("RGA replacement order details link back to the originating RGA and order", () => {
  const orderDetail = read("src/components/orders/order-detail-page.tsx");

  assert.match(orderDetail, /const replacementRgaNumber =\s*order\.order_type === "rga_replacement"/);
  assert.match(orderDetail, /\.from\("rga"\)\s*\.select\("id, rga_number, sales_order_id, original_customer_po_number_snapshot"\)/s);
  assert.match(orderDetail, /<h3>Replacement Reference<\/h3>/);
  assert.match(orderDetail, /Original RGA:/);
  assert.match(orderDetail, /Original PO:/);
  assert.match(orderDetail, /module=rga-detail&rga=\$\{replacementReferenceRga\.data\.id\}/);
  assert.match(orderDetail, /module=orders&order=\$\{replacementReferenceRga\.data\.sales_order_id\}/);
});
