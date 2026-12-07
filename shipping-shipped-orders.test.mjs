import assert from "node:assert/strict";
import test from "node:test";
import { createClient } from "@supabase/supabase-js";
import { getShippedOrderPage } from "./src/lib/shipping-shipped-orders.ts";

test("shipped order pages include matches beyond the first database batch", async () => {
  const matches = Array.from({ length: 511 }, (_, index) => {
    const id = String(index + 1).padStart(4, "0");
    return {
      id,
      sales_order_number: `SO-${id}`,
      customer_name_snapshot: index === 510 ? "Capitol Gallery" : "Fixture showroom",
      customer_po_number: index >= 509 ? "Vendor-PO99" : "",
      packing_list: index === 0 ? [] : [{ ship_date: index > 499 ? "2026-11-19" : "2026-11-18" }],
    };
  });
  const offsets = [];
  const client = createClient("https://example.invalid", "test-key", {
    auth: { autoRefreshToken: false, persistSession: false },
    global: {
      fetch: async (input) => {
        const { pathname, searchParams } = new URL(input);
        if (pathname.endsWith("/packing_list_line")) {
          assert.equal(searchParams.get("select"), "packing_list!inner(sales_order_id)");
          assert.equal(searchParams.get("packing_list.status"), "in.(shipped,invoiced)");
          assert.equal(searchParams.get("product_sku_snapshot"), String.raw`imatch.sku-\[13\]`);
          return Response.json([{ packing_list: { sales_order_id: "0511" } }]);
        }
        if (!searchParams.has("offset")) {
          const ids = searchParams.get("id").slice(4, -1).split(",");
          return Response.json(matches.filter((order) => ids.includes(order.id)).reverse());
        }

        assert.equal(searchParams.get("order"), "id.asc");
        assert.equal(searchParams.get("packing_list.order"), "ship_date.desc");
        assert.equal(searchParams.get("packing_list.limit"), "1");
        const offset = Number(searchParams.get("offset"));
        offsets.push(offset);
        const cutoff = searchParams.get("packing_list.ship_date");
        const filtered = cutoff?.startsWith("gte.")
          ? matches.filter((order) => order.packing_list[0]?.ship_date >= cutoff.slice(4))
          : matches;
        return Response.json(filtered.slice(offset, offset + Number(searchParams.get("limit"))));
      },
    },
  });

  const first = await getShippedOrderPage(client, { requestedPage: 1, pageSize: 10, oldestFirst: false });
  assert.deepEqual(first.orders.map((order) => order.id), matches.slice(500, 510).map((order) => order.id));
  assert.equal(first.total, 511);
  assert.equal(first.totalPages, 52);
  assert.equal(first.earliestShipDate, "2026-11-18");
  assert.equal(first.latestShipDate, "2026-11-19");
  const last = await getShippedOrderPage(client, { requestedPage: 999, pageSize: 10, oldestFirst: false });
  assert.equal(last.page, 52);
  assert.equal(last.start, 510);
  assert.deepEqual(last.orders.map((order) => [order.id, order.shipDate]), [["0001", null]]);
  assert.equal(last.earliestShipDate, first.earliestShipDate);
  assert.equal(last.latestShipDate, first.latestShipDate);
  assert.deepEqual(offsets, [0, 500, 0, 500]);

  const filtered = await getShippedOrderPage(client, { cutoff: "2026-11-19", requestedPage: 1, pageSize: 25, oldestFirst: true });
  assert.equal(filtered.total, 11);
  assert.equal(filtered.earliestShipDate, "2026-11-19");
  assert.equal(filtered.latestShipDate, "2026-11-19");

  const empty = await getShippedOrderPage(client, { cutoff: "2026-11-20", requestedPage: 1, pageSize: 10, oldestFirst: false });
  assert.equal(empty.total, 0);
  assert.equal(empty.earliestShipDate, null);
  assert.equal(empty.latestShipDate, null);

  const options = { requestedPage: 1, pageSize: 10, oldestFirst: false };
  const byPo = await getShippedOrderPage(client, { ...options, filters: { query: "po99" } });
  assert.deepEqual(byPo.orders.map((order) => order.id), ["0510", "0511"]);
  const combined = await getShippedOrderPage(client, {
    ...options,
    filters: { query: "po99", customer: "cAPITOL", po: "vendor", sku: "sku-[13]", from: "2026-11-19", to: "2026-11-19" },
  });
  assert.deepEqual(combined.orders.map((order) => order.id), ["0511"]);
  assert.equal(combined.earliestShipDate, "2026-11-19");
  assert.equal(combined.latestShipDate, "2026-11-19");
  const excluded = await getShippedOrderPage(client, {
    ...options,
    filters: { query: "po99", customer: "capitol", sku: "sku-[13]", to: "2026-11-18" },
  });
  assert.equal(excluded.total, 0);
});
