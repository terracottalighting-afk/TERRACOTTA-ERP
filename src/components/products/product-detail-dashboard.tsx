"use client";

import Link from "next/link";
import { useEffect, useState, type MouseEvent } from "react";
import { StatusBadge } from "@/components/ui";
import { isDemolishedBalance, isUnassignedInventoryBalance } from "@/lib/inventory-quantity";
import { formatBodyDimensions, type BodyDimensionUnit } from "@/lib/product-body-dimensions";
import { bulbBaseLabel } from "@/lib/product-bulb-base";
import { channelImageFileNames, latestSpecSheetName, type ProductChannelData } from "@/lib/product-channel-data";
import { summarizeProductFinishes, type ProductFinishDetail } from "@/lib/product-finish-details";
import { hangingRodDiameterLabel, hangingRodLabel, type HangingRod } from "@/lib/product-hanging-rods";
import { formatInchLength } from "@/lib/product-hanging-length";
import { canopyParts } from "@/lib/product-canopy-dimensions";
import {
  dateLabel,
  fileSizeLabel,
  label,
  money,
  numberFormatter,
} from "@/lib/formatters";
import { ProductDetailPartsTable } from "./product-detail-parts-table";
import { ProductDocumentsContent, type ProductDocument } from "./product-documents-content";
import { ProductVendorRows } from "./product-vendor-rows";

type ProductImageCategory = "stock" | "detail" | "lifestyle" | "drawing" | "other";

type ProductDetailPartRow = {
  component_name: string;
  component_product_id: string;
  component_sellability_status: string;
  component_sku: string;
  component_status: string;
  id: string;
  is_required: boolean;
  next_incoming_eta: string | null;
  notes: string | null;
  on_hand_quantity: number | null;
  part_name: string | null;
  product_type_name: string | null;
  sellable_quantity: number | null;
};

type ProductUsedInParent = ProductDetailPartRow & {
  parent_name: string;
  parent_product_id: string;
  parent_sku: string;
};

type ProductVendor = {
  id: string;
  lead_time_days: number | null;
  minimum_order_quantity: number | null;
  unit_cost: number;
  currency: string;
  updated_at: string;
  vendor_id: string;
  vendor_item_number: string;
  vendor_name: string;
};

type ProductPackingBox = {
  box_height: number | null;
  box_label: string | null;
  box_length: number | null;
  box_sequence: number;
  box_width: number | null;
  cbm: number | null;
  gross_weight: number | null;
  id: string;
  inch_volume: number | null;
  is_required_for_sale: boolean;
  net_weight: number | null;
};

type ProductInventoryBalance = {
  box_label: string | null;
  box_sequence: number | null;
  id: string;
  inventory_condition: string;
  zone_code: string | null;
  aisle_code: string | null;
  location_code: string;
  quantity_allocated: number;
  quantity_available: number;
  quantity_on_hand: number;
  warehouse_name: string;
};

type ProductImage = {
  display_name: string | null;
  file_size: number | null;
  id: string;
  image_category: ProductImageCategory;
  is_default_thumbnail: boolean;
  original_file_name: string;
  public_url: string;
  uploaded_at: string;
};

type ProductSpecAttribute = {
  attribute_name: string;
  attribute_value: string;
  unit: string | null;
};

type ProductHangingConfig = {
  canopy_detail: string | null;
  chain_length: string | null;
  downrod_included: boolean | null;
  mounting_type: string | null;
  notes: string | null;
  rod_length: string | null;
  rods: HangingRod[];
  wire_length: string | null;
};

type ProductDetailDashboardProduct = {
  channelData: ProductChannelData | null;
  channelDataAvailable: boolean;
  body_width: number | null;
  body_depth: number | null;
  body_height: number | null;
  body_dimension_unit: string;
  brand_name: string;
  brand_logo_url: string | null;
  category_name: string | null;
  subcategory_name: string | null;
  type_name: string | null;
  collection: string | null;
  counts_toward_primary_showroom_default: boolean | null;
  currency: string;
  customer_eligibility_tag: string;
  default_price: number | null;
  default_vendor_item_number: string | null;
  imap_multiplier: number | null;
  imap_price: number | null;
  msrp_multiplier: number | null;
  msrp_price: number | null;
  non_stocking_multiplier: number | null;
  non_stocking_price: number | null;
  description: string | null;
  documents: ProductDocument[];
  finishes: string[];
  finishDetails: ProductFinishDetail[];
  hangingConfig: ProductHangingConfig | null;
  id: string;
  images: ProductImage[];
  incoming_quantity: number | null;
  inventoryBalances: ProductInventoryBalance[];
  name: string;
  materials: string[];
  next_incoming_eta: string | null;
  no_box_needed: boolean;
  pieces_per_carton: number;
  on_hand_quantity: number;
  allocated_quantity: number;
  sellable_on_hand_quantity: number;
  sold_last_90_days_shipped: number;
  sold_last_90_days_unshipped: number;
  packingBoxes: ProductPackingBox[];
  parts: ProductDetailPartRow[];
  sellability_status: string;
  sellable_quantity: number | null;
  signature_suite_name: string | null;
  design_style_name: string | null;
  sku: string;
  specAttributes: ProductSpecAttribute[];
  status: string;
  usedInParents: ProductUsedInParent[];
  vendors: ProductVendor[];
};

