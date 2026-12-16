"use client";

import { useState } from "react";
import { SignInBrandLogos, type SignInBrandLogo } from "./brand-logos";

function ChandelierArtwork({ url }: { url: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return <img className="erp-sign-in-artwork" src={url} alt="" onError={() => setFailed(true)} />;
}

export function SignInBrandPanel({ artworkUrl, logos }: {
  artworkUrl: string | null;
  logos: SignInBrandLogo[];
}) {
  return (
    <div className="erp-sign-in-brand">
      {artworkUrl ? <ChandelierArtwork key={artworkUrl} url={artworkUrl} /> : null}
      <div className="erp-sign-in-identity">
        <SignInBrandLogos logos={logos} />
        <p className="erp-sign-in-tagline">Where Light Takes Form</p>
      </div>
    </div>
  );
}
