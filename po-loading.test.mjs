import assert from "node:assert/strict";
import test from "node:test";
import { poLoadingSummary } from "./src/lib/po-loading.ts";

const line = (ordered, exited, status = "in_production") => ({ vendor_purchase_order_id: "po", quantity_ordered: ordered, quantity_exited_factory: exited, production_status: status });

test("factory loading excludes cancelled lines and requires every active line", () => {
  assert.deepEqual(poLoadingSummary([line(10, 0), line(5, 0, "cancelled")]), { ordered: 10, exited: 0, status: "Not Loaded" });
  assert.deepEqual(poLoadingSummary([line(10, 10), line(5, 0)]), { ordered: 15, exited: 10, status: "Partially Loaded" });
  assert.deepEqual(poLoadingSummary([line(10, 10), line(5, 5)]), { ordered: 15, exited: 15, status: "Fully Loaded" });
  assert.deepEqual(poLoadingSummary([line(5, 5, "cancelled")]), { ordered: 0, exited: 0, status: "Not Loaded" });
});
