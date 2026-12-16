"use client";

import type { ErpEditorAction } from "@/components/ui/erp-form";
import { CompactEditor } from "@/components/ui/compact-editor";
import { useState } from "react";
import { ConfirmRemoveButton } from "@/components/ui/confirm-remove-button";
import { StatusBadge } from "@/components/ui";

type FormAction = (formData: FormData) => Promise<void>;
type SettingType = "account_type" | "business_type" | "status";
type Setting = { id: string; type_code: string; name: string; description: string | null; is_active: boolean; is_rep_type?: boolean };

const labels: Record<SettingType, { plural: string; singular: string }> = {
  account_type: { plural: "Account Types", singular: "Account Type" },
  business_type: { plural: "Business Types", singular: "Business Type" },
  status: { plural: "Customer Statuses", singular: "Customer Status" },
};

export function CustomerSettingsManager({ accountTypes, businessTypes, countryCount, deactivateAction, error, saveAction, statuses }: { accountTypes: Setting[]; businessTypes: Setting[]; countryCount: number; deactivateAction: FormAction; error?: string; saveAction: ErpEditorAction; statuses: Setting[] }) {
  const [settingType, setSettingType] = useState<SettingType>("account_type");
  const [showInactive, setShowInactive] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const records = settingType === "account_type" ? accountTypes : settingType === "business_type" ? businessTypes : statuses;
  const visibleRecords = records.filter((record) => record.is_active !== showInactive);
  const editingRecord = records.find((record) => record.id === editingId) ?? null;
  const selectType = (type: SettingType) => { setSettingType(type); setShowInactive(false); setEditingId(null); };

  return <section className="product-settings-manager">
    <nav aria-label="Customer configuration types" className="tab-strip customer-settings-menu">{(["account_type", "business_type", "status"] as SettingType[]).map((type) => <button aria-current={settingType === type ? "page" : undefined} key={type} data-replaces-editor onClick={() => selectType(type)} type="button">{labels[type].plural} <span className="tab-item-count">({(type === "account_type" ? accountTypes : type === "business_type" ? businessTypes : statuses).filter((record) => record.is_active).length} active)</span></button>)}<a href="#payment-risk-settings">Payment Risk</a><a href="#country-settings">Countries <span className="tab-item-count">({countryCount} active)</span></a></nav>
    <div className="section-title product-settings-title"><div><h3>{labels[settingType].plural}</h3><p className="fieldset-note">Active values are available when creating and maintaining customer accounts.</p></div><div className="section-actions"><button aria-pressed={!showInactive} className="admin-status-filter" data-replaces-editor onClick={() => { setShowInactive(false); setEditingId(null); }} type="button">Active ({records.filter((record) => record.is_active).length})</button><button aria-pressed={showInactive} className="admin-status-filter" data-replaces-editor onClick={() => { setShowInactive(true); setEditingId(null); }} type="button">Inactive ({records.filter((record) => !record.is_active).length})</button><button className="primary-action compact-add" data-replaces-editor onClick={() => { setEditingId("new"); setShowInactive(false); }} type="button">Add {labels[settingType].singular}</button></div></div>
    {error && !editingId && !/month|backtrack/i.test(error) ? <p className="form-error">{error}</p> : null}
    {editingId ? <CustomerSettingEditor key={editingId} error={error} onCancel={() => setEditingId(null)} record={editingRecord} saveAction={saveAction} settingType={settingType} /> : null}
    <div className="table-wrap"><table className="data-table"><thead><tr><th>Code</th><th>Name</th><th>Details</th><th>Status</th><th>Actions</th></tr></thead><tbody>{visibleRecords.map((record) => <tr className={editingId === record.id ? "admin-row-selected" : undefined} key={record.id}><td>{record.type_code}</td><td><strong>{record.name}</strong></td><td>{record.description ?? "-"}{settingType === "account_type" && record.is_rep_type ? " Rep account type" : ""}</td><td><StatusBadge tone={record.is_active ? "good" : "warn"} value={record.is_active ? "Active" : "Inactive"} /></td><td><button className="text-action text-action--button" data-replaces-editor onClick={() => { setEditingId(record.id); setShowInactive(false); }} type="button">Edit</button>{record.is_active ? <form className="inline-form" action={deactivateAction}><input name="configuration_id" type="hidden" value={record.id} /><input name="configuration_type" type="hidden" value={settingType} /><ConfirmRemoveButton confirmLabel="Confirm Deactivation" label="Deactivate" message="Existing customer records keep this value. It is removed from the standard choices for new assignments." title={`Deactivate ${record.name}?`} variant="text" /></form> : null}</td></tr>)}{visibleRecords.length === 0 ? <tr><td colSpan={5}>No {showInactive ? "inactive" : "active"} {labels[settingType].plural.toLowerCase()} have been configured.</td></tr> : null}</tbody></table></div>
  </section>;
}

function CustomerSettingEditor({ error, onCancel, record, saveAction, settingType }: { error?: string; onCancel: () => void; record: Setting | null; saveAction: ErpEditorAction; settingType: SettingType }) {
  const isNew = !record;
  const label = labels[settingType].singular;
  return <CompactEditor title={(isNew ? "Add " : "Edit ") + label} layout="code"
    saveAction={saveAction} submitLabel={isNew ? "Create " + label : "Save Changes"} cancel={onCancel}
    error={error} errorField={message => /name/i.test(message) && !/code/i.test(message) ? "name" : "code"}>
    <input name="configuration_type" type="hidden" value={settingType} />{record ? <input name="configuration_id" type="hidden" value={record.id} /> : null}
    <label>Code<input defaultValue={record?.type_code ?? ""} name="code" required /></label>
    <label>Name<input defaultValue={record?.name ?? ""} name="name" required /></label>
    <label className="full-width-field">Description<textarea defaultValue={record?.description ?? ""} name="description" /></label>{settingType === "account_type" ? <label className="checkbox-label"><input defaultChecked={record?.is_rep_type ?? false} name="is_rep_type" type="checkbox" />Sales rep account type</label> : null}
  </CompactEditor>;
}
