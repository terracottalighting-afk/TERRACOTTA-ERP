"use client";

import { PdfDownloadButton } from "@/components/ui/pdf-download-button";

export function ContainerLoadingSheetControls({ containerNumber, downloadLabel = "Download Loading Sheet PDF", recipientEmail, vendorName, vendorPackingPdf }: {
  containerNumber: string;
  downloadLabel?: string;
  recipientEmail: string | null;
  vendorName: string;
  vendorPackingPdf?: { href: string; filename: string };
}) {
  const subject = encodeURIComponent(`Container Loading Sheet ${containerNumber}`);
  const body = encodeURIComponent(`Please find the loading sheet for container ${containerNumber}. This sheet lists the products to be loaded for ${vendorName}.`);
  return (
    <div className="record-hero-actions print-hidden">
      {vendorPackingPdf ? <PdfDownloadButton {...vendorPackingPdf} label={downloadLabel} /> : (
        <button className="primary-action" onClick={() => window.print()} type="button">{downloadLabel}</button>
      )}
      {recipientEmail ? <a className="secondary-action" href={`mailto:${recipientEmail}?subject=${subject}&body=${body}`}>Email Loading Sheet to Vendor</a> : null}
    </div>
  );
}
