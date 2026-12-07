"use client";

import { useState } from "react";
import { ConfirmRemoveButton } from "@/components/ui/confirm-remove-button";

export type BrandProfile = {
  id: string; brand_code: string; name: string; legal_company_name: string | null; is_active: boolean;
  description: string | null; website_url: string | null; youtube_url: string | null;
  facebook_url: string | null; instagram_url: string | null;
  main_logo_path: string | null; market_logo_path: string | null;
  main_logo_url: string | null; market_logo_url: string | null;
};

type FormAction = (formData: FormData) => Promise<void>;

export function BrandSettingsManager({ brands, erpLogoUrl, error, migrationNeeded, saveAction, saveErpIdentityAction, setActiveAction }: { brands: BrandProfile[]; erpLogoUrl: string | null; error?: string; migrationNeeded: boolean; saveAction: FormAction; saveErpIdentityAction: FormAction; setActiveAction: FormAction }) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const editing = brands.find((brand) => brand.id === editingId);
  const showForm = adding || Boolean(editing);
  return <section className="section-stack">
    <section className="erp-identity-settings">
      <div className="section-title"><h3>ERP Identity</h3></div>
      <form action={saveErpIdentityAction} className="form-grid">
        <label>Combined ERP Logo<input accept="image/png,image/jpeg,image/webp" name="erp_logo" type="file" /></label>
        {erpLogoUrl ? <div className="erp-identity-preview"><img alt="Current combined ERP logo" src={erpLogoUrl} /><label><input name="remove_logo" type="checkbox" /> Remove current logo</label></div> : <div className="erp-identity-preview">No logo uploaded</div>}
        <div className="form-actions"><button className="small-action" type="submit">Save ERP Logo</button></div>
      </form>
    </section>
    <div className="section-title"><div><h3>Brands</h3><p className="fieldset-note">Manage the shared brand identities used by products and pricing.</p></div><button className="small-action" disabled={migrationNeeded} onClick={() => { setAdding(true); setEditingId(null); }} type="button">Add Brand</button></div>
    {migrationNeeded ? <p className="form-error">Run the brand profiles SQL migration before editing brands.</p> : null}
    {error ? <p className="form-error">{decodeURIComponent(error)}</p> : null}
    <div className="table-wrap"><table className="data-table"><thead><tr><th>Brand</th><th>Code</th><th>Main Logo</th><th>Market Logo</th><th>Website</th><th>Status</th><th>Actions</th></tr></thead><tbody>{brands.map((brand) => <tr key={brand.id}><td><strong>{brand.name}</strong></td><td>{brand.brand_code}</td><td>{brand.main_logo_url ? <a href={brand.main_logo_url} rel="noopener noreferrer" target="_blank"><img alt={`${brand.name} main logo`} height={42} src={brand.main_logo_url} style={{ maxWidth: 120, objectFit: "contain" }} /></a> : "Not set"}</td><td>{brand.market_logo_url ? <a href={brand.market_logo_url} rel="noopener noreferrer" target="_blank"><img alt={`${brand.name} market logo`} height={42} src={brand.market_logo_url} style={{ maxWidth: 120, objectFit: "contain" }} /></a> : "Not set"}</td><td>{brand.website_url ? <a href={brand.website_url} rel="noopener noreferrer" target="_blank">Visit</a> : "Not set"}</td><td>{brand.is_active ? "Active" : "Inactive"}</td><td><div className="section-actions"><button className="text-action text-action--button" disabled={migrationNeeded} onClick={() => { setEditingId(brand.id); setAdding(false); }} type="button">Edit</button><form action={setActiveAction}><input name="brand_id" type="hidden" value={brand.id} /><input name="is_active" type="hidden" value={brand.is_active ? "false" : "true"} />{brand.is_active ? <ConfirmRemoveButton confirmLabel="Confirm Deactivation" label="Deactivate" message="This marks the brand inactive. Existing brand records and product assignments are retained." title={`Deactivate ${brand.name}?`} variant="text" /> : <button className="text-action text-action--button" type="submit">Activate</button>}</form></div></td></tr>)}</tbody></table></div>
    {showForm && !migrationNeeded ? <form action={saveAction} className="section-stack" key={editing?.id ?? "new"}>
      <div className="section-title"><h3>{editing ? `Edit ${editing.name}` : "Add Brand"}</h3></div>
      <input name="brand_id" type="hidden" value={editing?.id ?? ""} />
      <div className="form-grid"><label>Code<input defaultValue={editing?.brand_code ?? ""} maxLength={20} name="brand_code" required /></label><label>Name<input defaultValue={editing?.name ?? ""} maxLength={120} name="name" required /></label><label>Legal Company Name<input defaultValue={editing?.legal_company_name ?? ""} name="legal_company_name" /></label><label>Website URL<input defaultValue={editing?.website_url ?? ""} name="website_url" placeholder="https://" type="url" /></label><label className="brand-description-field">Description<textarea defaultValue={editing?.description ?? ""} name="description" rows={6} /></label></div>
      <div className="form-grid"><label>YouTube URL<input defaultValue={editing?.youtube_url ?? ""} name="youtube_url" placeholder="https://" type="url" /></label><label>Facebook URL<input defaultValue={editing?.facebook_url ?? ""} name="facebook_url" placeholder="https://" type="url" /></label><label>Instagram URL<input defaultValue={editing?.instagram_url ?? ""} name="instagram_url" placeholder="https://" type="url" /></label></div>
      <div className="form-grid"><label>Main Logo<input accept="image/png,image/jpeg,image/webp" name="main_logo" type="file" />{editing?.main_logo_url ? <a href={editing.main_logo_url} rel="noopener noreferrer" target="_blank">View current main logo</a> : null}</label><label>Market Logo<input accept="image/png,image/jpeg,image/webp" name="market_logo" type="file" />{editing?.market_logo_url ? <a href={editing.market_logo_url} rel="noopener noreferrer" target="_blank">View current market logo</a> : null}</label></div>
      <div className="form-actions"><button className="small-action" type="submit">Save Brand</button><button className="secondary-action secondary-action--light" onClick={() => { setAdding(false); setEditingId(null); }} type="button">Cancel</button></div>
    </form> : null}
  </section>;
}
