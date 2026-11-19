import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { allPackingLinesHaveWarehouseLocations } from "./src/lib/packing-list-allocation.ts";
import { validateShipmentAllocationForm } from "./src/components/shipping/shipment-allocation-validation.ts";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

const allocationForm = (inputs) => ({ querySelectorAll: () => inputs });
const allocationInput = ({ boxId, remaining = 1, sku = "TEST-SKU", value }) => ({
  dataset: {
    packingBoxId: boxId,
    remainingQuantity: String(remaining),
    shipmentLineId: "line-1",
    sku,
  },
  value: String(value),
});

test("shipment allocation cannot exceed remaining item quantity", () => {
  const result = validateShipmentAllocationForm(
    allocationForm([allocationInput({ boxId: "box-1", value: 2 })]),
  );

  assert.equal(result.hasAllocation, true);
  assert.match(result.error, /cannot exceed its remaining quantity of 1/);
});

test("every required box uses the same quantity within remaining quantity", () => {
  const result = validateShipmentAllocationForm(
    allocationForm([
      allocationInput({ boxId: "box-1", remaining: 3, value: 2 }),
      allocationInput({ boxId: "box-2", remaining: 3, value: 1 }),
    ]),
  );

  assert.equal(result.hasAllocation, true);
  assert.match(result.error, /same quantity for every required box/);
});

