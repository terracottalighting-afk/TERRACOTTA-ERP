import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const detailSource = readFileSync(
  new URL("./src/components/rga/rga-detail-page.tsx", import.meta.url),
  "utf8",
);

test("RGA detail shows linked solution references", () => {
  assert.match(detailSource, /export async function RgaDetailPage/);
  assert.match(detailSource, /Solution Record/);
  assert.match(detailSource, /\.from\("rga_replacement_order"\)/);
  assert.match(detailSource, /\.from\("sales_order"\)/);
  assert.match(detailSource, /\.from\("credit_memo"\)/);
  assert.match(detailSource, /Replacement Order/);
  assert.match(detailSource, /Credit Memo/);
  assert.match(
    detailSource,
    /href=\{`\/\?customer=\$\{rga\.customer_account_id\}&tab=credit-memo`\}/,
  );
  assert.match(detailSource, /\{creditMemo\.credit_memo_number\}/);
  assert.match(detailSource, /Not created yet/);
});