export function ProductDetailDashboard({
  notice,
  product,
  selectedTab,
  uploadDocumentAction,
}: {
  notice?: string;
  product: ProductDetailDashboardProduct | null;
  selectedTab: string;
  uploadDocumentAction: (formData: FormData) => Promise<void>;
}) {
  const [tabSelection, setTabSelection] = useState(() => ({
    productId: product?.id,
    serverTab: selectedTab,
    tab: selectedTab,
  }));
  const currentTab = tabSelection.productId === product?.id && tabSelection.serverTab === selectedTab
    ? tabSelection.tab
    : selectedTab;
  const setCurrentTab = (tab: string) => setTabSelection({
    productId: product?.id,
    serverTab: selectedTab,
    tab,
  });
  useEffect(() => {
    const syncTabFromUrl = () => {
      const search = new URLSearchParams(window.location.search);
      if (search.get("module") === "products" && search.get("product") === product?.id) {
        setCurrentTab(search.get("product_tab") ?? "profile");
      }
    };
    window.addEventListener("popstate", syncTabFromUrl);
    return () => window.removeEventListener("popstate", syncTabFromUrl);
  }, [product?.id, selectedTab]);

  if (!product) {
    return (
      <section className="dashboard-panel">
        <div className="form-alert">Product was not found.</div>
        <Link className="secondary-action secondary-action--light" href="/?module=products">
          Back to Product Dashboard
        </Link>
      </section>
    );
  }

  const finishSummary = summarizeProductFinishes(product.finishDetails);

  const tabs = [
    { key: "profile", label: "Profile" },
    { key: "specs", label: "Specs" },
    { key: "packing", label: "Packing / Boxes" },
    { key: "images", label: "Images" },
    { key: "inventory", label: "Inventory / Locations" },
    { key: "demolished", label: "Demolished" },
    { key: "parts", label: "Parts" },
    { key: "documents", label: "Documents" },
    { key: "channel", label: "Channel Data" },
    { key: "vendors", label: "Vendors" },
  ];
  const activeTab = tabs.some((tab) => tab.key === currentTab) ? currentTab : "profile";
  const stockedBalances = product.inventoryBalances.filter(
    (balance) => balance.quantity_on_hand !== 0 || balance.quantity_allocated !== 0 || balance.quantity_available !== 0,
  );
  const inventoryBalances = stockedBalances.filter((balance) => !isDemolishedBalance(balance));
  const unassignedBalances = inventoryBalances.filter(isUnassignedInventoryBalance);
  const unassignedQuantity = unassignedBalances.reduce((total, balance) => total + balance.quantity_on_hand, 0);
  const demolishedBalances = stockedBalances.filter(isDemolishedBalance);
  const physicalOnHand = inventoryBalances.reduce((total, balance) => total + balance.quantity_on_hand, 0);
  const physicalAvailable = inventoryBalances.reduce((total, balance) => total + balance.quantity_available, 0);
  const showCompleteSets = physicalOnHand !== product.sellable_on_hand_quantity || physicalAvailable !== Number(product.sellable_quantity ?? 0);
  const productTabHref = (tabKey: string) => `/?module=products&product=${product.id}&product_tab=${tabKey}`;
  const selectTab = (event: MouseEvent<HTMLAnchorElement>, tabKey: string) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (tabKey === activeTab) return;
    window.history.pushState(null, "", productTabHref(tabKey));
    setCurrentTab(tabKey);
  };
  const dimensionLabel = (box: ProductPackingBox) =>
    box.box_length !== null && box.box_width !== null && box.box_height !== null
      ? `${numberFormatter.format(box.box_width)} x ${numberFormatter.format(box.box_length)} x ${numberFormatter.format(box.box_height)} in`
      : "Not set";
  const mainImage = product.images.find((image) => image.is_default_thumbnail)
    ?? product.images.find((image) => image.image_category === "stock")
    ?? product.images[0];
  const channelImages = channelImageFileNames(product.images);
  const soldLast90Days = product.sold_last_90_days_shipped + product.sold_last_90_days_unshipped;
  const imageCategories: ProductImageCategory[] = ["stock", "detail", "lifestyle", "drawing", "other"];
  const normalizeSpecName = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");
  const specValue = (...names: string[]) => {
    const wantedNames = new Set(names.map(normalizeSpecName));
    const match = product.specAttributes.find((spec) => wantedNames.has(normalizeSpecName(spec.attribute_name)));

    if (!match) {
      return "Not set";
    }

    return match.unit ? `${match.attribute_value} ${match.unit}` : match.attribute_value;
  };
  const specRows = (rows: { label: string; names: string[]; format?: (value: string) => string }[]) =>
    rows.map((row) => ({
      label: row.label,
      value: row.format ? row.format(specValue(...row.names)) : specValue(...row.names),
    }));
  const canopySpec = product.specAttributes.find((spec) =>
    ["canopy dimensions", "canopy shape / size", "canopy shape and size", "canopy size"].includes(spec.attribute_name.toLowerCase()),
  );
  const legacyCanopy = canopySpec ? canopyParts(canopySpec.attribute_name, canopySpec.attribute_value) : null;

  return (
    <section className="dashboard-panel product-detail-dashboard">
      <section className="record-hero">
        <div className="product-hero-content">
          <Link className="subtle-link" href="/?module=products">
            Product Dashboard
          </Link>
          <div className="record-title-row product-title-row">
            <h2>{product.sku}</h2>
            {mainImage ? <img alt={product.name} className="product-title-thumbnail" height={56} src={mainImage.public_url} width={56} /> : null}
            <StatusBadge tone={product.status === "active" ? "good" : "warn"} value={product.status} />
            <Link className="product-status-edit-link" href={`/?module=edit-product-profile&product=${product.id}&profile_section=profile#product-lifecycle-status`}>Change Status</Link>
            <StatusBadge value={product.sellability_status} />
            {product.brand_logo_url ? <img alt={`${product.brand_name} logo`} className="product-title-brand-logo" src={product.brand_logo_url} /> : <strong className="product-title-brand">{product.brand_name}</strong>}
          </div>
          <p>{product.name}</p>
        </div>
      </section>

      {notice && !decodeURIComponent(notice).startsWith("Product document uploaded:") ? <div className="form-notice" role="status">{decodeURIComponent(notice)}</div> : null}

      <section className="metric-grid product-metric-grid">
        <div className="metric-card">
          <span>DN Base Price</span>
          <strong>{product.default_price === null ? "Not set" : money(product.default_price)}</strong>
        </div>
        <div className="metric-card">
          <span>Stock Status</span>
          <strong>
            {numberFormatter.format(product.sellable_on_hand_quantity)} / {numberFormatter.format(product.allocated_quantity)}
          </strong>
          <span>On Hand / Allocation</span>
          {showCompleteSets ? <span>Physical boxes: {numberFormatter.format(physicalOnHand)}</span> : null}
          {unassignedQuantity > 0 ? (
            <span className="stock-unassigned-count">
              Location Unassigned: {numberFormatter.format(unassignedQuantity)} {product.no_box_needed ? "units" : "boxes"}
            </span>
          ) : null}
        </div>
        <div className="metric-card">
          <span>Arriving</span>
          <strong>{numberFormatter.format(Number(product.incoming_quantity ?? 0))}</strong>
          <span>ETA: {product.next_incoming_eta ? dateLabel(product.next_incoming_eta) : "Not assigned"}</span>
        </div>
        <div className="metric-card">
          <span>Sold in Last 90 Days</span>
          <strong>{numberFormatter.format(soldLast90Days)}</strong>
          <span>{numberFormatter.format(product.sold_last_90_days_shipped)} shipped / {numberFormatter.format(product.sold_last_90_days_unshipped)} not shipped</span>
        </div>
      </section>

      <nav className="tab-nav" aria-label="Product detail tabs">
        {tabs.map((tab) => (
          <Link aria-current={activeTab === tab.key ? "page" : undefined} href={productTabHref(tab.key)} key={tab.key} onClick={(event) => selectTab(event, tab.key)}>
            {tab.label}
          </Link>
        ))}
      </nav>

      {activeTab === "profile" ? (
        <section className="detail-section">
          <div className="two-column-grid">
            <div className="info-card">
              <div className="card-heading">
                <h3>Product Profile</h3>
                <Link className="text-action" href={`/?module=edit-product-profile&product=${product.id}&profile_section=profile`}>
                  Edit
                </Link>
              </div>
              <dl className="detail-list">
                <div>
                  <dt>SKU</dt>
                  <dd>{product.sku}</dd>
                </div>
                <div>
                  <dt>Name</dt>
                  <dd>{product.name}</dd>
                </div>
                <div>
                  <dt>Brand</dt>
                  <dd>{product.brand_name}</dd>
                </div>
                <div>
                  <dt>Style / Suite</dt>
                  <dd>{product.signature_suite_name ?? "Not set"}</dd>
                </div>
                <div>
                  <dt>Design Style</dt>
                  <dd>{product.design_style_name ?? "Not set"}</dd>
                </div>
                <div>
                  <dt>Collection / Family</dt>
                  <dd>{product.collection ?? "Not set"}</dd>
                </div>
                <div>
                  <dt>Product Category</dt>
                  <dd>{product.category_name ?? "Not set"}</dd>
                </div>
                <div><dt>Subcategory</dt><dd>{product.subcategory_name ?? "Not set"}</dd></div>
                <div><dt>Product Type</dt><dd>{product.type_name ?? "Not set"}</dd></div>
                <div>
                  <dt>Main Materials</dt>
                  <dd>{product.materials.length ? product.materials.join(", ") : "Not set"}</dd>
                </div>
                <div>
                  <dt>Eligibility</dt>
                  <dd>{label(product.customer_eligibility_tag)}</dd>
                </div>
                <div>
                  <dt>Primary Showroom Count</dt>
                  <dd>{product.counts_toward_primary_showroom_default === false ? "Excluded" : "Included"}</dd>
                </div>
              </dl>
            </div>
            <div className="info-card">
              <div className="card-heading">
                <h3>Pricing / Finish</h3>
                <Link className="text-action" href={`/?module=edit-product-pricing-finishes&product=${product.id}`}>
                  Edit
                </Link>
              </div>
              <dl className="detail-list">
                <div>
                  <dt>DN Base Price</dt>
                  <dd>{product.default_price === null ? "Not set" : money(product.default_price)}</dd>
                </div>
                <div>
                  <dt>IMAP</dt>
                  <dd>{product.imap_price === null ? "Not set" : money(product.imap_price)}</dd>
                </div>
                <div>
                  <dt>MSRP</dt>
                  <dd>{product.msrp_price === null ? "Not set" : money(product.msrp_price)}</dd>
                </div>
                <div>
                  <dt>Non-Stocking Price</dt>
                  <dd>{product.non_stocking_price === null ? "Not set" : money(product.non_stocking_price)}</dd>
                </div>
                <div>
                  <dt>Currency</dt>
                  <dd>{product.currency}</dd>
                </div>
                <div>
                  <dt>IMAP Multiplier</dt>
                  <dd>{product.imap_multiplier ?? "Not set"}</dd>
                </div>
                <div>
                  <dt>MSRP Multiplier</dt>
                  <dd>{product.msrp_multiplier ?? "Not set"}</dd>
                </div>
                <div>
                  <dt>Non-Stocking Multiplier</dt>
                  <dd>{product.non_stocking_multiplier ?? "Not set"}</dd>
                </div>
                <div>
                  <dt>Finishes</dt>
                  <dd>{product.finishes.length > 0 ? product.finishes.join(", ") : "Not set"}</dd>
                </div>
              </dl>
            </div>
          </div>
          <div className="info-card">
            <div className="card-heading">
              <h3>Description</h3>
              <Link className="text-action" href={`/?module=edit-product-description&product=${product.id}`}>
                Edit
              </Link>
            </div>
            <p className="long-text">{product.description ?? "No product description saved yet."}</p>
          </div>
        </section>
      ) : null}

      {activeTab === "specs" ? (
        <section className="detail-section">
          <div className="two-column-grid">
            <div className="info-card">
              <div className="card-heading">
                <h3>Dimensions and Weight</h3>
                <a className="text-action" href={`/?module=edit-product-specs&product=${product.id}&spec_section=dimensions`}>
                  Edit
                </a>
              </div>
              <dl className="detail-list">
                <div>
                  <dt>Body Dimension</dt>
                  <dd>{product.body_width !== null && product.body_depth !== null && product.body_height !== null
                    ? formatBodyDimensions({ width: product.body_width, depth: product.body_depth, height: product.body_height, unit: product.body_dimension_unit as BodyDimensionUnit })
                    : product.specAttributes.find((spec) => ["body dimension", "body dimensions", "body size"].includes(spec.attribute_name.toLowerCase()))?.attribute_value ?? "Not set"}</dd>
                </div>
                {product.body_width !== null && product.body_depth !== null && product.body_height !== null ? ([
                  ["Width", product.body_width],
                  ["Depth", product.body_depth],
                  ["Height", product.body_height],
                ] as const).map(([fieldLabel, value]) => (
                  <div key={fieldLabel}>
                    <dt>{fieldLabel}</dt>
                    <dd>{value} {product.body_dimension_unit === "in" ? "in" : product.body_dimension_unit}</dd>
                  </div>
                )) : null}
                {specRows([
                  { label: "Shade Dimension", names: ["shade dimension", "shade dimensions", "shade size"] },
                  { label: "Net Weight", names: ["net weight", "product net weight"] },
                ]).map((row) => (
                  <div key={row.label}>
                    <dt>{row.label}</dt>
                    <dd>{row.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="info-card">
              <div className="card-heading">
                <h3>Electrical / Bulbs</h3>
                <a className="text-action" href={`/?module=edit-product-specs&product=${product.id}&spec_section=electrical`}>
                  Edit
                </a>
              </div>
              <dl className="detail-list">
                {specRows([
                  { label: "Max Wattage", names: ["max wattage", "maximum wattage"] },
                  { label: "Voltage", names: ["voltage"] },
                  { label: "Bulb Base", names: ["socket type", "bulb base"], format: bulbBaseLabel },
                  { label: "Number of Bulbs", names: ["number of bulbs", "bulb count"] },
                  { label: "Bulb Category", names: ["bulb category"] },
                  { label: "Bulb Type", names: ["bulb type", "bulb types"] },
                  {
                    label: "Max Bulbs Wattage",
                    names: ["max bulbs wattage", "max bulb wattage", "maximum bulbs wattage", "max bulb voltage", "maximum bulb voltage"],
                  },
                  { label: "Bulbs Included", names: ["bulbs included", "bulb included"] },
                ]).map((row) => (
                  <div key={row.label}>
                    <dt>{row.label}</dt>
                    <dd>{row.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>

          <div className="two-column-grid">
            <div className="info-card">
              <div className="card-heading">
                <h3>Hanging / Suspension</h3>
                <a className="text-action" href={`/?module=edit-product-specs&product=${product.id}&spec_section=hanging`}>
                  Edit
                </a>
              </div>
              <dl className="detail-list">
                <div>
                  <dt>Suspension Type</dt>
                  <dd>{product.hangingConfig?.mounting_type ?? "Not set"}</dd>
                </div>
                <div>
                  <dt>Sloped Ceiling Compatible</dt>
                  <dd>{product.channelData?.sloped_ceiling_compatible === true ? "Yes" : product.channelData?.sloped_ceiling_compatible === false ? "No" : "Not set"}</dd>
                </div>
                {["Chain Hung", "Rod Hung", "Cable Hung"].includes(product.hangingConfig?.mounting_type ?? "") ? <>
                  <div><dt>Min Height</dt><dd>{product.channelData?.min_height_in == null ? "Not set" : `${product.channelData.min_height_in} in`}</dd></div>
                  <div><dt>Max Height</dt><dd>{product.channelData?.max_height_in == null ? "Not set" : `${product.channelData.max_height_in} in`}</dd></div>
                </> : null}
                {["Chain Hung", "Rod Hung", "Cable Hung"].includes(product.hangingConfig?.mounting_type ?? "") ? <div>
                  <dt>Wire Length</dt>
                  <dd>{formatInchLength(product.hangingConfig?.wire_length ?? specValue("wire length"))}</dd>
                </div> : null}
                {product.hangingConfig?.mounting_type === "Chain Hung" ? <div>
                  <dt>Chain Length</dt>
                  <dd>{formatInchLength(product.hangingConfig?.chain_length ?? specValue("chain length"))}</dd>
                </div> : null}
                {product.hangingConfig?.mounting_type === "Rod Hung" ? <div>
                  <dt>Rod Length / Sizes</dt>
                  <dd>{hangingRodLabel(product.hangingConfig?.rods ?? []) ?? product.hangingConfig?.rod_length ?? specValue("rod sizes", "rod pieces", "rods included")}</dd>
                </div> : null}
                {product.hangingConfig?.mounting_type === "Rod Hung" ? <div>
                  <dt>Rod Diameter</dt>
                  <dd>{hangingRodDiameterLabel(product.hangingConfig?.rods ?? []) ?? "Not set"}</dd>
                </div> : null}
                <div>
                  <dt>Canopy Shape</dt>
                  <dd>{product.hangingConfig?.canopy_detail ?? legacyCanopy?.shape ?? specValue("canopy shape", "canopy detail")}</dd>
                </div>
                <div>
                  <dt>Canopy Dimensions</dt>
                  <dd>{legacyCanopy ? `${legacyCanopy.dimensions}${canopySpec?.unit ? ` ${canopySpec.unit}` : ""}` : "Not set"}</dd>
                </div>
                <div>
                  <dt>Mounting Type</dt>
                  <dd>{specValue("mounting type", "suspension system", "suspension type")}</dd>
                </div>
                <div>
                  <dt>Hanging Notes</dt>
                  <dd>{product.hangingConfig?.notes ?? "Not set"}</dd>
                </div>
              </dl>
            </div>
            <div className="info-card">
              <div className="card-heading">
                <h3>Integrated LED</h3>
                <a className="text-action" href={`/?module=edit-product-specs&product=${product.id}&spec_section=led`}>
                  Edit
                </a>
              </div>
              <dl className="detail-list">
                {specRows([
                  { label: "Integrated LED", names: ["integrated led", "integrated led fixture"] },
                  { label: "Dimmable", names: ["dimmable"] },
                  { label: "Dimmer Type", names: ["dimmer type"] },
                  { label: "Color Temperature", names: ["color temperature", "kelvin"] },
                  { label: "Lumen", names: ["lumen", "lumens"] },
                ]).map((row) => (
                  <div key={row.label}>
                    <dt>{row.label}</dt>
                    <dd>{row.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>

          <div className="info-card">
            <div className="card-heading">
              <h3>Safety / Identifiers</h3>
              <a className="text-action" href={`/?module=edit-product-specs&product=${product.id}&spec_section=safety`}>
                Edit
              </a>
            </div>
            <dl className="detail-list">
              {specRows([
                { label: "Dry Rated", names: ["dry rated"] },
                { label: "Damp Rated", names: ["damp rated"] },
                { label: "Safety Rating", names: ["safety rating", "safety rate", "ul etl"] },
                { label: "UPC Code", names: ["upc", "upc code"] },
                { label: "HS Code", names: ["hs code", "harmonized system code", "harmonized code"] },
              ]).map((row) => (
                <div key={row.label}>
                  <dt>{row.label}</dt>
                  <dd>{row.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      ) : null}

      {activeTab === "images" ? (
        <section className="detail-section">
          <section className="list-header-panel list-header-panel--compact">
            <span>{numberFormatter.format(product.images.length)} product images</span>
            <div className="list-actions">
              <Link className="primary-action" href={`/?module=edit-product-images&product=${product.id}`}>
                Add Image
              </Link>
            </div>
          </section>
          {product.images.length === 0 ? <div className="empty-state">No product images uploaded yet.</div> : null}
          {imageCategories.map((category) => {
            const categoryImages = product.images.filter((image) => image.image_category === category);

            if (categoryImages.length === 0) {
              return null;
            }

            return (
              <div className="info-card" key={category}>
                <div className="section-title section-title--plain">
                  <strong>{label(category)} Images</strong>
                  <div className="section-title-actions">
                    <span>{categoryImages.length}</span>
                    <Link className="text-action" href={`/?module=edit-product-images&product=${product.id}&image_category=${category}`}>
                      Edit
                    </Link>
                  </div>
                </div>
                <div className="image-gallery-grid">
                  {categoryImages.map((image) => (
                    <article className="image-tile" key={image.id}>
                      <div className="image-preview-frame">
                        <img alt={image.display_name ?? image.original_file_name} src={image.public_url} />
                      </div>
                      <div className="image-tile-body">
                        <div className="image-tile-title">
                          <strong>{image.display_name ?? image.original_file_name}</strong>
                          {image.is_default_thumbnail ? <StatusBadge tone="primary" value="Default Thumbnail" /> : null}
                        </div>
                        <span>{image.original_file_name}</span>
                        <span>{fileSizeLabel(image.file_size)}</span>
                        <span>{dateLabel(image.uploaded_at.slice(0, 10))}</span>
                        <a className="table-link" href={image.public_url} rel="noreferrer" target="_blank">
                          Open image
                        </a>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            );
          })}
        </section>
      ) : null}

      {activeTab === "documents" ? (
        <ProductDocumentsContent documents={product.documents} productId={product.id} uploadAction={uploadDocumentAction} />
      ) : null}

      {activeTab === "vendors" ? <ProductVendorRows productId={product.id} vendors={product.vendors} /> : null}

      {activeTab === "inventory" ? (
        <section className="detail-section">
          {unassignedBalances.length > 0 ? (
            <div className="inventory-unassigned-warning" role="status">
              <strong>Location Unassigned:</strong> {unassignedBalances.map((balance) => `${balance.box_sequence ? `Box ${balance.box_sequence}: ` : ""}${numberFormatter.format(balance.quantity_on_hand)}`).join(", ")} units have no assigned physical location. {unassignedBalances.some((balance) => balance.inventory_condition === "regular") ? "Regular units are available for sales and allocations." : "These units are on hold."}
            </div>
          ) : null}
          <section className="list-header-panel list-header-panel--compact">
            <span>{numberFormatter.format(inventoryBalances.length)} inventory balances</span>
            <div className="list-actions">
              <Link className="text-action" href={`/?module=edit-product-inventory&product=${product.id}`}>
                Edit Inventory
              </Link>
            </div>
          </section>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Box</th>
                  <th>Warehouse</th>
                  <th>Zone</th>
                  <th>Aisle</th>
                  <th>Section</th>
                  <th>Condition</th>
                  <th>On Hand</th>
                  <th>Allocated</th>
                  <th>Available</th>
                </tr>
              </thead>
              <tbody>
                {inventoryBalances.length === 0 ? (
                  <tr>
                    <td colSpan={9}>No inventory balances found.</td>
                  </tr>
                ) : (
                  inventoryBalances.map((balance) => (
                    <tr
                      className={isUnassignedInventoryBalance(balance) ? "product-inventory-row--unassigned" : balance.zone_code?.trim().toUpperCase() === "QUARANTINE ZONE" ? "product-inventory-row--quarantine" : undefined}
                      key={balance.id}
                    >
                      <td>
                        {balance.box_sequence
                          ? `Box ${balance.box_sequence}${balance.box_label ? ` / ${balance.box_label}` : ""}`
                          : "Unassigned to box"}
                      </td>
                      <td>{balance.warehouse_name}</td>
                      <td>{balance.zone_code ?? "Not assigned"}</td>
                      <td>{balance.aisle_code ?? "Not assigned"}</td>
                      <td>{isUnassignedInventoryBalance(balance) ? "Location Unassigned" : balance.location_code}</td>
                      <td>{label(balance.inventory_condition)}</td>
                      <td>{numberFormatter.format(balance.quantity_on_hand)}</td>
                      <td>{numberFormatter.format(balance.quantity_allocated)}</td>
                      <td>{numberFormatter.format(balance.quantity_available)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {activeTab === "demolished" ? (
        <section className="detail-section">
          <section className="list-header-panel list-header-panel--compact">
            <span>{numberFormatter.format(demolishedBalances.length)} demolished balances</span>
          </section>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Box</th>
                  <th>Warehouse</th>
                  <th>Zone</th>
                  <th>Aisle</th>
                  <th>Section</th>
                  <th>Condition</th>
                  <th>Disposed</th>
                </tr>
              </thead>
              <tbody>
                {demolishedBalances.length === 0 ? (
                  <tr><td colSpan={7}>No demolished items found.</td></tr>
                ) : demolishedBalances.map((balance) => (
                  <tr className="product-inventory-row--demolished" key={balance.id}>
                    <td>{balance.box_sequence
                      ? `Box ${balance.box_sequence}${balance.box_label ? ` / ${balance.box_label}` : ""}`
                      : "Unassigned to box"}</td>
                    <td>{balance.warehouse_name}</td>
                    <td>{balance.zone_code ?? "Not assigned"}</td>
                    <td>{balance.aisle_code ?? "Not assigned"}</td>
                    <td>{balance.location_code}</td>
                    <td>{label(balance.inventory_condition)}</td>
                    <td>{numberFormatter.format(balance.quantity_on_hand)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {activeTab === "parts" ? (
        <section className="detail-section">
          <ProductDetailPartsTable parts={product.parts} productId={product.id} />
          {product.usedInParents.length > 0 ? (
            <div className="info-card">
              <div className="card-heading">
                <h3>This Part Is Used In</h3>
                <Link className="text-action" href={`/?module=edit-product-parts&product=${product.id}`}>
                  Edit Links
                </Link>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Parent SKU</th>
                      <th>Parent Product</th>
                      <th>Part Name</th>
                      <th>Product Type</th>
                      <th>Required</th>
                      <th>Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {product.usedInParents.map((part) => (
                      <tr key={part.id}>
                        <td>
                          <Link className="table-link" href={`/?module=products&product=${part.parent_product_id}`}>
                            {part.parent_sku}
                          </Link>
                        </td>
                        <td>{part.parent_name}</td>
                        <td>{part.part_name ?? part.component_name}</td>
                        <td>{part.product_type_name ?? "Not classified"}</td>
                        <td>{part.is_required ? "Yes" : "No"}</td>
                        <td>{part.notes ?? "Not set"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {activeTab === "channel" ? (
        <section className="detail-section">
          <div className="section-title section-title--plain"><strong>Channel Data</strong></div>
          {!product.channelDataAvailable ? <div className="form-alert">Channel Data is not available yet. Run the product channel data migration first.</div> : null}
          <div className="two-column-grid">
            {[
              { key: "catalog", title: "Catalog & Search", rows: [["Base Item Number", product.channelData?.base_item_number], ["Short Description", product.channelData?.short_description], ["Keywords", product.channelData?.keywords], ["Compatible Items", product.channelData?.compatible_items]] },
              { key: "media", title: "Media & Documents", rows: [["Stocking Images", channelImages.stock], ["Detail Images", channelImages.detail], ["Lifestyle Images", channelImages.lifestyle], ["Spec Sheet Name", latestSpecSheetName(product.documents)], ["Spec Sheet URL", product.channelData?.spec_sheet_url], ["Marketing Video URL", product.channelData?.marketing_video_url], ["Customer Service Video URL", product.channelData?.customer_service_video_url]] },
              { key: "shipping", title: "Shipping & Compliance", rows: [["Shipping Method", product.channelData?.shipping_method], ["Country of Origin", product.channelData?.country_of_origin], ["Warranty", product.channelData?.warranty], ["Prop 65", product.channelData?.prop_65]] },
              { key: "fixture", title: "Fixture Details", rows: [["Finish", finishSummary.name], ["Finish Category", finishSummary.category], ["Finish Subcategory", finishSummary.subcategory], ["Surface Process", finishSummary.surfaceProcess], ["Finish Description", finishSummary.description], ["Outdoor", product.channelData?.outdoor], ["Downrod Included", product.hangingConfig?.mounting_type === "Rod Hung" ? product.hangingConfig.downrod_included ?? true : null], ["Glass Description", product.channelData?.glass_description], ["Shade Size / Materials", product.channelData?.shade_description], ["Backplate Dimension", product.channelData?.backplate_dimension], ["Min Height (in)", product.channelData?.min_height_in], ["Max Height (in)", product.channelData?.max_height_in]] },
              { key: "placement", title: "Interior Placement Guide", rows: [["Overall Description", product.channelData?.interior_placement_description], ["Interior Styles Pairing", product.channelData?.interior_styles_pairing], ["Best Rooms to Place", product.channelData?.best_rooms_to_place], ["Ideal Ceiling Heights", product.channelData?.ideal_ceiling_heights]] },
            ].map((group) => <div className={group.key === "placement" ? "info-card interior-placement-guide full-width-field" : "info-card"} key={group.key}><div className="card-heading"><h3>{group.title}</h3>{product.channelDataAvailable ? <Link className="text-action" href={`/?module=edit-product-channel-data&product=${product.id}&channel_section=${group.key}`}>Edit</Link> : null}</div>
              <dl className="detail-list">{group.rows.map(([name, value]) => <div key={String(name)}><dt>{name}</dt><dd>{value === true ? "Yes" : value === false ? "No" : value ?? "Not set"}</dd></div>)}</dl>
            </div>)}
          </div>
        </section>
      ) : null}

      {activeTab === "packing" ? (
        <section className="detail-section">
          <div className="info-card">
            <div className="card-heading">
              <h3>Packing Specification</h3>
              <Link className="text-action" href={`/?module=edit-product-boxes&product=${product.id}&packing_only=1`}>
                Edit
              </Link>
            </div>
            <dl className="detail-list">
              <div><dt>Box Required</dt><dd>{product.no_box_needed ? "No box needed" : "Packing box required"}</dd></div>
              <div><dt>Pieces Per Carton (Pcs/Ctn)</dt><dd>{numberFormatter.format(product.pieces_per_carton)}</dd></div>
              {specRows([
                { label: "Cardboard Spec", names: ["cardboard spec", "cardboard specification"] },
                { label: "Foam Density", names: ["foam density"] },
              ]).map((row) => (
                <div key={row.label}>
                  <dt>{row.label}</dt>
                  <dd>{row.value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <section className="list-header-panel list-header-panel--compact">
            <span>{numberFormatter.format(product.packingBoxes.length)} packing boxes</span>
            <div className="list-actions">
              <Link className="text-action" href={`/?module=add-product-box&product=${product.id}`}>
                Add Box
              </Link>
            </div>
          </section>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Box</th>
                  <th>Label</th>
                  <th>Dimensions (W × D × H)</th>
                  <th>Net Weight</th>
                  <th>Gross Weight</th>
                  <th>Inch Volume</th>
                  <th>CBM</th>
                  <th>Required Box</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {product.packingBoxes.length === 0 ? (
                  <tr>
                    <td colSpan={9}>No packing boxes found.</td>
                  </tr>
                ) : (
                  product.packingBoxes.map((box) => (
                    <tr key={box.id}>
                      <td>Box {box.box_sequence}</td>
                      <td>{box.box_label ?? "Not set"}</td>
                      <td>{dimensionLabel(box)}</td>
                      <td>{box.net_weight === null ? "Not set" : `${numberFormatter.format(box.net_weight)} lb`}</td>
                      <td>{box.gross_weight === null ? "Not set" : `${numberFormatter.format(box.gross_weight)} lb`}</td>
                      <td>{box.inch_volume === null ? "Not set" : numberFormatter.format(box.inch_volume)}</td>
                      <td>{box.cbm === null ? "Not set" : numberFormatter.format(box.cbm)}</td>
                      <td>{box.is_required_for_sale ? "Yes" : "No"}</td>
                      <td><Link className="text-action" href={`/?module=edit-product-boxes&product=${product.id}&box_id=${box.id}`}>Edit</Link></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </section>
  );
}
