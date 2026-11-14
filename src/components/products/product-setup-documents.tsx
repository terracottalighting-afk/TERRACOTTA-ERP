import Link from "next/link";
import { ProductSetupGuide } from "./product-edit-forms";
import { ProductDocumentsContent, type ProductDocument } from "./product-documents-content";

export async function ProductSetupDocuments({
  error,
  loadProduct,
  productId,
  uploadAction,
}: {
  error?: string;
  loadProduct: (id: string) => Promise<{ id: string; sku: string; name: string; documents: ProductDocument[] } | null>;
  productId?: string;
  uploadAction: (formData: FormData) => Promise<void>;
}) {
  const product = productId ? await loadProduct(productId) : null;
  if (!product) return <section className="dashboard-panel"><div className="form-alert">Product was not found.</div></section>;

  return (
    <section className="dashboard-panel">
      <section className="record-hero">
        <div>
          <Link className="subtle-link" href={`/?module=products&product=${product.id}&product_tab=documents`}>Product Documents</Link>
          <div className="record-title-row"><h2>Product Documents</h2></div>
          <p>{product.sku} / {product.name}</p>
        </div>
      </section>
      {error ? <div className="form-alert" role="alert">{decodeURIComponent(error)}</div> : null}
      <ProductSetupGuide currentStep="documents" productId={product.id} />
      <ProductDocumentsContent documents={product.documents} productId={product.id} setupFlow uploadAction={uploadAction} />
      <div className="form-actions">
        <Link className="primary-action" href={`/?module=edit-product-channel-data&product=${product.id}&channel_section=catalog&setup=product`}>Continue to Channel Data</Link>
      </div>
    </section>
  );
}
