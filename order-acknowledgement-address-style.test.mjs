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

test("order acknowledgement metadata labels stay bold while values use regular weight", () => {
  const acknowledgement = read("src/components/orders/order-acknowledgement-page.tsx");
  const styles = read("src/app/globals.css");

  assert.equal(
    acknowledgement.match(/className="order-acknowledgement-header-value"/g)?.length,
    3,
  );
  assert.match(styles, /\.quote-document-header dt,[^\n]*font-weight: 800;/);
  assert.match(
    styles,
    /\.order-acknowledgement-document \.quote-document-header \.order-acknowledgement-header-value \{ font-weight: 400; \}/,
  );
});

test("order acknowledgement workspace header links to the customer dashboard", () => {
  const router = read("src/app/erp-router.tsx");

  assert.match(router, /"order-acknowledgement": "Order Acknowledgement"/);
  assert.match(router, /activeModule === "order-acknowledgement"[\s\S]*?await getSalesOrderDetail\(params\.order\)/);
  assert.match(router, /eyebrow: orderAcknowledgement\?\.customer_name_snapshot \?\? "Customer"/);
  assert.match(router, /eyebrowHref: orderAcknowledgement[\s\S]*?`\/\?customer=\$\{orderAcknowledgement\.customer_account_id\}`/);
  assert.match(router, /title: "Order Acknowledgement"/);
  assert.match(router, /context: orderAcknowledgement\?\.sales_order_number/);
  assert.match(router, /workspaceHeader\.context \? <p className="workspace-header-context">\{workspaceHeader\.context\}<\/p> : null/);
  assert.match(router, /<OrderAcknowledgementPage\s+order=\{orderAcknowledgement\}/);
});
