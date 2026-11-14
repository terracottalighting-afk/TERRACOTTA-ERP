import assert from "node:assert/strict";
import test from "node:test";
import { formatInchLength, normalizeInchLength } from "./src/lib/product-hanging-length.ts";

test("normalizes legacy inch suffixes without doubling units", () => {
  assert.equal(normalizeInchLength('118"'), "118");
  assert.equal(normalizeInchLength("120 inches"), "120");
  assert.equal(formatInchLength('118"'), "118 in");
  assert.equal(formatInchLength("120"), "120 in");
  assert.equal(formatInchLength(null), "Not set");
});

test("rejects non-inch or non-positive length input", () => {
  assert.equal(normalizeInchLength("120 cm"), undefined);
  assert.equal(normalizeInchLength("0"), undefined);
  assert.equal(normalizeInchLength(""), null);
});
