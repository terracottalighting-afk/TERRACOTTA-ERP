import fs from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { FileBlob, SpreadsheetFile, Workbook } from "@oai/artifact-tool";

const sourcePath = "C:/Users/terra/Dropbox/TerracottaDesignsHome/IT-System/ERP/External Portal/Data Templates/XO Logic/XO Logic ERP Data Mapping Template 1017 2026.xlsx";
const outputPath = fileURLToPath(new URL("./XO Logic ERP Mapping - Reviewed.xlsx", import.meta.url));
const source = await SpreadsheetFile.importXlsx(await FileBlob.load(sourcePath));
const draft = source.worksheets.getItem("Data Template").getRange("A3:F68").values;

// Row numbers refer to the supplied draft, not the new workbook.
const sources = {
  3: "product.sku", 4: "brand.name", 5: "channel.base_item_number", 6: "product.name",
  7: "channel.short_description", 8: "pricing.dn", 9: "pricing.msrp", 10: "pricing.imap",
  11: "pricing.imap", 12: "taxonomy.subcategory", 13: "taxonomy.type",
  14: "images.stock.primary", 15: "spec.upc", 16: "documents.spec_sheet_name",
  17: "channel.spec_sheet_url", 18: "product.description", 22: "product.materials",
  23: "product.collection", 24: "dimensions.depth", 25: "dimensions.height",
  26: "dimensions.width", 28: "spec.net_weight", 29: "spec.voltage",
  30: "channel.backplate_dimension", 31: "spec.canopy_dimensions",
  32: "channel.max_height_in", 33: "finish.name", 34: "finish.subcategory",
  35: "channel.glass_description",
  36: "channel.shade_description", 37: "product.design_style",
  38: "product.signature_suite", 39: "channel.sloped_ceiling_compatible",
  40: "spec.number_of_bulbs", 41: "spec.socket_type", 42: "spec.max_bulbs_wattage",
  43: "spec.bulbs_included", 44: "spec.integrated_led", 45: "spec.dimmable",
  46: "spec.bulb_category",
  47: "spec.bulb_base",
  48: "hanging.downrod_included", 49: "hanging.rod_diameter_in",
  50: "channel.outdoor", 51: "spec.dry_rated",
  52: "spec.damp_rated", 53: "channel.prop_65", 54: "channel.country_of_origin",
  55: "boxes.total_gross_weight_lb",
  56: "boxes.total_cubic_ft",
  57: "box1.height", 58: "box1.depth", 59: "box1.width", 60: "boxes.count", 61: "box2.dimensions",
  62: "spec.hs_code", 63: "spec.safety_rating", 64: "channel.warranty",
  65: "channel.keywords", 66: "channel.marketing_video_url", 67: "images.stock.second",
  68: "channel.compatible_items",
};
const review = {};
const headerFixes = { 15: "UPC", 37: "VendorStyle", 66: "Video URL" };
const fieldFixes = { 16: "Spec Sheet Name", 46: "Bulb Category", 47: "Bulb Base / Socket Type", 49: "Rod Diameter (in)", 55: "Total gross weight of all active product boxes (lb)", 56: "Total Inch Volume of all active product boxes", 61: "Box 2 Width, Depth, Height (in)" };
const transformation = { 56: "Sum box inch volumes / 1,728", 60: "Count product boxes", 61: "Width\" x Depth\" x Height\"", 67: "Second stocking image file name" };
const notes = {
  11: "UMAP currently uses the same ERP IMAP price as requested in the draft.",
  14: "Original file name of the primary stocking image; not its display name.",
  24: "XO Length uses ERP product body depth, converted to inches.",
  34: "XO's second finish level uses ERP Finish Subcategory; ERP Surface Process is not exported here.",
  38: "XO VendorStyle Category uses the ERP Signature Suite name (displayed as Style / Suite).",
  46: "Uses the selected ERP Bulb Category, separate from Bulb Type.",
  47: "Uses the same controlled base code as ERP Socket Type and XO Fixture Socket Size 1.",
  49: "Uses the shared rod diameter in inches when every rod row has the same entered diameter; otherwise blank.",
  55: "Sum gross weight for every active product box, converting kg to lb. Blank if any box has no valid gross weight.",
  56: "Sum the ERP Inch Volume of every active product box, then convert cubic inches to cubic feet. Blank if any box lacks complete dimensions.",
  57: "Uses first product box (Box 1).",
  58: "XO Carton Length uses ERP Box 1 depth.",
  59: "Uses first product box (Box 1).",
  61: "Box 2 only, in Width x Depth x Height order. Blank when Box 2 is absent or incomplete.",
  67: "Blank when no second stocking image exists.",
};

