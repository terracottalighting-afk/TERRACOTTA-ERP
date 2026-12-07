import Link from "next/link";
import { channelImageFileNames, selectedSpecSheet, type ChannelDataSection, type ChannelDocument, type ProductChannelData, type SpecSheetUpdateResult } from "@/lib/product-channel-data";
import { summarizeProductFinishes, type ProductFinishDetail } from "@/lib/product-finish-details";
import { productEditHref, productEditorReturn, type ProductEditReturn } from "@/lib/product-navigation";
import { ProductBreadcrumb } from "./product-breadcrumb";
import { ProductSetupGuide } from "./product-setup-guide";
import { ProductEditHeader, ProductEditReturnFields } from "./product-edit-header";
import { ProductEditorDraftGuard } from "./product-editor-draft-guard";
import { ProductSaveButton } from "./product-save-button";
import { ProductSpecSheetEditor } from "./product-spec-sheet-editor";
import {
  ProductRelationshipFields,
  type ProductRelationshipOption,
} from "./product-relationship-fields";

type Product = {
  id: string;
  sku: string;
  name: string;
  documents: ChannelDocument[];
  images: { image_category: string; is_default_thumbnail: boolean; original_file_name: string }[];
  channelData: ProductChannelData | null;
  channelDataAvailable: boolean;
  finishDetails: ProductFinishDetail[];
  hangingConfig: { mounting_type: string | null; downrod_included: boolean | null } | null;
  relatedProductIds: string[];
};

const groups: { key: ChannelDataSection; title: string; fields: { key: keyof ProductChannelData; label: string; kind?: "textarea" | "boolean" | "url" | "number"; fullWidth?: boolean; rows?: number }[] }[] = [
  { key: "catalog", title: "Catalog & Search", fields: [
    { key: "base_item_number", label: "Base Item Number" },
    { key: "short_description", label: "Short Description", kind: "textarea" },
    { key: "keywords", label: "Keywords", kind: "textarea" },
  ] },
  { key: "media", title: "Media & Documents", fields: [
    { key: "marketing_video_url", label: "Marketing Video URL", kind: "url" },
    { key: "customer_service_video_url", label: "Customer Service Video URL", kind: "url" },
  ] },
  { key: "shipping", title: "Shipping & Compliance", fields: [
    { key: "shipping_method", label: "Shipping Method" },
    { key: "country_of_origin", label: "Country of Origin" },
    { key: "warranty", label: "Warranty" },
    { key: "prop_65", label: "Prop 65", kind: "boolean" },
  ] },
  { key: "fixture", title: "Fixture Details", fields: [
    { key: "outdoor", label: "Outdoor", kind: "boolean" },
    { key: "glass_description", label: "Glass Description", kind: "textarea" },
    { key: "shade_description", label: "Shade Size / Materials", kind: "textarea" },
    { key: "backplate_dimension", label: "Backplate Dimension" },
    { key: "min_height_in", label: "Min Height (in)", kind: "number" },
    { key: "max_height_in", label: "Max Height (in)", kind: "number" },
  ] },
  { key: "placement", title: "Interior Placement Guide", fields: [
    { key: "interior_placement_description", label: "Overall Description", kind: "textarea", fullWidth: true, rows: 3 },
    { key: "interior_styles_pairing", label: "Interior Styles Pairing", kind: "textarea", fullWidth: true, rows: 2 },
    { key: "best_rooms_to_place", label: "Best Rooms to Place", kind: "textarea", fullWidth: true, rows: 2 },
    { key: "ideal_ceiling_heights", label: "Ideal Ceiling Heights", kind: "textarea", fullWidth: true, rows: 2 },
  ] },
];

