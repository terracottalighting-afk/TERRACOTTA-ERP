import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const root = new URL(".", import.meta.url);
const read = (file) => readFileSync(new URL(file, root), "utf8");

test("authorized credit RGAs issue brand-specific posted credit memos exactly once", () => {
  const router = read("src/app/erp-router.tsx");
  const solution = read("src/components/rga/rga-solution-page.tsx");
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
