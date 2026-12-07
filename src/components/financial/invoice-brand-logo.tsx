"use client";

import Image from "next/image";
import { useState } from "react";

export function InvoiceBrandLogo({ brandName, logoUrl }: { brandName: string; logoUrl: string | null }) {
  const [unavailable, setUnavailable] = useState(false);
  if (!logoUrl || unavailable) return <span className="eyebrow">{brandName}</span>;

  return (
    <Image
      alt={brandName}
      className="invoice-brand-logo"
      height={42}
      loading="eager"
      onError={() => setUnavailable(true)}
      src={logoUrl}
      unoptimized
      width={168}
    />
  );
}
