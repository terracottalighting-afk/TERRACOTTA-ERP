import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = readFileSync(new URL("src/components/orders/edit-order-page.tsx", import.meta.url), "utf8");

test("the server-rendered order editor does not pass browser event handlers", () => {
  assert.doesNotMatch(source, /\bon(?:Focus|Blur|Change|Click|Input|KeyDown|KeyUp)=/);
  assert.match(source, /name=\{`discount_percent_\$\{line\.id\}`\}/);
});
