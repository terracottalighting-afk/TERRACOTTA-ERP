import assert from "node:assert/strict";
import test from "node:test";
import { availableContainerStatusOptions, configuredContainerStatusOptions, DEFAULT_CONTAINER_STATUSES } from "./src/lib/purchasing.ts";

const expected = ["draft", "booked", "loaded", "on_water", "customs_cleared", "arrived", "delivered", "delivered_with_exceptions", "cancelled"];

test("default container lifecycle has system-owned delivery outcomes", () => {
  assert.deepEqual(configuredContainerStatusOptions(DEFAULT_CONTAINER_STATUSES).map((status) => status.code), expected);
});

test("previously saved statuses gain the port-arrival stage without changing stored codes", () => {
  const previous = ["Draft", "Booked", "Loaded", "On Water", "Customs Cleared", "Delivered", "Cancelled"];
  assert.deepEqual(configuredContainerStatusOptions(previous), [
    { code: "draft", label: "Draft" },
    { code: "booked", label: "Booked" },
    { code: "loaded", label: "Loaded" },
    { code: "on_water", label: "On Water" },
    { code: "customs_cleared", label: "Customs Clear" },
    { code: "arrived", label: "Arrived at Port" },
    { code: "delivered", label: "Delivered" },
    { code: "delivered_with_exceptions", label: "Delivered with Exceptions" },
    { code: "cancelled", label: "Cancelled" },
  ]);
});

test("staff cannot manually select either terminal delivery outcome", () => {
  const options = configuredContainerStatusOptions(DEFAULT_CONTAINER_STATUSES);
  assert.deepEqual(availableContainerStatusOptions(options, "loaded").map((status) => status.code), ["on_water", "customs_cleared", "arrived", "cancelled"]);
  assert.deepEqual(availableContainerStatusOptions(options, "delivered"), []);
  assert.deepEqual(availableContainerStatusOptions(options, "delivered_with_exceptions"), []);
  assert.deepEqual(availableContainerStatusOptions(options, "partially_received"), []);
  assert.deepEqual(availableContainerStatusOptions(options, "cancelled"), []);
});
