import assert from "node:assert/strict";
import { test } from "node:test";
import { purchasingProductRows, purchasingProductSummary } from "./src/lib/purchasing-products-overview.ts";

const source = {
  orders: [
    { id: "po1", number: "PO-1", date: "2026-06-01", status: "closed", currency: "USD", vendor: "Vendor A" },
    { id: "po2", number: "PO-2", date: "2026-07-01", status: "submitted", currency: "USD", vendor: "Vendor B" },
    { id: "draft", number: "PO-3", date: "2026-07-01", status: "draft", currency: "USD", vendor: "Vendor A" },
  ],
  lines: [
    { id: "l1", orderId: "po1", productId: "p1", sku: "SKU-1", name: "Chandelier", quantity: 5, amount: 500, lineStatus: "open", productionStatus: null },
    { id: "l2", orderId: "po2", productId: "p1", sku: "SKU-1", name: "Chandelier", quantity: 8, amount: 800, lineStatus: "open", productionStatus: null },
    { id: "l3", orderId: "po1", productId: "p2", sku: "SKU-2", name: "Pendant", quantity: 2, amount: 100, lineStatus: "open", productionStatus: null },
    { id: "l4", orderId: "draft", productId: "p3", sku: "SKU-3", name: "Draft", quantity: 100, amount: 10000, lineStatus: "open", productionStatus: null },
    { id: "l5", orderId: "po1", productId: "p4", sku: "SKU-4", name: "Cancelled", quantity: 50, amount: 5000, lineStatus: "cancelled", productionStatus: null },
  ],
  containers: [
    { id: "c1", number: "C-1", status: "delivered", loadedDate: "2026-05-01", deliveredDate: "2026-07-20" },
    { id: "c2", number: "C-2", status: "on_water", loadedDate: "2026-08-01", deliveredDate: null },
    { id: "c3", number: "C-3", status: "cancelled", loadedDate: "2026-08-01", deliveredDate: null },
  ],
  containerLines: [
    { orderLineId: "l1", containerId: "c1" }, { orderLineId: "l1", containerId: "c1" },
    { orderLineId: "l2", containerId: "c2" }, { orderLineId: "l4", containerId: "c3" },
  ],
};

test("counts ordered SKUs and containers in the fixed period", () => {
  assert.deepEqual(purchasingProductSummary(source, "2026-01-01", "2026-12-31"),
    { skuCount: 2, poCount: 2, deliveredContainers: 1, onRoadContainers: 1 });
});

test("ranks products by pieces and links distinct POs and containers", () => {
  const rows = purchasingProductRows(source, "2026-01-01", "2026-12-31");
  assert.deepEqual(rows.map((row) => row.sku), ["SKU-1", "SKU-2"]);
  assert.equal(rows[0].poCount, 2);
  assert.equal(rows[0].quantity, 13);
  assert.deepEqual(rows[0].values, [{ currency: "USD", amount: 1300 }]);
  assert.deepEqual(rows[0].containers.map((container) => container.number), ["C-1", "C-2"]);
  assert.equal(purchasingProductRows(source, "2026-07-01", "2026-07-31")[0].quantity, 8);
});
