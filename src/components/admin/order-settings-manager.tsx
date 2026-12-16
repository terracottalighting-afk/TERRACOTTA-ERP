"use client";

import type { ErpEditorAction } from "@/components/ui/erp-form";
import { CompactEditor } from "@/components/ui/compact-editor";
import { useState } from "react";
import { ConfirmRemoveButton } from "@/components/ui/confirm-remove-button";
import { StatusBadge } from "@/components/ui";
import type { OrderStatusSetting } from "@/lib/order-status-settings";

type FormAction = (formData: FormData) => Promise<void>;
type ReasonStatus = "pending" | "hold";
type SettingsView = "statuses" | ReasonStatus;

export type OrderStatusReasonSetting = {
  description: string | null;
  id: string;
  is_active: boolean;
  is_other: boolean;
  name: string;
  order_status: ReasonStatus;
  reason_code: string;
  sort_order: number;
};

const labels: Record<ReasonStatus, { plural: string; singular: string }> = {
  pending: { plural: "Pending Reasons", singular: "Pending Reason" },
  hold: { plural: "Hold Reasons", singular: "Hold Reason" },
};

export function OrderSettingsManager({ deactivateAction, error, reasons, saveAction, saveStatusesAction, statuses }: { deactivateAction: FormAction; error?: string; reasons: OrderStatusReasonSetting[]; saveAction: ErpEditorAction; saveStatusesAction: FormAction; statuses: OrderStatusSetting[] }) {
  const [view, setView] = useState<SettingsView>("statuses");
  const [showInactive, setShowInactive] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const status = view === "hold" ? "hold" : "pending";
  const records = reasons.filter((reason) => reason.order_status === status);
  const visibleRecords = records.filter((reason) => reason.is_active !== showInactive);
  const editingRecord = records.find((reason) => reason.id === editingId) ?? null;

  const selectView = (nextView: SettingsView) => {
    setView(nextView);
    setShowInactive(false);
    setEditingId(null);
  };

  return <section className="product-settings-manager">
    <div aria-label="Order settings sections" className="metric-grid product-settings-tabs" role="tablist">
      <button aria-selected={view === "statuses"} className={`metric product-settings-tab${view === "statuses" ? " product-settings-tab--active" : ""}`} data-replaces-editor onClick={() => selectView("statuses")} role="tab" type="button"><span>Order Statuses</span><small className="admin-count-label">{statuses.filter((item) => item.isActive).length} active</small></button>
      {(["pending", "hold"] as ReasonStatus[]).map((reasonStatus) => <button aria-selected={view === reasonStatus} className={`metric product-settings-tab${view === reasonStatus ? " product-settings-tab--active" : ""}`} key={reasonStatus} data-replaces-editor onClick={() => selectView(reasonStatus)} role="tab" type="button"><span>{labels[reasonStatus].plural}</span><small className="admin-count-label">{reasons.filter((reason) => reason.order_status === reasonStatus && reason.is_active).length} active</small></button>)}
    </div>
    {error && !editingId ? <p className="form-error">{error}</p> : null}
    {view === "statuses" ? <OrderStatusSettingsForm saveAction={saveStatusesAction} statuses={statuses} /> : <>
      <div className="section-title product-settings-title"><div><h3>{labels[status].plural}</h3><p className="fieldset-note">Active values are available when an order is entered or changed to {status === "pending" ? "Pending" : "Hold"}. The built-in Other option requires users to explain their selection.</p></div><div className="section-actions"><button aria-pressed={!showInactive} className="admin-status-filter" data-replaces-editor onClick={() => { setShowInactive(false); setEditingId(null); }} type="button">Active ({records.filter((reason) => reason.is_active).length})</button><button aria-pressed={showInactive} className="admin-status-filter" data-replaces-editor onClick={() => { setShowInactive(true); setEditingId(null); }} type="button">Inactive ({records.filter((reason) => !reason.is_active).length})</button><button className="primary-action compact-add" data-replaces-editor onClick={() => { setEditingId("new"); setShowInactive(false); }} type="button">Add {labels[status].singular}</button></div></div>
      {editingId ? <ReasonEditor key={editingId} error={error} onCancel={() => setEditingId(null)} reason={editingRecord} saveAction={saveAction} status={status} /> : null}
      <div className="table-wrap"><table className="data-table"><thead><tr><th>Code</th><th>Name</th><th>Details</th><th>Sort Order</th><th>Status</th><th>Actions</th></tr></thead><tbody>
        {visibleRecords.map((reason) => <tr className={editingId === reason.id ? "admin-row-selected" : undefined} key={reason.id}><td>{reason.reason_code}</td><td><strong>{reason.name}</strong>{reason.is_other ? <small className="setting-row-note"> Built-in option</small> : null}</td><td>{reason.description ?? "-"}</td><td>{reason.sort_order}</td><td><StatusBadge tone={reason.is_active ? "good" : "warn"} value={reason.is_active ? "Active" : "Inactive"} /></td><td><button className="text-action text-action--button" data-replaces-editor onClick={() => { setEditingId(reason.id); setShowInactive(false); }} type="button">Edit</button>{reason.is_active && !reason.is_other ? <form action={deactivateAction} className="inline-form"><input name="reason_id" type="hidden" value={reason.id} /><ConfirmRemoveButton confirmLabel="Confirm Deactivation" label="Deactivate" message="Existing orders and their recorded reasons are retained. This reason is removed from the choices for future status changes." title={`Deactivate ${reason.name}?`} variant="text" /></form> : null}</td></tr>)}
        {visibleRecords.length === 0 ? <tr><td colSpan={6}>No {showInactive ? "inactive" : "active"} {labels[status].plural.toLowerCase()} have been configured.</td></tr> : null}
      </tbody></table></div>
    </>}
  </section>;
}

