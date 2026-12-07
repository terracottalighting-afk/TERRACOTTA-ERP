import assert from "node:assert/strict";
import test from "node:test";
import { possibleOtherDocumentSkus } from "./src/lib/product-document-filename.ts";

test("flags a different SKU-like filename without treating case or dash style as a mismatch", () => {
  assert.deepEqual(possibleOtherDocumentSkus("CHAN8067-6D.doc", "H23101L-10"), ["CHAN8067-6D"]);
  assert.deepEqual(possibleOtherDocumentSkus("h23101l–10 spec sheet.PDF", "H23101L-10"), []);
});

test("surfaces other SKUs in a shared filename and avoids warnings on generic filenames", () => {
  assert.deepEqual(possibleOtherDocumentSkus("H23101L-10_CHAN8067-6D_CHAN8067-6D.doc", "H23101L-10"), ["CHAN8067-6D"]);
  assert.deepEqual(possibleOtherDocumentSkus("Installation instructions REV20261204-2.pdf", "H23101L-10"), []);
  assert.deepEqual(possibleOtherDocumentSkus("2026-12-04 Installation instructions.pdf", "H23101L-10"), []);
});
