import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import { creditMemoApplicationState, searchCreditMemos } from "./src/lib/credit-memo-list.ts";
import { rgaDashboardState } from "./src/lib/rga-navigation.ts";
import * as orderNavigation from "./src/lib/order-navigation.ts";

const root = new URL(".", import.meta.url);
const read = (file) => readFileSync(new URL(file, root), "utf8");

test("RGA review and memo actions preserve queue context through posting and refresh the lists", async () => {
  const router = read("src/app/erp-router.tsx");
  const actions = router.slice(router.indexOf("async function reviewRgaAction("), router.indexOf("async function createRgaReplacementOrderAction("));
  const transpile = (source) => ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
  const navigation = new Function("require", "exports", transpile(read("src/lib/rga-workflow-navigation.ts")) + "\nreturn exports;")(
    (path) => path === "./rga-navigation" ? { rgaDashboardState } : orderNavigation,
    {},
  );
  const calls = [];
  const action = new Function("textValue", "rgaWorkflowHref", "rgaWorkflowFormContext", "withOrderNavigation", "redirect", "revalidatePath", "createSupabaseAdminClient", "label", transpile(actions) + "\nreturn { reviewRgaAction, issueRgaCreditMemoAction, createRgaCreditMemoAction };")(
    (data, name) => String(data.get(name) ?? "").trim(),
    navigation.rgaWorkflowHref, navigation.rgaWorkflowFormContext, orderNavigation.withOrderNavigation,
    (href) => { throw new Error(href); },
    (path) => calls.push(["refresh", path]),
    () => ({
      rpc(name, args) {
        calls.push([name, args]);
        return { data: name === "review_rga_request" ? [{ rga_number: "RGA-1" }] : [{ credit_memo_id: "memo-1" }], error: null };
      },
    }),
    (value) => value,
  );
  const queue = "module=rga&rga_tab=credit-memo&rga_q=Aggieland&rga_resolution=credit";
  const order = "bf31bc45-36f0-4c3c-8f2d-e18641404f7f";
  const form = new FormData();
  for (const [key, value] of Object.entries({ rga_id: "rga-1", rga_return: queue, from_order: order, from_order_tab: "rga", order_list: "module=orders&order_q=original", review_decision: "approve", approved_resolution_type: "credit" })) form.set(key, value);
  function redirectedTo(module, extra = {}) {
    return (error) => {
      const params = new URL(error.message, "http://localhost").searchParams;
      for (const [key, value] of Object.entries({ module, rga_return: queue, from_order: order, from_order_tab: "rga", order_list: "module=orders&order_q=original", ...extra })) assert.equal(params.get(key), value);
      return true;
    };
  }
  await assert.rejects(action.reviewRgaAction(form), redirectedTo("rga-detail", { rga: "rga-1" }));
  await assert.rejects(action.issueRgaCreditMemoAction(form), redirectedTo("credit-memo-create", { rga: "rga-1" }));
  await assert.rejects(action.createRgaCreditMemoAction(form), redirectedTo("credit-memo-create", { rga: "rga-1", error: "Select at least one authorized credit line." }));
  form.set("credit_amount_line", "1149.00");
  await assert.rejects(action.createRgaCreditMemoAction(form), redirectedTo("credit-memo-document", { credit_memo: "memo-1" }));
  assert.deepEqual(calls.map(([name]) => name), ["review_rga_request", "refresh", "issue_rga_credit_memos_with_overrides", "refresh"]);
  assert.deepEqual(calls[2][1], { p_rga_id: "rga-1", p_line_credit_amount_overrides: { line: 1149 } });
});

test("memo number search finds posted and historical memos across application states", () => {
  const posted = { credit_memo_number: "TD-CM20261128-3035", amount_applied: 0, amount_remaining: 1149 };
  const applied = { credit_memo_number: "TD-CM20260916-4745", amount_applied: 150, amount_remaining: 0 };
  const olderMemos = Array.from({ length: 9 }, (_, index) => ({
    credit_memo_number: "KC-CM20260920-000" + index,
    amount_applied: 20,
    amount_remaining: 80,
  }));
  const rows = [posted, ...olderMemos, applied];
  assert.deepEqual(searchCreditMemos(rows, " td-cm20261128-3035 "), [posted]);
  assert.deepEqual(searchCreditMemos(rows, "0916-4745"), [applied]);
  assert.deepEqual(searchCreditMemos(rows, "does-not-exist"), []);
  assert.equal(creditMemoApplicationState(posted), "outstanding");
  assert.equal(creditMemoApplicationState(applied), "applied");
  assert.equal(creditMemoApplicationState(olderMemos[0]), "partially-applied");
});

test("authorized credit RGAs issue brand-specific posted credit memos exactly once", () => {
  const router = read("src/app/erp-router.tsx");
  const solution = read("src/components/rga/rga-detail-page.tsx");
  const migration = read("supabase/migrations/202608240001_issue_rga_credit_memos.sql");

  assert.match(router, /issueCreditMemoAction=\{issueRgaCreditMemoAction\}/);
  assert.match(solution, /<form action=\{issueCreditMemoAction\} className="form-actions">/);
  assert.match(solution, />\s*Issue Credit Memo\s*</);
  assert.match(migration, /create or replace function public\.issue_rga_credit_memos\(p_rga_id uuid\)/i);
  assert.match(migration, /for update;/i);
  assert.match(migration, /group by rl\.brand_id_snapshot/i);
  assert.match(migration, /status,\s*reason_code,\s*product_credit_amount/i);
  assert.match(migration, /'posted'/);
  assert.match(migration, /quantity_credited = quantity_authorized/i);
  assert.match(migration, /status = 'closed'/i);
  assert.match(migration, /grant execute on function public\.issue_rga_credit_memos\(uuid\) to service_role/i);
});
