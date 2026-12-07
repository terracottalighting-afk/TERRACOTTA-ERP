import assert from "node:assert/strict";
import test from "node:test";
import { missingShipmentConfirmationDetails, shipmentTrackingReference } from "./src/lib/order-shipping-policy.ts";

test("a shipment can wait for carrier selection and customer pickup can confirm without tracking", () => {
  assert.deepEqual(missingShipmentConfirmationDetails({ carrier: null }), ["Carrier"]);
  assert.deepEqual(missingShipmentConfirmationDetails({ carrier: "Saved carrier" }), ["Freight Type"]);
  assert.deepEqual(missingShipmentConfirmationDetails({ carrier: null, shipping_type: "will_call" }), []);
  assert.equal(shipmentTrackingReference({ shipping_type: "will_call", master_tracking_number: "Old reference" }), null);
});

test("parcel needs master tracking, not a PRO or bill of lading number", () => {
  const parcel = { carrier: "Parcel carrier", shipping_type: "parcel", pro_number: "PRO-1", bol_number: "BOL-1" };
  assert.deepEqual(missingShipmentConfirmationDetails({ ...parcel, master_tracking_number: "  " }), ["Master Tracking No."]);
  assert.deepEqual(missingShipmentConfirmationDetails({ ...parcel, master_tracking_number: "TRACK-1" }), []);
});

test("freight methods accept the applicable alternative reference", () => {
  const freight = { carrier: "Freight carrier", master_tracking_number: null };
  assert.deepEqual(missingShipmentConfirmationDetails({ ...freight, shipping_type: "ltl" }), ["Master Tracking No. or PRO No."]);
  assert.deepEqual(missingShipmentConfirmationDetails({ ...freight, shipping_type: "ltl", bol_number: "BOL-1" }), ["Master Tracking No. or PRO No."]);
  assert.deepEqual(missingShipmentConfirmationDetails({ ...freight, shipping_type: "ltl", pro_number: "PRO-1" }), []);
  const sea = { ...freight, shipping_type: "sea_freight", bol_number: "BOL-1" };
  assert.deepEqual(missingShipmentConfirmationDetails(sea), []);
  assert.deepEqual(shipmentTrackingReference(sea), { label: "Bill of Lading No.", value: "BOL-1" });
  assert.deepEqual(missingShipmentConfirmationDetails({ ...sea, shipping_type: "truck_freight" }), []);
});
