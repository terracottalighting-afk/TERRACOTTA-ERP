import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

import { orderDetailHref, orderListHref, orderListState, withOrderNavigation } from "./src/lib/order-navigation.ts";
import { rgaDashboardState } from "./src/lib/rga-navigation.ts";

const origin = new URLSearchParams({
  module: "quotes", order_q: "ACME & Co.", order_page: "2", order_page_size: "25", order_sort: "order_date",
  order_dir: "asc", order_customer: "customer-id", order_advanced: "true", order_date_from: "2026-01-01",
});

test("return destinations preserve order list state and ignore unrelated routes and parameters", () => {
  const restored = new URL(orderListHref(origin.toString() + "&order=unrelated&order_action=edit"), "http://localhost");
  assert.deepEqual(Object.fromEntries(restored.searchParams), Object.fromEntries(origin));
  assert.equal(orderListHref("module=invoices&invoice=123", true), "/?module=quotes");
  assert.equal(orderListHref("https://example.com/?module=orders"), "/?module=orders");
});

test("creating an RGA returns to its originating order or dashboard and preserves context on validation failure", async () => {
  const router = readFileSync(new URL("./src/app/erp-router.tsx", import.meta.url), "utf8");
  const action = router.slice(router.indexOf("async function createRgaFromOrderAction("), router.indexOf("async function reviewRgaAction("));
  const js = ts.transpileModule(action, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const redirect = (href) => { throw new Error(href); };
  const database = () => ({
    from(table) {
      assert.equal(table, "rga_available_sales_order_lines");
      return { select: () => ({ eq: () => ({ data: [{ sales_order_line_id: "line", available_rga_quantity: 1 }], error: null }) }) };
    },
    rpc(name, payload) {
      assert.equal(name, "create_order_rga_request");
      assert.equal(payload.p_sales_order_id, "order-id");
      assert.deepEqual(payload.p_lines, [{ sales_order_line_id: "line", quantity_requested: 1 }]);
      return { data: [{ rga_id: "new-rga-id", rga_number: "RGA-NEW" }], error: null };
    },
  });
  let refreshes = 0;
  const run = new Function("textValue", "orderListState", "orderDetailHref", "withOrderNavigation", "rgaDashboardState", "redirect", "createSupabaseAdminClient", "revalidatePath", js + "\nreturn createRgaFromOrderAction;")(
    (form, key) => String(form.get(key) ?? "").trim(), orderListState, orderDetailHref, withOrderNavigation, rgaDashboardState, redirect, database,
    (path) => { assert.equal(path, "/"); refreshes++; },
  );

  const form = new FormData();
  for (const [key, value] of Object.entries({
    order_id: "order-id", order_list: origin.toString(), requested_resolution_type: "credit",
    rga_reason_category: "product_defect", rga_line_id: "line", quantity_requested_line: "1",
  })) form.set(key, value);

  await assert.rejects(run(form), (error) => {
    const params = new URL(error.message, "http://localhost").searchParams;
    assert.equal(params.get("module"), "orders");
    assert.equal(params.get("order"), "order-id");
    assert.equal(params.get("order_tab"), "rga");
    assert.equal(params.get("created_rga"), "new-rga-id");
    assert.match(params.get("notice"), /RGA RGA-NEW was created/);
    assert.equal(params.get("order_list"), orderListState(origin.toString()));
    return true;
  });

  form.set("rga_return", "module=rga&rga_tab=pending&rga_q=ACME&notice=discard");
  form.set("rga_order_q", "PO-123");
  form.set("rga_order_page", "2");

  await assert.rejects(run(form), (error) => {
    const params = new URL(error.message, "http://localhost").searchParams;
    assert.equal(params.get("module"), "rga");
    assert.equal(params.get("rga_tab"), "pending");
    assert.equal(params.get("rga_q"), "ACME");
    assert.equal(params.get("created_rga"), "new-rga-id");
    assert.match(params.get("notice"), /RGA RGA-NEW was created/);
    return true;
  });

  form.delete("rga_line_id");
  await assert.rejects(run(form), (error) => {
    const params = new URL(error.message, "http://localhost").searchParams;
    assert.equal(params.get("module"), "create-rga");
    assert.equal(params.get("order"), "order-id");
    assert.equal(params.get("rga_return"), "module=rga&rga_tab=pending&rga_q=ACME");
    assert.equal(params.get("rga_order_q"), "PO-123");
    assert.equal(params.get("rga_order_page"), "2");
    assert.match(params.get("error"), /Select at least one affected shipped item/);
    return true;
  });
  assert.equal(refreshes, 2);
  assert.equal(rgaDashboardState("module=orders&order=order-id"), undefined);
});
