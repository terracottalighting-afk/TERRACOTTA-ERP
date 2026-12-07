import { AddProductStatusFields } from "./add-product-status-fields";
import { AddProductFormFields, AddProductIdentityFields } from "./add-product-form-fields";
import type { AddProductErrors } from "@/lib/add-product-validation";
import { ProductSetupGuide, type ProductSetupStep } from "./product-setup-guide";
import { productSetupAfterContent } from "@/lib/product-setup-category";
import { inventoryEditorReturn, linkedPartHref, partEditorReturn, PRODUCT_DETAIL_TABS, productDetailHref, productEditHref, productEditorReturn, productInventoryReviewHref, productStockAndPartsHref, type PartProfileReturn, type ProductEditReturn } from "@/lib/product-navigation";
import { partAvailabilityReasons, type PartAvailabilityBreakdown } from "@/lib/product-part-summary";
import { isRelatedProductPart } from "@/lib/product-related-products";
import { ProductEditHeader, ProductEditReturnFields } from "./product-edit-header";
import { PartEditBreadcrumb, ProductBreadcrumb } from "./product-breadcrumb";
import { StatusBadge } from "@/components/ui";
import Link from "next/link";
import { Fragment } from "react";
import { dateLabel, fileSizeLabel, label, money, numberFormatter } from "@/lib/formatters";
import { isDemolishedBalance, isDemolishedZone, isUnassignedInventoryBalance } from "@/lib/inventory-quantity";
import { UNSPECIFIED_PICK_LOCATION_CODE } from "@/lib/inventory-location-reconciliation";
import { unassignedInventoryOnHold } from "@/lib/unassigned-inventory-policy";
import { createSupabaseAdminClient, createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";
import { PartParentProductPicker, type ParentProductOption } from "./part-parent-product-picker";
import { ProductLedSpecFields } from "./product-led-spec-fields";
import { ProductPartsEditRows } from "./product-parts-edit-rows";
import { InventoryLocationPicker } from "./inventory-location-picker";
import { InventoryLocationDrafts } from "./inventory-location-drafts";
import { InventoryStockMove } from "./inventory-stock-move";
import { InventorySaveForm, type InventorySaveResult } from "./inventory-save-form";
import { InventoryReconciliationGuard } from "./inventory-reconciliation-guard";
import { ProductClassificationFields } from "./product-classification-fields";
import type { ProductRelationshipOption } from "./product-relationship-fields";
import { ProductPricingFields } from "./product-pricing-fields";
import { ProductEditorDraftGuard } from "./product-editor-draft-guard";
import { ProductImageUploadForm } from "./product-image-upload-form";
import type { ProductImageUploadAction } from "@/lib/product-image-upload";
import { ProductFinishFields } from "./product-finish-fields";
import { ProductHangingFields } from "./product-hanging-fields";
import { ProductSaveButton } from "./product-save-button";
import { PartCustomerPriceField } from "./part-customer-price-field";
import { ProductVendorSelector, ProductVendorTermsFields } from "./product-vendor-fields";
import { ProductVendorRows } from "./product-vendor-rows";
import { ProductSpecEditTabs, ProductSpecSectionActions } from "./product-spec-edit-tabs";
import { PRODUCT_NET_WEIGHT_SPEC_NAMES, PRODUCT_SPEC_SECTIONS, productSpecStep, type ProductSpecSectionKey } from "@/lib/product-spec-workflow";
import { productSpecStatuses } from "@/lib/product-spec-status";
import type { HangingRod } from "@/lib/product-hanging-rods";
import { normalizeInchLength } from "@/lib/product-hanging-length";
import { canopyParts } from "@/lib/product-canopy-dimensions";
import { BoxMeasurementFields } from "./box-measurement-fields";
import { ProductSetupBoxList } from "./product-setup-box-list";
import { ProductBoxEntryForm } from "./product-box-entry-form";
import { ProductStepNotice } from "./product-step-notice";
import type { ProductBoxSaveResult } from "@/lib/product-box-entry";
import { nextProductBoxNumber } from "@/lib/product-box-number";
import { DEFAULT_PRICING_MULTIPLIERS } from "@/lib/product-pricing";
import type { DesignStyleOption, StyleSuiteOption } from "@/lib/product-design-style";
import { BODY_DIMENSION_UNITS, formatBodyDimensions, type BodyDimensionUnit } from "@/lib/product-body-dimensions";
import { BULB_CATEGORIES } from "@/lib/product-bulb-category";
import { BULB_BASE_OPTIONS } from "@/lib/product-bulb-base";
import { PRODUCT_LIFECYCLE_CHOICES, PRODUCT_SELLABILITY_CHOICES } from "@/lib/product-lifecycle";

type FormAction = (formData: FormData) => Promise<void>;
type ProductImageCategory = "stock" | "detail" | "lifestyle" | "drawing" | "other";
type ImageEditFilter = ProductImageCategory | "all";
type SelectOption = { id: string; name: string };
type SubcategoryOption = SelectOption & { product_category_id: string; subcategory_code?: string };
type ProductTypeOption = SelectOption & { product_subcategory_id: string };
type WarehouseLocationOption = SelectOption & {
  warehouse_id: string;
  warehouse_name: string;
  location_code: string;
  is_pickable: boolean;
  is_receiving: boolean;
  is_damaged_location: boolean;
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
  subcategory_name?: string | null;
  type_id: string | null;
  type_name?: string | null;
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
    product_packing_box_id: string | null;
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
  materials: string[];
  name: string;
  no_box_needed: boolean;
  order_reserved_quantity: number | null;
  warehouse_reservations: { warehouseId: string; reserved: number }[] | null;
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
    display_dimension_unit: "in" | "cm" | "mm";
    display_weight_unit: "lb" | "kg";
    default_warehouse_id: string | null;
    default_warehouse_location_code: string | null;
    default_warehouse_location_id: string | null;
    default_warehouse_location_name: string | null;
    default_warehouse_name: string | null;
    gross_weight: number | null;
    id: string;
    inch_volume: number | null;
    is_required_for_sale: boolean;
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
    inventory_availability?: PartAvailabilityBreakdown;
    is_required: boolean;
    next_incoming_eta: string | null;
    notes: string | null;
    on_hand_quantity: number | null;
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
    unit_cost: number | null;
    currency: string | null;
    vendor_id: string;
    vendor_item_number: string | null;
    vendor_item_name: string | null;
    vendor_name: string;
  }[];
};
type LoadProduct = (productId: string) => Promise<ProductEditProduct | null>;
type LoadPartEditorRecord = (partId: string) => Promise<Pick<ProductEditProduct, "id" | "sku" | "name" | "currency" | "default_price"> | null>;

