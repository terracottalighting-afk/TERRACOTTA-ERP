import assert from "node:assert/strict";
import test from "node:test";
import { packingVolumeLabel, vendorPackingLine, vendorPackingTotals } from "./src/lib/vendor-packing-list.ts";

const fixtureBox = { label: null, width: 20, depth: 64, height: 19 };
const chandelierBox = { label: "Chandelier box", width: 28, depth: 30, height: 24 };
const glassBox = { label: "Glass box", width: 12, depth: 23, height: 15 };

test("reconciles the units, cartons, and unrounded volumes for single- and multi-box products", () => {
  const flavia = vendorPackingLine(10, 1, null, [fixtureBox]);
  const kanova = vendorPackingLine(30, 1, null, [chandelierBox, glassBox]);
  assert.equal(flavia.boxesPerUnit, 1);
  assert.equal(flavia.boxes, 10);
  assert.equal(packingVolumeLabel(flavia.volume), "3.985334 m³");
  assert.equal(kanova.boxesPerUnit, 2);
  assert.equal(kanova.boxes, 60);
  assert.deepEqual(kanova.boxTypes.map((box) => box.label), ["Chandelier box", "Glass box"]);
  assert.equal(packingVolumeLabel(kanova.volume), "11.946170 m³");
  const totals = vendorPackingTotals([flavia, kanova]);
  assert.equal(totals.units, 40);
  assert.equal(totals.boxes, 70);
  const sourceCubicInches = 10 * 20 * 64 * 19 + 30 * (28 * 30 * 24 + 12 * 23 * 15);
  assert.ok(Math.abs(totals.volume - sourceCubicInches / 61_023.744) < 1e-12);
  assert.equal(packingVolumeLabel(totals.volume), "15.931504 m³");
});

test("rounds up a partially filled carton when pieces per carton is greater than one", () => {
  const row = vendorPackingLine(5, 2, null, [fixtureBox]);
  assert.equal(row.boxesPerUnit, 0.5);
  assert.equal(row.boxes, 3);
  assert.equal(packingVolumeLabel(row.volume), "1.195600 m³");
});

test("reconciles the complete container with both vendor packing lists", () => {
  const huanxin = [
    vendorPackingLine(10, 1, null, [fixtureBox]),
    vendorPackingLine(30, 1, null, [chandelierBox, glassBox]),
  ];
  const zhongshan = [vendorPackingLine(2, 1, null, [{ label: "Box 1", width: 40, depth: 40, height: 25 }])];
  const groups = [huanxin, zhongshan];
  const vendorTotals = groups.map(vendorPackingTotals);
  const complete = vendorPackingTotals(groups.flat());

  assert.deepEqual(vendorTotals.map(({ units, boxes }) => [units, boxes]), [[40, 70], [2, 2]]);
  assert.deepEqual([complete.units, complete.boxes], [42, 72]);
  const sourceCubicInches = 10 * (20 * 64 * 19) + 30 * (28 * 30 * 24 + 12 * 23 * 15) + 2 * (40 * 40 * 25);
  assert.ok(Math.abs(complete.volume - sourceCubicInches / 61_023.744) < 1e-12);
  assert.ok(Math.abs(complete.volume - vendorPackingTotals(vendorTotals).volume) < 1e-12);
  assert.equal(packingVolumeLabel(complete.volume), "17.242469 m³");
});

test("uses the recorded carton count and leaves volume unset when carton types cannot be reconciled", () => {
  const row = vendorPackingLine(30, 1, 59, [chandelierBox, glassBox]);
  assert.equal(row.boxes, 59);
  assert.equal(row.unmatchedCount, true);
  assert.deepEqual(vendorPackingTotals([row]), { units: 30, boxes: 59, volume: null });
});

test("formats the document total only after adding unrounded line volumes", () => {
  const row = vendorPackingLine(1, 1, null, [fixtureBox]);
  assert.equal(packingVolumeLabel(row.volume), "0.398533 m³");
  const totals = vendorPackingTotals([row, row]);
  assert.equal(packingVolumeLabel(totals.volume), "0.797067 m³");
});

test("uses fractional source dimensions and extends the unrounded box volume", () => {
  const row = vendorPackingLine(10, 1, null, [{ ...fixtureBox, width: 20.12345 }]);
  const sourceVolume = 20.12345 * 64 * 19 / 61_023.744;
  assert.equal(row.boxTypes[0].cbm, sourceVolume);
  assert.equal(row.volume, sourceVolume * 10);
  assert.notEqual(packingVolumeLabel(row.volume), packingVolumeLabel(Number(sourceVolume.toFixed(6)) * 10));
});
