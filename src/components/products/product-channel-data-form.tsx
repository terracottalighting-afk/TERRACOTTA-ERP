import Link from "next/link";
import { channelImageFileNames, latestSpecSheetDocument, latestSpecSheetName, type ChannelDataSection, type ChannelDocument, type ProductChannelData } from "@/lib/product-channel-data";
import { summarizeProductFinishes, type ProductFinishDetail } from "@/lib/product-finish-details";
import { PRODUCT_DETAIL_TABS, ProductSetupGuide } from "./product-edit-forms";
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
    { key: "spec_sheet_url", label: "Spec Sheet URL", kind: "url" },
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

export async function ProductChannelDataForm({ productId, productOptions, sectionKey, setupFlow = false, error, loadProduct, saveAction }: {
  productId?: string;
  productOptions: ProductRelationshipOption[];
  sectionKey?: string;
  setupFlow?: boolean;
  error?: string;
  loadProduct: (id: string) => Promise<Product | null>;
  saveAction: (formData: FormData) => Promise<void>;
}) {
  const product = productId ? await loadProduct(productId) : null;
  if (!product) return <div className="form-alert">Product was not found.</div>;
  const returnHref = `/?module=products&product=${product.id}&product_tab=channel`;
  const group = groups.find((item) => item.key === sectionKey) ?? groups[0];
  const nextGroup = groups[groups.findIndex((item) => item.key === group.key) + 1];
  const imageFiles = channelImageFileNames(product.images);
  const specSheet = latestSpecSheetDocument(product.documents);
  const finishSummary = summarizeProductFinishes(product.finishDetails);
  return <section className="dashboard-panel">
    <section className="record-hero">
      <div>
        <Link className="subtle-link" href={returnHref}>Channel Data</Link>
        <div className="record-title-row"><h2>Edit {group.title}</h2></div>
        <p>{product.sku} / {product.name}</p>
      </div>
    </section>
    {error ? <div className="form-alert">{error}</div> : null}
    {!product.channelDataAvailable ? <div className="form-alert">Channel Data is not available yet. Run the product channel data migration first.</div> : null}
    {setupFlow ? (
      <ProductSetupGuide currentStep="channel" productId={product.id} />
    ) : (
      <nav className="tab-nav" aria-label="Product detail tabs">
        {PRODUCT_DETAIL_TABS.map((tab) => (
          <Link
            aria-current={tab.key === "channel" ? "page" : undefined}
            href={`/?module=products&product=${product.id}&product_tab=${tab.key}`}
            key={tab.key}
          >
            {tab.label}
          </Link>
        ))}
      </nav>
    )}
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
          href={`/?module=edit-product-channel-data&product=${product.id}&channel_section=${section.key}`}
          key={section.key}
        >{section.title}</Link>
      ))}
    </nav>
    <form action={saveAction} id="channel-data-edit-form">
      <input name="product_id" type="hidden" value={product.id} />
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
            <Link className="text-action" href={`/?module=edit-product-pricing-finishes&product=${product.id}`}>Edit finish in Pricing / Finish</Link>
          </div> : null}
          {group.key === "fixture" ? <div className="channel-image-file-list full-width-field">
            <div><span>Downrod Included</span><span>{product.hangingConfig?.downrod_included === true ? "Yes" : product.hangingConfig?.downrod_included === false ? "No" : "Not set"}</span></div>
            <Link className="text-action" href={`/?module=edit-product-specs&product=${product.id}&spec_section=hanging`}>Edit in Hanging / Suspension</Link>
          </div> : null}
          {group.title === "Media & Documents" ? <div className="channel-image-file-list full-width-field" aria-label="Product image files">
            <div><span>Stocking Images</span><span>{imageFiles.stock ?? "Not set"}</span></div>
            <div><span>Detail Images</span><span>{imageFiles.detail ?? "Not set"}</span></div>
            <div><span>Lifestyle Images</span><span>{imageFiles.lifestyle ?? "Not set"}</span></div>
          </div> : null}
          {group.title === "Media & Documents" ? <label>Spec Sheet Name
            <input name="spec_sheet_name" defaultValue={latestSpecSheetName(product.documents) ?? ""} disabled={!specSheet} placeholder={specSheet ? "Display name for the uploaded spec sheet" : "Upload a spec sheet first"} />
            {specSheet ? <input name="spec_sheet_file_id" type="hidden" value={specSheet.file_id} /> : null}
          </label> : null}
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
        <button className="primary-action" disabled={!product.channelDataAvailable} name={setupFlow ? "channel_next_section" : undefined} type="submit" value={nextGroup?.key ?? ""}>
          {setupFlow ? nextGroup ? `Save and Continue to ${nextGroup.title}` : "Save and Continue to Vendors" : `Save ${group.title}`}
        </button>
        <Link className="secondary-action secondary-action--light" href={returnHref}>Cancel</Link>
        {setupFlow ? <Link className="secondary-action secondary-action--light" href={`/?module=edit-product-vendors&product=${product.id}&vendor_action=add&setup=product`}>Skip to Vendors</Link> : null}
      </div>
    </form>
  </section>;
}
