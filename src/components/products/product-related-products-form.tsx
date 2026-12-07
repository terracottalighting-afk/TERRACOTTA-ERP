import Link from "next/link";
import { ProductSetupGuide } from "./product-setup-guide";
import {
  ProductRelationshipFields,
  type ProductRelationshipOption,
} from "./product-relationship-fields";

type RelatedProductsData = {
  id: string;
  name: string;
  relatedProductIds: string[];
  sku: string;
};

export async function ProductRelatedProductsForm({
  error,
  loadProduct,
  productId,
  productOptions,
  saveAction,
  setupFlow = false,
}: {
  error?: string;
  loadProduct: (productId: string) => Promise<RelatedProductsData | null>;
  productId?: string;
  productOptions: ProductRelationshipOption[];
  saveAction: (formData: FormData) => Promise<void>;
  setupFlow?: boolean;
}) {
  const product = productId ? await loadProduct(productId) : null;
  if (!product) return <div className="form-alert">Product was not found.</div>;

  return (
    <section className="dashboard-panel">
      <div className="page-heading">
        <div>
          <h2>Related Products</h2>
          <p>{product.sku} / {product.name}</p>
        </div>
      </div>
      {error ? <div className="form-alert" role="alert">{decodeURIComponent(error)}</div> : null}
      {setupFlow ? <ProductSetupGuide currentStep="related" productId={product.id} /> : null}

      <form action={saveAction} className="customer-form">
        <input name="product_id" type="hidden" value={product.id} />
        {setupFlow ? <input name="setup_flow" type="hidden" value="product" /> : null}
        <fieldset>
          <legend>Related Products</legend>
          <ProductRelationshipFields
            currentProductId={product.id}
            initialRelatedProductIds={product.relatedProductIds}
            products={productOptions}
            showParentProduct={false}
          />
        </fieldset>
        <div className="form-actions">
          <button className="primary-action" type="submit">
            {setupFlow ? "Save and Continue to Vendors" : "Save Related Products"}
          </button>
          {setupFlow ? (
            <Link
              className="secondary-action secondary-action--light"
              href={`/?module=edit-product-vendors&product=${product.id}&vendor_action=add&setup=product`}
            >
              Skip to Vendors
            </Link>
          ) : null}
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
