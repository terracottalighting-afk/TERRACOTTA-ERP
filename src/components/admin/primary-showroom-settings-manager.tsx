"use client";

import type { ErpEditorAction } from "@/components/ui/erp-form";
import { CompactEditor } from "@/components/ui/compact-editor";
import { useState } from "react";
import { StatusBadge } from "@/components/ui";

export function PrimaryShowroomSettingsManager({ error, periodMonths, saveAction }: { error?: string; periodMonths: number; saveAction: ErpEditorAction }) {
  const [isEditing, setIsEditing] = useState(false);
  return <section className="product-settings-manager">
    <div className="section-title product-settings-title"><div><h3>Primary Showroom Settings</h3><p className="fieldset-note">Only purchase orders shipped within this period are available for primary showroom display imports.</p></div></div>
    {!isEditing && error && /month|backtrack/i.test(error) ? <p className="form-error">{error}</p> : null}
    {isEditing ? <CompactEditor layout="months" title="Primary Showroom Lookback Period"
      error={error} errorField="backtrack_display_po_period_months" saveAction={saveAction}
      submitLabel="Save" cancel={() => setIsEditing(false)}>
      <label>Months<input defaultValue={periodMonths} min="1" max="120" name="backtrack_display_po_period_months" required step="1" type="number" /></label>
    </CompactEditor> : <div className="table-wrap"><table className="data-table"><thead><tr><th>Setting</th><th>Value</th><th>Status</th><th>Actions</th></tr></thead><tbody><tr><td><strong>Primary Showroom Lookback Period (Months)</strong></td><td>{periodMonths} months</td><td><StatusBadge tone="good" value="Active" /></td><td><button className="text-action text-action--button" onClick={() => setIsEditing(true)} type="button">Edit</button></td></tr></tbody></table></div>}
  </section>;
}
