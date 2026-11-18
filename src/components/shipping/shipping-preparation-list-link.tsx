"use client";

export function ShippingPreparationListLink({
  allocationHref,
  canDownload,
  downloadHref,
}: {
  allocationHref: string;
  canDownload: boolean;
  downloadHref: string;
}) {
  return (
    <a
      className="packing-list-draft-link"
      href={canDownload ? downloadHref : allocationHref}
      onClick={(event) => {
        if (canDownload) return;
        event.preventDefault();
        window.alert(
          "Allocate warehouse locations for all shipment items before downloading the Shipping Preparation List.",
        );
        window.location.assign(allocationHref);
      }}
      target={canDownload ? "_blank" : undefined}
    >
      Download Shipping Preparation List
    </a>
  );
}
