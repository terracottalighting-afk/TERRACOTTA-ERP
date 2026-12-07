import assert from "node:assert/strict";
import test from "node:test";
import { purchasingBackHref, purchasingReturnState, vendorPurchasingHref, withPurchasingReturn } from "./src/lib/purchasing-navigation.ts";

const vendorId = "a5972327-5b37-44d7-ba89-b28ffdcf698a";
const list = "/?module=purchasing&purchasing_tab=vendors&purchasing_vendor_status=active&purchasing_vendor_q=fixture";
const query = (href) => new URL(href, "http://erp.local").searchParams;

test("returns to the originating vendor tab and retains its Purchasing filters", () => {
  const vendor = vendorPurchasingHref(vendorId, "containers", list);
  const detail = withPurchasingReturn("/?module=container-detail&container=example", vendor);
  const back = purchasingBackHref(query(detail).get("purchasing_return"), "containers");
  assert.equal(back, vendor);
  assert.equal(query(back).get("vendor_tab"), "containers");
  assert.equal(purchasingBackHref(query(back).get("purchasing_return"), "vendors"), list);
});

test("limits return destinations to Purchasing lists and vendor tabs", () => {
  assert.equal(purchasingReturnState("https://elsewhere.test/?module=purchasing"), undefined);
  assert.equal(purchasingReturnState("module=vendor&vendor=bad&vendor_tab=profile"), undefined);
  assert.equal(purchasingReturnState(`module=vendor&vendor=${vendorId}&vendor_tab=terms&vendor_edit=terms`),
    `module=vendor&vendor=${vendorId}&vendor_tab=terms`);
  assert.equal(purchasingBackHref(undefined, "purchase-orders"), "/?module=purchasing&purchasing_tab=purchase-orders");
});

test("keeps the container search and status filter when returning to Purchasing", () => {
  const filtered = "/?module=purchasing&purchasing_tab=containers&purchasing_container_status=incoming&purchasing_container_q=MSMU";
  const detailHref = withPurchasingReturn("/?module=container&container=example", filtered);
  assert.equal(purchasingBackHref(query(detailHref).get("purchasing_return"), "containers"), filtered);
});
