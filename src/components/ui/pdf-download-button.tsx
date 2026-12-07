"use client";

import { useRef, useState } from "react";

type PdfSavePicker = (options: {
  suggestedName: string;
  types: { description: string; accept: Record<string, string[]> }[];
}) => Promise<FileSystemFileHandle>;

export function PdfDownloadButton({
  filename,
  href,
  label,
  direct = false,
  className = "primary-action",
}: {
  filename: string;
  href: string;
  label: string;
  direct?: boolean;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const downloading = useRef(false);
  async function downloadPdf() {
    if (downloading.current) return;
    downloading.current = true;
    setBusy(true);
    setError("");
    try {
      const picker = (window as Window & { showSaveFilePicker?: PdfSavePicker }).showSaveFilePicker;
      let file: FileSystemFileHandle | undefined;
      if (!direct && picker) {
        try {
          file = await picker.call(window, {
            suggestedName: filename,
            types: [{ description: "PDF document", accept: { "application/pdf": [".pdf"] } }],
          });
        } catch (pickerError) {
          if (pickerError instanceof DOMException && pickerError.name === "AbortError") return;
          if (!(pickerError instanceof DOMException) || pickerError.name !== "SecurityError") throw pickerError;
        }
      }

      const response = await fetch(href, { cache: "no-store" });
      if (!response.ok || !response.headers.get("content-type")?.startsWith("application/pdf")) {
        throw new Error("The PDF could not be generated. Please try again.");
      }
      const blob = await response.blob();
      if (file) {
        const writable = await file.createWritable();
        try {
          await writable.write(blob);
          await writable.close();
        } catch (writeError) {
          await writable.abort().catch(() => {});
          throw writeError;
        }
      } else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : "The PDF could not be saved.");
    } finally {
      downloading.current = false;
      setBusy(false);
    }
  }

  return <>
    <button aria-busy={busy} className={`${className} print-hidden`} disabled={busy} onClick={downloadPdf} type="button">{busy ? (direct ? "Preparing PDF…" : "Saving PDF…") : label}</button>
    {error && (direct
      ? <span className="form-error print-hidden" role="alert">{error}</span>
      : <p className="form-error print-hidden" role="alert">{error}</p>)}
  </>;
}
