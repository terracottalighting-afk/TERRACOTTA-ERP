"use client";

import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { validateProductImageFile } from "@/lib/product-image-upload";
import { ProductSaveButton } from "./product-save-button";

export function ProductEditorDraftGuard({ section, galleryControls = false, continueToStockHref }: {
  section: string;
  galleryControls?: boolean;
  continueToStockHref?: string;
}) {
  const marker = useRef<HTMLInputElement>(null);
  const [dirty, setDirty] = useState(false);
  const { pending } = useFormStatus();
  const saving = useRef(false);

  useEffect(() => {
    saving.current = pending;
  }, [pending]);

  useEffect(() => {
    const form = marker.current?.form;
    if (!form) return;

    const values = (source: HTMLFormElement) => JSON.stringify([...new FormData(source)].filter(([name]) => !name.startsWith("$ACTION_")));
    const initialForm = galleryControls ? form.cloneNode(true) as HTMLFormElement : form;
    if (galleryControls) initialForm.reset();
    const initialValues = values(initialForm);
    const hasChanges = () => values(form) !== initialValues ||
      Array.from(form.elements).some((field) => field instanceof HTMLInputElement && field.validity.badInput);
    const updateStatus = () => setDirty(hasChanges());
    const updateAfterReset = () => queueMicrotask(updateStatus);

    const confirmLink = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download")) return;
      const target = new URL(link.href);
      if (target.origin !== location.origin || (target.pathname === location.pathname && target.search === location.search)) return;
      if (hasChanges() && !window.confirm(`Leave ${section} and discard unsaved changes?`)) event.preventDefault();
    };
    const confirmUnload = (event: BeforeUnloadEvent) => {
      if (!saving.current && hasChanges()) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    const confirmUpload = (event: SubmitEvent) => {
      if (!(event.target instanceof HTMLFormElement) || !event.target.hasAttribute("data-product-image-upload")) return;
      const file = event.target.querySelector<HTMLInputElement>('input[name="image_file"]')?.files?.[0] ?? null;
      if (!validateProductImageFile(file) && hasChanges()
        && !window.confirm("Uploading refreshes the gallery. Discard unsaved image changes and upload?")) {
        event.preventDefault();
      }
    };
    const confirmHistory = (event: NavigateEvent) => {
      if (event.navigationType !== "traverse" || !event.destination.sameDocument || !event.cancelable || !hasChanges()) return;
      const target = new URL(event.destination.url);
      if ((target.pathname !== location.pathname || target.search !== location.search)
        && !window.confirm(`Leave ${section} and discard unsaved changes?`)) event.preventDefault();
    };

    document.addEventListener("click", confirmLink, true);
    window.addEventListener("beforeunload", confirmUnload);
    if (galleryControls) {
      updateAfterReset();
      form.addEventListener("input", updateStatus);
      form.addEventListener("change", updateStatus);
      form.addEventListener("reset", updateAfterReset);
      document.addEventListener("submit", confirmUpload, true);
      window.navigation?.addEventListener("navigate", confirmHistory);
    }
    return () => {
      document.removeEventListener("click", confirmLink, true);
      window.removeEventListener("beforeunload", confirmUnload);
      form.removeEventListener("input", updateStatus);
      form.removeEventListener("change", updateStatus);
      form.removeEventListener("reset", updateAfterReset);
      document.removeEventListener("submit", confirmUpload, true);
      window.navigation?.removeEventListener("navigate", confirmHistory);
    };
  }, [galleryControls, section]);

  return (
    <>
      <input ref={marker} type="hidden" />
      {galleryControls ? (
        <>
          <ProductSaveButton disabled={!dirty} label="Save Image Changes" pendingLabel="Saving image changes…" />
          {continueToStockHref && (dirty ? (
            <ProductSaveButton label="Continue to Stock & Parts" name="image_save_next" pendingLabel="Saving image changes…" value="stock" />
          ) : (
            <Link className="primary-action" href={continueToStockHref}>Continue to Stock &amp; Parts</Link>
          ))}
          <span className="image-edit-draft-status" role="status">
            {pending ? "Saving gallery changes…" : dirty ? "Unsaved changes" : "No unsaved gallery changes. Uploads save automatically."}
          </span>
          {continueToStockHref && dirty && !pending ? (
            <span className="image-edit-draft-status">Continuing saves your gallery edits first.</span>
          ) : null}
        </>
      ) : null}
    </>
  );
}
