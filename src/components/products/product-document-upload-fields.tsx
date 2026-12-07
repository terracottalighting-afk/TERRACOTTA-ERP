"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { possibleOtherDocumentSkus } from "@/lib/product-document-filename";
import { ProductSaveButton } from "./product-save-button";

export type ProductDocumentUploadState = { uploaded: true } | { error: string };
export type ProductDocumentUploadAction = (previous: ProductDocumentUploadState | null, formData: FormData) => Promise<ProductDocumentUploadState>;

const documentTypes = [
  { value: "spec_sheet", label: "Product Spec Tear Sheet" },
  { value: "installation_instruction", label: "Installation Instructions" },
  { value: "manual", label: "Manual" },
  { value: "box_label", label: "Box Label / White Label" },
  { value: "cad_drawing", label: "CAD Drawing" },
  { value: "other", label: "Other" },
];

export function ProductDocumentUploadForm({ action, productId, productSku }: {
  action: ProductDocumentUploadAction;
  productId: string;
  productSku: string;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);

  function close() {
    setOpen(false);
    requestAnimationFrame(() => trigger.current?.focus());
  }

  return (
    <div className="product-document-upload">
      {open ? (
        <ProductDocumentUploadEditor action={action} onClose={close} productId={productId} productSku={productSku} />
      ) : (
        <button className="primary-action" onClick={() => setOpen(true)} ref={trigger} type="button">Add Document</button>
      )}
    </div>
  );
}

function ProductDocumentUploadEditor({ action, onClose, productId, productSku }: {
  action: ProductDocumentUploadAction;
  onClose: () => void;
  productId: string;
  productSku: string;
}) {
  const [result, submit, pending] = useActionState(action, null);
  const fileInput = useRef<HTMLInputElement>(null);
  const typeInput = useRef<HTMLSelectElement>(null);
  const titleId = useId();
  const [fileName, setFileName] = useState("");
  const defaultType = documentTypes[0].value;
  const [type, setType] = useState(defaultType);

  useEffect(() => { fileInput.current?.focus(); }, []);

  useEffect(() => {
    if (result && "uploaded" in result) onClose();
  }, [onClose, result]);

  useEffect(() => {
    const form = fileInput.current?.form;
    const syncAfterReset = () => queueMicrotask(() => {
      setFileName(fileInput.current?.files?.[0]?.name ?? "");
      setType(typeInput.current?.value ?? defaultType);
    });
    form?.addEventListener("reset", syncAfterReset);
    return () => form?.removeEventListener("reset", syncAfterReset);
  }, [defaultType]);

  const otherSkus = fileName ? possibleOtherDocumentSkus(fileName, productSku) : [];
  return (
    <form action={submit} aria-labelledby={titleId} className="customer-form product-editor-form product-document-upload-form">
      <input name="product_id" type="hidden" value={productId} />
      <h3 id={titleId}>Upload Product Document</h3>
      <div className="form-grid">
        <label className="full-width-field">
          Document
          <input name="document_file" onChange={(event) => setFileName(event.currentTarget.files?.[0]?.name ?? "")} ref={fileInput} required type="file" />
        </label>
      </div>
      <div className="product-document-upload-review" aria-live="polite">
        {fileName ? (
          <>
            <p><strong>Selected filename</strong> {fileName}</p>
            {otherSkus.length ? (
              <p className="product-document-filename-warning">
                <strong>Possible SKU mismatch.</strong> The filename appears to mention {otherSkus.join(", ")}.
                Check the document contents before uploading. You can continue if the document applies to this product or covers multiple products.
              </p>
            ) : null}
            <p className="fieldset-note">Product SKU {productSku} · {documentTypes.find((item) => item.value === type)?.label}</p>
          </>
        ) : null}
      </div>
      <div className="form-grid">
        <label>
          Type
          <select name="document_type" defaultValue={defaultType} onChange={(event) => setType(event.currentTarget.value)} ref={typeInput}>
            {documentTypes.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </label>
        <label>
          Display Name
          <input name="display_name" placeholder="Optional display name" />
        </label>
      </div>
      {result && "error" in result ? <p className="form-alert" role="alert">{result.error}</p> : null}
      <div className="form-actions">
        <ProductSaveButton label="Upload Document" pendingLabel="Uploading…" />
        <button className="secondary-action secondary-action--light" disabled={pending} onClick={onClose} type="button">Cancel</button>
      </div>
    </form>
  );
}
