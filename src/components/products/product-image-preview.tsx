"use client";

import { useId, useRef } from "react";

export function ProductImagePreview({ name, sku, src }: { name: string; sku: string; src: string }) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);

  return (
    <>
      <button
        aria-haspopup="dialog"
        aria-label={`View larger image of ${name}`}
        className="product-thumbnail-trigger"
        onClick={() => dialog.current?.showModal()}
        type="button"
      >
        <img alt="" className="product-title-thumbnail" height={56} src={src} width={56} />
        <span aria-hidden="true">View</span>
      </button>
      <dialog aria-labelledby={titleId} className="product-image-preview" ref={dialog}>
        <div className="product-image-preview-header">
          <h2 id={titleId}>{sku} · {name}</h2>
          <form method="dialog">
            <button className="secondary-action secondary-action--light" type="submit">Close preview</button>
          </form>
        </div>
        <img alt={name} loading="lazy" src={src} />
      </dialog>
    </>
  );
}
