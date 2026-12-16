"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type SubmitEvent } from "react";
import { productImageAccept, productImageUploadHelp, validateProductImageFile, type ProductImageUploadAction } from "@/lib/product-image-upload";

export function ProductImageUploadForm({ action, categories, initialCategory, activeCategory, productId, returnToPart, setupFlow }: {
  action: ProductImageUploadAction;
  categories: { key: string; label: string }[];
  initialCategory: string;
  activeCategory: string;
  productId: string;
  returnToPart: boolean;
  setupFlow?: boolean;
}) {
  const [state, submit, pending] = useActionState(action, { error: null });
  const [category, setCategory] = useState(initialCategory);
  const [file, setFile] = useState<File | null>(null);
  const [submittedFile, setSubmittedFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ file: File; url: string } | null>(null);
  const [failedPreview, setFailedPreview] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const fieldError = error ?? (!pending && submittedFile === file ? state.error : null);

  useEffect(() => {
    if (!preview) return;
    return () => URL.revokeObjectURL(preview.url);
  }, [preview]);

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    if (event.defaultPrevented) return;
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const selected = fileInput.current?.files?.[0] ?? null;
    const validation = validateProductImageFile(selected);
    setError(validation);
    if (validation) {
      fileInput.current?.focus();
      return;
    }
    setSubmittedFile(selected);
    startTransition(() => submit(formData));
  }

  return (
    <form action={submit} aria-label="Upload image" className="customer-form" data-product-image-upload noValidate onSubmit={handleSubmit}>
      <input name="product_id" type="hidden" value={productId} />
      <input name="return_image_category" type="hidden" value={activeCategory} />
      {setupFlow ? <input name="setup_flow" type="hidden" value="product" /> : null}
      {returnToPart ? <input name="return_module" type="hidden" value="product-parts" /> : null}
      <fieldset className="product-image-upload-panel">
        <legend>Upload Image</legend>
        <div className="form-grid">
          <div className="product-image-file-field">
            <label htmlFor="product-image-file">Image File</label>
            <input
              accept={productImageAccept}
              aria-describedby={fieldError ? "product-image-upload-help product-image-upload-error" : "product-image-upload-help"}
              aria-invalid={Boolean(fieldError)}
              disabled={pending}
              id="product-image-file"
              name="image_file"
              onChange={(event) => {
                const selected = event.currentTarget.files?.[0] ?? null;
                setFile(selected);
                setSubmittedFile(null);
                const validation = selected ? validateProductImageFile(selected) : null;
                setError(validation);
                setPreview(selected && !validation ? { file: selected, url: URL.createObjectURL(selected) } : null);
              }}
              ref={fileInput}
              required
              type="file"
            />
            <p className="fieldset-note" id="product-image-upload-help">{productImageUploadHelp}</p>
            {fieldError ? <p className="product-image-upload-error" id="product-image-upload-error" role="alert">{fieldError}</p> : null}
            {file ? (
              <figure className="product-image-upload-preview">
                {preview?.file === file ? (
                  failedPreview === preview.url ? <span>Preview unavailable for this file.</span>
                    : <img alt={`Selected image preview of ${file.name}`} onError={() => setFailedPreview(preview.url)} src={preview.url} />
                ) : null}
                <figcaption>{file.name}</figcaption>
              </figure>
            ) : null}
          </div>
          <div className="product-image-upload-options">
            <label>
              Image Category
              <select disabled={pending} name="image_category" onChange={(event) => setCategory(event.target.value)} value={category}>
                {categories.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
            {category === "stock" ? (
              <label className="checkbox-label">
                <input disabled={pending} name="is_default_thumbnail" type="checkbox" />
                Set as default thumbnail
              </label>
            ) : null}
          </div>
        </div>
        <div className="form-actions">
          <button className="primary-action" disabled={pending} type="submit">{pending ? "Uploading…" : "Upload Image"}</button>
        </div>
      </fieldset>
    </form>
  );
}
