import Link from "next/link";
import { selectedSpecSheet } from "@/lib/product-channel-data";
import { productEditHref, productEditorReturn, type ProductEditReturn } from "@/lib/product-navigation";
import { ProductEditNavigation } from "./product-edit-forms";
import { ProductEditHeader } from "./product-edit-header";
import { ProductDocumentsContent, type ProductDocument } from "./product-documents-content";
import type { ProductDocumentUploadAction } from "./product-document-upload-fields";

export async function ProductSetupDocuments({
  error,
  loadProduct,
  productId,
  returnContext = {},
  setupFlow = false,
  uploadAction,
}: {
  error?: string;
  loadProduct: (id: string) => Promise<{ id: string; sku: string; name: string; documents: ProductDocument[]; channelData?: { spec_sheet_url: string | null } | null } | null>;
  productId?: string;
  returnContext?: ProductEditReturn;
  setupFlow?: boolean;
  uploadAction: ProductDocumentUploadAction;
}) {
  const product = productId ? await loadProduct(productId) : null;
  if (!product) return <section className="dashboard-panel"><div className="form-alert">Product was not found.</div></section>;

  return (
    <section className="dashboard-panel product-editor-panel product-editor-panel--wide product-documents-editor">
      <ProductEditHeader
        breadcrumb={{ section: "documents", listState: returnContext.listState, warehouseReturn: returnContext.warehouseReturn }}
        destination={productEditorReturn(product.id, returnContext, "documents")}
        product={product}
        title="Product Documents"
      />
      {error ? <div className="form-alert" role="alert">{error}</div> : null}
      <ProductEditNavigation
        activeTab="documents"
        currentStep="documents"
        productId={product.id}
        returnContext={returnContext}
        setupFlow={setupFlow}
      />
      {setupFlow ? <div className="form-actions product-step-actions">
        <Link className="primary-action" href={productEditHref("edit-product-channel-data", product.id, returnContext, { channel_section: "catalog", setup: "product", setup_completed: "documents" })}>Continue to Channel Data</Link>
      </div> : null}
      <ProductDocumentsContent documents={product.documents} productId={product.id} productSku={product.sku} specSheet={selectedSpecSheet(product.documents, product.channelData?.spec_sheet_url)} uploadAction={uploadAction} />
    </section>
  );
}