export async function ProductChannelDataForm({ productId, productOptions, sectionKey, setupFlow = false, error, loadProduct, saveAction, specSheetAction, returnContext = {} }: {
  productId?: string;
  productOptions: ProductRelationshipOption[];
  sectionKey?: string;
  setupFlow?: boolean;
  error?: string;
  returnContext?: ProductEditReturn;
  loadProduct: (id: string) => Promise<Product | null>;
  saveAction: (formData: FormData) => Promise<void>;
  specSheetAction: (formData: FormData) => Promise<SpecSheetUpdateResult>;
}) {
  const product = productId ? await loadProduct(productId) : null;
  if (!product) return <div className="form-alert">Product was not found.</div>;
  const channelContext = { ...returnContext, tab: "channel" } as const;
  const destination = productEditorReturn(product.id, channelContext, "channel");
  const linkedEditorContext = setupFlow ? {} : channelContext;
  const group = groups.find((item) => item.key === sectionKey) ?? groups[0];
  const title = `Edit ${group.title}`;
  const nextGroup = groups[groups.findIndex((item) => item.key === group.key) + 1];
  const imageFiles = channelImageFileNames(product.images);
  const specSheet = selectedSpecSheet(product.documents, product.channelData?.spec_sheet_url);
  const finishSummary = summarizeProductFinishes(product.finishDetails);
  return <>
    <header>
      <ProductBreadcrumb product={product} section="channel" listState={channelContext.listState} current={title} />
    </header>
    <section className="dashboard-panel product-editor-panel product-channel-editor">
      <ProductEditHeader product={product} title={title} />
      {error ? <div className="form-alert">{error}</div> : null}
      {!product.channelDataAvailable ? <div className="form-alert">Channel Data is not available yet. Run the product channel data migration first.</div> : null}
      {setupFlow ? <ProductSetupGuide currentStep="channel" productId={product.id} /> : null}
      <nav className="tab-nav spec-edit-tabs" aria-label="Channel Data sections">
        {groups.map((section) => setupFlow ? (
          <button
            aria-current={section.key === group.key ? "page" : undefined}
            disabled={!product.channelDataAvailable}
            form="channel-data-edit-form"
            key={section.key}
            name="channel_next_section"
            type="submit"
            value={section.key}
          >{section.title}</button>
        ) : (
          <Link
            aria-current={section.key === group.key ? "page" : undefined}
            href={productEditHref("edit-product-channel-data", product.id, channelContext, { channel_section: section.key })}
            key={section.key}
          >{section.title}</Link>
        ))}
      </nav>
      <form action={saveAction} className="customer-form product-editor-form" id="channel-data-edit-form" key={`${product.id}:${group.key}`}>
        <ProductEditorDraftGuard section="Channel Data" />
        <input name="product_id" type="hidden" value={product.id} />
        <ProductEditReturnFields context={channelContext} />
        <input name="channel_section" type="hidden" value={group.key} />
        {setupFlow ? <input name="setup_flow" type="hidden" value="product" /> : null}
        <fieldset>
          <legend>{group.title}</legend>
          <div className="form-grid">
            {group.key === "fixture" ? <div className="channel-image-file-list full-width-field" aria-label="Finish details from Pricing / Finish">
              <div><span>Finish</span><span>{finishSummary.name ?? "Not set"}</span></div>
              <div><span>Finish Category</span><span>{finishSummary.category ?? "Not set"}</span></div>
              <div><span>Finish Subcategory</span><span>{finishSummary.subcategory ?? "Not set"}</span></div>
              <div><span>Surface Process</span><span>{finishSummary.surfaceProcess ?? "Not set"}</span></div>
              <div><span>Finish Description</span><span>{finishSummary.description ?? "Not set"}</span></div>
              <Link className="text-action" href={productEditHref("edit-product-pricing-finishes", product.id, linkedEditorContext)}>Edit finish in Pricing / Finish</Link>
            </div> : null}
            {group.key === "fixture" ? <div className="channel-image-file-list full-width-field">
              <div><span>Downrod Included</span><span>{product.hangingConfig?.downrod_included === true ? "Yes" : product.hangingConfig?.downrod_included === false ? "No" : "Not set"}</span></div>
              <Link className="text-action" href={productEditHref("edit-product-specs", product.id, linkedEditorContext, { spec_section: "hanging" })}>Edit in Hanging / Suspension</Link>
            </div> : null}
            {group.title === "Media & Documents" ? <div className="channel-image-file-list full-width-field" aria-label="Product image files">
              <div><span>Stocking Images</span><span>{imageFiles.stock ?? "Not set"}</span></div>
              <div><span>Detail Images</span><span>{imageFiles.detail ?? "Not set"}</span></div>
              <div><span>Lifestyle Images</span><span>{imageFiles.lifestyle ?? "Not set"}</span></div>
            </div> : null}
            {group.key === "media" && product.channelDataAvailable ? (
              <ProductSpecSheetEditor action={specSheetAction} initialSheet={specSheet} productId={product.id} />
            ) : null}
            {group.fields.map((field) => {
              const value = product.channelData?.[field.key];
              return <label className={field.fullWidth ? "full-width-field" : undefined} key={field.key}>{field.label}
                {field.kind === "boolean" ? <select defaultValue={value === true ? "yes" : value === false ? "no" : ""} name={field.key}>
                  <option value="">Not set</option><option value="yes">Yes</option><option value="no">No</option>
                </select> : field.kind === "textarea" ? <textarea defaultValue={String(value ?? "")} name={field.key} rows={field.rows ?? 3} />
                  : <input defaultValue={String(value ?? "")} inputMode={field.kind === "url" ? "url" : undefined} min={field.kind === "number" ? 0 : undefined} name={field.key} step={field.kind === "number" ? "0.01" : undefined} type={field.kind === "number" ? "number" : "text"} />}
              </label>;
            })}
            {group.key === "catalog" ? (
              <ProductRelationshipFields
                currentProductId={product.id}
                initialRelatedProductIds={product.relatedProductIds}
                products={productOptions}
                showParentProduct={false}
              />
            ) : null}
          </div>
        </fieldset>
        <div className="form-actions">
          <ProductSaveButton disabled={!product.channelDataAvailable} label={`Save ${group.title}`} />
          {setupFlow ? <ProductSaveButton
            disabled={!product.channelDataAvailable}
            label={nextGroup ? `Save and Continue to ${nextGroup.title}` : "Save and Continue to Vendors"}
            name="channel_next_section"
            value={nextGroup?.key ?? "vendors"}
          /> : null}
          <Link className="secondary-action secondary-action--light" href={destination.href}>Cancel</Link>
          {setupFlow ? <Link className="secondary-action secondary-action--light" href={`/?module=edit-product-vendors&product=${product.id}&vendor_action=add&setup=product`}>Skip to Vendors</Link> : null}
        </div>
      </form>
    </section>
  </>;
}