test("draft packing-list rows show box and warehouse-location counts", () => {
  const page = read("src/components/shipping/shipment-create-page.tsx");
  const table = read("src/components/shipping/draft-packing-list-table.tsx");

  assert.match(page, /const draftPackingListLines = \(packingLines \?\? \[\]\)\.map/);
  assert.match(page, /boxCount: details\.reduce\(\(sum, detail\) => sum \+ detail\.quantity, 0\)/);
  assert.match(page, /locationCount: new Set\(/);
  assert.match(page, /<DraftPackingListTable lines=\{draftPackingListLines\} \/>/);
  assert.match(table, /<th>Packing Boxes<\/th>/);
  assert.match(table, /<th>Warehouse Locations<\/th>/);
  assert.match(table, /quantityFormatter\.format\(line\.boxCount\)/);
  assert.match(table, /quantityFormatter\.format\(line\.locationCount\)/);
});

test("draft packing-list rows expand to box and location details", () => {
  const table = read("src/components/shipping/draft-packing-list-table.tsx");

  assert.match(table, /aria-expanded=\{expanded\}/);
  assert.match(table, /toggleLine\(line\.id\)/);
  assert.match(table, /className="draft-packing-list-detail-row"/);
  assert.match(table, /<th>Box<\/th>/);
  assert.match(table, /<th>Box Quantity<\/th>/);
  assert.match(table, /<th>Warehouse<\/th>/);
  assert.match(table, /<th>Location<\/th>/);
});

test("shipment header reminder only appears when carrier or tracking is missing", () => {
  const page = read("src/components/shipping/shipment-create-page.tsx");

  assert.match(page, /const missingCarrier = !shipment\?\.carrier\?\.trim\(\)/);
  assert.match(page, /const missingMasterTrackingNumber = !shipment\?\.master_tracking_number\?\.trim\(\)/);
  assert.match(page, /\{missingCarrier \|\| missingMasterTrackingNumber \? \(/);
  assert.match(page, /missingCarrier && missingMasterTrackingNumber[\s\S]*?"both Carrier and Master Tracking No\."/);
});

test("pending shipment confirmation offers complete draft cancellation", () => {
  const page = read("src/components/shipping/shipment-create-page.tsx");
  const button = read("src/components/shipping/cancel-shipment-button.tsx");
  const router = read("src/app/erp-router.tsx");

  assert.match(page, /shipment\.status === "pending" \|\| shipment\.status === "in_progress"/);
  assert.match(page, /<CancelShipmentButton[\s\S]*?cancelAction=\{cancelPendingShipmentAction\}/);
  assert.match(button, /Cancel Shipment/);
  assert.match(button, /window\.confirm/);
  assert.match(router, /async function cancelPendingShipmentAction\(formData: FormData\)/);
  assert.match(router, /\.from\("packing_list"\)[\s\S]*?\.delete\(\)[\s\S]*?\.in\("status", \["draft", "released"\]\)/);
  assert.match(router, /\.from\("freight_shipment"\)[\s\S]*?\.delete\(\)[\s\S]*?\.in\("status", \["pending", "in_progress"\]\)/);
  assert.match(router, /redirect\(`\/\?module=orders&order=\$\{orderId\}`\)/);
  assert.match(router, /cancelPendingShipmentAction=\{cancelPendingShipmentAction\}/);
});

test("shipping preparation download requires every item to have a warehouse location", () => {
  const lines = [{ id: "line-a" }, { id: "line-b" }];
  assert.equal(
    allPackingLinesHaveWarehouseLocations(lines, [
      {
        boxQuantityShipped: 1,
        packingListLineId: "line-a",
        warehouseId: "warehouse-a",
        warehouseLocationId: "location-a",
      },
    ]),
    false,
  );
  assert.equal(
    allPackingLinesHaveWarehouseLocations(lines, [
      {
        boxQuantityShipped: 1,
        packingListLineId: "line-a",
        warehouseId: "warehouse-a",
        warehouseLocationId: "location-a",
      },
      {
        boxQuantityShipped: 1,
        packingListLineId: "line-b",
        warehouseId: "warehouse-b",
        warehouseLocationId: "location-b",
      },
    ]),
    true,
  );
});

test("shipping preparation link prompts for missing allocations", () => {
  const page = read("src/components/shipping/shipment-create-page.tsx");
  const link = read("src/components/shipping/shipping-preparation-list-link.tsx");
  const styles = read("src/app/globals.css");
  const preparationPage = read(
    "src/components/shipping/shipping-preparation-packing-list-page.tsx",
  );

  assert.match(page, /<ShippingPreparationListLink/);
  assert.match(page, /canDownload=\{canDownloadShippingPreparationList\}/);
  assert.match(link, /Download Shipping Preparation List/);
  assert.match(link, /window\.alert/);
  assert.match(link, /Allocate warehouse locations for all shipment items/);
  assert.match(
    styles,
    /\.packing-list-draft-link\s*{[^}]*color:\s*var\(--accent\);[^}]*font-size:\s*13px;[^}]*text-decoration:\s*underline;/s,
  );
  assert.match(preparationPage, /if \(!allItemsHaveLocations\)/);
  assert.match(preparationPage, /Allocate Warehouse Locations/);
});

test("shipping preparation page uses shipment dashboard header and contained item layout", () => {
  const router = read("src/app/erp-router.tsx");
  const page = read(
    "src/components/shipping/shipping-preparation-packing-list-page.tsx",
  );
  const styles = read("src/app/globals.css");

  assert.match(
    router,
    /activeModule === "shipping-preparation-packing-list"[\s\S]*?eyebrow: "ERP Dashboard"[\s\S]*?title: "Shipment Dashboards"/,
  );
  assert.match(
    page,
    /className="quote-document-table warehouse-preparation-table"/,
  );
  assert.match(
    page,
    /href=\{`\/\?module=shipment-create&order=\$\{packingList\.sales_order_id\}&shipment=\$\{packingList\.freight_shipment_id\}&shipment_mode=create&shipment_edit=all`\}/,
  );
  assert.match(page, />\s*Back to Create Shipment\s*<\/Link>/);
  assert.doesNotMatch(page, />\s*Back to Pending Shipment\s*<\/Link>/);
  assert.match(
    router,
    /shipmentMode=\{params\.shipment_mode\}/,
  );
  assert.match(
    read("src/components/shipping/shipment-create-page.tsx"),
    /const resumeCreation = shipmentMode === "create" && Boolean\(shipment\)/,
  );
  assert.match(
    read("src/components/shipping/shipment-create-page.tsx"),
    /\{shipment && !resumeCreation \? \(/,
  );
  assert.match(
    read("src/components/shipping/shipment-create-page.tsx"),
    /\{\(!shipment \|\| resumeCreation\) && canCreateShipment \? \(/,
  );
  assert.match(
    read("src/components/shipping/shipment-create-page.tsx"),
    /name="replacement_shipment_id"[\s\S]*?name="replacement_packing_list_id"/,
  );
  assert.match(
    read("src/components/shipping/shipment-create-page.tsx"),
    /resumedQuantityByOrderLineAndBalance\.get\([\s\S]*?`\$\{line\.id\}:\$\{balance\.id\}`/,
  );
  assert.match(
    router,
    /replacementPackingList\.sales_order_id !== orderId[\s\S]*?\.from\("packing_list"\)[\s\S]*?\.delete\(\)[\s\S]*?\.from\("freight_shipment"\)[\s\S]*?\.delete\(\)/,
  );
  assert.match(
    styles,
    /\.warehouse-preparation-table\s*{\s*table-layout:\s*fixed;/,
  );
  assert.match(
    styles,
    /\.warehouse-preparation-table th,[\s\S]*?overflow-wrap:\s*anywhere;[\s\S]*?white-space:\s*normal;/,
  );
  assert.match(
    styles,
    /\.warehouse-preparation-table th:nth-child\(7\)\s*{\s*width:\s*17%;/,
  );
});

test("new shipment form places items before freight carrier and tracking", () => {
  const page = read("src/components/shipping/shipment-create-page.tsx");
  const styles = read("src/app/globals.css");
  const newShipmentForm = page.slice(
    page.indexOf("(!shipment || resumeCreation) && canCreateShipment"),
  );
  const itemsIndex = newShipmentForm.indexOf("<legend>Items to Ship</legend>");
  const freightIndex = newShipmentForm.indexOf(
    "<legend>Freight Carrier and Tracking</legend>",
  );
  const documentsIndex = newShipmentForm.indexOf(
    "<legend>Shipping Documents</legend>",
  );

  assert.ok(itemsIndex >= 0);
  assert.ok(freightIndex > itemsIndex);
  assert.ok(documentsIndex > freightIndex);
  assert.doesNotMatch(newShipmentForm, /<legend>Shipment Header<\/legend>/);
  assert.doesNotMatch(page, />Pick locations<\/span>/i);
  assert.match(page, />Allocate Qty and Locations<\/span>/);
  assert.match(
    page,
    /className="detail-section order-address-section shipment-create-summary"/,
  );
  assert.match(
    styles,
    /\.shipment-create-summary\s*{[^}]*margin-inline:\s*18px;/s,
  );
});

test("items section can create the allocated-only shipping preparation list", () => {
  const page = read("src/components/shipping/shipment-create-page.tsx");
  const preparationButton = read(
    "src/components/shipping/shipping-preparation-submit-button.tsx",
  );
  const shipmentButton = read(
    "src/components/shipping/shipment-submit-button.tsx",
  );
  const allocationValidation = read(
    "src/components/shipping/shipment-allocation-validation.ts",
  );
  const router = read("src/app/erp-router.tsx");
  const styles = read("src/app/globals.css");

  assert.match(page, /<ShippingPreparationSubmitButton \/>/);
  assert.match(preparationButton, /name="shipment_creation_destination"/);
  assert.match(preparationButton, /value="preparation_list"/);
  assert.match(page, /className="form-actions shipping-prepare-list-actions"/);
  assert.match(preparationButton, /className="text-action text-action--button shipping-prepare-list-link"/);
  assert.match(preparationButton, />\s*Download Shipping Prepare List\s*<\/button>/);
  assert.match(preparationButton, /validateShipmentAllocationForm\(form\)/);
  assert.match(shipmentButton, /validateShipmentAllocationForm\(event\.currentTarget\.form\)/);
  assert.match(preparationButton, /event\.preventDefault\(\)/);
  assert.match(
    preparationButton,
    /dialogRef\.current\?\.showModal\(\)/,
  );
  assert.doesNotMatch(preparationButton, /window\.alert/);
  assert.match(
    preparationButton,
    /Allocate a quantity and warehouse location for at least one item[\s\S]*?Shipping Preparation List\./,
  );
  assert.match(page, /data-remaining-quantity=\{\s*line\.remainingQuantity\s*\}/);
  assert.match(page, /max=\{Math\.min\([\s\S]*?balance\.quantity_available[\s\S]*?line\.remainingQuantity/);
  assert.match(allocationValidation, /quantity > line\.remaining/);
  assert.match(allocationValidation, /quantity !== boxQuantities\[0\]/);
  assert.match(page, /className="fieldset-note shipping-prepare-list-note"/);
  assert.match(styles, /\.text-action--button\.shipping-prepare-list-link\s*{[^}]*color:\s*var\(--accent\);[^}]*font-size:\s*12px;/s);
  assert.match(styles, /\.shipping-prepare-list-actions\s*{[^}]*align-items:\s*baseline;[^}]*flex-wrap:\s*nowrap;[^}]*margin-top:\s*10px;/s);
  assert.match(styles, /\.shipping-prepare-list-actions \.shipping-prepare-list-note\s*{[^}]*margin:\s*0;/s);
  assert.match(
    page,
    /Includes only items with a selected quantity and warehouse\s+location\./,
  );
  assert.match(
    router,
    /const creationDestination = textValue\([\s\S]*?"shipment_creation_destination"/,
  );
  assert.match(
    router,
    /creationDestination === "preparation_list"[\s\S]*?`\/\?module=shipping-preparation-packing-list&preparation_packing_list=\$\{packingList\.id\}`/,
  );
  assert.match(
    router,
    /const selectedLines = orderLines\.flatMap[\s\S]*?return quantity > 0 \? \[\{ \.\.\.inventory, quantity \}\] : \[\]/,
  );
});
