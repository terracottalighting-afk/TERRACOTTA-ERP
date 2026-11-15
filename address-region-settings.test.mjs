import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { configuredAddressCountries, DEFAULT_ADDRESS_COUNTRIES } from "./src/lib/address-region-settings.ts";

test("address settings default to US, Canada, and Mexico region lists", () => {
  assert.deepEqual(DEFAULT_ADDRESS_COUNTRIES.map((country) => country.code), ["USA", "CAN", "MEX"]);
  assert.equal(DEFAULT_ADDRESS_COUNTRIES.find((country) => country.code === "USA")?.regions.some((region) => region.code === "TX"), true);
  assert.equal(DEFAULT_ADDRESS_COUNTRIES.find((country) => country.code === "CAN")?.regions.some((region) => region.code === "ON"), true);
  assert.equal(DEFAULT_ADDRESS_COUNTRIES.find((country) => country.code === "MEX")?.regions.some((region) => region.code === "JAL"), true);
  assert.equal(configuredAddressCountries(null), DEFAULT_ADDRESS_COUNTRIES);
});

test("order address editing uses admin countries and dependent regions", () => {
  const editor = readFileSync(new URL("src/components/orders/edit-order-addresses.tsx", import.meta.url), "utf8");
  const dashboard = readFileSync(new URL("src/components/admin/admin-dashboard.tsx", import.meta.url), "utf8");
  const customerSettings = readFileSync(new URL("src/components/admin/customer-settings-manager.tsx", import.meta.url), "utf8");
  const router = readFileSync(new URL("src/app/erp-router.tsx", import.meta.url), "utf8");
  assert.match(editor, /name=\{fieldName\("country_code"\)\}/);
  assert.match(editor, /selectedCountry\.regions\.map/);
  assert.match(dashboard, /AddressSettingsManager/);
  assert.match(customerSettings, /href="#country-settings"/);
  assert.match(customerSettings, /Countries <span className="tab-item-count">\(\{countryCount\}\)<\/span>/);
  assert.match(router, /resolveOrderAddressCountry/);
});
