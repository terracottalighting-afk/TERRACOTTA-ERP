import assert from "node:assert/strict";
import test from "node:test";

import { agencyAddressValues, agencyProfileValues } from "./src/lib/agency-editor.ts";

test("a profile save only sends profile columns even if other fields are submitted", () => {
  const form = new FormData();
  form.set("name", " Example Agency ");
  form.set("commission_default_percent", "12.50");
  form.set("status", "inactive");
  form.set("city", "Ignored City");
  form.set("territory_ids", "ignored-territory");
  form.set("agency_code", "ignored-code");

  assert.deepEqual(agencyProfileValues(form), {
    commission_default_percent: 12.5,
    email: null,
    main_contact_name: null,
    name: "Example Agency",
    notes: null,
    phone: null,
    status: "inactive",
  });
});

test("an address save only sends address columns and allows clearing optional values", () => {
  const form = new FormData();
  form.set("address_line_1", " 100 First St ");
  form.set("address_line_2", " ");
  form.set("city", "Charlotte");
  form.set("state_province", "NC");
  form.set("postal_code", "28203");
  form.set("name", "Ignored name");
  form.set("commission_default_percent", "-1");
  form.set("territory_ids", "ignored-territory");

  assert.deepEqual(agencyAddressValues(form), {
    address_line_1: "100 First St",
    address_line_2: null,
    city: "Charlotte",
    postal_code: "28203",
    state_province: "NC",
  });
  assert.throws(() => agencyProfileValues(form), /Default commission must be zero or greater/);
});
