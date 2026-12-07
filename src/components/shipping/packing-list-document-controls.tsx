import { PdfDownloadButton } from "@/components/ui/pdf-download-button";
import { packingListPdfFilename } from "@/lib/packing-list-pdf-filename";

export function PackingListDocumentControls({
  packingListId,
  packingListNumber,
  label = "Download Packing List PDF",
  className,
}: {
  packingListId: string;
  packingListNumber: string;
  label?: string;
  className?: string;
}) {
  return (
    <PdfDownloadButton
      className={className}
      direct
      filename={packingListPdfFilename(packingListNumber)}
      href={`/api/packing-list/pdf?packing_list=${encodeURIComponent(packingListId)}`}
      label={label}
    />
  );
}
