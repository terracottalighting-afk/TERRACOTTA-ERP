import assert from "node:assert/strict";
import test from "node:test";

import { orderStatusPackingLists } from "./src/lib/order-status-packing-lists.ts";

test("shipped quantities stay with their actual packing lists", () => {
  const packingLists = [
    { id: "packing-1", packing_list_number: "PL-1", freight_shipment_id: "shipment-1", ship_date: "2026-11-16", carrier_snapshot: null, tracking_number: null },
    { id: "packing-2", packing_list_number: "PL-2", freight_shipment_id: null, ship_date: "2026-11-18", carrier_snapshot: "Carrier B", tracking_number: "TRACK-B" },
  ];
  const packingLines = [
    { id: "one", sales_order_line_id: "item-a", packing_list_id: "packing-1", quantity_shipped: 2 },
    { id: "two", sales_order_line_id: "item-b", packing_list_id: "packing-1", quantity_shipped: 1 },
    { id: "three", sales_order_line_id: "item-a", packing_list_id: "packing-2", quantity_shipped: 1 },
    { id: "zero", sales_order_line_id: "item-b", packing_list_id: "packing-2", quantity_shipped: 0 },
    { id: "draft", sales_order_line_id: "item-a", packing_list_id: "unposted-list", quantity_shipped: 9 },
  ];
  const orderLines = [
    { id: "item-a", product_sku_snapshot: "A", product_name_snapshot: "First item" },
    { id: "item-b", product_sku_snapshot: "B", product_name_snapshot: "Second item" },
  ];

  const result = orderStatusPackingLists(packingLists, packingLines, orderLines, [
    { id: "shipment-1", carrier: "Carrier A", master_tracking_number: "TRACK-A" },
  ]);

  assert.deepEqual(result, [
    { id: "packing-1", packingListNumber: "PL-1", shipDate: "2026-11-16", carrier: "Carrier A", trackingNumber: "TRACK-A", items: [
      { id: "one", sku: "A", name: "First item", shippedQuantity: 2 },
      { id: "two", sku: "B", name: "Second item", shippedQuantity: 1 },
    ] },
    { id: "packing-2", packingListNumber: "PL-2", shipDate: "2026-11-18", carrier: "Carrier B", trackingNumber: "TRACK-B", items: [
      { id: "three", sku: "A", name: "First item", shippedQuantity: 1 },
    ] },
  ]);
});
