import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("order acknowledgement address contents use regular font weight", () => {
  const acknowledgement = read("src/components/orders/order-acknowledgement-page.tsx");
  const styles = read("src/app/globals.css");

  assert.match(acknowledgement, /className="quote-document order-acknowledgement-document"/);
  assert.match(
    styles,
    /\.order-acknowledgement-document \.quote-document-addresses span:not\(:first-child\) \{ font-weight: 400; \}/,
  );
});
