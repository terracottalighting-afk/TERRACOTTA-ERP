"use client";

import { useEffect, useRef, useState } from "react";

export type SignInBrandLogo = { code: string; label: string; url: string | null };

export function SignInBrandLogos({ logos }: { logos: SignInBrandLogo[] }) {
  const [failed, setFailed] = useState<string[]>([]);
  const row = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const images = row.current?.querySelectorAll("img");
    const failedUrls = Array.from(images ?? []).filter((image) => image.complete && !image.naturalWidth).map((image) => image.src);
    if (failedUrls.length) setFailed((current) => [...current, ...failedUrls]);
  }, [logos]);

  return (
    <div ref={row} className="erp-sign-in-logos">
      {logos.map(({ code, label, url }) => (
        <span key={code}>
          {url && !failed.includes(url) ? (
            <img src={url} alt={label} onError={() => setFailed((current) => [...current, url])} />
          ) : <strong>{label}</strong>}
        </span>
      ))}
    </div>
  );
}
