import type { ReactNode } from "react";
import { getErpMarketLogos } from "@/lib/erp-identity";
import { getSignInAppearance } from "@/lib/sign-in-appearance";
import { SignInBrandPanel } from "./brand-panel";

export async function StaffSignInCard({ title, guidance, children }: {
  title: string;
  guidance?: string;
  children: ReactNode;
}) {
  const [brands, appearance] = await Promise.all([getErpMarketLogos(), getSignInAppearance()]);

  return (
    <main className="erp-sign-in">
      <div className="erp-sign-in-card">
        <SignInBrandPanel artworkUrl={appearance.artworkUrl} logos={brands} />
        <section className="erp-sign-in-panel" aria-labelledby="erp-sign-in-heading">
          <header>
            <h1 id="erp-sign-in-heading">{title}</h1>
            {guidance ? <p className="erp-sign-in-guidance" id="erp-sign-in-guidance">{guidance}</p> : null}
          </header>
          {children}
        </section>
      </div>
    </main>
  );
}
