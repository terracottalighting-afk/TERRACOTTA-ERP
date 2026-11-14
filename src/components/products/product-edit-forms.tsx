import Link from "next/link";
import { Fragment } from "react";
import { dateLabel, fileSizeLabel, label, numberFormatter } from "@/lib/formatters";
import { isDemolishedBalance, isUnassignedInventoryBalance } from "@/lib/inventory-quantity";
import { unassignedInventoryOnHold } from "@/lib/unassigned-inventory-policy";
import { createSupabaseAdminClient, createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";
import { PartParentProductPicker } from "./part-parent-product-picker";
import { ProductLedSpecFields } from "./product-led-spec-fields";
import { ProductPartsEditRows } from "./product-parts-edit-rows";
import { InventoryLocationPicker } from "./inventory-location-picker";
import { InventoryLocationDrafts } from "./inventory-location-drafts";
import { InventoryReconciliationGuard } from "./inventory-reconciliation-guard";
import { ProductClassificationFields } from "./product-classification-fields";
import type { ProductRelationshipOption } from "./product-relationship-fields";
import { ProductPricingFields } from "./product-pricing-fields";
import { ProductFinishFields } from "./product-finish-fields";
import { ProductHangingFields } from "./product-hanging-fields";
import { ProductSpecSaveButton } from "./product-spec-save-button";
import { ProductSpecEditTabs } from "./product-spec-edit-tabs";
import type { HangingRod } from "@/lib/product-hanging-rods";
import { normalizeInchLength } from "@/lib/product-hanging-length";
import { canopyParts } from "@/lib/product-canopy-dimensions";
import { BoxMeasurementFields } from "./box-measurement-fields";
import { DEFAULT_PRICING_MULTIPLIERS } from "@/lib/product-pricing";
import type { DesignStyleOption, StyleSuiteOption } from "@/lib/product-design-style";
import { BODY_DIMENSION_UNITS, formatBodyDimensions, type BodyDimensionUnit } from "@/lib/product-body-dimensions";
import { BULB_CATEGORIES } from "@/lib/product-bulb-category";
import { BULB_BASE_OPTIONS } from "@/lib/product-bulb-base";

type FormAction = (formData: FormData) => Promise<void>;
type ProductImageCategory = "stock" | "detail" | "lifestyle" | "drawing" | "other";
type ImageEditFilter = ProductImageCategory | "all";
export const PRODUCT_DETAIL_TABS = [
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
type SelectOption = { id: string; name: string };
type SubcategoryOption = SelectOption & { product_category_id: string };
type ProductTypeOption = SelectOption & { product_subcategory_id: string };
type WarehouseLocationOption = SelectOption & {
  warehouse_id: string;
  warehouse_name: string;
  is_pickable: boolean;
  zone_id: string | null;
  zone_code: string | null;
  aisle_id: string | null;
  aisle_code: string | null;
};
type ProductEditProduct = {
  body_width: number | null;
  body_depth: number | null;
  body_height: number | null;
  body_dimension_unit: string;
  brand_id: string;
  category_id: string | null;
  category_name: string | null;
  subcategory_id: string | null;
  type_id: string | null;
  collection: string | null;
  counts_toward_primary_showroom_default: boolean | null;
  customer_eligibility_tag: string;
  default_price: number | null;
  currency: string;
  default_vendor_item_number: string | null;
  imap_multiplier: number | null;
  imap_price: number | null;
  msrp_multiplier: number | null;
  msrp_price: number | null;
  non_stocking_multiplier: number | null;
  non_stocking_price: number | null;
  design_style_id: string | null;
  description: string | null;
  finishes: string[];
  hangingConfig: {
    canopy_detail: string | null;
    chain_length: string | null;
    downrod_included: boolean | null;
    mounting_type: string | null;
    notes: string | null;
    rod_length: string | null;
    rods: HangingRod[];
    wire_length: string | null;
  } | null;
  id: string;
  images: {
    display_name: string | null;
    file_size: number | null;
    id: string;
    image_category: ProductImageCategory;
    is_default_thumbnail: boolean;
    original_file_name: string;
    public_url: string;
    sort_order: number;
    uploaded_at: string;
  }[];
  inventoryBalances: {
    box_label: string | null;
    box_sequence: number | null;
    id: string;
    inventory_condition: string;
    zone_code: string | null;
    aisle_code: string | null;
    location_code: string;
    warehouse_location_id: string;
    quantity_allocated: number;
    quantity_available: number;
    quantity_on_hand: number;
    warehouse_id: string;
    warehouse_name: string;
  }[];
  material_ids: string[];
  name: string;
  no_box_needed: boolean;
  allocated_quantity: number;
  on_hand_quantity: number;
  sellable_on_hand_quantity: number;
  pieces_per_carton: number;
  packingBoxes: {
    box_height: number | null;
    box_label: string | null;
    box_length: number | null;
    box_sequence: number;
    box_width: number | null;
    cbm: number | null;
    default_warehouse_id: string | null;
    default_warehouse_location_code: string | null;
    default_warehouse_location_id: string | null;
    default_warehouse_location_name: string | null;
    default_warehouse_name: string | null;
    gross_weight: number | null;
    id: string;
    inch_volume: number | null;
    is_required_for_sale: boolean;
    net_weight: number | null;
    notes: string | null;
    pallet_quantity: number | null;
  }[];
  parts: {
    component_name: string;
    component_product_id: string;
    component_sellability_status: string;
    component_sku: string;
    component_status: string;
    id: string;
    is_required: boolean;
    next_incoming_eta: string | null;
    notes: string | null;
    part_name: string | null;
    product_type_name: string | null;
    sellable_quantity: number | null;
  }[];
  primary_showroom_exclusion_reason: string | null;
  sellability_status: string;
  sellable_quantity: number | null;
  signature_suite_id: string | null;
  sku: string;
  specAttributes: {
    attribute_name: string;
    attribute_value: string;
    id: string;
    unit: string | null;
  }[];
  status: string;
  usedInParents: {
    parent_product_id: string;
  }[];
  vendors: {
    id: string;
    lead_time_days: number | null;
    minimum_order_quantity: number | null;
    unit_cost: number;
    currency: string;
    vendor_id: string;
    vendor_item_number: string;
    vendor_name: string;
  }[];
};
type LoadProduct = (productId: string) => Promise<ProductEditProduct | null>;

type ProductSetupStep =
  | "profile"
  | "pricing"
  | "specs"
  | "images"
  | "packing"
  | "inventory"
  | "parts"
  | "documents"
  | "channel"
  | "related"
  | "vendors"
  | "done";

export function ProductSetupGuide({
  currentStep,
  productId,
}: {
  currentStep: ProductSetupStep;
  productId?: string;
}) {
  const setupSuffix = "&setup=product";
  const steps: { key: ProductSetupStep; href?: string; label: string }[] = [
    {
      key: "profile",
      href: productId
        ? `/?module=edit-product-profile&product=${productId}${setupSuffix}`
        : undefined,
      label: "Profile",
    },
    {
      key: "pricing",
      href: productId
        ? `/?module=edit-product-pricing-finishes&product=${productId}${setupSuffix}`
        : undefined,
      label: "Pricing / Finish",
    },
    {
      key: "specs",
      href: productId
        ? `/?module=edit-product-specs&product=${productId}&spec_section=dimensions${setupSuffix}`
        : undefined,
      label: "Specs",
    },
    {
      key: "packing",
      href: productId
        ? `/?module=add-product-box&product=${productId}${setupSuffix}`
        : undefined,
      label: "Packing / Boxes",
    },
    {
      key: "images",
      href: productId
        ? `/?module=edit-product-images&product=${productId}${setupSuffix}`
        : undefined,
      label: "Images",
    },
    {
      key: "inventory",
      href: productId
        ? `/?module=edit-product-inventory&product=${productId}${setupSuffix}`
        : undefined,
      label: "Inventory",
    },
    {
      key: "parts",
      href: productId
        ? `/?module=edit-product-parts&product=${productId}&part_action=add${setupSuffix}`
        : undefined,
      label: "Parts",
    },
    {
      key: "documents",
      href: productId
        ? `/?module=edit-product-documents&product=${productId}${setupSuffix}`
        : undefined,
      label: "Documents",
    },
    {
      key: "channel",
      href: productId
        ? `/?module=edit-product-channel-data&product=${productId}&channel_section=catalog${setupSuffix}`
        : undefined,
      label: "Channel Data",
    },
    {
      key: "vendors",
      href: productId
        ? `/?module=edit-product-vendors&product=${productId}&vendor_action=add${setupSuffix}`
        : undefined,
      label: "Vendors",
    },
    {
      key: "done",
      href: productId ? `/?module=products&product=${productId}` : undefined,
      label: "Review",
    },
  ];

  return (
    <section className="info-card">
      <div className="card-heading">
        <h3>Product Setup</h3>
        {productId ? (
          <Link className="text-action" href={`/?module=products&product=${productId}`}>
            Product Detail
          </Link>
        ) : null}
      </div>
      <nav className="tab-nav" aria-label="Product setup steps">
        {steps.map((step) =>
          step.href ? (
            <Link
              aria-current={currentStep === step.key ? "page" : undefined}
              href={step.href}
              key={step.key}
            >
              {step.label}
            </Link>
          ) : (
            <span
              aria-current={currentStep === step.key ? "page" : undefined}
              className="disabled-tab"
              key={step.key}
            >
              {step.label}
            </span>
          ),
        )}
      </nav>
    </section>
  );
}

export function ProductEditNavigation({
  activeTab,
  currentStep,
  productId,
  setupFlow = false,
}: {
  activeTab: string;
  currentStep: ProductSetupStep;
  productId: string;
  setupFlow?: boolean;
}) {
  return setupFlow ? (
    <ProductSetupGuide currentStep={currentStep} productId={productId} />
  ) : (
    <nav className="tab-nav" aria-label="Product detail tabs">
      {PRODUCT_DETAIL_TABS.map((tab) => (
        <Link
          aria-current={tab.key === activeTab ? "page" : undefined}
          href={`/?module=products&product=${productId}&product_tab=${tab.key}`}
          key={tab.key}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

export function AddProductForm({
  brandOptions,
  categoryOptions,
  subcategoryOptions,
  productTypeOptions,
  createProductAction,
  designStyleOptions,
  error,
  materialOptions,
  relationshipOptions,
  styleOptions,
}: {
  brandOptions: SelectOption[];
  categoryOptions: SelectOption[];
  subcategoryOptions: SubcategoryOption[];
  productTypeOptions: ProductTypeOption[];
  createProductAction: FormAction;
  designStyleOptions: DesignStyleOption[];
  error?: string;
  materialOptions: SelectOption[];
  relationshipOptions: ProductRelationshipOption[];
  styleOptions: StyleSuiteOption[];
}) {
  const defaultCategoryId = categoryOptions.find((category) => category.name.trim().toLowerCase().startsWith("all indoor fixtures"))?.id ?? "";

  return (
    <section className="dashboard-panel">
      <section className="record-hero">
        <div>
          <Link className="subtle-link" href="/?module=products">
            Product Dashboard
          </Link>
          <div className="record-title-row">
            <h2>Add Product</h2>
          </div>
          <p>Create the product profile first, then add specs, images, boxes, and inventory from the detail page.</p>
        </div>
      </section>

      {error ? <div className="form-alert">{decodeURIComponent(error)}</div> : null}

      <ProductSetupGuide currentStep="profile" />

      <form action={createProductAction} className="customer-form">
        <input name="setup_flow" type="hidden" value="product" />
        <fieldset>
          <legend>Core Product</legend>
          <div className="form-grid">
            <label>
              SKU
              <input name="sku" required />
            </label>
            <label>
              Product Name
              <input name="name" required />
            </label>
            <ProductClassificationFields brands={brandOptions} categories={categoryOptions} subcategories={subcategoryOptions} productTypes={productTypeOptions} designStyles={designStyleOptions} initialCategoryId={defaultCategoryId} relationshipOptions={relationshipOptions} suites={styleOptions} />
            <label>
              Collection / Family
              <input name="collection" />
            </label>
            <div className="full-width-field">
              <span className="field-label">Main Materials</span>
              <div className="checkbox-option-list product-material-options">
                {materialOptions.map((material) => <label className="checkbox-label" key={material.id}><input name="material_id" type="checkbox" value={material.id} />{material.name}</label>)}
                {materialOptions.length === 0 ? <span className="fieldset-note">No active materials have been configured.</span> : null}
              </div>
            </div>
          </div>
        </fieldset>

        <fieldset>
          <legend>Status / Eligibility</legend>
          <div className="form-grid">
            <label>
              Lifecycle Status
              <select defaultValue="pending" name="status">
                <option value="pending">Pending</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="discontinued">Discontinued</option>
                <option value="deleted">Deleted</option>
              </select>
            </label>
            <label>
              Sellability
              <select defaultValue="hidden" name="sellability_status">
                <option value="hidden">Hidden</option>
                <option value="sellable">Sellable</option>
                <option value="blocked">Blocked</option>
                <option value="override_required">Override Required</option>
              </select>
            </label>
            <label>
              Customer Eligibility
              <select defaultValue="all" name="customer_eligibility_tag">
                <option value="all">All</option>
                <option value="ecommerce_only">Ecommerce Only</option>
                <option value="non_ecommerce_only">Non-ecommerce Only</option>
                <option value="exclusive">Exclusive</option>
              </select>
            </label>
            <label>
              Primary Showroom Count
              <select defaultValue="yes" name="counts_toward_primary_showroom_default">
                <option value="yes">Included</option>
                <option value="no">Excluded</option>
              </select>
            </label>
            <label className="full-width-field">
              Exclusion Reason
              <input name="primary_showroom_exclusion_reason" />
            </label>
          </div>
        </fieldset>

        <fieldset>
          <legend>DN Base Price / Description</legend>
          <div className="form-grid">
            <label>
              DN Base Price
              <input min="0" name="default_price" step="0.01" type="number" />
            </label>
            <label className="full-width-field">
              Product Description
              <textarea maxLength={3500} name="description" rows={7} />
            </label>
          </div>
        </fieldset>

        <div className="form-actions">
          <button type="submit">Create Product and Continue to Pricing / Finish</button>
          <Link className="secondary-action secondary-action--light" href="/?module=products">
            Cancel
          </Link>
        </div>
      </form>
    </section>
  );
}

export async function EditProductImagesForm({
  error,
  imageCategory,
  uploadCategory,
  notice,
  productId,
  returnModule,
  setupFlow,
  loadProduct,
  uploadProductImageAction,
  updateProductImagesAction,
}: {
  error?: string;
  imageCategory?: string;
  uploadCategory?: string;
  notice?: string;
  productId?: string;
  returnModule?: string;
  setupFlow?: boolean;
  loadProduct: LoadProduct;
  uploadProductImageAction: FormAction;
  updateProductImagesAction: FormAction;
}) {
  const product = productId ? await loadProduct(productId) : null;
  const returnToPart = returnModule === "product-parts";
  const setupSuffix = setupFlow ? "&setup=product" : "";
  const imagesHref = returnToPart
    ? `/?module=product-parts&part=${productId}&product_tab=images`
    : `/?module=products&product=${productId}&product_tab=images`;
  const editImagesHref = (category: ImageEditFilter) =>
    `/?module=edit-product-images&product=${productId}&image_category=${category}${returnToPart ? "&return_module=product-parts" : ""}${setupSuffix}`;

  if (!productId || !product) {
    return (
      <section className="dashboard-panel">
        <div className="form-alert">Product was not found.</div>
        <Link
          className="secondary-action secondary-action--light"
          href="/?module=products"
        >
          Back to Product Dashboard
        </Link>
      </section>
    );
  }

  const imageCategories: { key: ProductImageCategory; label: string }[] = [
    { key: "stock", label: "Stock Images" },
    { key: "detail", label: "Detail Images" },
    { key: "lifestyle", label: "Lifestyle Images" },
    { key: "drawing", label: "Drawing Images" },
    { key: "other", label: "Other Images" },
  ];
  const activeCategory: ImageEditFilter = imageCategory === "all" || !imageCategory
    ? "all"
    : imageCategories.some((category) => category.key === imageCategory)
      ? (imageCategory as ProductImageCategory)
      : "all";
  const visibleImages = activeCategory === "all"
    ? product.images
    : product.images.filter((image) => image.image_category === activeCategory);
  const selectedUploadCategory = activeCategory === "all"
    ? imageCategories.find((category) => category.key === uploadCategory)?.key ?? "stock"
    : activeCategory;
  const mainTabs = returnToPart
    ? [
        { key: "profile", label: "Profile" },
        { key: "images", label: "Images" },
        { key: "inventory", label: "Inventory / Locations" },
        { key: "parents", label: "Parent Products" },
      ]
    : PRODUCT_DETAIL_TABS;
  const mainTabHref = (tabKey: string) => returnToPart
    ? `/?module=product-parts&part=${product.id}&product_tab=${tabKey}`
    : `/?module=products&product=${product.id}&product_tab=${tabKey}`;

  return (
    <section className="dashboard-panel">
      <section className="record-hero">
        <div>
          <Link className="subtle-link" href={mainTabHref("profile")}>
            {returnToPart ? "Part Detail" : "Product Detail"}
          </Link>
          <div className="record-title-row">
            <h2>{returnToPart ? "Edit Part Images" : "Edit Product Images"}</h2>
          </div>
          <p>
            {product.sku} / {product.name}
          </p>
        </div>
      </section>

      {error ? (
        <div className="form-alert">{decodeURIComponent(error)}</div>
      ) : null}
      {notice ? (
        <div className="form-notice">{decodeURIComponent(notice)}</div>
      ) : null}
      {setupFlow ? (
        <ProductSetupGuide currentStep="images" productId={product.id} />
      ) : (
        <nav className="tab-nav" aria-label={returnToPart ? "Part detail tabs" : "Product detail tabs"}>
          {mainTabs.map((tab) => (
            <Link
              aria-current={tab.key === "images" ? "page" : undefined}
              href={mainTabHref(tab.key)}
              key={tab.key}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
      )}

      <nav className="tab-nav" aria-label="Image edit categories">
        <Link
          aria-current={activeCategory === "all" ? "page" : undefined}
          href={editImagesHref("all")}
        >
          All Images ({product.images.length})
        </Link>
        {imageCategories.map((category) => (
          <Link
            aria-current={activeCategory === category.key ? "page" : undefined}
            href={editImagesHref(category.key)}
            key={category.key}
          >
            {category.label} ({product.images.filter((image) => image.image_category === category.key).length})
          </Link>
        ))}
      </nav>

      <form action={uploadProductImageAction} className="customer-form">
        <input name="product_id" type="hidden" value={product.id} />
        {setupFlow ? (
          <input name="setup_flow" type="hidden" value="product" />
        ) : null}
        {returnToPart ? (
          <input name="return_module" type="hidden" value="product-parts" />
        ) : null}
        <fieldset>
          <legend>Upload Image</legend>
          <div className="form-grid">
            <label>
              Image File
              <input
                accept="image/jpeg,image/png,image/webp,image/gif,image/bmp,image/tiff"
                name="image_file"
                required
                type="file"
              />
            </label>
            <label>
              Image Category
              <select
                defaultValue={selectedUploadCategory}
                key={`upload-image-category-${activeCategory}`}
                name="image_category"
              >
                {imageCategories.map((category) => (
                  <option key={category.key} value={category.key}>
                    {category.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="checkbox-label">
              <input
                disabled={activeCategory !== "stock" && activeCategory !== "all"}
                name="is_default_thumbnail"
                type="checkbox"
              />
              Set as default thumbnail (stock images only)
            </label>
          </div>
          <p className="fieldset-note">
            Upload Image saves the file immediately. Save Image Changes applies only to category, order, thumbnail, or deletion edits below. Supported formats: JPG, PNG, WEBP, GIF, BMP, and TIFF.
          </p>
        </fieldset>
        <div className="form-actions">
          <button type="submit">Upload Image</button>
        </div>
      </form>

      <form action={updateProductImagesAction} className="customer-form">
        <input name="product_id" type="hidden" value={product.id} />
        <input
          name="return_image_category"
          type="hidden"
          value={activeCategory}
        />
        {setupFlow ? (
          <input name="setup_flow" type="hidden" value="product" />
        ) : null}
        {returnToPart ? (
          <input name="return_module" type="hidden" value="product-parts" />
        ) : null}
        <fieldset>
          <legend>Existing Images ({visibleImages.length}{activeCategory === "all" ? " total" : ` in ${imageCategories.find((category) => category.key === activeCategory)?.label ?? "this category"}`})</legend>
          {visibleImages.length === 0 ? (
            <p className="fieldset-note">
              No images uploaded in this category yet.
            </p>
          ) : null}
          <div className="image-edit-list">
            {visibleImages.map((image) => (
              <section className="image-edit-panel" key={image.id}>
                <input name="image_ids" type="hidden" value={image.id} />
                <div className="image-edit-preview">
                  <img
                    alt={image.display_name ?? image.original_file_name}
                    src={image.public_url}
                  />
                </div>
                <div className="form-grid image-edit-grid">
                  <div className="image-edit-meta"><strong>{image.display_name ?? image.original_file_name}</strong></div>
                  <label>
                    Category
                    <select
                      defaultValue={image.image_category}
                      name={`image_category_${image.id}`}
                    >
                      {imageCategories.map((category) => (
                        <option key={category.key} value={category.key}>
                          {category.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Sort Order
                    <input
                      defaultValue={image.sort_order}
                      min={0}
                      name={`sort_order_${image.id}`}
                      step={1}
                      type="number"
                    />
                  </label>
                  <label className="checkbox-label">
                    <input
                      defaultChecked={image.is_default_thumbnail}
                      disabled={image.image_category !== "stock"}
                      name="default_thumbnail_image_id"
                      type="radio"
                      value={image.id}
                    />
                    Default thumbnail
                  </label>
                  <label className="checkbox-label">
                    <input
                      name="delete_image_ids"
                      type="checkbox"
                      value={image.id}
                    />
                    Delete image
                  </label>
                  <div className="image-edit-meta">
                    <span>{image.original_file_name}</span>
                    <span>{fileSizeLabel(image.file_size)}</span>
                    <span>{dateLabel(image.uploaded_at.slice(0, 10))}</span>
                    <a
                      className="table-link"
                      href={image.public_url}
                      rel="noreferrer"
                      target="_blank"
                    >
                      Open image
                    </a>
                  </div>
                </div>
              </section>
            ))}
          </div>
        </fieldset>
        <div className="form-actions">
          <button type="submit">Save Image Changes</button>
          <Link
            className="secondary-action secondary-action--light"
            href={imagesHref}
          >
            Cancel
          </Link>
          {setupFlow ? (
            <Link
              className="primary-action"
              href={`/?module=edit-product-inventory&product=${product.id}&setup=product`}
            >
              Continue to Inventory
            </Link>
          ) : null}
        </div>
      </form>
    </section>
  );
}

export async function EditProductPartsForm({
  error,
  notice,
  partAction,
  productId,
  selectedParts,
  setupFlow,
  loadProduct,
  updatePartInventoryAction,
  updateProductPartsAction,
}: {
  error?: string;
  notice?: string;
  partAction?: string;
  productId?: string;
  selectedParts?: string;
  setupFlow?: boolean;
  loadProduct: LoadProduct;
  updatePartInventoryAction: FormAction;
  updateProductPartsAction: FormAction;
}) {
  const product = productId ? await loadProduct(productId) : null;

  const { data: candidateProducts, error: candidateError } = await createSupabaseUntypedAdminClient()
    .from("product")
    .select("id, sku, name, status, product_subcategory_id, brand(name), product_category(name)")
    .neq("status", "deleted")
    .order("sku", { ascending: true })
    .limit(500);

  const untypedSupabase = createSupabaseUntypedAdminClient();
  const { data: partSubcategories, error: partSubcategoriesError } = await untypedSupabase
    .from("product_subcategory")
    .select("id")
    .eq("is_active", true)
    .or("name.ilike.Fixture Part,name.ilike.Part,name.ilike.Parts,subcategory_code.ilike.FIXTURE-PART,subcategory_code.ilike.PART,subcategory_code.ilike.PARTS");
  const partSubcategoryIds = (partSubcategories ?? []).map((subcategory) => subcategory.id);
  const { data: partProductTypes, error: partProductTypesError } = partSubcategoryIds.length
    ? await untypedSupabase
        .from("product_type")
        .select("id, name, type_code")
        .eq("is_active", true)
        .in("product_subcategory_id", partSubcategoryIds)
        .order("name")
    : { data: [], error: null };

  if (candidateError || partSubcategoriesError || partProductTypesError) {
    throw new Error(candidateError?.message ?? partSubcategoriesError?.message ?? partProductTypesError?.message ?? "Unable to load product part settings.");
  }

  if (productId && !product) {
    return (
      <section className="dashboard-panel">
        <div className="form-alert">Product was not found.</div>
        <Link
          className="secondary-action secondary-action--light"
          href="/?module=products"
        >
          Back to Product Dashboard
        </Link>
      </section>
    );
  }

  const activeAction: "add" | "associate" | "delete" | "edit" = product
    ? partAction === "add" || partAction === "associate" || partAction === "delete"
      ? partAction
      : "edit"
    : "add";
  const productOptions = candidateProducts ?? [];
  const linkedPartProductIds = new Set(
    product?.parts.map((part) => part.component_product_id) ?? [],
  );
  const existingPartCandidates = product
    ? productOptions.filter(
        (candidate) =>
          candidate.id !== product.id &&
          candidate.product_subcategory_id !== null &&
          partSubcategoryIds.includes(candidate.product_subcategory_id) &&
          !linkedPartProductIds.has(candidate.id),
      )
    : [];
  const initialSelectedPartIds = (selectedParts ?? "")
    .split(",")
    .map((partId) => partId.trim())
    .filter(Boolean);
  const cancelHref = product
    ? `/?module=products&product=${product.id}&product_tab=parts`
    : "/?module=product-parts";
  const pageTitle =
    activeAction === "add"
      ? "Create a Part"
      : activeAction === "associate"
        ? "Add Existing Part"
      : activeAction === "delete"
        ? "Delete Product Parts"
        : "Edit Product Parts";
  const submitLabel =
    activeAction === "add"
      ? "Create Part"
      : activeAction === "delete"
        ? "Save Part Deletions"
        : "Save Part Changes";
  const relatedName = (relation: { name: string } | { name: string }[] | null) =>
    (Array.isArray(relation) ? relation[0]?.name : relation?.name);
  const optionLabel = (candidate: (typeof productOptions)[number]) => {
    const brandName = relatedName(candidate.brand as { name: string } | { name: string }[] | null);
    const categoryName = relatedName(candidate.product_category as { name: string } | { name: string }[] | null);

    return `${candidate.sku} / ${candidate.name} / ${brandName ?? "No brand"} / ${categoryName ?? "No category"}`;
  };

  return (
    <section className="dashboard-panel">
      <section className="record-hero">
        <div>
          <Link className="subtle-link" href={cancelHref}>
            {product ? "Product Parts" : "Parts List"}
          </Link>
          <div className="record-title-row">
            <h2>{pageTitle}</h2>
          </div>
          <p>
            {product
              ? `${product.sku} / ${product.name}`
              : "Select the parent product, then enter the new part."}
          </p>
        </div>
      </section>

      {error ? (
        <div className="form-alert">{decodeURIComponent(error)}</div>
      ) : null}
      {notice ? (
        <div className="form-notice" role="status">{decodeURIComponent(notice)}</div>
      ) : null}
      {product ? (
        <ProductEditNavigation
          activeTab="parts"
          currentStep="parts"
          productId={product.id}
          setupFlow={setupFlow}
        />
      ) : null}

      <form action={updateProductPartsAction} className="customer-form">
        <input name="product_id" type="hidden" value={product?.id ?? ""} />
        <input name="part_form_action" type="hidden" value={activeAction} />
        {setupFlow ? (
          <input name="setup_flow" type="hidden" value="product" />
        ) : null}

        <fieldset>
          <legend>Parent Product</legend>
          {product ? (
            <div className="readonly-summary">
              <strong>{product.sku}</strong>
              <span>{product.name}</span>
              <span>Parent product is set from the current product page.</span>
            </div>
          ) : (
            <div className="form-grid">
              <label className="full-width-field">
                Parent Product
                <select name="parent_product_id" required>
                  <option value="">Select a parent product</option>
                  {productOptions.map((candidate) => (
                    <option key={candidate.id} value={candidate.id}>
                      {optionLabel(candidate)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
        </fieldset>

        {product && (activeAction === "add" || activeAction === "associate") ? (
          <fieldset>
            <legend>Previously Added Parts</legend>
            {product.parts.length > 0 ? (
              <div className="table-wrap">
                <table className="editable-table">
                  <thead>
                    <tr>
                      <th>Part SKU</th>
                      <th>Part Name</th>
                      <th>Product Type</th>
                      <th>Required</th>
                      <th>Sellable Inventory</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {product.parts.map((part) => (
                      <tr key={part.id}>
                        <td><strong>{part.component_sku}</strong></td>
                        <td>{part.part_name ?? part.component_name}</td>
                        <td>{part.product_type_name ?? "Not set"}</td>
                        <td>{part.is_required ? "Yes" : "No"}</td>
                        <td>
                          {numberFormatter.format(
                            Number(part.sellable_quantity ?? 0),
                          )}
                        </td>
                        <td>{label(part.component_status)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="fieldset-note">
                No parts have been added to this product yet.
              </p>
            )}
          </fieldset>
        ) : null}

        {product && activeAction === "associate" ? (
          <>
            <fieldset className="highlight-panel">
              <legend>Add Existing Part</legend>
              <p className="fieldset-note">
                Search for an existing part that is not already associated with
                this product. Selecting it will add this product as one of the
                part&apos;s parent products.
              </p>
              {existingPartCandidates.length > 0 ? (
                <PartParentProductPicker
                  emptyMessage="No matching unlinked parts found."
                  helperText="Enter part of a part SKU or name, then select each existing part to add."
                  inputName="existing_part_product_ids"
                  itemLabel="part"
                  placeholder="Start typing a part SKU, such as PT GLASS..."
                  products={existingPartCandidates.map((candidate) => ({
                    brandName: relatedName(
                      candidate.brand as { name: string } | { name: string }[] | null,
                    ) ?? "No brand",
                    id: candidate.id,
                    name: candidate.name,
                    sku: candidate.sku,
                  }))}
                  searchLabel="Search existing parts by SKU or name"
                />
              ) : (
                <p className="fieldset-note">
                  All existing parts are already linked to this product, or no
                  other parts are available.
                </p>
              )}
            </fieldset>

            <fieldset>
              <legend>Part Link Details</legend>
              <div className="form-grid">
                <label className="checkbox-label">
                  <input defaultChecked name="existing_is_required" type="checkbox" />
                  Required part
                </label>
                <label className="full-width-field">
                  Notes
                  <textarea
                    name="existing_notes"
                    placeholder="Optional internal notes for the selected parts"
                    rows={3}
                  />
                </label>
              </div>
            </fieldset>
          </>
        ) : null}

        {product && (activeAction === "edit" || activeAction === "delete") ? (
          <>
            <fieldset>
              <legend>Existing Parts</legend>
              <ProductPartsEditRows
                activeAction={activeAction}
                initialSelectedPartIds={initialSelectedPartIds}
                parentProductId={product.id}
                parts={product.parts}
                productOptions={productOptions.map((candidate) => ({
                  id: candidate.id,
                  name: candidate.name,
                  sku: candidate.sku,
                }))}
              />
            </fieldset>

            {activeAction === "edit" ? (
              <fieldset>
                <legend>Part Inventory</legend>
                <p className="fieldset-note">
                  Set the sellable quantity for each linked part. Use the
                  detailed inventory editor when an adjustment needs a specific
                  warehouse, bin, allocation, or condition.
                </p>
                <div className="table-wrap">
                  <table className="editable-table">
                    <thead>
                      <tr>
                        <th>Part SKU</th>
                        <th>Part Name</th>
                        <th>Current Sellable Quantity</th>
                        <th>Set Sellable Quantity</th>
                      </tr>
                    </thead>
                    <tbody>
                  {product.parts.map((part) => (
                    <tr key={part.id}>
                      <td>
                        <strong>{part.component_sku}</strong>
                        <input
                          name="part_inventory_product_ids"
                          type="hidden"
                          value={part.component_product_id}
                        />
                      </td>
                      <td>{part.component_name}</td>
                      <td>
                        {numberFormatter.format(
                          Number(part.sellable_quantity ?? 0),
                        )}
                      </td>
                      <td>
                        <input
                          min={0}
                          name={`part_inventory_target_${part.component_product_id}`}
                          step={1}
                          type="number"
                        />
                      </td>
                    </tr>
                  ))}
                    </tbody>
                  </table>
                </div>
                <div className="form-actions">
                  <button formAction={updatePartInventoryAction} type="submit">
                    Save Inventory Updates
                  </button>
                </div>
              </fieldset>
            ) : null}
          </>
        ) : null}

        {activeAction === "add" ? (
          <fieldset className="highlight-panel">
            <legend>Create a Part</legend>
            <div className="form-grid">
              <label>
                Part Name
                <input
                  name="new_part_product_name"
                  placeholder="Example: H23107 Glass Shade"
                  required
                />
              </label>
              <label>
                Initial Inventory
                <input
                  min={0}
                  name="new_part_initial_inventory"
                  step={1}
                  type="number"
                />
              </label>
              <label>
                Customer Price (USD)
                <input
                  min={0}
                  name="new_part_customer_price"
                  step="0.01"
                  type="number"
                />
              </label>
              <label>
                Product Type
                <select name="new_part_product_type_id" required>
                  <option value="">Select a Fixture Part type</option>
                  {(partProductTypes ?? []).map((type) => (
                    <option key={type.id} value={type.id}>
                      {type.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="checkbox-label">
                <input defaultChecked name="new_is_required" type="checkbox" />
                Required part
              </label>
              <label className="full-width-field">
                Notes
                <textarea
                  name="new_notes"
                  placeholder="Optional internal notes"
                  rows={3}
                />
              </label>
              <label className="full-width-field">
                Part Images
                <input
                  accept="image/jpeg,image/png,image/webp,image/gif,image/bmp,image/tiff"
                  multiple
                  name="new_part_images"
                  type="file"
                />
              </label>
            </div>
            <p className="fieldset-note">
              The system will create this as a Fixture Part product using the
              selected Product Type, generate a PT [TYPE]-[5 random digits]
              SKU, and link it to the parent product above. Uploaded images are
              saved as stock images for the new part.
            </p>
          </fieldset>
        ) : null}

        <div className="form-actions">
          {activeAction === "add" ? (
            <button type="submit">{submitLabel}</button>
          ) : null}
          {activeAction === "associate" ? (
            <button
              disabled={existingPartCandidates.length === 0}
              name="part_save_action"
              type="submit"
              value="associate"
            >
              Add Selected Parts
            </button>
          ) : null}
          <Link
            className="secondary-action secondary-action--light"
            href={cancelHref}
          >
            Cancel
          </Link>
          {setupFlow && product ? (
            <Link
              className="primary-action"
              href={`/?module=edit-product-documents&product=${product.id}&setup=product`}
            >
              Continue to Documents
            </Link>
          ) : null}
        </div>
      </form>
    </section>
  );
}

export async function AddPartParentProductsForm({
  error,
  partId,
  loadProduct,
  addPartParentProductsAction,
}: {
  error?: string;
  partId?: string;
  loadProduct: LoadProduct;
  addPartParentProductsAction: FormAction;
}) {
  const part = partId ? await loadProduct(partId) : null;
  const supabase = createSupabaseAdminClient();
  const { data: candidates, error: candidatesError } = await supabase
    .from("product")
    .select("id, sku, name, brand(name), product_subcategory(name, subcategory_code)")
    .neq("status", "deleted")
    .order("sku", { ascending: true })
    .limit(500);

  if (candidatesError) {
    throw new Error(candidatesError.message);
  }

  if (!part) {
    return (
      <section className="dashboard-panel">
        <div className="form-alert">Part was not found.</div>
        <Link
          className="secondary-action secondary-action--light"
          href="/?module=product-parts"
        >
          Back to Parts List
        </Link>
      </section>
    );
  }

  const existingParentIds = new Set(
    part.usedInParents.map((parent) => parent.parent_product_id),
  );
  const parentCandidates = (candidates ?? []).filter((candidate) => {
    const subcategory = Array.isArray(candidate.product_subcategory)
      ? candidate.product_subcategory[0]
      : candidate.product_subcategory;
    const isPart =
      ["fixture part", "parts"].includes(subcategory?.name?.toLowerCase() ?? "") ||
      ["fixture-part", "parts"].includes(subcategory?.subcategory_code?.toLowerCase() ?? "");

    return (
      candidate.id !== part.id &&
      !isPart &&
      !existingParentIds.has(candidate.id)
    );
  });

  return (
    <section className="dashboard-panel">
      <section className="record-hero">
        <div>
          <Link
            className="subtle-link"
            href={`/?module=product-parts&part=${part.id}&product_tab=parents`}
          >
            Parent Products
          </Link>
          <div className="record-title-row">
            <h2>Add Parent Products</h2>
          </div>
          <p>
            {part.sku} / {part.name}
          </p>
        </div>
      </section>

      {error ? (
        <div className="form-alert">{decodeURIComponent(error)}</div>
      ) : null}

      <form action={addPartParentProductsAction} className="customer-form">
        <input name="part_id" type="hidden" value={part.id} />
        <fieldset>
          <legend>Products to Link</legend>
          <p className="fieldset-note">
            Select one or more regular products that can use this part.
          </p>
          {parentCandidates.length === 0 ? (
            <p className="fieldset-note">
              All available regular products are already linked, or no regular
              products are available.
            </p>
          ) : (
            <PartParentProductPicker
              products={parentCandidates.map((candidate) => ({
                brandName:
                  (Array.isArray(candidate.brand)
                    ? candidate.brand[0]?.name
                    : candidate.brand?.name) ?? "No brand",
                id: candidate.id,
                name: candidate.name,
                sku: candidate.sku,
              }))}
            />
          )}
        </fieldset>

        <fieldset>
          <legend>Link Details</legend>
          <div className="form-grid">
            <p className="fieldset-note full-width-field">
              Part classification comes from this part&apos;s Product Type and
              applies consistently to every parent product.
            </p>
            <label className="checkbox-label">
              <input defaultChecked name="is_required" type="checkbox" />
              Required part
            </label>
            <label className="full-width-field">
              Notes
              <textarea
                name="notes"
                placeholder="Optional internal notes for these parent-product links"
                rows={3}
              />
            </label>
          </div>
        </fieldset>

        <div className="form-actions">
          <button disabled={parentCandidates.length === 0} type="submit">
            Add Parent Products
          </button>
          <Link
            className="secondary-action secondary-action--light"
            href={`/?module=product-parts&part=${part.id}&product_tab=parents`}
          >
            Cancel
          </Link>
        </div>
      </form>
    </section>
  );
}

export async function EditProductVendorsForm({
  error,
  productId,
  selectedVendorProducts,
  vendorAction,
  setupFlow,
  loadProduct,
  updateProductVendorsAction,
}: {
  error?: string;
  productId?: string;
  selectedVendorProducts?: string;
  vendorAction?: string;
  setupFlow?: boolean;
  loadProduct: LoadProduct;
  updateProductVendorsAction: FormAction;
}) {
  const product = productId ? await loadProduct(productId) : null;
  const supabase = createSupabaseAdminClient();
  const { data: vendors, error: vendorsError } = await supabase
    .from("vendor")
    .select("id, name")
    .eq("status", "active")
    .order("name", { ascending: true });

  if (vendorsError) throw new Error(vendorsError.message);

  if (!product) {
    return (
      <section className="dashboard-panel">
        <div className="form-alert">Product was not found.</div>
      </section>
    );
  }

  const selectedIds = (selectedVendorProducts ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  const action =
    vendorAction === "add" || vendorAction === "delete" ? vendorAction : "edit";
  const selectedVendors = product.vendors.filter((vendor) =>
    selectedIds.includes(vendor.id),
  );
  const cancelHref = `/?module=products&product=${product.id}&product_tab=vendors`;

  return (
    <section className="dashboard-panel">
      <section className="record-hero">
        <div>
          <Link className="subtle-link" href={cancelHref}>
            Product Vendors
          </Link>
          <div className="record-title-row">
            <h2>
              {action === "add"
                ? "Add Vendor"
                : action === "delete"
                  ? "Delete Product Vendors"
                  : "Edit Product Vendors"}
            </h2>
          </div>
          <p>
            {product.sku} / {product.name}
          </p>
        </div>
      </section>
      {error ? (
        <div className="form-alert">{decodeURIComponent(error)}</div>
      ) : null}
      <ProductEditNavigation
        activeTab="vendors"
        currentStep="vendors"
        productId={product.id}
        setupFlow={setupFlow}
      />
      <form action={updateProductVendorsAction} className="customer-form">
        <input name="product_id" type="hidden" value={product.id} />
        <input name="vendor_action" type="hidden" value={action} />
        {setupFlow ? (
          <input name="setup_flow" type="hidden" value="product" />
        ) : null}
        {selectedIds.map((id) => (
          <input
            key={id}
            name="selected_vendor_product_ids"
            type="hidden"
            value={id}
          />
        ))}
        {action === "add" ? (
          <fieldset>
            <legend>Vendor Product Details</legend>
            <div className="form-grid">
              <label>
                Vendor
                <select name="vendor_id" required>
                  <option value="">Select vendor</option>
                  {(vendors ?? []).map((vendor) => (
                    <option key={vendor.id} value={vendor.id}>
                      {vendor.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Vendor Item No.
                <input name="vendor_item_number" required />
              </label>
              <label>
                Vendor Item Name
                <input name="vendor_item_name" />
              </label>
              <label>
                Vendor Price
                <input
                  min={0}
                  name="unit_cost"
                  required
                  step="0.0001"
                  type="number"
                />
              </label>
              <label>
                Price Currency
                <select name="currency" defaultValue="USD" required>
                  <option value="USD">USD — US Dollar</option>
                  <option value="CNY">CNY — Chinese Yuan</option>
                </select>
              </label>
              <label>
                MOQ
                <input
                  min={0.001}
                  name="minimum_order_quantity"
                  step="0.001"
                  type="number"
                />
              </label>
              <label>
                Lead Time (days)
                <input min={0} name="lead_time_days" step={1} type="number" />
              </label>
            </div>
          </fieldset>
        ) : action === "delete" ? (
          <fieldset>
            <legend>Confirm Deletion</legend>
            <p className="fieldset-note">
              The selected vendor links will be removed from this product.
              Vendor master records are not deleted.
            </p>
            <ul>
              {selectedVendors.map((vendor) => (
                <li key={vendor.id}>{vendor.vendor_name}</li>
              ))}
            </ul>
          </fieldset>
        ) : (
          <fieldset>
            <legend>Selected Vendor Lines</legend>
            {selectedVendors.length === 0 ? (
              <p className="fieldset-note">No vendor lines were selected.</p>
            ) : (
              selectedVendors.map((vendor) => (
                <section className="info-card" key={vendor.id}>
                  <h3>{vendor.vendor_name}</h3>
                  <div className="form-grid">
                    <label>
                      Vendor Item No.
                      <input
                        defaultValue={vendor.vendor_item_number}
                        name={`vendor_item_number_${vendor.id}`}
                        required
                      />
                    </label>
                    <label>
                      Vendor Price
                      <input
                        defaultValue={vendor.unit_cost}
                        min={0}
                        name={`unit_cost_${vendor.id}`}
                        required
                        step="0.0001"
                        type="number"
                      />
                    </label>
                    <label>
                      Price Currency
                      <select defaultValue={vendor.currency} name={`currency_${vendor.id}`} required>
                        <option value="USD">USD — US Dollar</option>
                        <option value="CNY">CNY — Chinese Yuan</option>
                      </select>
                    </label>
                    <label>
                      MOQ
                      <input
                        defaultValue={vendor.minimum_order_quantity ?? ""}
                        min={0.001}
                        name={`minimum_order_quantity_${vendor.id}`}
                        step="0.001"
                        type="number"
                      />
                    </label>
                    <label>
                      Lead Time (days)
                      <input
                        defaultValue={vendor.lead_time_days ?? ""}
                        min={0}
                        name={`lead_time_days_${vendor.id}`}
                        step={1}
                        type="number"
                      />
                    </label>
                  </div>
                </section>
              ))
            )}
          </fieldset>
        )}
        <div className="form-actions">
          <button
            className={action === "delete" ? "danger-action" : undefined}
            disabled={action !== "add" && selectedVendors.length === 0}
            type="submit"
          >
            {action === "add"
              ? "Add Vendor"
              : action === "delete"
                ? "Delete Selected"
                : "Save Vendor Changes"}
          </button>
          <Link
            className="secondary-action secondary-action--light"
            href={cancelHref}
          >
            Cancel
          </Link>
          {setupFlow ? (
            <Link
              className="primary-action"
              href={`/?module=products&product=${product.id}`}
            >
              Finish Setup
            </Link>
          ) : null}
        </div>
      </form>
    </section>
  );
}

export async function EditProductDescriptionForm({
  error,
  loadProduct,
  productId,
  saveAction,
}: {
  error?: string;
  loadProduct: LoadProduct;
  productId?: string;
  saveAction: FormAction;
}) {
  const product = productId ? await loadProduct(productId) : null;
  if (!product) {
    return <section className="dashboard-panel"><div className="form-alert">Product was not found.</div></section>;
  }
  const returnHref = `/?module=products&product=${product.id}&product_tab=profile`;

  return (
    <section className="dashboard-panel">
      <section className="record-hero">
        <div>
          <Link className="subtle-link" href={returnHref}>Product Detail</Link>
          <div className="record-title-row"><h2>Edit Product Description</h2></div>
          <p>{product.sku} / {product.name}</p>
        </div>
      </section>
      {error ? <div className="form-alert" role="alert">{decodeURIComponent(error)}</div> : null}
      <form action={saveAction} className="customer-form">
        <input name="product_id" type="hidden" value={product.id} />
        <fieldset>
          <legend>Description</legend>
          <div className="form-grid">
            <label className="full-width-field">
              Product Description
              <textarea defaultValue={product.description ?? ""} maxLength={3500} name="description" rows={10} />
            </label>
          </div>
        </fieldset>
        <div className="form-actions">
          <button type="submit">Save Description</button>
          <Link className="secondary-action secondary-action--light" href={returnHref}>Cancel</Link>
        </div>
      </form>
    </section>
  );
}

export async function EditPartPriceForm({
  error,
  loadProduct,
  partId,
  saveAction,
}: {
  error?: string;
  loadProduct: LoadProduct;
  partId?: string;
  saveAction: FormAction;
}) {
  const part = partId ? await loadProduct(partId) : null;
  if (!part) return <section className="dashboard-panel"><div className="form-alert">Part was not found.</div></section>;
  const returnHref = `/?module=product-parts&part=${part.id}&product_tab=profile`;

  return (
    <section className="dashboard-panel">
      <section className="record-hero">
        <div>
          <Link className="subtle-link" href={returnHref}>Part Detail</Link>
          <div className="record-title-row"><h2>Edit Part Customer Price</h2></div>
          <p>{part.sku} / {part.name}</p>
        </div>
      </section>
      {error ? <div className="form-alert" role="alert">{decodeURIComponent(error)}</div> : null}
      <form action={saveAction} className="customer-form">
        <input name="part_id" type="hidden" value={part.id} />
        <fieldset>
          <legend>Customer Pricing</legend>
          <div className="form-grid">
            <label>
              Customer Price ({part.currency})
              <input defaultValue={part.default_price ?? ""} min={0} name="customer_price" step="0.01" type="number" />
            </label>
            <p className="fieldset-note full-width-field">Leave the price blank when this part has no set selling price. Enter 0 for a free part.</p>
          </div>
        </fieldset>
        <div className="form-actions">
          <button type="submit">Save Part Price</button>
          <Link className="secondary-action secondary-action--light" href={returnHref}>Cancel</Link>
        </div>
      </form>
    </section>
  );
}

export async function EditProductProfileForm({
  brandOptions,
  categoryOptions,
  subcategoryOptions,
  productTypeOptions,
  designStyleOptions,
  error,
  materialOptions,
  productId,
  profileOnly = false,
  setupFlow,
  styleOptions,
  loadProduct,
  updateProductProfileAction,
}: {
  brandOptions: SelectOption[];
  categoryOptions: SelectOption[];
  subcategoryOptions: SubcategoryOption[];
  productTypeOptions: ProductTypeOption[];
  designStyleOptions: DesignStyleOption[];
  error?: string;
  materialOptions: SelectOption[];
  productId?: string;
  profileOnly?: boolean;
  setupFlow?: boolean;
  styleOptions: StyleSuiteOption[];
  loadProduct: LoadProduct;
  updateProductProfileAction: FormAction;
}) {
  const product = productId ? await loadProduct(productId) : null;

  if (!productId || !product) {
    return (
      <section className="dashboard-panel">
        <div className="form-alert">Product was not found.</div>
        <Link
          className="secondary-action secondary-action--light"
          href="/?module=products"
        >
          Back to Product Dashboard
        </Link>
      </section>
    );
  }

  return (
    <section className="dashboard-panel">
      <section className="record-hero">
        <div>
          <Link
            className="subtle-link"
            href="/?module=products"
          >
            Product Dashboard
          </Link>
          <div className="record-title-row">
            <h2>Edit Product Profile</h2>
          </div>
          <p>
            <Link className="subtle-link" href={`/?module=products&product=${product.id}`}>
              {product.sku} / {product.name}
            </Link>
          </p>
        </div>
      </section>

      {error ? (
        <div className="form-alert">{decodeURIComponent(error)}</div>
      ) : null}
      <ProductEditNavigation
        activeTab="profile"
        currentStep="profile"
        productId={product.id}
        setupFlow={setupFlow}
      />

      <form action={updateProductProfileAction} className="customer-form">
        <input name="product_id" type="hidden" value={product.id} />
        <input name="original_sku" type="hidden" value={product.sku} />
        {profileOnly ? <input name="profile_section" type="hidden" value="profile" /> : null}
        {setupFlow ? (
          <input name="setup_flow" type="hidden" value="product" />
        ) : null}

        <fieldset>
          <legend>Core Product</legend>
          <div className="form-grid">
            <label>
              SKU
              <input readOnly value={product.sku} />
            </label>
            <label>
              Product Name
              <input defaultValue={product.name} name="name" required />
            </label>
            <details className="sku-correction full-width-field">
              <summary>Correct SKU</summary>
              <div className="form-grid">
                <label>
                  Corrected SKU
                  <input autoComplete="off" name="corrected_sku" placeholder="Enter corrected SKU" />
                </label>
                <label>
                  Reason for correction
                  <input name="sku_correction_reason" placeholder="Example: Typo in original SKU" />
                </label>
              </div>
              <p className="fieldset-note">Historical order and invoice snapshots will keep the SKU recorded at the time.</p>
            </details>
            <ProductClassificationFields
              brands={brandOptions}
              categories={categoryOptions}
              subcategories={subcategoryOptions}
              productTypes={productTypeOptions}
              designStyles={designStyleOptions}
              initialBrandId={product.brand_id}
              initialCategoryId={product.category_id ?? ""}
              initialCategoryName={product.category_name ?? ""}
              initialSubcategoryId={product.subcategory_id ?? ""}
              initialProductTypeId={product.type_id ?? ""}
              initialDesignStyleId={product.design_style_id ?? ""}
              initialSuiteId={product.signature_suite_id ?? ""}
              suites={styleOptions}
            />
            <label>
              Collection / Family
              <input
                defaultValue={product.collection ?? ""}
                name="collection"
              />
            </label>
            <div className="full-width-field">
              <span className="field-label">Main Materials</span>
              <div className="checkbox-option-list product-material-options">
                {materialOptions.map((material) => <label className="checkbox-label" key={material.id}><input defaultChecked={product.material_ids.includes(material.id)} name="material_id" type="checkbox" value={material.id} />{material.name}</label>)}
                {materialOptions.length === 0 ? <span className="fieldset-note">No active materials have been configured.</span> : null}
              </div>
            </div>
          </div>
        </fieldset>

        <fieldset>
          <legend>{profileOnly ? "Profile Settings" : "Status / Eligibility"}</legend>
          <div className="form-grid">
            <label id="product-lifecycle-status">
              Lifecycle Status
              <select defaultValue={product.status} name="status">
                <option value="pending">Pending</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="discontinued">Discontinued</option>
                {!profileOnly || product.status === "deleted" ? <option value="deleted">Deleted</option> : null}
              </select>
            </label>
            {!profileOnly ? <label>
              Sellability
              <select
                defaultValue={product.sellability_status}
                name="sellability_status"
              >
                <option value="hidden">Hidden</option>
                <option value="sellable">Sellable</option>
                <option value="blocked">Blocked</option>
                <option value="override_required">Override Required</option>
              </select>
            </label> : null}
            <label>
              Customer Eligibility
              <select
                defaultValue={product.customer_eligibility_tag}
                name="customer_eligibility_tag"
              >
                <option value="all">All</option>
                <option value="ecommerce_only">Ecommerce Only</option>
                <option value="non_ecommerce_only">Non-ecommerce Only</option>
                <option value="exclusive">Exclusive</option>
              </select>
            </label>
            <label>
              Primary Showroom Count
              <select
                defaultValue={
                  product.counts_toward_primary_showroom_default === false
                    ? "no"
                    : "yes"
                }
                name="counts_toward_primary_showroom_default"
              >
                <option value="yes">Included</option>
                <option value="no">Excluded</option>
              </select>
            </label>
            <label className="full-width-field">
              Exclusion Reason
              <input
                defaultValue={product.primary_showroom_exclusion_reason ?? ""}
                name="primary_showroom_exclusion_reason"
              />
            </label>
          </div>
        </fieldset>

        {!profileOnly ? <fieldset>
          <legend>Description</legend>
          <div className="form-grid">
            <label className="full-width-field">
              Product Description
              <textarea
                defaultValue={product.description ?? ""}
                maxLength={3500}
                name="description"
                rows={7}
              />
            </label>
          </div>
        </fieldset> : null}

        <div className="form-actions">
          <button type="submit">
            {setupFlow ? "Save Profile and Continue to Pricing / Finish" : "Save Product Profile"}
          </button>
          <Link
            className="secondary-action secondary-action--light"
            href={`/?module=products&product=${product.id}`}
          >
            Cancel
          </Link>
        </div>
      </form>
    </section>
  );
}

export async function EditProductPricingForm({ error, finishOptions, loadProduct, productId, saveAction, setupFlow = false }: {
  error?: string;
  finishOptions: SelectOption[];
  loadProduct: LoadProduct;
  productId?: string;
  saveAction: FormAction;
  setupFlow?: boolean;
}) {
  const product = productId ? await loadProduct(productId) : null;
  if (!product) return <section className="dashboard-panel"><div className="form-alert">Product was not found.</div></section>;
  const { data: brandPricing, error: pricingError } = await createSupabaseUntypedAdminClient()
    .from("brand_product_pricing_setting")
    .select("imap_multiplier, msrp_multiplier, non_stocking_multiplier")
    .eq("brand_id", product.brand_id)
    .maybeSingle();
  if (pricingError && !["42P01", "PGRST205"].includes(pricingError.code)) throw new Error(pricingError.message);
  const finishClient = createSupabaseUntypedAdminClient();
  const [finishCategories, finishSubcategories, surfaceProcesses] = await Promise.all([
    finishClient.from("finish_category").select("id, name").eq("is_active", true).order("sort_order").order("name"),
    finishClient.from("finish_subcategory").select("id, name, finish_category_id").eq("is_active", true).order("name"),
    finishClient.from("finish_surface_process").select("id, name, finish_subcategory_id").eq("is_active", true).order("name"),
  ]);
  const finishTaxonomyError = finishCategories.error ?? finishSubcategories.error ?? surfaceProcesses.error;
  if (finishTaxonomyError) throw new Error(finishTaxonomyError.message);
  const defaults = {
    imap: product.imap_multiplier ?? Number(brandPricing?.imap_multiplier ?? DEFAULT_PRICING_MULTIPLIERS.imap),
    msrp: product.msrp_multiplier ?? Number(brandPricing?.msrp_multiplier ?? DEFAULT_PRICING_MULTIPLIERS.msrp),
    nonStocking: product.non_stocking_multiplier ?? Number(brandPricing?.non_stocking_multiplier ?? DEFAULT_PRICING_MULTIPLIERS.nonStocking),
  };
  const mainFinishId = finishOptions.find((finish) => product.finishes.includes(finish.name))?.id ?? "";

  return <section className="dashboard-panel">
    <section className="record-hero"><div><Link className="subtle-link" href={`/?module=products&product=${product.id}&product_tab=profile`}>Product Profile</Link><div className="record-title-row"><h2>Edit Pricing / Finish</h2></div><p>{product.sku} / {product.name}</p></div></section>
    {error ? <div className="form-alert">{decodeURIComponent(error)}</div> : null}
    <ProductEditNavigation
      activeTab="profile"
      currentStep="pricing"
      productId={product.id}
      setupFlow={setupFlow}
    />
    <form action={saveAction} className="customer-form">
      <input name="product_id" type="hidden" value={product.id} />
      {setupFlow ? <input name="setup_flow" type="hidden" value="product" /> : null}
      <fieldset><legend>Product Pricing</legend><ProductPricingFields basePrice={product.default_price} currency={product.currency} defaults={defaults} /></fieldset>
      <fieldset><legend>Main Finish</legend><ProductFinishFields categories={finishCategories.data ?? []} finishes={finishOptions} initialFinishId={mainFinishId} processes={surfaceProcesses.data ?? []} subcategories={finishSubcategories.data ?? []} /></fieldset>
      <div className="form-actions"><button type="submit">{setupFlow ? "Save Pricing / Finish and Continue to Specs" : "Save Pricing / Finish"}</button><Link className="secondary-action secondary-action--light" href={`/?module=products&product=${product.id}&product_tab=profile`}>Cancel</Link>{setupFlow ? <Link className="secondary-action secondary-action--light" href={`/?module=edit-product-specs&product=${product.id}&spec_section=dimensions&setup=product`}>Skip to Specs</Link> : null}</div>
    </form>
  </section>;
}

export async function EditProductSpecsForm({
  error,
  productId,
  setupFlow,
  specSection = "dimensions",
  loadProduct,
  updateProductSpecsAction,
}: {
  error?: string;
  productId?: string;
  setupFlow?: boolean;
  specSection?: string;
  loadProduct: (productId: string) => Promise<(Pick<ProductEditProduct, "id" | "sku" | "name" | "body_width" | "body_depth" | "body_height" | "body_dimension_unit" | "specAttributes" | "hangingConfig"> & { slopedCeilingCompatible: boolean | null; minHeightIn: number | null; maxHeightIn: number | null }) | null>;
  updateProductSpecsAction: FormAction;
}) {
  const product = productId ? await loadProduct(productId) : null;

  if (!productId || !product) {
    return (
      <section className="dashboard-panel">
        <div className="form-alert">Product was not found.</div>
        <Link
          className="secondary-action secondary-action--light"
          href="/?module=products"
        >
          Back to Product Dashboard
        </Link>
      </section>
    );
  }

  const normalizeSpecName = (value: string) =>
    value.toLowerCase().replace(/[^a-z0-9]/g, "");
  const findSpec = (names: string[]) => {
    const wantedNames = new Set(names.map(normalizeSpecName));
    return (
      product.specAttributes.find((spec) =>
        wantedNames.has(normalizeSpecName(spec.attribute_name)),
      ) ?? null
    );
  };
  const fieldGroups: Record<
    string,
    {
      label: string;
      fields: {
        key: string;
        label: string;
        names: string[];
        attributeName?: string;
        unit?: string;
        inputType?: "yesNo";
        showUnit?: boolean;
      }[];
    }
  > = {
    dimensions: {
      label: "Dimensions and Weight",
      fields: [
        {
          key: "body_dimension",
          label: "Body Dimension",
          names: ["body dimension", "body dimensions", "body size"],
          unit: "in",
        },
        {
          key: "shade_dimension",
          label: "Shade Dimension",
          names: ["shade dimension", "shade dimensions", "shade size"],
          unit: "in",
        },
        {
          key: "net_weight",
          label: "Net Weight",
          names: ["net weight", "product net weight"],
          unit: "lb",
        },
      ],
    },
    electrical: {
      label: "Electrical / Bulbs",
      fields: [
        {
          key: "max_wattage",
          label: "Max Wattage",
          names: ["max wattage", "maximum wattage"],
          unit: "W",
        },
        { key: "voltage", label: "Voltage", names: ["voltage"], unit: "V" },
        {
          key: "bulb_base",
          label: "Bulb Base",
          attributeName: "Socket Type",
          names: ["socket type", "bulb base"],
          showUnit: false,
        },
        {
          key: "number_of_bulbs",
          label: "Number of Bulbs",
          names: ["number of bulbs", "bulb count"],
          showUnit: false,
        },
        {
          key: "bulb_category",
          label: "Bulb Category",
          names: ["bulb category"],
          showUnit: false,
        },
        {
          key: "bulb_type",
          label: "Bulb Type",
          names: ["bulb type", "bulb types"],
          showUnit: false,
        },
        {
          key: "max_bulbs_wattage",
          label: "Max Bulbs Wattage",
          names: [
            "max bulbs wattage",
            "max bulb wattage",
            "maximum bulbs wattage",
            "max bulb voltage",
            "maximum bulb voltage",
          ],
          unit: "W",
        },
        {
          key: "bulbs_included",
          label: "Bulbs Included",
          names: ["bulbs included", "bulb included"],
          inputType: "yesNo",
          showUnit: false,
        },
      ],
    },
    hanging: {
      label: "Hanging / Suspension",
      fields: [
        {
          key: "canopy_dimensions",
          label: "Canopy Dimensions",
          names: ["canopy dimensions", "canopy shape / size", "canopy shape and size", "canopy size"],
          unit: "in",
        },
        {
          key: "suspension_system",
          label: "Mounting Type",
          names: ["mounting type", "suspension system", "suspension type"],
          showUnit: false,
        },
      ],
    },
    led: {
      label: "Integrated LED",
      fields: [
        {
          key: "integrated_led",
          label: "Integrated LED",
          names: ["integrated led", "integrated led fixture"],
          inputType: "yesNo",
          showUnit: false,
        },
        {
          key: "dimmable",
          label: "Dimmable",
          names: ["dimmable"],
          inputType: "yesNo",
          showUnit: false,
        },
        {
          key: "dimmer_type",
          label: "Dimmer Type",
          names: ["dimmer type"],
          showUnit: false,
        },
        {
          key: "color_temperature",
          label: "Color Temperature",
          names: ["color temperature", "kelvin"],
          unit: "K",
        },
        {
          key: "lumen",
          label: "Lumen",
          names: ["lumen", "lumens"],
          unit: "lm",
        },
      ],
    },
    safety: {
      label: "Safety / Identifiers",
      fields: [
        {
          key: "dry_rated",
          label: "Dry Rated",
          names: ["dry rated"],
          inputType: "yesNo",
          showUnit: false,
        },
        {
          key: "damp_rated",
          label: "Damp Rated",
          names: ["damp rated"],
          inputType: "yesNo",
          showUnit: false,
        },
        {
          key: "safety_rating",
          label: "Safety Rating",
          names: ["safety rating", "safety rate", "ul etl"],
        },
        { key: "upc_code", label: "UPC Code", names: ["upc", "upc code"] },
        {
          key: "hs_code",
          label: "HS Code",
          names: ["hs code", "harmonized system code", "harmonized code"],
        },
      ],
    },
    packing: {
      label: "Packing Specification",
      fields: [
        {
          key: "cardboard_spec",
          label: "Cardboard Spec",
          names: ["cardboard spec", "cardboard specification"],
          showUnit: false,
        },
        {
          key: "foam_density",
          label: "Foam Density",
          names: ["foam density"],
          showUnit: false,
        },
      ],
    },
  };
  const sectionKey = Object.keys(fieldGroups).includes(specSection)
    ? specSection
    : "dimensions";
  const section = fieldGroups[sectionKey];
  const canopySpec = findSpec(["canopy dimensions", "canopy shape / size", "canopy shape and size", "canopy size"]);
  const legacyCanopy = canopySpec ? canopyParts(canopySpec.attribute_name, canopySpec.attribute_value) : null;
  const knownSpecNames = new Set(
    Object.values(fieldGroups).flatMap((group) =>
      group.fields.flatMap((field) => field.names.map(normalizeSpecName)),
    ),
  );
  const otherSpecs = product.specAttributes.filter(
    (spec) => !knownSpecNames.has(normalizeSpecName(spec.attribute_name)),
  );

  return (
    <section className="dashboard-panel">
      <section className="record-hero">
        <div>
          <Link
            className="subtle-link"
            href={`/?module=products&product=${product.id}&product_tab=specs`}
          >
            Product Specs
          </Link>
          <div className="record-title-row">
            <h2>Edit Product Specs</h2>
          </div>
          <p>
            {product.sku} / {product.name}
          </p>
        </div>
      </section>

      {error ? (
        <div className="form-alert" role="alert">{decodeURIComponent(error)}</div>
      ) : null}
      {setupFlow ? (
        <ProductSetupGuide currentStep="specs" productId={product.id} />
      ) : (
        <nav className="tab-nav" aria-label="Product detail tabs">
          {PRODUCT_DETAIL_TABS.map((tab) => (
            <Link
              aria-current={tab.key === "specs" ? "page" : undefined}
              href={`/?module=products&product=${product.id}&product_tab=${tab.key}`}
              key={tab.key}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
      )}

      <ProductSpecEditTabs
        currentSection={specSection === "other" ? "other" : sectionKey}
        productId={product.id}
        setupFlow={Boolean(setupFlow)}
        tabs={[
          ...Object.entries(fieldGroups).map(([key, group]) => ({
            key,
            label: group.label,
          })),
          { key: "other", label: "Other Specs" },
        ]}
      />

      <form action={updateProductSpecsAction} className="customer-form" id="product-spec-edit-form">
        <input name="product_id" type="hidden" value={product.id} />
        <input
          name="spec_section"
          type="hidden"
          value={specSection === "other" ? "other" : sectionKey}
        />
        {setupFlow ? (
          <input name="setup_flow" type="hidden" value="product" />
        ) : null}

        {specSection === "other" ? (
          <fieldset>
            <legend>Other Saved Specs</legend>
            {otherSpecs.length === 0 ? (
              <p className="fieldset-note">
                No other specs saved yet. Add custom specs below.
              </p>
            ) : null}
            <div className="form-grid">
              {otherSpecs.map((spec) => (
                <Fragment key={spec.id}>
                  <input
                    name="spec_fields"
                    type="hidden"
                    value={`${spec.id}|${spec.attribute_name}`}
                  />
                  <input
                    name={`spec_id_${spec.id}`}
                    type="hidden"
                    value={spec.id}
                  />
                  <label>
                    {spec.attribute_name}
                    <input
                      defaultValue={spec.attribute_value}
                      name={`spec_value_${spec.id}`}
                    />
                  </label>
                  <label>
                    Unit
                    <input
                      defaultValue={spec.unit ?? ""}
                      name={`spec_unit_${spec.id}`}
                    />
                  </label>
                </Fragment>
              ))}
            </div>
            <div className="form-subsection">
              <h3>Add Custom Specs</h3>
              <div className="form-grid">
                {[1, 2, 3].map((rowNumber) => (
                  <Fragment key={rowNumber}>
                    <label>
                      Spec Name
                      <input
                        name={`custom_spec_name_${rowNumber}`}
                        placeholder="Example: Backplate Material"
                      />
                    </label>
                    <label>
                      Spec Value
                      <input
                        name={`custom_spec_value_${rowNumber}`}
                        placeholder="Example: Steel"
                      />
                    </label>
                    <label>
                      Unit
                      <input
                        name={`custom_spec_unit_${rowNumber}`}
                        placeholder="Optional"
                      />
                    </label>
                  </Fragment>
                ))}
              </div>
            </div>
          </fieldset>
        ) : section.fields.length > 0 ? (
          <fieldset>
            <legend>{section.label}</legend>
            {sectionKey === "dimensions" ? (
              <div className="body-dimension-edit">
                <div className="body-dimension-fields">
                  {([
                    ["body_width", "Width", product.body_width],
                    ["body_depth", "Depth", product.body_depth],
                    ["body_height", "Height", product.body_height],
                  ] as const).map(([name, fieldLabel, value]) => (
                    <label key={name}>
                      {fieldLabel}
                      <input defaultValue={value ?? ""} min="0.001" name={name} required step="0.001" type="number" />
                    </label>
                  ))}
                  <label>
                    Unit
                    <select defaultValue={product.body_dimension_unit || "in"} name="body_dimension_unit" required>
                      {BODY_DIMENSION_UNITS.map((unit) => (
                        <option key={unit} value={unit}>
                          {{ in: "Inch", cm: "Centimeter", mm: "Millimeter", m: "Meter", ft: "Foot" }[unit]}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                {product.body_width !== null && product.body_depth !== null && product.body_height !== null ? (
                  <p className="fieldset-note">Body Dimension: {formatBodyDimensions({
                    width: product.body_width,
                    depth: product.body_depth,
                    height: product.body_height,
                    unit: product.body_dimension_unit as BodyDimensionUnit,
                  })}</p>
                ) : findSpec(["body dimension", "body dimensions", "body size"]) ? (
                  <p className="fieldset-note">Legacy Body Dimension: {findSpec(["body dimension", "body dimensions", "body size"])?.attribute_value}</p>
                ) : null}
              </div>
            ) : null}
            {sectionKey === "led" ? (
              <ProductLedSpecFields
                fields={section.fields.map((field) => {
                  const existingSpec = findSpec(field.names);

                  return {
                    existingId: existingSpec?.id ?? null,
                    inputType: field.inputType,
                    key: field.key,
                    label: field.label,
                    showUnit: field.showUnit,
                    unit: existingSpec?.unit ?? field.unit ?? "",
                    value: existingSpec?.attribute_value ?? "",
                  };
                })}
              />
            ) : (
              <div className={sectionKey === "electrical" ? "form-grid electrical-spec-grid" : "form-grid"}>
                {section.fields.filter((field) => sectionKey !== "dimensions" || field.key !== "body_dimension").map((field) => {
                  const existingSpec = findSpec(field.names);
                  const isChecked = ["yes", "true", "included", "1"].includes(
                    (existingSpec?.attribute_value ?? "").toLowerCase(),
                  );

                  return (
                    <Fragment key={field.key}>
                      <input
                        name="spec_fields"
                        type="hidden"
                        value={`${field.key}|${field.attributeName ?? field.label}`}
                      />
                      {existingSpec ? (
                        <input
                          name={`spec_id_${field.key}`}
                          type="hidden"
                          value={existingSpec.id}
                        />
                      ) : null}
                      {field.inputType === "yesNo" ? (
                        <label>
                          {field.label}
                          <select defaultValue={isChecked ? "Yes" : "No"} name={`spec_value_${field.key}`} required>
                            <option value="Yes">Yes</option>
                            <option value="No">No</option>
                          </select>
                        </label>
                      ) : field.showUnit !== false ? (
                        <label className="full-width-field">
                          {field.label}
                          <span className="spec-input-row">
                            <input
                              defaultValue={field.key === "canopy_dimensions" ? legacyCanopy?.dimensions ?? "" : existingSpec?.attribute_value ?? ""}
                              name={`spec_value_${field.key}`}
                            />
                            <input
                              aria-label={`${field.label} unit`}
                              defaultValue={
                                existingSpec?.unit ?? field.unit ?? ""
                              }
                              name={`spec_unit_${field.key}`}
                            />
                          </span>
                        </label>
                      ) : field.key === "bulb_base" ? (
                        <label>
                          {field.label}
                          <select defaultValue={existingSpec?.attribute_value ?? ""} name={`spec_value_${field.key}`}>
                            <option value="">Not set</option>
                            {BULB_BASE_OPTIONS.map((option) => <option key={option.code} value={option.code}>{option.label}</option>)}
                          </select>
                        </label>
                      ) : field.key === "bulb_category" ? (
                        <label>
                          {field.label}
                          <select defaultValue={existingSpec?.attribute_value ?? ""} name={`spec_value_${field.key}`} required>
                            <option disabled value="">Select bulb category</option>
                            {BULB_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
                          </select>
                        </label>
                      ) : field.key === "suspension_system" ? (
                        <label>
                          {field.label}
                          <select
                            defaultValue={existingSpec?.attribute_value ?? ""}
                            name={`spec_value_${field.key}`}
                          >
                            <option value="">Not set</option>
                            <option value="Standard">
                              Standard - installed onto ceiling box
                            </option>
                            <option value="Heavy Duty">
                              Heavy Duty - mounted to building structure
                            </option>
                          </select>
                        </label>
                      ) : (
                        <label>
                          {field.label}
                          <input
                            defaultValue={existingSpec?.attribute_value ?? ""}
                            name={`spec_value_${field.key}`}
                          />
                        </label>
                      )}
                      {field.showUnit === false ? (
                        <input
                          name={`spec_unit_${field.key}`}
                          type="hidden"
                          value=""
                        />
                      ) : null}
                    </Fragment>
                  );
                })}
              </div>
            )}
          </fieldset>
        ) : null}

        {sectionKey === "hanging" && specSection !== "other" ? (
          <fieldset>
            <legend>Hanging Configuration</legend>
            <input name="include_hanging_config" type="hidden" value="yes" />
            <div className="form-grid">
              <ProductHangingFields
                chainLength={product.hangingConfig?.chain_length ?? null}
                initialDownrodIncluded={product.hangingConfig?.downrod_included ?? null}
                initialMountingType={product.hangingConfig?.mounting_type ?? null}
                legacyRodLength={product.hangingConfig?.rod_length ?? null}
                rods={product.hangingConfig?.rods ?? []}
                minHeight={product.minHeightIn}
                maxHeight={product.maxHeightIn}
              />
              <label>
                Sloped Ceiling Compatible
                <select defaultValue={product.slopedCeilingCompatible === true ? "yes" : product.slopedCeilingCompatible === false ? "no" : ""} name="hanging_sloped_ceiling_compatible">
                  <option value="">Not set</option>
                  <option value="yes">Yes</option>
                  <option value="no">No</option>
                </select>
              </label>
              <label>
                Wire Length (in)
                <input
                  defaultValue={normalizeInchLength(product.hangingConfig?.wire_length) ?? product.hangingConfig?.wire_length ?? ""}
                  inputMode="decimal"
                  name="hanging_wire_length"
                />
              </label>
              <label>
                Canopy Shape
                <input
                  defaultValue={product.hangingConfig?.canopy_detail ?? legacyCanopy?.shape ?? ""}
                  name="hanging_canopy_detail"
                />
              </label>
              <label className="full-width-field">
                Hanging Notes
                <textarea
                  defaultValue={product.hangingConfig?.notes ?? ""}
                  name="hanging_notes"
                  rows={4}
                />
              </label>
            </div>
          </fieldset>
        ) : null}

        {error && sectionKey === "hanging" ? (
          <div className="form-alert" role="alert">{decodeURIComponent(error)}</div>
        ) : null}
        <div className="form-actions">
          <ProductSpecSaveButton label={setupFlow ? "Save Specs and Continue to Packing" : sectionKey === "hanging" ? "Save Hanging / Suspension Specs" : "Save Product Specs"} />
          <Link
            className="secondary-action secondary-action--light"
            href={`/?module=products&product=${product.id}&product_tab=specs`}
          >
            Cancel
          </Link>
          {setupFlow ? (
            <Link
              className="secondary-action secondary-action--light"
              href={`/?module=add-product-box&product=${product.id}&setup=product`}
            >
              Skip to Packing
            </Link>
          ) : null}
        </div>
      </form>
    </section>
  );
}

export async function EditProductBoxesForm({
  boxId,
  error,
  packingOnly = false,
  productId,
  setupFlow,
  loadProduct,
  updateProductBoxesAction,
}: {
  boxId?: string;
  error?: string;
  packingOnly?: boolean;
  productId?: string;
  setupFlow?: boolean;
  loadProduct: LoadProduct;
  updateProductBoxesAction: FormAction;
}) {
  const product = productId ? await loadProduct(productId) : null;

  if (!productId || !product) {
    return (
      <section className="dashboard-panel">
        <div className="form-alert">Product was not found.</div>
        <Link
          className="secondary-action secondary-action--light"
          href="/?module=products"
        >
          Back to Product Dashboard
        </Link>
      </section>
    );
  }
  const selectedBox = boxId ? product.packingBoxes.find((box) => box.id === boxId) : null;
  if (boxId && !selectedBox) return <section className="dashboard-panel"><div className="form-alert">Box was not found.</div></section>;
  const boxesToEdit = selectedBox ? [selectedBox] : product.packingBoxes;

  const normalizePackingSpecName = (value: string) =>
    value.toLowerCase().replace(/[^a-z0-9]/g, "");
  const packingSpecValue = (...names: string[]) => {
    const wantedNames = new Set(names.map(normalizePackingSpecName));
    const spec = product.specAttributes.find((item) =>
      wantedNames.has(normalizePackingSpecName(item.attribute_name)),
    );

    return spec?.attribute_value ?? "";
  };

  return (
    <section className="dashboard-panel">
      <section className="record-hero">
        <div>
          <Link
            className="subtle-link"
            href={`/?module=products&product=${product.id}&product_tab=packing`}
          >
            Packing / Boxes
          </Link>
          <div className="record-title-row">
            <h2>{selectedBox ? `Edit Box ${selectedBox.box_sequence}` : packingOnly ? "Edit Packing Specification" : "Edit Product Boxes"}</h2>
          </div>
          <p>
            {product.sku} / {product.name}
          </p>
        </div>
      </section>

      {error ? (
        <div className="form-alert">{decodeURIComponent(error)}</div>
      ) : null}
      <ProductEditNavigation
        activeTab="packing"
        currentStep="packing"
        productId={product.id}
        setupFlow={setupFlow}
      />

      <form action={updateProductBoxesAction} className="customer-form">
        <input name="product_id" type="hidden" value={product.id} />
        {selectedBox ? <input name="target_box_id" type="hidden" value={selectedBox.id} /> : null}
        {packingOnly ? <input name="packing_only" type="hidden" value="1" /> : null}
        {setupFlow ? (
          <input name="setup_flow" type="hidden" value="product" />
        ) : null}

        {!selectedBox ? <fieldset>
          <legend>Packing Specification</legend>
          <div className="form-grid">
            <label>
              Pieces Per Carton (Pcs/Ctn)
              <input defaultValue={product.pieces_per_carton} min="0.001" name="pieces_per_carton" required step="0.001" type="number" />
            </label>
            <label className="checkbox-label">
              <input defaultChecked={product.no_box_needed} name="no_box_needed" type="checkbox" />
              No box needed
            </label>
            <label>
              Cardboard Spec
              <input
                defaultValue={packingSpecValue(
                  "cardboard spec",
                  "cardboard specification",
                )}
                name="cardboard_spec"
                placeholder="Example: 150 LBS or 200 LBS"
              />
            </label>
            <label>
              Foam Density
              <input
                defaultValue={packingSpecValue("foam density")}
                name="foam_density"
                placeholder="Example: 8 kg or 12 kg"
              />
            </label>
          </div>
          <p className="fieldset-note">
            These packing standards can be provided to vendors/factories for
            production and packaging requirements.
          </p>
        </fieldset> : null}

        {!packingOnly ? <fieldset>
          <legend>Existing Boxes</legend>
          <div className="box-edit-list">
            {boxesToEdit.length === 0 ? (
              <p className="fieldset-note">
                No active boxes yet. Use Add Box from the Packing / Boxes page.
              </p>
            ) : (
              boxesToEdit.map((box) => (
                <section className="box-edit-panel" key={box.id}>
                  <div className="box-edit-header">
                    <div className="box-edit-title-row">
                      <strong>Box {box.box_sequence}</strong>
                      <label className="checkbox-label checkbox-label--box-header">
                        <input
                          defaultChecked={box.is_required_for_sale}
                          name={`is_required_for_sale_${box.id}`}
                          type="checkbox"
                        />
                        Required Box
                      </label>
                    </div>
                    <label className="checkbox-label checkbox-label--compact">
                      <input
                        name="delete_box_ids"
                        type="checkbox"
                        value={box.id}
                      />
                      Delete
                    </label>
                    <input name="box_ids" type="hidden" value={box.id} />
                  </div>
                  <div className="form-grid box-edit-grid">
                    <label className="box-field--label">
                      Label
                      <input
                        defaultValue={box.box_label ?? ""}
                        name={`box_label_${box.id}`}
                      />
                    </label>
                    <BoxMeasurementFields compact suffix={`_${box.id}`} values={{ width: box.box_width, depth: box.box_length, height: box.box_height, netWeight: box.net_weight, grossWeight: box.gross_weight }} />
                    <label className="box-field--notes">
                      Notes
                      <input
                        defaultValue={box.notes ?? ""}
                        name={`notes_${box.id}`}
                      />
                    </label>
                  </div>
                </section>
              ))
            )}
          </div>
        </fieldset> : null}

        <div className="form-actions">
          <button type="submit">
            {setupFlow ? "Save Packing and Continue to Images" : selectedBox ? "Save Box" : packingOnly ? "Save Packing Specification" : "Save Product Boxes"}
          </button>
          <Link
            className="secondary-action secondary-action--light"
            href={`/?module=products&product=${product.id}&product_tab=packing`}
          >
            Cancel
          </Link>
        </div>
      </form>
    </section>
  );
}

export async function AddProductBoxForm({
  error,
  productId,
  setupFlow,
  loadProduct,
  addProductBoxAction,
}: {
  error?: string;
  productId?: string;
  setupFlow?: boolean;
  loadProduct: LoadProduct;
  addProductBoxAction: FormAction;
}) {
  const product = productId ? await loadProduct(productId) : null;

  if (!productId || !product) {
    return (
      <section className="dashboard-panel">
        <div className="form-alert">Product was not found.</div>
        <Link
          className="secondary-action secondary-action--light"
          href="/?module=products"
        >
          Back to Product Dashboard
        </Link>
      </section>
    );
  }

  const nextBoxSequence =
    product.packingBoxes.reduce(
      (max, box) => Math.max(max, box.box_sequence),
      0,
    ) + 1;

  return (
    <section className="dashboard-panel">
      <section className="record-hero">
        <div>
          <Link
            className="subtle-link"
            href={`/?module=products&product=${product.id}&product_tab=packing`}
          >
            Packing / Boxes
          </Link>
          <div className="record-title-row">
            <h2>Add Product Box</h2>
          </div>
          <p>
            {product.sku} / {product.name}
          </p>
        </div>
      </section>

      {error ? (
        <div className="form-alert">{decodeURIComponent(error)}</div>
      ) : null}
      <ProductEditNavigation
        activeTab="packing"
        currentStep="packing"
        productId={product.id}
        setupFlow={setupFlow}
      />

      <form action={addProductBoxAction} className="customer-form">
        <input name="product_id" type="hidden" value={product.id} />
        {setupFlow ? (
          <input name="setup_flow" type="hidden" value="product" />
        ) : null}

        <fieldset>
          <legend>Box Information</legend>
          <div className="form-grid">
            <label>
              Box No.
              <input
                readOnly
                value={`Box ${nextBoxSequence} - generated by system`}
              />
            </label>
            <label>
              Label
              <input name="new_box_label" placeholder="Optional box label" />
            </label>
            <BoxMeasurementFields prefix="new_" />
            <label className="checkbox-label">
              <input
                defaultChecked
                name="new_is_required_for_sale"
                type="checkbox"
              />
              Required Box
            </label>
            <label className="full-width-field">
              Notes
              <textarea name="new_notes" rows={3} />
            </label>
          </div>
        </fieldset>

        <div className="form-actions">
          <button className="primary-action product-box-form-action" type="submit">Save Box</button>
          <Link
            className="secondary-action secondary-action--light product-box-form-action"
            href={`/?module=products&product=${product.id}&product_tab=packing`}
          >
            Cancel
          </Link>
          {setupFlow ? (
            <Link
              className="primary-action"
              href={`/?module=edit-product-inventory&product=${product.id}&setup=product`}
            >
              Continue to Inventory
            </Link>
          ) : null}
        </div>
      </form>
    </section>
  );
}

export async function EditProductInventoryForm({
  error,
  productId,
  returnModule,
  setupFlow,
  warehouseLocationOptions,
  warehouseOptions,
  loadProduct,
  updateProductInventoryAction,
}: {
  error?: string;
  productId?: string;
  returnModule?: string;
  setupFlow?: boolean;
  warehouseLocationOptions: WarehouseLocationOption[];
  warehouseOptions: SelectOption[];
  loadProduct: LoadProduct;
  updateProductInventoryAction: FormAction;
}) {
  const product = productId ? await loadProduct(productId) : null;
  const holdUnassigned = await unassignedInventoryOnHold();
  const returnToPart = returnModule === "product-parts";
  const inventoryHref = returnToPart
    ? `/?module=product-parts&part=${productId}&product_tab=inventory`
    : `/?module=products&product=${productId}&product_tab=inventory`;

  if (!productId || !product) {
    return (
      <section className="dashboard-panel">
        <div className="form-alert">Product was not found.</div>
        <Link
          className="secondary-action secondary-action--light"
          href="/?module=products"
        >
          Back to Product Dashboard
        </Link>
      </section>
    );
  }

  const editableBalances = product.inventoryBalances.filter(
    (balance) => balance.quantity_on_hand > 0 && !isDemolishedBalance(balance),
  );
  const unassignedBalances = editableBalances.filter(isUnassignedInventoryBalance);

  return (
    <section className="dashboard-panel">
      <section className="record-hero">
        <div>
          <Link className="subtle-link" href={returnToPart ? "/?module=product-parts" : "/?module=products"}>
            {returnToPart ? "Parts Dashboard" : "Product Dashboard"}
          </Link>
          <div className="record-title-row">
            <h2>Edit Inventory / Locations</h2>
          </div>
          <p>
            <Link className="subtle-link" href={inventoryHref}>
              {product.sku} / {product.name}
            </Link>
          </p>
        </div>
      </section>

      {error ? (
        <div className="form-alert">{decodeURIComponent(error)}</div>
      ) : null}
      {!returnToPart ? (
        <ProductEditNavigation
          activeTab="inventory"
          currentStep="inventory"
          productId={product.id}
          setupFlow={setupFlow}
        />
      ) : null}

      {unassignedBalances.length > 0 ? (
        <div className="inventory-unassigned-warning" role="status">
          <strong>Location Unassigned:</strong> {unassignedBalances.map((balance) => `${balance.box_sequence ? `Box ${balance.box_sequence}: ` : ""}${numberFormatter.format(balance.quantity_on_hand)}`).join(", ")} units are at a temporary location. {unassignedBalances.some((balance) => balance.inventory_condition === "regular") ? "Regular units are available for sales and allocations." : "These units are on hold."} Move this balance to its real section when known. If you add a separate location row, reduce this balance by the same quantity.
        </div>
      ) : null}

      <form action={updateProductInventoryAction} className="customer-form">
        <input name="product_id" type="hidden" value={product.id} />
        {setupFlow ? (
          <input name="setup_flow" type="hidden" value="product" />
        ) : null}
        {returnToPart ? (
          <input name="return_module" type="hidden" value="product-parts" />
        ) : null}

        <fieldset>
          <legend>Inventory Totals</legend>
          <p className="fieldset-note">
            Enter the new physical total below. Stock without a known location will be saved as Location Unassigned and treated as {holdUnassigned ? "on hold" : "regular inventory"} under Admin Product Settings. Current totals are calculated after saving.
          </p>
          <div className="form-grid">
            <label>
              {product.no_box_needed ? "Expected Physical Total" : "Expected Physical Complete SKU Sets"}
              <input
                defaultValue={product.on_hand_quantity}
                min={0}
                name="expected_on_hand_quantity"
                required
                step={1}
                type="number"
              />
            </label>
            <label>
              {product.no_box_needed ? "Allocated" : "Allocated Complete SKU Sets"}
              <input
                defaultValue={product.allocated_quantity}
                min={0}
                name="allocated_quantity"
                required
                step={1}
                type="number"
              />
            </label>
          </div>
          <InventoryReconciliationGuard
            holdUnassigned={holdUnassigned}
            existingBalances={editableBalances.map((balance) => ({
              id: balance.id,
              boxId: product.packingBoxes.find((box) => box.box_sequence === balance.box_sequence)?.id ?? null,
            }))}
            locations={warehouseLocationOptions.map((location) => ({ id: location.id, zoneCode: location.zone_code, isPickable: location.is_pickable }))}
            noBoxNeeded={product.no_box_needed}
            requiredBoxIds={product.packingBoxes.length === 0 && !product.no_box_needed
              ? ["__create_default_box_1__"]
              : product.packingBoxes.filter((box) => box.is_required_for_sale).map((box) => box.id)}
          />
        </fieldset>

        <InventoryLocationDrafts
          boxes={product.packingBoxes}
          existingCount={editableBalances.length}
          locations={warehouseLocationOptions}
          noBoxNeeded={product.no_box_needed}
          warehouses={warehouseOptions}
          existingRows={editableBalances.map((balance) => (
                <div className={`inventory-balance-entry${isUnassignedInventoryBalance(balance) ? " inventory-balance-entry--unassigned" : ""}`} key={balance.id}>
                  <input name="balance_ids" type="hidden" value={balance.id} />
                  <strong className="inventory-balance-box-name">
                    {balance.box_sequence
                      ? `Box ${balance.box_sequence}${balance.box_label ? ` / ${balance.box_label}` : ""}`
                      : "Unassigned to box"}
                    {isUnassignedInventoryBalance(balance) ? <span className="inventory-unassigned-badge">Location Unassigned</span> : null}
                  </strong>
                  <label className="inventory-balance-field inventory-balance-field--on-hand">
                    <span>On Hand</span>
                    <input
                      aria-label="On Hand"
                      defaultValue={Math.trunc(balance.quantity_on_hand)}
                      min={0}
                      name={`quantity_on_hand_${balance.id}`}
                      step={1}
                      type="number"
                    />
                  </label>
                  <label className="inventory-balance-field inventory-balance-field--condition">
                    <span>Condition</span>
                    <select
                      aria-label="Condition"
                      defaultValue={balance.inventory_condition}
                      name={`inventory_condition_${balance.id}`}
                    >
                      <option value="regular">Regular</option>
                      <option value="to_be_inspected">To Be Inspected</option>
                      <option value="hold">Hold</option>
                      <option value="damaged">Damaged</option>
                      <option value="demolished_trash">Demolished / Trash</option>
                    </select>
                  </label>
                  <InventoryLocationPicker
                    balanceId={balance.id}
                    initialLocationId={balance.warehouse_location_id}
                    initialWarehouseId={balance.warehouse_id}
                    initialWarehouseName={balance.warehouse_name}
                    locations={warehouseLocationOptions}
                    warehouses={warehouseOptions}
                  />
                </div>
          ))}
        />

        <div className="form-actions">
          <button type="submit">
            {setupFlow ? "Save Inventory and Continue to Parts" : "Save Inventory / Locations"}
          </button>
          <Link
            className="secondary-action secondary-action--light"
            href={inventoryHref}
          >
            Cancel
          </Link>
        </div>
      </form>
    </section>
  );
}
