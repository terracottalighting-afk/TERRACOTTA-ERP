import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const detailSource = readFileSync(
  new URL("./src/components/rga/rga-detail-page.tsx", import.meta.url),
  "utf8",
);

test("RGA Details shows linked resolution records and the stored item status", () => {
  const resolution = readFileSync(new URL("./src/components/rga/rga-resolution-details.tsx", import.meta.url), "utf8");
  assert.match(detailSource, /export async function RgaDetailPage/);
  assert.match(detailSource, /title="RGA Details"/);
  assert.match(detailSource, /<h3>Resolution<\/h3>/);
  assert.match(detailSource, /value=\{line\.status\}/);
  assert.match(resolution, /\.from\("rga_replacement_order"\)/);
  assert.match(resolution, /\.from\("credit_memo"\)/);
  assert.match(resolution, /Replacement Order/);
  assert.match(
    resolution,
    /withOrderNavigation\("\/\?module=credit-memo-document", \{ credit_memo: memo\.id, \.\.\.context \}\)/,
  );
  assert.match(resolution, /\{memo\.credit_memo_number\}/);
});
