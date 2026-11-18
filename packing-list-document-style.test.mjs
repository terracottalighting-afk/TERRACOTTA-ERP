import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("packing list document uses the linked shipment dashboard header", () => {
  const router = read("src/app/erp-router.tsx");

  assert.match(
    router,
    /activeModule === "shipment-create" \|\|[\s\S]*?activeModule === "shipment-detail" \|\|[\s\S]*?activeModule === "packing-list-document"[\s\S]*?eyebrow: "ERP Dashboard",[\s\S]*?title: "Shipment Dashboard"/,
  );
  assert.match(
    router,
    /workspaceHeader\.eyebrow === "ERP Dashboard"[\s\S]*?<Link className="eyebrow workspace-header-link" href="\/">ERP Dashboard<\/Link>/,
  );
});

test("packing list metadata and address contents use regular font weight", () => {
  const page = read("src/components/shipping/packing-list-document-page.tsx");
  const styles = read("src/app/globals.css");

  assert.match(page, /className="quote-document packing-list-document"/);
  assert.match(
    styles,
    /\.packing-list-document \.quote-document-header dd,[\s\S]*?\.packing-list-document \.quote-document-addresses strong \{ font-weight: 400; \}/,
  );
});
