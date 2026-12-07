import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const page = readFileSync(
  new URL("src/components/shipping/shipment-result-page.tsx", import.meta.url),
  "utf8",
);
const styles = readFileSync(new URL("src/app/globals.css", import.meta.url), "utf8");
const router = readFileSync(new URL("src/app/erp-router.tsx", import.meta.url), "utf8");
const shippingPolicy = readFileSync(new URL("src/lib/order-shipping-policy.ts", import.meta.url), "utf8");

test("shipment result header links the customer and contains packing-list download", () => {
  assert.match(page, /href=\{`\/\?customer=\$\{order\.customer_account_id\}`\}/);
  assert.match(
    page,
    /className="shipment-result-context-row"[\s\S]*?\| Customer PO \{packingList\.customer_po_number_snapshot\}[\s\S]*?Download Packing List/,
  );
  assert.match(page, /className="shipment-result-context-actions"/);
  assert.match(page, /className="shipment-result-hero-content"/);
  assert.doesNotMatch(page, /shipment-result-header-actions/);
  assert.match(page, /<ErpBreadcrumb className="shipment-result-breadcrumb">[\s\S]*?<Link href=\{shippingQueueHref\}>Shipping Queue<\/Link>[\s\S]*?<\/ErpBreadcrumb>/);
  assert.match(page, /<span aria-current="page">\{shipmentTitle\}<\/span>[\s\S]*?<\/ErpBreadcrumb>\s*<section className="dashboard-panel shipment-result-panel">/);
  assert.equal(page.match(/>Shipping Queue</g)?.length, 1);
  assert.doesNotMatch(page, /Back to Order/);
  assert.match(page, /const salesOrderHref = `\/\?module=orders&order=\$\{packingList\.sales_order_id\}`/);
  assert.match(page, /href=\{salesOrderHref\}>\s*Sales Order \{packingList\.sales_order_number_snapshot\}/);
  assert.equal(page.match(/Download Packing List/g)?.length, 1);
  assert.match(page, /href=\{`\/\?module=packing-list-document&packing_list=\$\{packingList\.id\}`\}\s*>\s*View Packing List/);
  assert.match(page, /<PackingListDocumentControls[\s\S]*?label="Download Packing List"[\s\S]*?packingListNumber=\{packingList\.packing_list_number\}/);
});

test("shipment result links to invoicing or the existing invoice", () => {
  assert.match(page, /\.from\("customer_invoice"\)[\s\S]*?\.eq\("packing_list_id", packingList\.id\)[\s\S]*?\.neq\("invoice_status", "void"\)/);
  assert.match(page, /invoice[\s\S]*?`\/\?module=invoice-document&invoice=\$\{invoice\.id\}`[\s\S]*?`\/\?module=invoice-create&packing_list=\$\{packingList\.id\}`/);
  assert.match(page, /\{invoice \? "View Invoice" : "Start Invoice"\}/);
  assert.match(page, /className=\{invoice \? "text-action shipment-invoice-action" : "primary-action shipment-invoice-action"\}/);
});

test("shipment summary uses content-height cards and labeled freight details", () => {
  assert.equal(page.match(/info-panel shipment-result-summary-panel/g)?.length, 2);
  assert.match(page, /<dl className="shipment-result-details">[\s\S]*?<dt>Freight Type<\/dt><dd>\{freightType\}<\/dd>/);
  assert.match(page, /shipmentFreightTypeLabels\[shipment\.shipping_type\]/);
  assert.match(shippingPolicy, /ltl: "LTL"/);
  assert.match(styles, /\.shipment-result-summary \{[^}]*align-items: start;/);
  assert.match(styles, /\.shipment-result-details dd \{ font-weight: 400; \}/);
});

test("successful shipment confirmation opens the same detail route as a direct visit", () => {
  assert.match(router, /async function confirmPendingShipmentAction[\s\S]*?redirect\(`\/\?module=shipment-detail&shipment=\$\{shipmentId\}`\)/);
  assert.match(router, /activeModule === "shipment-detail" \? \(\s*<ShipmentResultPage[\s\S]*?shipmentId=\{params\.shipment\}/);
});

test("shipment result does not reserve space for a posted notice", () => {
  assert.doesNotMatch(page, /form-notice/);
  assert.doesNotMatch(page, /notice\?: string/);
});
