import assert from "node:assert/strict";
import test from "node:test";
import { groupAgencyOrderPackingLists } from "./src/lib/agency-order-packing-lists.ts";
import { agencyOrderAccountScope } from "./src/lib/agency-orders.ts";

test("customer order queries exclude every agency account", () => {
  const owners = new Map([["own-account", "agency"], ["another-account", "other-agency"], ["also-own", "agency"]]);
  assert.deepEqual(agencyOrderAccountScope("agency", owners), {
    ownAccountIds: ["own-account", "also-own"],
    agencyAccountIds: ["own-account", "another-account", "also-own"],
  });
});

test("packing lists belong to their orders and each brand invoice belongs to its packing list", () => {
  const first = { id: "pl1", sales_order_id: "order1", packing_list_number: "PL1", ship_date: "2026-11-27" };
  const second = { id: "pl2", sales_order_id: "order1", packing_list_number: "PL2", ship_date: null };
  const other = { id: "pl3", sales_order_id: "order2", packing_list_number: "PL3", ship_date: "2026-11-28" };
  const invoices = [
    { id: "iv1", packing_list_id: "pl1", brand_name_snapshot: "Terracotta Designs", invoice_number: "TD-1", invoice_status: "closed", payment_status: "paid" },
    { id: "iv2", packing_list_id: "pl1", brand_name_snapshot: "Kanova & Co.", invoice_number: "KC-1", invoice_status: "open", payment_status: "partially_paid" },
    { id: "iv3", packing_list_id: "pl3", brand_name_snapshot: "Kanova & Co.", invoice_number: "KC-2", invoice_status: "open", payment_status: "unpaid" },
    { id: "iv4", packing_list_id: "unrelated", brand_name_snapshot: "Terracotta Designs", invoice_number: "TD-2", invoice_status: "open", payment_status: "unpaid" },
  ];
  const result = groupAgencyOrderPackingLists([first, second, other], invoices);
  assert.deepEqual(result.get("order1"), [{ ...first, invoices: invoices.slice(0, 2) }, { ...second, invoices: [] }]);
  assert.deepEqual(result.get("order2"), [{ ...other, invoices: [invoices[2]] }]);
  assert.equal(result.has("order3"), false);
});
