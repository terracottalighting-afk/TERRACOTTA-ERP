export function shippingPreparationPdfFilename(packingListNumber: string) {
  return `Shipping-Preparation-List-${packingListNumber.replace(/[^a-z0-9_-]/gi, "-")}.pdf`;
}
