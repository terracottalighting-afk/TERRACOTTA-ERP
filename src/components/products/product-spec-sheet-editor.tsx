"use client";

import { useRef, useState, useTransition } from "react";
import type { SelectedSpecSheet, SpecSheetUpdateResult } from "@/lib/product-channel-data";

export function ProductSpecSheetEditor({ productId, initialSheet, action }: {
  productId: string;
  initialSheet: SelectedSpecSheet | null;
  action: (data: FormData) => Promise<SpecSheetUpdateResult>;
}) {
  const [sheet, setSheet] = useState(initialSheet);
  const [mode, setMode] = useState<"upload" | "external" | null>(initialSheet ? null : "upload");
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState(initialSheet?.kind === "external" ? initialSheet.href : "");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const saving = useRef(false);

  function update(operation: "upload" | "external" | "remove") {
    if (saving.current) return;
    if (operation === "remove" && !window.confirm("Remove the selected spec sheet from this product?")) return;
    const data = new FormData();
    data.set("product_id", productId);
    data.set("operation", operation);
    if (operation === "upload" && file) data.set("spec_sheet_file", file);
    if (operation === "external") data.set("external_url", url);
    if (operation === "remove" && sheet?.kind === "file") data.set("file_id", sheet.fileId);
    saving.current = true;
    setError("");
    setMessage("");
    startTransition(async () => {
      try {
        const result = await action(data);
        if ("error" in result) {
          setError(result.error);
          return;
        }
        setSheet(result.sheet);
        setMode(result.sheet ? null : "upload");
        setFile(null);
        setUrl(result.sheet?.kind === "external" ? result.sheet.href : "");
        setMessage(operation === "remove" ? "Spec sheet removed." : operation === "external" ? "External spec sheet link saved." : "Spec sheet uploaded.");
      } catch {
        setError("Could not update the spec sheet. Check your connection and try again.");
      } finally {
        saving.current = false;
      }
    });
  }

  return (
    <section aria-busy={pending} aria-label="Spec sheet" className="product-spec-sheet-editor full-width-field">
      <h3>Spec Sheet</h3>
      {sheet ? (
        <div className="product-spec-sheet-current">
          <strong>{sheet.kind === "file" ? sheet.name : "External spec sheet"}</strong>
          <div className="form-actions">
            <a className="text-action" href={sheet.href} rel="noreferrer" target="_blank">View</a>
            {sheet.kind === "file" ? <a className="text-action" href={sheet.downloadHref}>Download</a> : null}
            <button className="secondary-action secondary-action--light" disabled={pending} onClick={() => { setFile(null); setMode("upload"); }} type="button">Replace</button>
            <button className="secondary-action secondary-action--light" disabled={pending} onClick={() => update("remove")} type="button">Remove</button>
          </div>
        </div>
      ) : <p className="fieldset-note">No spec sheet selected.</p>}
      {mode === "upload" ? (
        <div className="product-spec-sheet-inputs">
          <label>
            Spec sheet file
            <input disabled={pending} onChange={(event) => setFile(event.target.files?.[0] ?? null)} type="file" />
          </label>
          <div className="form-actions">
            <button className="primary-action" disabled={pending || !file} onClick={() => update("upload")} type="button">{pending ? "Saving…" : "Upload Spec Sheet"}</button>
            {sheet ? <button className="secondary-action secondary-action--light" disabled={pending} onClick={() => { setFile(null); setMode(null); }} type="button">Cancel</button> : null}
          </div>
        </div>
      ) : null}
      {mode === "external" ? (
        <div className="product-spec-sheet-inputs">
          <label>
            External spec sheet web address
            <input disabled={pending} inputMode="url" onChange={(event) => setUrl(event.target.value)} onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                update("external");
              }
            }} value={url} />
          </label>
          <div className="form-actions">
            <button className="primary-action" disabled={pending || !url.trim()} onClick={() => update("external")} type="button">Save External Link</button>
            <button className="secondary-action secondary-action--light" disabled={pending} onClick={() => setMode(sheet ? null : "upload")} type="button">Cancel</button>
          </div>
        </div>
      ) : <button className="text-action product-spec-sheet-external" disabled={pending} onClick={() => setMode("external")} type="button">Use external link</button>}
      {error ? <p className="form-alert" role="alert">{error}</p> : null}
      <span role="status">{message}</span>
    </section>
  );
}
