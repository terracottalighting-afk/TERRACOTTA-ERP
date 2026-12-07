import { dateLabel, fileSizeLabel, label, numberFormatter } from "@/lib/formatters";
import type { SelectedSpecSheet } from "@/lib/product-channel-data";
import { ProductDocumentUploadForm, type ProductDocumentUploadAction } from "./product-document-upload-fields";

export type ProductDocument = {
  display_name: string | null;
  document_type: string;
  file_id: string;
  file_size: number | null;
  id: string;
  original_file_name: string;
  signed_url: string | null;
  uploaded_at: string;
};

export function ProductDocumentsContent({
  documents,
  productId,
  productSku,
  specSheet,
  uploadAction,
}: {
  documents: ProductDocument[];
  productId: string;
  productSku: string;
  specSheet?: SelectedSpecSheet | null;
  uploadAction: ProductDocumentUploadAction;
}) {
  return (
    <section className="detail-section">
      <section className="list-header-panel list-header-panel--compact">
        <span>{numberFormatter.format(documents.length)} product documents</span>
        {specSheet ? <a className="table-link" href={specSheet.href} rel="noreferrer" target="_blank">Selected spec sheet · {specSheet.name}</a> : null}
      </section>
      <ProductDocumentUploadForm action={uploadAction} key={productId} productId={productId} productSku={productSku} />

      <div className="table-wrap">
        <table aria-label="Product documents">
          <thead>
            <tr>
              <th>Document</th>
              <th>Type</th>
              <th>File Name</th>
              <th>Size</th>
              <th>Uploaded</th>
              <th>Open</th>
            </tr>
          </thead>
          <tbody>
            {documents.length === 0 ? (
              <tr><td colSpan={6}>No product documents uploaded yet.</td></tr>
            ) : documents.map((document) => (
              <tr key={document.id}>
                <td>{document.display_name ?? document.original_file_name}</td>
                <td>{label(document.document_type)}</td>
                <td>{document.original_file_name}</td>
                <td>{fileSizeLabel(document.file_size)}</td>
                <td>{dateLabel(document.uploaded_at.slice(0, 10))}</td>
                <td>{document.signed_url ? <a className="table-link" href={document.signed_url} rel="noreferrer" target="_blank">Open</a> : "Not available"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
