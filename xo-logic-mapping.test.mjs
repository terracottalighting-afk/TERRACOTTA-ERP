import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ExcelJS from "exceljs";
import { createSavedXoMappingWorkbook, parseXoMappingWorkbook, validateXoMapping, xoValue } from "./src/lib/xo-logic-mapping.ts";

const templatePath = "./outputs/xo-logic-20261018/XO Logic ERP Mapping - Reviewed.xlsx";

test("reviewed XO workbook maps Length to ERP Depth and blocks unresolved mappings", async () => {
  const mapping = await parseXoMappingWorkbook(await readFile(templatePath));
  assert.equal(mapping.columns.length, 67);
  assert.equal(mapping.columns.filter((column) => column.status === "Review").length, 0);
  assert.equal(mapping.columns.find((column) => column.header === "Length")?.sourceCode, "dimensions.depth");
  assert.equal(mapping.columns.find((column) => column.header === "Length")?.order, 22);
  assert.equal(mapping.columns.some((column) => column.header === "Depth"), false);
  assert.equal(mapping.columns.find((column) => column.header === "VendorFinish Category")?.sourceCode, "finish.subcategory");
  assert.equal(mapping.columns.find((column) => column.header === "VendorFinish Category")?.order, 31);
  assert.equal(mapping.columns.find((column) => column.header === "VendorStyle Category")?.sourceCode, "product.signature_suite");
  assert.equal(mapping.columns.find((column) => column.header === "VendorStyle Category")?.order, 35);
  assert.equal(mapping.columns.find((column) => column.header === "Bulb Category")?.sourceCode, "spec.bulb_category");
  assert.equal(mapping.columns.find((column) => column.header === "Bulb Category")?.erpField, "Bulb Category");
  assert.equal(mapping.columns.find((column) => column.header === "Bulb Category")?.order, 43);
  assert.equal(mapping.columns.find((column) => column.header === "Bulb Base")?.sourceCode, "spec.bulb_base");
  assert.equal(mapping.columns.find((column) => column.header === "Bulb Base")?.order, 44);
  assert.equal(mapping.columns.find((column) => column.header === "Downrod Width")?.sourceCode, "hanging.rod_diameter_in");
  assert.equal(mapping.columns.find((column) => column.header === "Downrod Width")?.erpField, "Rod Diameter (in)");
  assert.equal(mapping.columns.find((column) => column.header === "Packed Weight")?.sourceCode, "boxes.total_gross_weight_lb");
  assert.equal(mapping.columns.find((column) => column.header === "Carton Cubic Feet")?.sourceCode, "boxes.total_cubic_ft");
  assert.equal(mapping.columns.find((column) => column.header === "Additional Carton Dimensions")?.sourceCode, "box2.dimensions");
  assert.equal(mapping.columns.find((column) => column.header === "UPC")?.sourceCode, "spec.upc");
  assert.equal(mapping.columns.find((column) => column.header === "VendorStyle")?.sourceCode, "product.design_style");
  assert.equal(mapping.columns.find((column) => column.header === "Video URL")?.sourceCode, "channel.marketing_video_url");
  assert.equal(mapping.columns.find((column) => column.header === "Additional Image1")?.order, 64);
  assert.equal(mapping.columns.find((column) => column.header === "Additional Image 2")?.sourceCode, "images.stock.third");
  assert.equal(mapping.columns.find((column) => column.header === "Additional Image 2")?.order, 65);
  assert.equal(mapping.columns.find((column) => column.header === "Additional Image 3")?.sourceCode, "images.stock.fourth");
  assert.equal(mapping.columns.find((column) => column.header === "Additional Image 3")?.order, 66);
  assert.equal(mapping.columns.find((column) => column.header === "Compatible Items")?.order, 67);
});

test("rejects unknown ERP codes and executable values in review rows", async () => {
  const mapping = await parseXoMappingWorkbook(await readFile(templatePath));
  mapping.columns[0].sourceCode = "product.unknown";
  assert.match(validateXoMapping(mapping).join(" "), /Unknown ERP source/);
  mapping.columns[0].sourceCode = "product.sku";
  const review = mapping.columns[0];
  review.status = "Review";
  review.sourceCode = "product.sku";
  assert.match(validateXoMapping(mapping).join(" "), /Clear executable values/);
});

test("fixed and ERP values retain numeric zero and boolean no", async () => {
  const mapping = await parseXoMappingWorkbook(await readFile(templatePath));
  const fixed = mapping.columns.find((column) => column.header === "Order Minimum (Distributor)");
  assert.equal(xoValue(fixed, {}), 1);
  const dry = mapping.columns.find((column) => column.header === "Dry Rated");
  assert.equal(xoValue(dry, { "spec.dry_rated": false }), "No");
  assert.equal(xoValue(dry, { "spec.dry_rated": 0 }), 0);
});

test("rejects unexpected workbook headers", async () => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("XO Mapping");
  sheet.getCell("A2").value = "Wrong";
  await assert.rejects(parseXoMappingWorkbook(Buffer.from(await workbook.xlsx.writeBuffer())), /Column 1/);
});

test("downloaded saved mapping can be uploaded again without losing fields", async () => {
  const mapping = await parseXoMappingWorkbook(await readFile(templatePath));
  const restored = await parseXoMappingWorkbook(createSavedXoMappingWorkbook(mapping));
  assert.deepEqual(restored.columns, mapping.columns);
});
