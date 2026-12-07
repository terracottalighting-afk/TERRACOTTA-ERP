import Link from "next/link";

export function ShippingPreparationListLink({
  canDownload,
  previewHref,
}: {
  canDownload: boolean;
  previewHref: string;
}) {
  if (!canDownload) return "Shipping Preparation List";
  return (
    <Link className="packing-list-draft-link" href={previewHref}>
      View Shipping Preparation List
    </Link>
  );
}
