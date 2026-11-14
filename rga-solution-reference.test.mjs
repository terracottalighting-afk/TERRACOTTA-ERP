import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("./src/app/page.tsx", import.meta.url), "utf8");
const detailStart = source.indexOf("async function RgaDetailPage");
const detailEnd = source.indexOf("async function RgaSolutionPage");
const detailSource = source.slice(detailStart, detailEnd);

test("RGA detail shows linked solution references", () => {
  assert.ok(detailStart >= 0);
  assert.ok(detailEnd > detailStart);
  assert.match(detailSource, /Solution Record/);
  assert.match(detailSource, /\.from\("sales_order"\)/);
  assert.match(detailSource, /\.eq\("order_type", "rga_replacement"\)/);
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
