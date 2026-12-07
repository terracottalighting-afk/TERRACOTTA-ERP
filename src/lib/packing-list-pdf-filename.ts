export function packingListPdfFilename(packingListNumber: string) {
  return `Packing-List-${packingListNumber.replace(/[^a-z0-9_-]/gi, "-")}.pdf`;
}
