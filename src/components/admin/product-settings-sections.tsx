"use client";

import { useState } from "react";
import { ProductSettingsManager } from "./product-settings-manager";
import { ProductPricingSettingsManager } from "./product-pricing-settings-manager";
import { ProductInventorySettingsManager } from "./product-inventory-settings-manager";

export function ProductSettingsSections({ attributeSettings, inventorySettings, pricingSettings, selectedSection }: {
  attributeSettings: React.ComponentProps<typeof ProductSettingsManager>;
  inventorySettings: React.ComponentProps<typeof ProductInventorySettingsManager>;
  pricingSettings: React.ComponentProps<typeof ProductPricingSettingsManager>;
  selectedSection?: string;
}) {
  const [section, setSection] = useState<"attributes" | "pricing" | "inventory">(selectedSection === "pricing" ? "pricing" : selectedSection === "inventory" ? "inventory" : "attributes");
  return <>
    <div aria-label="Product settings sections" className="tab-strip" role="tablist">
      <button aria-current={section === "attributes" ? "page" : undefined} aria-selected={section === "attributes"} onClick={() => setSection("attributes")} role="tab" type="button">Product Attributes</button>
      <button aria-current={section === "pricing" ? "page" : undefined} aria-selected={section === "pricing"} onClick={() => setSection("pricing")} role="tab" type="button">Pricing</button>
      <button aria-current={section === "inventory" ? "page" : undefined} aria-selected={section === "inventory"} onClick={() => setSection("inventory")} role="tab" type="button">Inventory</button>
    </div>
    {section === "pricing" ? <ProductPricingSettingsManager {...pricingSettings} /> : section === "inventory" ? <ProductInventorySettingsManager {...inventorySettings} /> : <ProductSettingsManager {...attributeSettings} />}
  </>;
}