const workbook = Workbook.create();
const sheet = workbook.worksheets.add("XO Mapping");
sheet.showGridLines = false;
sheet.getRange("A1").values = [["XO Logic product data mapping"]];
sheet.getRange("A2:I2").values = [["No.", "XO Field", "Fixed Value", "ERP Field", "Transformation", "Notes", "ERP Source Code", "Rule Code", "Status"]];
const rows = draft.flatMap((draftRow, index) => {
  const originalRow = index + 3;
  if (originalRow === 27) return [];
  const [number, xoField, fixed, erpField, formula, note] = draftRow;
  const isReview = Boolean(review[originalRow]);
  const sourceCode = isReview ? null : sources[originalRow] ?? null;
  const ruleCode = sourceCode === "boxes.count" ? "count_boxes" : sourceCode === "images.stock.second" ? "second_stock_image" : sourceCode === "boxes.total_cubic_ft" ? "total_cubic_ft" : sourceCode === "box2.dimensions" ? "box2_dimensions" : null;
  if (!isReview && !sourceCode && fixed == null) throw new Error(`No mapping for draft row ${originalRow}`);
  const mapped = [Number(number) - (originalRow > 27 ? 1 : 0) + (originalRow > 67 ? 2 : 0), headerFixes[originalRow] ?? String(xoField).trim(), fixed ?? null,
    fieldFixes[originalRow] ?? erpField ?? null,
    isReview ? null : transformation[originalRow] ?? null,
    [review[originalRow], notes[originalRow], !isReview && originalRow !== 55 && originalRow !== 56 && originalRow !== 61 ? note : null].filter(Boolean).join(" ") || null,
    sourceCode, ruleCode, isReview ? "Review" : "Ready"];
  if (originalRow !== 67) return [mapped];
  return [mapped,
    [65, "Additional Image 2", null, "Third stocking image file name", null, "Original file name; blank if fewer than three stocking images.", "images.stock.third", "third_stock_image", "Ready"],
    [66, "Additional Image 3", null, "Fourth stocking image file name", null, "Original file name; blank if fewer than four stocking images.", "images.stock.fourth", "fourth_stock_image", "Ready"]];
});
const lastRow = rows.length + 2;
sheet.getRange(`A3:I${lastRow}`).values = rows;
sheet.freezePanes.freezeRows(2);
sheet.getRange(`A1:I${lastRow}`).format.font = { name: "Arial", size: 10, color: "#18242F" };
sheet.getRange("A1:I1").format.font = { name: "Arial", size: 14, bold: true, color: "#18242F" };
sheet.getRange("A2:I2").format = { fill: "#0D6F69", font: { name: "Arial", size: 10, bold: true, color: "#FFFFFF" } };
sheet.getRange("A2:I2").format.rowHeight = 28;
for (const [column, width] of Object.entries({ A: 6, B: 31, C: 15, D: 28, E: 30, F: 58, G: 31, H: 22, I: 12 })) {
  sheet.getRange(`${column}:${column}`).format.columnWidth = width;
}
for (const [index, row] of rows.entries()) {
  if (row[8] === "Review") sheet.getRange(`I${index + 3}`).format.fill = "#FFF0C2";
}
sheet.getRange(`C3:C${lastRow}`).format.fill = "#F2F8F7";
sheet.getRange(`G3:H${lastRow}`).format.fill = "#F2F8F7";
const guide = workbook.worksheets.add("Source Guide");
guide.showGridLines = false;
guide.getRange("A1").values = [["XO mapping source guide"]];
guide.getRange("A3:B6").values = [
  ["Column", "Use"],
  ["C", "Fixed value repeated for every product; leave G and H blank."],
  ["G", "ERP source code used for each product; leave C blank."],
  ["I", "Change Review to Ready only after C or G is resolved and the XO meaning is confirmed."],
];
guide.getRange("A8:B8").values = [["Source code", "Meaning"]];
const codes = [...new Set([...Object.values(sources), "images.stock.third", "images.stock.fourth", "taxonomy.category", "product.signature_suite", "finish.category", "finish.subcategory", "finish.surface_process", "spec.bulb_type", "box1.gross_weight_lb", "box1.cubic_ft", "boxes.total_cubic_ft", "spec:Downrod Width"])].sort();
guide.getRange(`A9:B${codes.length + 8}`).values = codes.map((code) => [code, code.startsWith("spec:") ? `Custom product spec named ${code.slice(5)}` : code.replaceAll(".", " / ").replaceAll("_", " ")]);
guide.getRange(`A1:B${codes.length + 8}`).format.font = { name: "Arial", size: 10, color: "#18242F" };
guide.getRange("A1").format.font = { name: "Arial", size: 14, bold: true, color: "#18242F" };
for (const header of ["A3:B3", "A8:B8"]) guide.getRange(header).format = { fill: "#0D6F69", font: { name: "Arial", size: 10, bold: true, color: "#FFFFFF" } };
guide.getRange("A:A").format.columnWidth = 29;
guide.getRange("B:B").format.columnWidth = 82;
guide.freezePanes.freezeRows(8);
workbook.recalculate();
const preview = await workbook.render({ sheetName: "XO Mapping", range: "A1:I13", scale: 0.8, format: "png" });
await fs.writeFile(fileURLToPath(new URL("./mapping-preview.png", import.meta.url)), new Uint8Array(await preview.arrayBuffer()));
const output = await SpreadsheetFile.exportXlsx(workbook);
await output.save(outputPath);
console.log(JSON.stringify({ outputPath, rows: rows.length, review: rows.filter((row) => row[8] === "Review").length }));
