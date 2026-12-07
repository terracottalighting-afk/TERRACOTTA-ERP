import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { nextProductBoxNumber } from "./src/lib/product-box-number.ts";
import { inventorySetsByWarehouse } from "./src/lib/inventory-incomplete-sets.ts";
import { convertMeasurementInput, dimensionConversionFactor, parseBoxMeasurement, weightConversionFactor } from "./src/lib/box-measurements.ts";

const typescriptImports = registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(
      context.parentURL?.endsWith("/src/lib/product-box-entry.ts") && specifier === "./box-measurements"
        ? "./box-measurements.ts" : specifier, context,
    );
  },
});
const { parseProductBoxEntry, parseProductBoxMeasurements } = await import("./src/lib/product-box-entry.ts");
typescriptImports.deregister();

test("box saves reject empty entries and invalid measurements while preserving optional fields", () => {
  const data = new FormData();
  data.set("new_is_required_for_sale", "on");
  assert.match(parseProductBoxEntry(data).error, /Enter a box label/);
  data.set("new_box_label", "Main");
  data.set("new_box_width", "-5");
  assert.match(parseProductBoxEntry(data).error, /Width: Enter a number greater than zero/);
  data.set("new_box_width", "0");
  assert.match(parseProductBoxEntry(data).error, /Width: Enter a number greater than zero/);
  data.set("new_box_width", "2.54");
  data.set("new_dimension_unit", "cm");
  const { box } = parseProductBoxEntry(data);
  assert.deepEqual([box.box_label, box.box_width, box.box_length, box.is_required_for_sale], ["Main", 1, null, true]);
  assert.deepEqual([box.display_dimension_unit, box.display_weight_unit], ["cm", "lb"]);
});

test("reopening in the saved units preserves canonical dimensions and weights", () => {
  const inches = 12.345;
  const pounds = 3.456;
  const widthCm = convertMeasurementInput(String(inches), dimensionConversionFactor("in", "cm"));
  const grossKg = convertMeasurementInput(String(pounds), weightConversionFactor("lb", "kg"));
  assert.equal(parseBoxMeasurement(widthCm, "cm").amount, inches);
  assert.equal(parseBoxMeasurement(grossKg, "kg").amount, pounds);
  assert.match(parseBoxMeasurement("invalid", "lb").error, /greater than zero/);
  assert.match(parseBoxMeasurement("0.00001", "mm").error, /rounds to zero/);
  assert.equal(parseBoxMeasurement("", "lb").amount, null);
});

test("new and edited box payloads omit legacy net weight and keep gross weight and its unit", () => {
  const data = new FormData();
  data.set("new_box_label", "Main");
  data.set("new_net_weight", "25");
  data.set("new_gross_weight", "10");
  data.set("new_weight_unit", "kg");
  const { box } = parseProductBoxEntry(data);
  assert.equal(box.gross_weight, 22.046);
  assert.equal(box.display_weight_unit, "kg");
  assert.equal(Object.hasOwn(box, "net_weight"), false);

  const savedBox = { net_weight: 25, gross_weight: 30 };
  const { measurements } = parseProductBoxMeasurements((key) => key === "gross_weight" ? "31" : "");
  assert.deepEqual({ ...savedBox, ...measurements }.net_weight, 25);
  assert.equal(Object.hasOwn(measurements, "net_weight"), false);
});

test("box numbers start at one and fill gaps without renumbering existing boxes", () => {
  assert.equal(nextProductBoxNumber([]), 1);
  assert.equal(nextProductBoxNumber([{ box_sequence: 2 }, { box_sequence: 1 }]), 3);
  assert.equal(nextProductBoxNumber([{ box_sequence: 1 }, { box_sequence: 3 }]), 2);
});

test("adding a required box changes complete sets and optional boxes do not count", () => {
  const box = (id) => ({ id, label: id, quantityPerSet: 1 });
  const balance = (boxId, warehouseId, onHand) => ({
    boxId, warehouseId, warehouseName: warehouseId, onHand, usableForSets: true, warehouseInactive: false,
  });
  const required = [box("main"), box("shade")];
  const balances = [
    balance("main", "A", 5),
    balance("shade", "B", 10),
    balance("spare", "A", 99),
  ];
  assert.deepEqual(inventorySetsByWarehouse(balances, required).map((row) => row.completeSets), [0, 0]);
  balances.push(balance("shade", "A", 3));
  assert.deepEqual(inventorySetsByWarehouse(balances, required).map((row) => row.completeSets), [3, 0]);
  assert.deepEqual(inventorySetsByWarehouse(balances, [...required, box("hardware")]).map((row) => row.completeSets), [0, 0]);
});
