import assert from "node:assert/strict";
import test from "node:test";
import { BULB_BASE_OPTIONS, bulbBaseLabel, isBulbBaseCode } from "./src/lib/product-bulb-base.ts";

test("bulb bases use one controlled code with a readable label", () => {
  assert.equal(new Set(BULB_BASE_OPTIONS.map((option) => option.code)).size, BULB_BASE_OPTIONS.length);
  assert.equal(bulbBaseLabel("E12"), "Candelabra (E12)");
  assert.equal(bulbBaseLabel("E26"), "Medium (E26)");
  assert.equal(bulbBaseLabel("Legacy"), "Legacy");
  for (const option of BULB_BASE_OPTIONS) assert.equal(isBulbBaseCode(option.code), true);
  for (const invalid of ["", "Candelabra", "E-12", "Other"]) assert.equal(isBulbBaseCode(invalid), false);
});
