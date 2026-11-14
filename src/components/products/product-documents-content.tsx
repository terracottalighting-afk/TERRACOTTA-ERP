import { dateLabel, fileSizeLabel, label, numberFormatter } from "@/lib/formatters";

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
  setupFlow = false,
  uploadAction,
}: {
  documents: ProductDocument[];
  productId: string;
  setupFlow?: boolean;
  uploadAction: (formData: FormData) => Promise<void>;
}) {
  return (
    <section className="detail-section">
      <section className="list-header-panel list-header-panel--compact">
        <span>{numberFormatter.format(documents.length)} product documents</span>
      </section>
      <div className="info-card">
        <div className="section-title section-title--plain">
          <strong>Upload Product Document</strong>
        </div>
        <form action={uploadAction} className="attachment-upload-form attachment-upload-form--product">
          <input name="product_id" type="hidden" value={productId} />
          {setupFlow ? <input name="setup_flow" type="hidden" value="product" /> : null}
          <label>
            Document
            <input name="document_file" required type="file" />
          </label>
          <label>
            Type
            <select name="document_type" defaultValue="spec_sheet">
              <option value="spec_sheet">Product Spec Tear Sheet</option>
              <option value="installation_instruction">Installation Instructions</option>
              <option value="manual">Manual</option>
              <option value="box_label">Box Label / White Label</option>
              <option value="cad_drawing">CAD Drawing</option>
              <option value="other">Other</option>
            </select>
          </label>
          <label>
            Display Name
            <input name="display_name" placeholder="Optional display name" />
          </label>
          <button className="small-action" type="submit">Upload</button>
        </form>
      </div>

      <div className="table-wrap">
        <table>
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
