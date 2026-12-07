import assert from "node:assert/strict";
import test from "node:test";
import { calculateReservationRelease, reservationNotice } from "./src/lib/order-allocation.ts";
import { summarizeShippingPolicy } from "./src/lib/order-shipping-policy.ts";

test("release preview keeps outstanding demand constant for partial and full releases", () => {
  assert.deepEqual(calculateReservationRelease(4, 1, 2), { quantity: 2, reservedAfter: 2, awaitingAfter: 3 });
  assert.deepEqual(calculateReservationRelease(4, 1, 4), { quantity: 4, reservedAfter: 0, awaitingAfter: 5 });
  for (const quantity of [0, -1, 1.25, 5, NaN]) assert.equal(calculateReservationRelease(4, 1, quantity), null);
});

test("only the latest reservation action with matching line quantities displays a success notice", () => {
  const release = { id: "release", action: "release", quantity: 4, reservedAfter: 0, awaitingAfter: 4 };
  const resume = { id: "resume", action: "resume", quantity: 2, reservedAfter: 2, awaitingAfter: 2 };
  assert.equal(reservationNotice("release", release, { reserved: 0, awaiting: 4 }), "4 sets released.");
  assert.equal(reservationNotice("release", resume, { reserved: 2, awaiting: 2 }), undefined);
  assert.equal(reservationNotice("release", release, { reserved: 0, awaiting: 5 }), undefined);
  assert.equal(reservationNotice("resume", resume, { reserved: 2, awaiting: 2 }), "Automatic allocation resumed. 2 sets reserved.");
});

test("a partial reservation leaves only the retained sets ready to ship", () => {
  const line = { id: "a", productId: "a", quantityOrdered: 4, quantityShipped: 0 };
  const retained = new Map([["a", 2]]);
  const partial = summarizeShippingPolicy([line], retained, true);
  assert.deepEqual([partial.canShip, partial.allRemainingItemsReady, partial.readyQuantity], [true, false, 2]);
  const blocked = summarizeShippingPolicy([line], retained, false);
  assert.deepEqual([blocked.canShip, blocked.readyQuantity], [false, 0]);
  assert.equal(summarizeShippingPolicy([line], new Map([["a", 0]]), true).canShip, false);
});
