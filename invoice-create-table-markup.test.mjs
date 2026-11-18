import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const page = readFileSync(
  new URL("src/components/financial/invoice-create-page.tsx", import.meta.url),
  "utf8",
);

test("invoice allocation rows keep hidden inputs inside table cells", () => {
  assert.doesNotMatch(page, /<\/td>\s*:\s*<input/);
  assert.match(
    page,
    /<td>[\s\S]*?name="brand_id"[\s\S]*?!hasDropshipFee[\s\S]*?name=\{`dropship_\$\{brand\.brand_id\}`\}[\s\S]*?<\/td>/,
  );
});

test("drop-ship fee cells are rendered only when their header is present", () => {
  assert.match(page, /hasDropshipFee \? <th>Drop-ship Fee<\/th> : null/);
  assert.match(
    page,
    /\{hasDropshipFee \? \([\s\S]*?<td>[\s\S]*?name=\{`dropship_\$\{brand\.brand_id\}`\}[\s\S]*?<\/td>[\s\S]*?\) : null\}/,
  );
});
