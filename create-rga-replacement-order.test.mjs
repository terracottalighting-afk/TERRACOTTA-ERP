import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import { withOrderNavigation } from "./src/lib/order-navigation.ts";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("approved replacement RGAs expose one no-charge replacement-order action", () => {
  const router = read("src/app/erp-router.tsx");
  const queues = read("src/lib/rga-dashboard.ts");
  const solution = read("src/components/rga/rga-detail-page.tsx");
  const migration = read("supabase/migrations/202608240002_create_rga_replacement_order.sql");
  const ambiguityFix = read("supabase/migrations/202608240003_fix_rga_replacement_order_sales_order_number_ambiguity.sql");

  assert.match(router, /prepareReplacementAction=\{prepareRgaReplacementOrderAction\}/);
  assert.match(router, /createAction=\{createRgaReplacementOrderAction\}/);
  assert.match(solution, /action=\{prepareReplacementAction\}/);
  assert.match(solution, />\s*Create Replacement Order\s*</);
  assert.match(router, /module=orders&order=\$\{encodeURIComponent\(replacementOrder\.sales_order_id\)\}/);
  assert.match(queues, /label: "Credit Memo Pending"/);
  assert.match(queues, /label: "Replacement Pending"/);
  assert.match(queues, /approved_resolution_type === queue\.resolution/);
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

test("a stale replacement confirmation returns to RGA Details before creating or editing an order", async () => {
  const router = read("src/app/erp-router.tsx");
  const actionText = router.slice(router.indexOf("async function createRgaReplacementOrderAction("), router.indexOf("async function prepareRgaReplacementOrderAction("));
  const js = ts.transpileModule(actionText, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const database = () => {
    const builder = {
      select: () => builder,
      eq: () => builder,
      neq: () => builder,
      limit: () => builder,
      maybeSingle: async () => ({ data: { id: "existing" }, error: null }),
    };
    return {
      from(table) {
        assert.equal(table, "rga_replacement_order");
        return builder;
      },
      rpc() { assert.fail("A stale confirmation must not call the replacement RPC."); },
    };
  };
  const run = new Function("textValue", "rgaWorkflowFormContext", "rgaWorkflowHref", "createSupabaseAdminClient", "redirect", js + "\nreturn createRgaReplacementOrderAction;")(
    (form, key) => String(form.get(key) ?? ""),
    () => ({ rga_return: "module=rga&rga_tab=closed" }),
    (module, rga, context) => withOrderNavigation("/?", { module, rga, ...context }),
    database,
    (href) => { throw new Error(href); },
  );
  const form = new FormData();
  form.set("rga_id", "rga-id");
  await assert.rejects(run(form), (error) => {
    const params = new URL(error.message, "http://localhost").searchParams;
    assert.equal(params.get("module"), "rga-detail");
    assert.equal(params.get("rga"), "rga-id");
    assert.equal(params.get("rga_return"), "module=rga&rga_tab=closed");
    assert.match(params.get("notice"), /already has a replacement order/);
    return true;
  });
});
