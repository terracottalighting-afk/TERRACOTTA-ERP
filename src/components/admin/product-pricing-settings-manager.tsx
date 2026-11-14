"use client";

import { useState } from "react";

type BrandPricing = {
  brand_id: string;
  imap_multiplier: number;
  msrp_multiplier: number;
  non_stocking_multiplier: number;
};

export function ProductPricingSettingsManager({
  brands,
  error,
  pricing,
  saveAction,
}: {
  brands: { id: string; name: string; is_active: boolean }[];
  error?: string;
  pricing: BrandPricing[];
  saveAction: (formData: FormData) => Promise<void>;
}) {
  const [editingBrandId, setEditingBrandId] = useState<string | null>(null);
  return <section className="product-settings-manager">
    <div className="section-title product-settings-title"><div><h3>Brand Pricing</h3><p className="fieldset-note">Default multipliers for new product pricing. Existing product prices do not change when these defaults change.</p></div></div>
    {error ? <p className="form-error">{decodeURIComponent(error)}</p> : null}
    <div className="table-wrap"><table className="data-table"><thead><tr><th>Brand</th><th>IMAP Multiplier</th><th>MSRP Multiplier</th><th>Non-Stocking Multiplier</th><th></th></tr></thead><tbody>
      {brands.filter((brand) => brand.is_active).map((brand) => {
        const defaults = pricing.find((item) => item.brand_id === brand.id);
        return editingBrandId === brand.id ? <tr key={brand.id}><td colSpan={5}><form action={saveAction} className="product-setting-editor"><input name="brand_id" type="hidden" value={brand.id} /><fieldset><legend>{brand.name}</legend><div className="form-grid"><label>IMAP Multiplier<input defaultValue={defaults?.imap_multiplier ?? 1} min="0.0001" name="imap_multiplier" required step="0.0001" type="number" /></label><label>MSRP Multiplier<input defaultValue={defaults?.msrp_multiplier ?? 1} min="0.0001" name="msrp_multiplier" required step="0.0001" type="number" /></label><label>Non-Stocking Multiplier<input defaultValue={defaults?.non_stocking_multiplier ?? 1} min="0.0001" name="non_stocking_multiplier" required step="0.0001" type="number" /></label></div></fieldset><div className="form-actions"><button type="submit">Save Pricing Defaults</button><button className="secondary-action secondary-action--light" onClick={() => setEditingBrandId(null)} type="button">Cancel</button></div></form></td></tr> : <tr key={brand.id}><td><strong>{brand.name}</strong></td><td>{defaults?.imap_multiplier ?? "Not set"}</td><td>{defaults?.msrp_multiplier ?? "Not set"}</td><td>{defaults?.non_stocking_multiplier ?? "Not set"}</td><td><button className="text-action text-action--button" onClick={() => setEditingBrandId(brand.id)} type="button">Edit</button></td></tr>;
      })}
    </tbody></table></div>
  </section>;
}