function OrderStatusSettingsForm({ saveAction, statuses }: { saveAction: FormAction; statuses: OrderStatusSetting[] }) {
  return <form action={saveAction}><div className="section-title product-settings-title"><div><h3>Order Statuses</h3><p className="fieldset-note">Active statuses appear in the Orders and Quotes Advanced Search filters. Pending Invoicing, Partial Closed, and Closed are calculated from shipped and invoiced quantities. Invoice payment and customer claims remain separate workflows. Void is obsolete and is represented by Cancelled.</p></div><button className="small-action" type="submit">Save Order Statuses</button></div><div className="table-wrap"><table className="data-table"><thead><tr><th>Active</th><th>System Code</th><th>Display Name</th><th>Display Order</th></tr></thead><tbody>{statuses.map((status) => <tr key={status.code}><td><input aria-label={`Show ${status.label} in Advanced Search`} defaultChecked={status.isActive} name={`active_${status.code}`} type="checkbox" /></td><td><strong>{status.code}</strong></td><td><input defaultValue={status.label} name={`label_${status.code}`} required /></td><td><input defaultValue={status.sortOrder} min={0} name={`sort_order_${status.code}`} required type="number" /></td></tr>)}</tbody></table></div></form>;
}

function ReasonEditor({ error, onCancel, reason, saveAction, status }: { error?: string; onCancel: () => void; reason: OrderStatusReasonSetting | null; saveAction: ErpEditorAction; status: ReasonStatus }) {
  const isNew = !reason;
  const label = labels[status].singular;
  return <CompactEditor title={(isNew ? "Add " : "Edit ") + label} layout="reason"
    saveAction={saveAction} submitLabel={isNew ? "Create " + label : "Save Changes"} cancel={onCancel}
    error={error} errorField={message => /name/i.test(message) && !/code/i.test(message) ? "name" : "reason_code"}>
    <input name="order_status" type="hidden" value={status} />{reason ? <input name="reason_id" type="hidden" value={reason.id} /> : null}
    <label>Reason Code<input defaultValue={reason?.reason_code ?? ""} disabled={reason?.is_other} name="reason_code" required />{reason?.is_other ? <input name="reason_code" type="hidden" value={reason.reason_code} /> : null}</label>
    <label>Name<input defaultValue={reason?.name ?? ""} disabled={reason?.is_other} name="name" required />{reason?.is_other ? <input name="name" type="hidden" value="Other" /> : null}</label>
    <label>Sort Order<input defaultValue={reason?.sort_order ?? 0} min={0} name="sort_order" required type="number" /></label>
    <label className="full-width-field">Description<textarea defaultValue={reason?.description ?? ""} name="description" /></label>
  </CompactEditor>;
}