export function ProductEditNavigation({
  activeTab,
  currentStep,
  productId,
  returnContext = {},
  setupFlow = false,
}: {
  activeTab: string;
  currentStep: ProductSetupStep;
  productId: string;
  returnContext?: ProductEditReturn;
  setupFlow?: boolean;
}) {
  return setupFlow ? (
    <ProductSetupGuide currentStep={currentStep} productId={productId} returnContext={returnContext} />
  ) : (
    <nav className="tab-nav" aria-label="Product detail tabs">
      {PRODUCT_DETAIL_TABS.map((tab) => (
        <Link
          aria-current={tab.key === activeTab ? "page" : undefined}
          href={productDetailHref(productId, returnContext.listState, tab.key, returnContext.warehouseReturn)}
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
  createProductAction: (data: FormData) => Promise<{ href: string } | AddProductErrors>;
  designStyleOptions: DesignStyleOption[];
  error?: string;
  materialOptions: SelectOption[];
  relationshipOptions: ProductRelationshipOption[];
  styleOptions: StyleSuiteOption[];
}) {
  const defaultCategoryId = categoryOptions.find((category) => category.name.trim().toLowerCase().startsWith("all indoor fixtures"))?.id ?? "";

  return (
    <section className="dashboard-panel product-editor-panel add-product-panel">
      <header className="record-hero product-editor-header">
        <div>
          <Link className="subtle-link" href="/?module=products">
            Product Dashboard
          </Link>
          <div className="record-title-row">
            <h1>Add Product</h1>
          </div>
          <p>Save the product identity and classification first. Fixture setup opens Pricing / Finish next. Marketing Materials go directly to Product Content.</p>
        </div>
      </header>

      {error ? <div className="form-alert">{decodeURIComponent(error)}</div> : null}

      <ProductSetupGuide currentStep="profile" />

      <AddProductFormFields action={createProductAction}>
        <fieldset>
          <legend>Product Identity and Classification</legend>
          <p className="fieldset-note">Fields marked * are required.</p>
          <div className="form-grid">
            <AddProductIdentityFields />
            <ProductClassificationFields brands={brandOptions} categories={categoryOptions} subcategories={subcategoryOptions} productTypes={productTypeOptions} designStyles={designStyleOptions} initialCategoryId={defaultCategoryId} relationshipOptions={relationshipOptions} suites={styleOptions}
              fixtureFields={<>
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
              </>}
            />
          </div>
        </fieldset>

        <AddProductStatusFields />
      </AddProductFormFields>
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
  uploadProductImageAction: ProductImageUploadAction;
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
    <section className="dashboard-panel product-image-editor">
      {returnToPart ? (
        <ProductEditHeader partHref={mainTabHref("images")} product={product} title="Edit Part Images" />
      ) : <section className="record-hero product-editor-header">
        <div>
          <Link className="subtle-link" href={mainTabHref("profile")}>
            Product Detail
          </Link>
          <div className="record-title-row">
            <h2>Edit Product Images</h2>
          </div>
          <p>
            {product.sku} / {product.name}
          </p>
        </div>
      </section>}

      {error ? (
        <div className="form-alert">{decodeURIComponent(error)}</div>
      ) : null}
      {notice ? (
        <div className="product-editor-notice" role="status">{decodeURIComponent(notice)}</div>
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

      <form
        action={updateProductImagesAction}
        aria-label="Saved image gallery"
        className="customer-form"
        key={JSON.stringify([activeCategory, visibleImages.map((image) => [image.id, image.image_category, image.sort_order, image.is_default_thumbnail])])}
      >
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
          <legend>Saved Images ({visibleImages.length})</legend>
          <div className="form-actions image-edit-actions">
            <ProductEditorDraftGuard
              continueToStockHref={returnToPart ? undefined : productStockAndPartsHref(product.id, setupFlow)}
              galleryControls
              section="Edit Images"
            />
            {!setupFlow && !returnToPart ? (
              <Link className="text-action" href={productDetailHref(product.id)}>Review Product</Link>
            ) : null}
            <Link className="secondary-action secondary-action--light" href={imagesHref}>
              Cancel
            </Link>
          </div>
          {visibleImages.length === 0 ? (
            <p className="fieldset-note">
              No images uploaded in this category yet.
            </p>
          ) : null}
          <div className="image-edit-list">
            {visibleImages.map((image) => (
              <section className="image-edit-panel" id={`product-image-${image.id}`} key={image.id}>
                <input name="image_ids" type="hidden" value={image.id} />
                <div className="image-edit-preview">
                  <img
                    alt={image.original_file_name}
                    src={image.public_url}
                  />
                </div>
                <div className="form-grid image-edit-grid">
                  <div className="image-edit-title full-width-field">
                    <strong>{image.original_file_name}</strong>
                    {image.is_default_thumbnail ? <StatusBadge tone="good" value="Default thumbnail" /> : null}
                  </div>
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
                    Set as default thumbnail
                  </label>
                  <label className="checkbox-label">
                    <input
                      name="delete_image_ids"
                      type="checkbox"
                      value={image.id}
                    />
                    Delete image
                  </label>
                  <div className="image-edit-meta full-width-field">
                    {image.display_name && image.display_name !== image.original_file_name ? <span>{image.display_name}</span> : null}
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
      </form>

      <ProductImageUploadForm
        action={uploadProductImageAction}
        activeCategory={activeCategory}
        categories={imageCategories}
        initialCategory={selectedUploadCategory}
        key={JSON.stringify([product.id, activeCategory, product.images.map(({ id }) => id)])}
        productId={product.id}
        returnToPart={returnToPart}
        setupFlow={setupFlow}
      />
    </section>
  );
}

function RequiredPartCheckbox({ name }: { name: string }) {
  const helpId = `${name}-help`;
  return (
    <div className="part-requirement-field">
      <label className="checkbox-label">
        <input aria-describedby={helpId} defaultChecked name={name} type="checkbox" />
        Required part
      </label>
      <small id={helpId}>Marks the part as required on the parent’s parts list. Complete SKU sets use required packing boxes.</small>
    </div>
  );
}

export async function EditProductPartsForm({
  error,
  notice,
  partAction,
  productId,
  returnContext = {},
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
  returnContext?: ProductEditReturn;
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
  const destination = product ? productEditorReturn(product.id, returnContext, "parts") : undefined;
  const cancelHref = destination?.href ?? "/?module=product-parts";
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
    <section className="dashboard-panel product-editor-panel product-editor-panel--wide">
      {product ? (
        <ProductEditHeader
          breadcrumb={{ section: "parts", listState: returnContext.listState, warehouseReturn: returnContext.warehouseReturn }}
          destination={destination}
          product={product}
          title={pageTitle}
        />
      ) : (
        <header className="record-hero product-editor-header">
          <div>
            <Link className="subtle-link" href={cancelHref}>Back to Parts List</Link>
            <div className="record-title-row"><h2>{pageTitle}</h2></div>
            <p>Select the parent product, then enter the new part.</p>
          </div>
        </header>
      )}

      {error ? (
        <div className="form-alert">{error}</div>
      ) : null}
      {notice ? (
        <div className="product-editor-notice" role="status">{notice}</div>
      ) : null}
      {product ? (
        <ProductEditNavigation
          activeTab="parts"
          currentStep="parts"
          productId={product.id}
          returnContext={returnContext}
          setupFlow={setupFlow}
        />
      ) : null}

      {setupFlow && product ? (
        <div className="form-actions product-step-actions">
          <Link className="primary-action" href={productEditHref("edit-product-documents", product.id, returnContext, { setup: "product", setup_completed: "parts" })}>
            Continue to Documents
          </Link>
        </div>
      ) : null}

      <form action={updateProductPartsAction} className="customer-form product-editor-form">
        <input name="product_id" type="hidden" value={product?.id ?? ""} />
        <input name="part_form_action" type="hidden" value={activeAction} />
        <ProductEditReturnFields context={returnContext} />
        {setupFlow ? (
          <input name="setup_flow" type="hidden" value="product" />
        ) : null}

        {!product ? (
          <fieldset>
            <legend>Parent Product</legend>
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
          </fieldset>
        ) : null}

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
                      <th>On Hand</th>
                      <th>Available</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {product.parts.map((part) => {
                      const onHand = Number(part.on_hand_quantity ?? 0);
                      const available = Number(part.sellable_quantity ?? 0);
                      const reasons = partAvailabilityReasons(onHand, available, part.inventory_availability);
                      return (
                        <tr key={part.id}>
                          <td><Link className="table-link" href={linkedPartHref(part.component_product_id, { productId: product.id, listState: returnContext.listState }, "inventory")}>{part.component_sku}</Link></td>
                          <td>{part.part_name ?? part.component_name}</td>
                          <td>{part.product_type_name ?? "Not set"}</td>
                          <td>{part.is_required ? "Yes" : "No"}</td>
                          <td>{numberFormatter.format(onHand)}</td>
                          <td>
                            <strong>{numberFormatter.format(available)}</strong>
                            {reasons.length ? (
                              <p className="fieldset-note part-availability-note">
                                {reasons.map(({ quantity, description }) => `${numberFormatter.format(quantity)} ${description}`).join(" · ")}.
                              </p>
                            ) : null}
                          </td>
                          <td>{label(part.component_status)}</td>
                        </tr>
                      );
                    })}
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
                <RequiredPartCheckbox name="existing_is_required" />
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
                  <button className="primary-action" formAction={updatePartInventoryAction} type="submit">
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
                <small>Initial stock goes to Location Unassigned. Stock on hold is counted in On Hand and excluded from Available.</small>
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
              <RequiredPartCheckbox name="new_is_required" />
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
            <ProductSaveButton label={submitLabel} pendingLabel="Creating part…" />
          ) : null}
          {activeAction === "associate" ? (
            <ProductSaveButton
              disabled={existingPartCandidates.length === 0}
              label="Add Selected Parts"
              name="part_save_action"
              value="associate"
            />
          ) : null}
          <Link
            className="secondary-action secondary-action--light"
            href={cancelHref}
          >
            Cancel
          </Link>
        </div>
      </form>
    </section>
  );
}

export async function AddPartParentProductsForm({
  error,
  originatingParentId,
  partId,
  returnContext,
  loadPart,
  addPartParentProductsAction,
  searchPartParentsAction,
}: {
  error?: string;
  originatingParentId?: string;
  partId?: string;
  returnContext: ProductEditReturn;
  loadPart: LoadPartEditorRecord;
  addPartParentProductsAction: FormAction;
  searchPartParentsAction: (partId: string, query: string) => Promise<ParentProductOption[]>;
}) {
  const part = partId ? await loadPart(partId) : null;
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

  const destination = partEditorReturn(part.id, returnContext, { tab: "parents", parentId: originatingParentId });

  return (
    <section className="dashboard-panel product-editor-panel part-parent-editor">
      <ProductEditHeader partHref={destination.href} product={part} title="Add Parent Products" />

      {error ? (
        <div className="form-alert" role="alert">{error}</div>
      ) : null}

      <form action={addPartParentProductsAction} className="customer-form product-editor-form">
        <input name="part_id" type="hidden" value={part.id} />
        <ProductEditReturnFields context={returnContext} />
        {originatingParentId ? <input name="product_parent" type="hidden" value={originatingParentId} /> : null}
        <fieldset>
          <legend>Products to Link</legend>
          <p className="fieldset-note">
            Select products that can use this part. Already linked products are excluded.
          </p>
          <PartParentProductPicker searchProducts={searchPartParentsAction.bind(null, part.id)} />
        </fieldset>

        <fieldset>
          <legend>Link Details</legend>
          <div className="form-grid">
            <p className="fieldset-note full-width-field">
              Part classification comes from this part&apos;s Product Type and
              applies consistently to every parent product.
            </p>
            <RequiredPartCheckbox name="is_required" />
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
          <ProductSaveButton label="Add Parent Products" pendingLabel="Linking products…" />
          <Link
            className="secondary-action secondary-action--light"
            href={destination.href}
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
  notice,
  productId,
  returnContext = {},
  selectedVendorId,
  selectedVendorProducts,
  vendorAction,
  setupFlow,
  loadProduct,
  updateProductVendorsAction,
}: {
  error?: string;
  notice?: string;
  productId?: string;
  returnContext?: ProductEditReturn;
  selectedVendorId?: string;
  selectedVendorProducts?: string;
  vendorAction?: string;
  setupFlow?: boolean;
  loadProduct: LoadProduct;
  updateProductVendorsAction: FormAction;
}) {
  const product = productId ? await loadProduct(productId) : null;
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
    vendorAction === "add" || vendorAction === "summary" || vendorAction === "delete" ? vendorAction : "edit";
  const selectedVendors = product.vendors.filter((vendor) =>
    selectedIds.includes(vendor.id),
  );
  const context = { ...returnContext, tab: "vendors" } as const;
  const productVendorsHref = productEditorReturn(product.id, context, "vendors").href;
  const hasVendorLinks = product.vendors.length > 0;
  const reviewIsPrimary = setupFlow && hasVendorLinks;
  const reviewHref = hasVendorLinks
    ? productVendorsHref
    : productDetailHref(product.id, context.listState, undefined, context.warehouseReturn);
  const vendorHref = (mode: "add" | "summary") => productEditHref("edit-product-vendors", product.id, context, {
    vendor_action: mode, ...(setupFlow ? { setup: "product" } : {}),
  });
  const cancelHref = (action === "add" && product.vendors.length > 0) || (setupFlow && action !== "add")
    ? vendorHref("summary")
    : productVendorsHref;

  if (action === "summary") {
    return <>
      <header><ProductBreadcrumb product={product} section="vendors" current="Vendor Links" listState={context.listState} warehouseReturn={context.warehouseReturn} /></header>
      <section className="dashboard-panel product-editor-panel product-add-vendor-editor">
        <ProductEditHeader product={product} title="Vendor Links" />
        {setupFlow ? <ProductSetupGuide currentStep="vendors" productId={product.id} returnContext={context} /> : null}
        {notice ? <p className="product-editor-notice" role="status">{notice}</p> : null}
        {hasVendorLinks ? (
          <ProductVendorRows compact productId={product.id} returnContext={context} setupFlow={setupFlow} vendors={product.vendors} />
        ) : <p className="fieldset-note">No vendors are linked to this product yet.</p>}
        <div className="form-actions product-step-actions">
          {setupFlow ? (
            <Link className={reviewIsPrimary ? "primary-action" : "secondary-action secondary-action--light"} href={reviewHref}>
              Finish Setup and Review Product
            </Link>
          ) : null}
          <Link className={reviewIsPrimary ? "secondary-action secondary-action--light" : "primary-action"} href={vendorHref("add")}>
            {hasVendorLinks ? "Add Another Vendor" : "Add Vendor"}
          </Link>
          {!setupFlow ? <Link className="secondary-action secondary-action--light" href={productVendorsHref}>Back to Product Vendors</Link> : null}
        </div>
      </section>
    </>;
  }

  if (action === "add") {
    const supabase = createSupabaseAdminClient();
    const [vendorResult, linksResult] = await Promise.all([
      supabase.from("vendor").select("id, name").eq("status", "active").order("name"),
      supabase.from("vendor_product").select("id, vendor_id, is_active").eq("product_id", product.id),
    ]);
    if (vendorResult.error || linksResult.error) throw new Error((vendorResult.error ?? linksResult.error)?.message);
    const links = new Map((linksResult.data ?? []).map((row) => [row.vendor_id, row]));
    const vendors = (vendorResult.data ?? []).map((vendor) => {
      const linked = links.get(vendor.id);
      const editHref = linked?.is_active
        ? productEditHref("edit-product-vendors", product.id, context, { vendor_action: "edit", selected_vendor_products: linked.id, ...(setupFlow ? { setup: "product" } : {}) })
        : linked ? `/?module=vendor-product-edit&vendor=${vendor.id}&vendor_product=${linked.id}` : undefined;
      return { ...vendor, editHref, inactiveLink: linked?.is_active === false };
    });
    const canAddVendor = vendors.some((vendor) => !vendor.editHref);
    return <>
      <header><ProductBreadcrumb product={product} section="vendors" current="Add Vendor" listState={context.listState} warehouseReturn={context.warehouseReturn} /></header>
      <section className="dashboard-panel product-editor-panel product-add-vendor-editor">
        <ProductEditHeader product={product} title="Add Vendor" />
        {error ? <div className="form-alert" role="alert">{error}</div> : null}
        {setupFlow ? <ProductSetupGuide currentStep="vendors" productId={product.id} returnContext={context} /> : null}
        {notice ? <p className="product-editor-notice" role="status">{notice}</p> : null}
        <form action={updateProductVendorsAction} className="customer-form product-editor-form" key={JSON.stringify(product.vendors.map((vendor) => vendor.id))}>
          <ProductEditorDraftGuard section="Add Vendor" />
          <input name="product_id" type="hidden" value={product.id} />
          <input name="vendor_action" type="hidden" value="add" />
          <ProductEditReturnFields context={context} />
          {setupFlow ? <input name="setup_flow" type="hidden" value="product" /> : null}
          <fieldset>
            <legend>Vendor Product Details</legend>
            <p className="fieldset-note">Link an existing vendor. Enter the vendor’s item details and purchasing terms when known.</p>
            {!canAddVendor ? <p className="fieldset-note">No active, unlinked vendors are available.</p> : null}
            <div className="form-grid">
              <ProductVendorSelector key={selectedVendorId ?? ""} initialVendorId={selectedVendorId} summaryHref={vendorHref("summary")} vendors={vendors} />
              <ProductVendorTermsFields />
            </div>
          </fieldset>
          <div className="form-actions">
            <ProductSaveButton disabled={!canAddVendor} label="Save Vendor Link" />
            <Link className="secondary-action secondary-action--light" href={cancelHref}>Cancel</Link>
            {setupFlow ? (
              <Link className="secondary-action secondary-action--light" href={reviewHref}>
                Finish Setup and Review Product
              </Link>
            ) : null}
          </div>
        </form>
      </section>
    </>;
  }

  return (
    <section className="dashboard-panel">
      <section className="record-hero">
        <div>
          <Link className="subtle-link" href={cancelHref}>
            Product Vendors
          </Link>
          <div className="record-title-row">
            <h2>
              {action === "delete" ? "Delete Product Vendors" : "Edit Product Vendors"}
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
        <ProductEditReturnFields context={context} />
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
        {action === "delete" ? (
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
                    <ProductVendorTermsFields suffix={`_${vendor.id}`} terms={vendor} />
                  </div>
                </section>
              ))
            )}
          </fieldset>
        )}
        <div className="form-actions">
          <button
            className={action === "delete" ? "danger-action" : undefined}
            disabled={selectedVendors.length === 0}
            type="submit"
          >
            {action === "delete" ? "Delete Selected" : "Save Vendor Changes"}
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
              href={reviewHref}
            >
              Finish Setup and Review Product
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
  marketingMaterials = false,
  productId,
  saveAction,
  setupFlow = false,
}: {
  error?: string;
  loadProduct: LoadProduct;
  marketingMaterials?: boolean;
  productId?: string;
  saveAction: FormAction;
  setupFlow?: boolean;
}) {
  const product = productId ? await loadProduct(productId) : null;
  if (!product) {
    return <section className="dashboard-panel"><div className="form-alert">Product was not found.</div></section>;
  }
  const returnHref = `/?module=products&product=${product.id}&product_tab=profile`;
  const nextLabel = marketingMaterials ? "Images" : "Specs";
  const nextHref = productEditHref(productSetupAfterContent(marketingMaterials), product.id, {}, {
    ...(marketingMaterials ? {} : { spec_section: "dimensions" }), setup: "product", setup_completed: "content",
  });

  return (
    <section className="dashboard-panel">
      <section className="record-hero">
        <div>
          <Link className="subtle-link" href={returnHref}>Product Detail</Link>
          <div className="record-title-row"><h2>{setupFlow ? "Product Content" : "Edit Product Description"}</h2></div>
          <p>{product.sku} / {product.name}</p>
        </div>
      </section>
      {error ? <div className="form-alert" role="alert">{decodeURIComponent(error)}</div> : null}
      {setupFlow ? <ProductSetupGuide currentStep="content" productId={product.id} /> : null}
      <form action={saveAction} className="customer-form">
        <input name="product_id" type="hidden" value={product.id} />
        {setupFlow ? <input name="setup_flow" type="hidden" value="product" /> : null}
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
          <ProductSaveButton label={setupFlow ? `Save Description and Continue to ${nextLabel}` : "Save Description"} />
          {setupFlow ? (
            <Link className="secondary-action secondary-action--light" href={nextHref}>Skip to {nextLabel}</Link>
          ) : null}
          <Link className="secondary-action secondary-action--light" href={returnHref}>Cancel</Link>
        </div>
      </form>
    </section>
  );
}

export async function EditPartPriceForm({
  error,
  loadPart,
  partId,
  partOrigin,
  returnContext,
  saveAction,
}: {
  error?: string;
  loadPart: LoadPartEditorRecord;
  partId?: string;
  partOrigin: PartProfileReturn;
  returnContext: ProductEditReturn;
  saveAction: FormAction;
}) {
  const part = partId ? await loadPart(partId) : null;
  if (!part) return <section className="dashboard-panel"><div className="form-alert">Part was not found.</div></section>;
  const destination = partEditorReturn(part.id, returnContext, partOrigin);
  const currentPrice = part.default_price === null ? "Not set"
    : part.currency === "USD" ? money(part.default_price) : `${part.currency} ${part.default_price.toFixed(2)}`;

  return (
    <section className="part-price-page">
      <header className="part-price-heading">
        <PartEditBreadcrumb partHref={destination.href} sku={part.sku} current="Edit Part Customer Price" />
        <h1>Edit Part Customer Price</h1>
        <p>{part.sku} · {part.name}</p>
      </header>
      <form action={saveAction} className="dashboard-panel customer-form part-price-form">
        <input name="part_id" type="hidden" value={part.id} />
        <ProductEditReturnFields context={returnContext} />
        <input name="product_tab" type="hidden" value={partOrigin.tab ?? "profile"} />
        {partOrigin.parentId ? <input name="product_parent" type="hidden" value={partOrigin.parentId} /> : null}
        <dl className="part-price-current">
          <div><dt>Current price</dt><dd>{currentPrice}</dd></div>
        </dl>
        {error ? <p className="form-alert" role="alert">{error}</p> : null}
        <PartCustomerPriceField currency={part.currency} key={part.id} price={part.default_price} />
        <div className="form-actions">
          <ProductSaveButton label="Save Price" />
          <Link className="secondary-action secondary-action--light" href={destination.href}>Cancel</Link>
        </div>
      </form>
    </section>
  );
}

export async function EditProductProfileForm({
  returnContext = {},
  brandOptions,
  categoryOptions,
  subcategoryOptions,
  productTypeOptions,
  designStyleOptions,
  error,
  materialOptions,
  partOrigin,
  productId,
  profileOnly = false,
  setupFlow,
  styleOptions,
  loadProduct,
  updateProductProfileAction,
}: {
  returnContext?: ProductEditReturn;
  brandOptions: SelectOption[];
  categoryOptions: SelectOption[];
  subcategoryOptions: SubcategoryOption[];
  productTypeOptions: ProductTypeOption[];
  designStyleOptions: DesignStyleOption[];
  error?: string;
  materialOptions: SelectOption[];
  partOrigin?: PartProfileReturn;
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

  const profileContext = { ...returnContext, tab: "profile" } as const;
  const partProfile = !setupFlow && (Boolean(partOrigin) || isRelatedProductPart({
    sku: product.sku,
    product_subcategory: subcategoryOptions.find(({ id }) => id === product.subcategory_id) ?? { name: product.subcategory_name },
  }));
  const destination = partProfile
    ? partEditorReturn(product.id, profileContext, partOrigin ?? {})
    : productEditorReturn(product.id, profileContext, "profile");
  const saveLabel = partProfile ? "Save Part Profile" : setupFlow ? "Save Profile and Continue to Pricing / Finish" : "Save Product Profile";
  const editableMaterialIds = new Set(materialOptions.map((material) => material.id));
  const unavailableMaterials = product.materials.filter((_, index) => !editableMaterialIds.has(product.material_ids[index]));

  return (
    <section className="dashboard-panel product-editor-panel product-profile-editor">
      <ProductEditHeader
        breadcrumb={partProfile ? undefined : { section: "profile", listState: profileContext.listState }}
        partHref={partProfile ? destination.href : undefined}
        product={product}
        title={partProfile ? "Edit Part Profile" : "Edit Product Profile"}
      />

      {error ? (
        <div className="form-alert" role="alert">{decodeURIComponent(error)}</div>
      ) : null}
      {setupFlow ? <ProductSetupGuide currentStep="profile" productId={product.id} /> : null}

      <form action={updateProductProfileAction} className="customer-form product-editor-form">
        <ProductEditorDraftGuard section={partProfile ? "Part Profile" : "Product Profile"} />
        <input name="product_id" type="hidden" value={product.id} />
        <ProductEditReturnFields context={profileContext} />
        {partProfile ? <>
          <input name="return_module" type="hidden" value="product-parts" />
          <input name="product_tab" type="hidden" value={partOrigin?.tab ?? "profile"} />
          {partOrigin?.parentId ? <input name="product_parent" type="hidden" value={partOrigin.parentId} /> : null}
        </> : null}
        <input name="original_sku" type="hidden" value={product.sku} />
        {profileOnly || partProfile ? <input name="profile_section" type="hidden" value="profile" /> : null}
        {setupFlow ? (
          <input name="setup_flow" type="hidden" value="product" />
        ) : null}

        <fieldset>
          <legend>{partProfile ? "Part Details" : "Core Product"}</legend>
          <div className="form-grid">
            <div>
              <label>
                Current SKU
                <input aria-describedby="current-product-sku-help" className="current-product-sku" readOnly value={product.sku} />
              </label>
              <p className="field-help product-profile-field-help" id="current-product-sku-help">Use Correct SKU to change this value.</p>
            </div>
            <label>
              {partProfile ? "Part Name" : "Product Name"}
              <input defaultValue={product.name} name="name" required />
            </label>
            <details className="sku-correction full-width-field">
              <summary>Correct SKU</summary>
              <p className="fieldset-note">Enter the corrected SKU and a reason, then select {saveLabel}.</p>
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
              initialSubcategoryName={product.subcategory_name ?? ""}
              initialProductTypeId={product.type_id ?? ""}
              initialProductTypeName={product.type_name ?? ""}
              initialDesignStyleId={product.design_style_id ?? ""}
              initialSuiteId={product.signature_suite_id ?? ""}
              partProfile={partProfile}
              suites={styleOptions}
              fixtureFields={<>
                {!partProfile ? <label>
                  Collection / Family
                  <input defaultValue={product.collection ?? ""} name="collection" />
                </label> : null}
                <div className="full-width-field">
                  <span className="field-label">Main Materials</span>
                  <div className="checkbox-option-list product-material-options">
                    {materialOptions.map((material) => (
                      <Fragment key={material.id}>
                        <input name="material_option_id" type="hidden" value={material.id} />
                        <label className="checkbox-label"><input defaultChecked={product.material_ids.includes(material.id)} name="material_id" type="checkbox" value={material.id} />{material.name}</label>
                      </Fragment>
                    ))}
                    {materialOptions.length === 0 ? <span className="fieldset-note">No material options available.</span> : null}
                  </div>
                  {unavailableMaterials.length > 0 ? <p className="field-help">Already assigned and unavailable for selection: {unavailableMaterials.join(", ")}.</p> : null}
                </div>
              </>}
            />
          </div>
        </fieldset>

        <fieldset data-product-status-eligibility>
          <legend>{partProfile ? "Part Status" : profileOnly ? "Profile Settings" : "Status / Eligibility"}</legend>
          <div className="form-grid">
            <label id="product-lifecycle-status">
              Lifecycle Status
              <select defaultValue={product.status} name="status">
                {PRODUCT_LIFECYCLE_CHOICES.map((status) => <option key={status} value={status}>{label(status)}</option>)}
                {(!partProfile && !profileOnly) || product.status === "deleted" ? <option value="deleted">Deleted</option> : null}
              </select>
            </label>
            <label>
              Sellability
              <select
                defaultValue={product.sellability_status}
                name="sellability_status"
              >
                {PRODUCT_SELLABILITY_CHOICES.map((choice) => <option key={choice} value={choice}>{label(choice)}</option>)}
              </select>
            </label>
            {!partProfile ? <>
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
              Count Toward Primary Showroom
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
            </> : null}
          </div>
        </fieldset>

        {!partProfile && !profileOnly && !setupFlow ? <fieldset>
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
          <ProductSaveButton label={setupFlow ? <>
            <span className="product-profile-fixture-continue">{saveLabel}</span>
            <span className="product-profile-marketing-continue">Save Profile and Continue to Product Content</span>
          </> : saveLabel} />
          <Link
            className="secondary-action secondary-action--light"
            href={destination.href}
          >
            Cancel
          </Link>
        </div>
      </form>
    </section>
  );
}

export async function EditProductPricingForm({
  error, finishOptions, loadProduct, productId, returnContext = {}, saveAction, setupFlow = false,
}: {
  returnContext?: ProductEditReturn;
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

  const destination = productEditorReturn(product.id, returnContext, "profile");

  return <section className="dashboard-panel product-editor-panel product-pricing-editor">
    <ProductEditHeader
      breadcrumb={{ current: "Pricing / Finish", listState: returnContext.listState, warehouseReturn: returnContext.warehouseReturn }}
      product={product}
      title="Edit Pricing / Finish"
    />
    <ProductSetupGuide currentStep="pricing" productId={product.id} returnContext={returnContext} />
    {error ? <div className="form-alert">{decodeURIComponent(error)}</div> : null}
    <form action={saveAction} className="customer-form product-editor-form">
      <input name="product_id" type="hidden" value={product.id} />
      <ProductEditReturnFields context={returnContext} />
      {setupFlow ? <input name="setup_flow" type="hidden" value="product" /> : null}
      <fieldset><legend>Product Pricing</legend><ProductPricingFields basePrice={product.default_price} currency={product.currency} defaults={defaults} /></fieldset>
      <fieldset><legend>Main Finish</legend><ProductFinishFields categories={finishCategories.data ?? []} finishes={finishOptions} initialFinishId={mainFinishId} processes={surfaceProcesses.data ?? []} subcategories={finishSubcategories.data ?? []} /></fieldset>
      <div className="form-actions">
        <ProductSaveButton label={setupFlow ? "Save Pricing / Finish and Continue to Product Content" : "Save Pricing / Finish"} />
        <Link className="secondary-action secondary-action--light" href={destination.href}>Cancel</Link>
        {setupFlow ? <Link className="secondary-action secondary-action--light" href={`/?module=edit-product-description&product=${product.id}&setup=product&setup_completed=pricing`}>Skip to Product Content</Link> : null}
      </div>
    </form>
  </section>;
}

export async function EditProductSpecsForm({
  returnContext = {},
  error,
  productId,
  setupFlow,
  specSection = "dimensions",
  loadProduct,
  updateProductSpecsAction,
}: {
  returnContext?: ProductEditReturn;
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
    Exclude<ProductSpecSectionKey, "other">,
    {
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
          names: PRODUCT_NET_WEIGHT_SPEC_NAMES,
          unit: "lb",
        },
      ],
    },
    electrical: {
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
  const { current, previous, next } = productSpecStep(specSection);
  const currentSection = current.key;
  const sectionKey = currentSection === "other" ? "dimensions" : currentSection;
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
  const savedValues = (key: Exclude<ProductSpecSectionKey, "other">) =>
    Object.fromEntries(fieldGroups[key].fields.map((field) => [field.key, findSpec(field.names)?.attribute_value ?? ""]));
  const hanging = product.hangingConfig;
  const statuses = productSpecStatuses({
    fields: {
      dimensions: savedValues("dimensions"),
      electrical: savedValues("electrical"),
      hanging: savedValues("hanging"),
      led: savedValues("led"),
      safety: savedValues("safety"),
      packing: savedValues("packing"),
    },
    body: {
      width: product.body_width, depth: product.body_depth, height: product.body_height, unit: product.body_dimension_unit,
    },
    hanging: {
      mountingType: hanging?.mounting_type,
      chainLength: hanging?.chain_length,
      wireLength: hanging?.wire_length,
      minHeight: product.minHeightIn,
      maxHeight: product.maxHeightIn,
      hasOtherDetails: product.slopedCeilingCompatible !== null || Boolean(hanging && (
        hanging.downrod_included !== null || hanging.rod_length?.trim() || hanging.rods.length
        || hanging.canopy_detail?.trim() || hanging.notes?.trim()
      )),
    },
    otherValues: otherSpecs.map((spec) => spec.attribute_value),
  });

  const destination = productEditorReturn(product.id, returnContext, "specs");
  const specNavigation = { currentSection, productId: product.id, returnContext, setupFlow: Boolean(setupFlow) };

  return (
    <section className="dashboard-panel product-editor-panel product-spec-editor">
      <ProductEditHeader breadcrumb={{ section: "specs", listState: returnContext.listState, warehouseReturn: returnContext.warehouseReturn }} product={product} title={`Edit ${current.label}`} />

      {error ? (
        <div className="form-alert" role="alert">{decodeURIComponent(error)}</div>
      ) : null}
      <ProductStepNotice queryKey="spec_notice" />
      {setupFlow ? <ProductSetupGuide currentStep="specs" productId={product.id} returnContext={returnContext} /> : null}

      <ProductSpecEditTabs
        {...specNavigation}
        statuses={statuses}
        tabs={PRODUCT_SPEC_SECTIONS}
      />
      <p className="product-spec-progress-note">Status reflects saved specs. Optional sections can be left blank.</p>

      <form action={updateProductSpecsAction} className="customer-form product-editor-form" id="product-spec-edit-form" key={`${product.id}:${currentSection}`}>
        <ProductEditorDraftGuard section={current.label} />
        <input name="product_id" type="hidden" value={product.id} />
        <ProductEditReturnFields context={returnContext} />
        <input
          name="spec_section"
          type="hidden"
          value={currentSection}
        />
        {setupFlow ? (
          <input name="setup_flow" type="hidden" value="product" />
        ) : null}

        {currentSection === "other" ? (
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
              <div className="product-custom-specs">
                {[1, 2, 3].map((rowNumber) => (
                  <div className="form-grid product-custom-spec-row" key={rowNumber}>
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
                  </div>
                ))}
              </div>
            </div>
          </fieldset>
        ) : section.fields.length > 0 ? (
          <fieldset>
            <legend>{current.label}</legend>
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
                  const unit = existingSpec?.unit ?? field.unit ?? "";
                  const hasFixedUnit = field.unit !== undefined;
                  const isShadeDimension = field.key === "shade_dimension";
                  const isFixtureNetWeight = field.key === "net_weight";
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
                        <div className="full-width-field">
                          <label>
                            {field.label}
                            <span className={hasFixedUnit ? "spec-fixed-unit-field" : "spec-input-row"}>
                              <input
                                aria-describedby={isShadeDimension ? "shade-dimension-hint" : isFixtureNetWeight ? "fixture-net-weight-hint" : undefined}
                                defaultValue={field.key === "canopy_dimensions" ? legacyCanopy?.dimensions ?? "" : existingSpec?.attribute_value ?? ""}
                                name={`spec_value_${field.key}`}
                              />
                              {hasFixedUnit ? (
                                <>
                                  {unit ? <span className="spec-unit-suffix">{unit}</span> : null}
                                  <input name={`spec_unit_${field.key}`} type="hidden" value={unit} />
                                </>
                              ) : (
                                <input aria-label={`${field.label} unit`} defaultValue={unit} name={`spec_unit_${field.key}`} />
                              )}
                            </span>
                          </label>
                          {isShadeDimension ? <p className="spec-field-hint" id="shade-dimension-hint">Enter dimensions as text, for example 6 W × 8 H.</p> : null}
                          {isFixtureNetWeight ? <p className="spec-field-hint" id="fixture-net-weight-hint">Enter the weight of one complete fixture without packaging.</p> : null}
                        </div>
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

        {currentSection === "hanging" ? (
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
                Wire Length
                <span className="spec-fixed-unit-field">
                  <input
                    defaultValue={normalizeInchLength(product.hangingConfig?.wire_length) ?? product.hangingConfig?.wire_length ?? ""}
                    inputMode="decimal"
                    name="hanging_wire_length"
                  />
                  <span className="spec-unit-suffix">in</span>
                </span>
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

        <div className="form-actions">
          {setupFlow && !previous ? (
            <Link
              aria-label="Previous: Product Content"
              className="secondary-action secondary-action--light"
              href={productEditHref("edit-product-description", product.id, returnContext, { setup: "product" })}
            >
              Previous
            </Link>
          ) : null}
          <ProductSpecSectionActions {...specNavigation} previous={previous} skipTo={"optional" in current ? next : undefined} />
          {next ? <ProductSaveButton label={`Save & Next: ${next.label}`} /> : (
            <>
              <ProductSaveButton label="Finish Specs" name="spec_finish_action" value="detail" secondary={setupFlow} />
              <ProductSaveButton label="Save & Continue to Packing / Boxes" name="spec_finish_action" value="packing" secondary={!setupFlow} />
            </>
          )}
          <button hidden name="spec_next_section" type="submit" />
          <Link
            className="secondary-action secondary-action--light"
            href={destination.href}
          >
            Cancel
          </Link>
        </div>
      </form>
    </section>
  );
}

export async function EditProductBoxesForm({
  returnContext = {},
  boxId,
  error,
  packingOnly = false,
  productId,
  setupFlow,
  loadProduct,
  updateProductBoxesAction,
}: {
  returnContext?: ProductEditReturn;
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

  const destination = setupFlow
    ? { href: productEditHref("add-product-box", product.id, returnContext, { setup: "product", box_view: "list" }), label: "Packing / Boxes" }
    : productEditorReturn(product.id, returnContext, "packing");

  return (
    <section className={packingOnly ? "dashboard-panel product-editor-panel product-editor-panel--short" : "dashboard-panel product-editor-panel"}>
      <ProductEditHeader breadcrumb={{ section: "packing", listState: returnContext.listState }} destination={destination} product={product} title={selectedBox ? `Edit Box ${selectedBox.box_sequence}` : packingOnly ? "Edit Packing Specification" : "Edit Product Boxes"} />

      {error ? (
        <div className="form-alert">{decodeURIComponent(error)}</div>
      ) : null}
      {setupFlow ? <ProductSetupGuide currentStep="packing" productId={product.id} /> : null}

      <form action={updateProductBoxesAction} className="customer-form product-editor-form">
        {setupFlow ? <ProductEditorDraftGuard section={selectedBox ? `Box ${selectedBox.box_sequence}` : "Packing Settings"} /> : null}
        <input name="product_id" type="hidden" value={product.id} />
        <ProductEditReturnFields context={returnContext} />
        {selectedBox ? <input name="target_box_id" type="hidden" value={selectedBox.id} /> : null}
        {packingOnly ? <input name="packing_only" type="hidden" value="1" /> : null}
        {setupFlow ? (
          <input name="setup_flow" type="hidden" value="product" />
        ) : null}

        {!selectedBox ? <fieldset>
          <legend>Packing Specification</legend>
          <div className="form-grid">
            <label>
              Pieces per carton
              <span className="product-fixed-unit">
                <input defaultValue={product.pieces_per_carton} min="0.001" name="pieces_per_carton" required step="0.001" type="number" />
                <span>pcs/ctn</span>
              </span>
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
                      <div>
                        <label className="checkbox-label checkbox-label--box-header">
                          <input
                            aria-describedby={`required-box-help-${box.id}`}
                            defaultChecked={box.is_required_for_sale}
                            name={`is_required_for_sale_${box.id}`}
                            type="checkbox"
                          />
                          Required Box
                        </label>
                        <small className="field-help" id={`required-box-help-${box.id}`}>Check if every complete product set needs this box.</small>
                      </div>
                    </div>
                    {!setupFlow || !selectedBox ? <label className="checkbox-label checkbox-label--compact">
                      <input
                        name="delete_box_ids"
                        type="checkbox"
                        value={box.id}
                      />
                      Delete
                    </label> : null}
                    <input name="box_ids" type="hidden" value={box.id} />
                  </div>
                  <div className="form-grid">
                    <label>
                      Label
                      <input
                          autoComplete="off"
                        defaultValue={box.box_label ?? ""}
                        name={`box_label_${box.id}`}
                      />
                    </label>
                    <BoxMeasurementFields
                      initialDimensionUnit={box.display_dimension_unit}
                      initialWeightUnit={box.display_weight_unit}
                      suffix={`_${box.id}`}
                      values={{ width: box.box_width, depth: box.box_length, height: box.box_height, grossWeight: box.gross_weight }}
                    />
                    <label className="full-width-field">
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
          <ProductSaveButton label={selectedBox ? "Save Box" : packingOnly ? "Save Packing Specification" : "Save Product Boxes"} />
          <Link
            className="secondary-action secondary-action--light"
            href={destination.href}
          >
            Cancel
          </Link>
        </div>
      </form>
    </section>
  );
}

export async function AddProductBoxForm({
  returnContext = {},
  listOnly = false,
  error,
  notice,
  productId,
  setupFlow,
  loadProduct,
  addProductBoxAction,
  deleteProductBoxAction,
}: {
  returnContext?: ProductEditReturn;
  listOnly?: boolean;
  error?: string;
  notice?: string;
  productId?: string;
  setupFlow?: boolean;
  loadProduct: LoadProduct;
  addProductBoxAction: (data: FormData) => Promise<ProductBoxSaveResult>;
  deleteProductBoxAction: FormAction;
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

  const nextBoxSequence = nextProductBoxNumber(product.packingBoxes);
  const showListOnly = setupFlow && listOnly;
  const setupListHref = productEditHref("add-product-box", product.id, returnContext, { setup: "product", box_view: "list" });
  const destination = setupFlow && !showListOnly
    ? { href: setupListHref, label: "Saved Boxes" }
    : productEditorReturn(product.id, returnContext, "packing");

  return (
    <section className={`dashboard-panel product-editor-panel product-box-editor${setupFlow ? " product-packing-setup" : ""}`}>
      <ProductEditHeader breadcrumb={{ section: "packing", listState: returnContext.listState }} destination={destination} product={product} title={showListOnly ? "Packing / Boxes" : "Add Product Box"} />

      {error ? (
        <div className="form-alert">{decodeURIComponent(error)}</div>
      ) : null}
      <ProductStepNotice queryKey="box_notice" />
      {setupFlow ? <ProductSetupGuide currentStep="packing" productId={product.id} /> : null}
      {showListOnly ? <ProductSetupBoxList boxes={product.packingBoxes} context={returnContext} deleteBoxAction={deleteProductBoxAction} noBoxNeeded={product.no_box_needed} productId={product.id} /> : null}

      {showListOnly ? (
        <div className="form-actions">
          <Link className="primary-action" href={productEditHref("add-product-box", product.id, returnContext, { setup: "product" })}>Add Box</Link>
          <Link className="secondary-action secondary-action--light" href={productEditHref("edit-product-images", product.id, returnContext, { setup: "product", setup_completed: "packing" })}>
            {product.packingBoxes.length ? "Go to Images" : "Skip Box Entry and Go to Images"}
          </Link>
        </div>
      ) : (
        <ProductBoxEntryForm action={addProductBoxAction} cancelHref={destination.href} key={`${product.id}:${nextBoxSequence}:${notice ?? ""}`} sequence={nextBoxSequence} setupFlow={setupFlow}>
          <input name="product_id" type="hidden" value={product.id} />
          <ProductEditReturnFields context={returnContext} />
          {setupFlow ? <input name="setup_flow" type="hidden" value="product" /> : null}
        </ProductBoxEntryForm>
      )}
    </section>
  );
}

export async function EditProductInventoryForm({
  error,
  moveOnly = false,
  moveProductInventoryAction,
  productId,
  returnContext = {},
  returnModule,
  setupFlow,
  warehouseLocationOptions,
  warehouseOptions,
  loadProduct,
  updateProductInventoryAction,
}: {
  error?: string;
  moveOnly?: boolean;
  moveProductInventoryAction: FormAction;
  productId?: string;
  returnContext?: ProductEditReturn;
  returnModule?: string;
  setupFlow?: boolean;
  warehouseLocationOptions: WarehouseLocationOption[];
  warehouseOptions: SelectOption[];
  loadProduct: LoadProduct;
  updateProductInventoryAction: (data: FormData) => Promise<InventorySaveResult>;
}) {
  const returnToPart = returnModule === "product-parts";
  const showStockMove = moveOnly || returnToPart;
  const [product, holdUnassigned, reservations] = await Promise.all([
    productId ? loadProduct(productId) : null,
    moveOnly ? false : unassignedInventoryOnHold(),
    productId && showStockMove ? createSupabaseAdminClient().from("inventory_allocation")
      .select("inventory_balance_id, warehouse_location_id, quantity_allocated")
      .eq("product_id", productId).eq("allocation_type", "on_hand").in("allocation_status", ["active", "picked"]) : null,
  ]);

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

  const destination = !returnToPart && (moveOnly || setupFlow)
    ? { href: productInventoryReviewHref(product.id, returnContext, setupFlow), label: "Inventory / Locations" }
    : inventoryEditorReturn(product.id, returnContext, returnToPart);
  const countBoxes = !product.no_box_needed && product.packingBoxes.filter((box) => box.is_required_for_sale).length > 1;
  const editableBalances = product.inventoryBalances.filter(
    (balance) => balance.quantity_on_hand > 0 && !isDemolishedBalance(balance),
  );
  const inventoryFormId = "product-inventory-balances";
  const inventoryRevision = JSON.stringify([product.id, product.on_hand_quantity, product.inventoryBalances.map((balance) => [
    balance.id, balance.warehouse_location_id, balance.inventory_condition, balance.quantity_on_hand, balance.quantity_allocated,
  ])]);
  const unassignedBalances = editableBalances.filter(isUnassignedInventoryBalance);
  const locationReservations = reservations?.data?.filter((reservation) =>
    product.order_reserved_quantity === null || reservation.inventory_balance_id || reservation.warehouse_location_id);
  const reservedByBalance = new Map<string, number>();
  for (const reservation of locationReservations ?? []) {
    if (reservation.inventory_balance_id) {
      const id = reservation.inventory_balance_id;
      reservedByBalance.set(id, (reservedByBalance.get(id) ?? 0) + Number(reservation.quantity_allocated));
    }
  }
  const activeWarehouses = new Set(warehouseOptions.map((warehouse) => warehouse.id));
  return (
    <section className="dashboard-panel product-editor-panel product-editor-panel--wide product-inventory-editor">
      <ProductEditHeader
        breadcrumb={returnToPart ? undefined : { section: "inventory", listState: returnContext.listState, warehouseReturn: returnContext.warehouseReturn }}
        destination={destination}
        partHref={returnToPart ? destination.href : undefined}
        product={product}
        title={moveOnly ? "Move Stock" : "Edit Inventory / Locations"}
      />

      {error ? (
        <div className="form-alert">{decodeURIComponent(error)}</div>
      ) : null}
      {setupFlow && !returnToPart ? <ProductSetupGuide currentStep="inventory" productId={product.id} /> : null}

      {unassignedBalances.length > 0 ? (
        <div className="inventory-unassigned-warning" role="status">
          <strong>Location Unassigned:</strong> {unassignedBalances.map((balance) => `${balance.box_sequence ? `Box ${balance.box_sequence}: ` : ""}${numberFormatter.format(balance.quantity_on_hand)}`).join(", ")} units are at a temporary location. {unassignedBalances.some((balance) => balance.inventory_condition === "regular") ? "Regular units are available for sales and allocations." : "These units are on hold."} Move this balance to its real section when known. If you add a separate location row, reduce this balance by the same quantity.
        </div>
      ) : null}
      {!moveOnly && !product.no_box_needed && editableBalances.some((balance) => !balance.product_packing_box_id) ? (
        <p className="fieldset-note">After verifying the box type, select <strong>Add a location</strong> and enter the quantity with the correct box, section, and condition. Reduce the “Unassigned to box” row by the same quantity.</p>
      ) : null}

      {showStockMove ? <InventoryStockMove
        action={moveProductInventoryAction}
        contextFields={<>
          <input name="product_id" type="hidden" value={product.id} />
          <ProductEditReturnFields context={returnContext} />
          {setupFlow ? <input name="setup_flow" type="hidden" value="product" /> : null}
          {returnToPart ? <input name="return_module" type="hidden" value="product-parts" /> : null}
        </>}
        balances={product.inventoryBalances.filter((balance) => !isDemolishedBalance(balance)).map((balance) => ({
          id: balance.id,
          warehouseId: balance.warehouse_id,
          locationId: balance.warehouse_location_id,
          locationLabel: isUnassignedInventoryBalance(balance) ? "Location Unassigned" :
            [balance.zone_code, balance.aisle_code, balance.location_code].filter(Boolean).join(" / "),
          boxId: balance.product_packing_box_id,
          boxLabel: product.no_box_needed ? "" : balance.box_sequence ? `Box ${balance.box_sequence}${balance.box_label ? ` / ${balance.box_label}` : ""}`
            : "Box assignment needed",
          condition: balance.inventory_condition,
          onHand: balance.quantity_on_hand,
          reserved: Math.max(balance.quantity_allocated, reservedByBalance.get(balance.id) ?? 0),
        }))}
        inventoryFormId={moveOnly ? undefined : inventoryFormId}
        noBoxNeeded={product.no_box_needed}
        key={`stock-move:${inventoryRevision}`}
        locations={warehouseLocationOptions.filter((location) =>
          activeWarehouses.has(location.warehouse_id) && !location.is_receiving &&
          location.location_code !== UNSPECIFIED_PICK_LOCATION_CODE && !isDemolishedZone(location.zone_code)
        ).map((location) => ({
          id: location.id, warehouseId: location.warehouse_id,
          label: [location.zone_code, location.aisle_code, location.name].filter(Boolean).join(" / "),
          pickable: location.is_pickable, damaged: location.is_damaged_location,
        }))}
        warehouses={warehouseOptions}
        reservationsReadable={Boolean(locationReservations?.every((reservation) => reservation.inventory_balance_id))}
      /> : null}

      {!moveOnly ? <InventorySaveForm
        action={updateProductInventoryAction}
        formId={inventoryFormId}
        key={inventoryRevision}
        returnHref={destination.href}
      >
        <input name="product_id" type="hidden" value={product.id} />
        <ProductEditReturnFields context={returnContext} />
        {setupFlow ? (
          <input name="setup_flow" type="hidden" value="product" />
        ) : null}
        {returnToPart ? (
          <input name="return_module" type="hidden" value="product-parts" />
        ) : null}

        {!countBoxes ? <fieldset>
          <legend>Inventory Totals</legend>
          <p className="fieldset-note">
            Enter the proposed physical total and review the location balances before saving.
          </p>
          <div className="form-grid">
            <label>
              {product.no_box_needed ? "Expected Physical Units" : "Expected Physical Complete SKU Sets"}
              <input
                defaultValue={product.on_hand_quantity}
                min={0}
                name="expected_on_hand_quantity"
                required
                step={1}
                type="number"
              />
            </label>
          </div>
        </fieldset> : null}

        <InventoryLocationDrafts
          boxes={product.packingBoxes}
          countBoxes={countBoxes}
          existingCount={editableBalances.length}
          locations={warehouseLocationOptions}
          noBoxNeeded={product.no_box_needed}
          partInventory={returnToPart}
          warehouses={warehouseOptions}
          existingRows={editableBalances.map((balance) => (
                <div className={`inventory-balance-entry${isUnassignedInventoryBalance(balance) ? " inventory-balance-entry--unassigned" : ""}`} key={balance.id}>
                  <input name="balance_ids" type="hidden" value={balance.id} />
                  <strong className="inventory-balance-box-name">
                    {product.no_box_needed ? (returnToPart ? "Part quantity" : "Item quantity") : balance.box_sequence
                      ? `Box ${balance.box_sequence}${balance.box_label ? ` / ${balance.box_label}` : ""}`
                      : "Unassigned to box"}
                    {isUnassignedInventoryBalance(balance) ? <span className="inventory-unassigned-badge">Location Unassigned</span> : null}
                  </strong>
                  <label className="inventory-balance-field inventory-balance-field--on-hand">
                    <span>{product.no_box_needed ? "Units on hand" : "On Hand"}</span>
                    <input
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

        <InventoryReconciliationGuard
          boxes={product.packingBoxes.map(({ id, box_sequence, box_label, is_required_for_sale }) => ({ id, box_sequence, box_label, is_required_for_sale }))}
          existingBalances={product.inventoryBalances.map((balance) => ({
            id: balance.id, boxId: balance.product_packing_box_id, locationId: balance.warehouse_location_id,
            condition: balance.inventory_condition, zoneCode: balance.zone_code, onHand: balance.quantity_on_hand,
            currentAllocated: balance.quantity_allocated,
            warehouseName: activeWarehouses.has(balance.warehouse_id) ? balance.warehouse_name : `${balance.warehouse_name} (inactive)`,
            binName: isUnassignedInventoryBalance(balance) ? "Location Unassigned" : [balance.zone_code, balance.aisle_code, balance.location_code].filter(Boolean).join(" / "),
          })).sort((a, b) => a.id.localeCompare(b.id))}
          holdUnassigned={holdUnassigned}
          locations={warehouseLocationOptions.map((location) => ({
            id: location.id, warehouseId: location.warehouse_id,
            warehouseName: warehouseOptions.some((warehouse) => warehouse.id === location.warehouse_id)
              ? location.warehouse_name : `${location.warehouse_name} (inactive)`,
            binName: [location.zone_code, location.aisle_code, location.name].filter(Boolean).join(" / "),
            code: location.location_code, zoneCode: location.zone_code, isPickable: location.is_pickable,
            warehouseActive: warehouseOptions.some((warehouse) => warehouse.id === location.warehouse_id),
          }))}
          noBoxNeeded={product.no_box_needed}
          reviewPartChanges={returnToPart}
          warehouseReservations={product.warehouse_reservations}
        />
      </InventorySaveForm> : null}
    </section>
  );
}
