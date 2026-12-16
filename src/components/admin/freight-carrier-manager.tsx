"use client";

import { truckFreightLabel } from "@/lib/order-shipping-policy";
import type { ErpEditorAction } from "@/components/ui/erp-form";
import { CompactEditor } from "@/components/ui/compact-editor";
import { useEffect, useRef, useState } from "react";
import { StatusBadge } from "@/components/ui";

type FreightCarrier = {
  carrier_name: string;
  contact_email: string | null;
  contact_name: string | null;
  freight_type: "small_parcel_ground" | "ltl" | "sea_freight";
  id: string;
  is_active: boolean;
  website: string | null;
};

const freightTypeLabel: Record<FreightCarrier["freight_type"], string> = {
  small_parcel_ground: "Small Parcel / Ground",
  ltl: truckFreightLabel,
  sea_freight: "Sea Freight",
};

export function FreightCarrierManager({ carriers, error, saveAction }: { carriers: FreightCarrier[]; error?: string; saveAction: ErpEditorAction }) {
  const [editingId, setEditingId] = useState<string | null>(null);

  const signature = JSON.stringify(carriers);
  const previousSignature = useRef(signature);
  useEffect(() => {
    if (previousSignature.current === signature) return;
    previousSignature.current = signature;
    setEditingId(null);
  }, [signature]);

  return <section className="product-settings-manager carrier-settings">
    <div className="section-title product-settings-title">
      <div><h3>Freight Carriers</h3><p className="fieldset-note">Maintain the carriers available when creating shipments.</p></div>
      <div className="section-actions"><button className="primary-action compact-add" data-replaces-editor onClick={() => { setEditingId("new"); }} type="button">Add Freight Carrier</button></div>
    </div>
    {error && !editingId ? <p className="form-error">{error}</p> : null}
    {editingId ? <FreightCarrierEditor carrier={carriers.find((carrier) => carrier.id === editingId) ?? null} onCancel={() => setEditingId(null)} key={editingId} error={error} saveAction={saveAction} /> : null}
    <div className="table-wrap"><table className="data-table"><thead><tr><th>Carrier Name</th><th>Freight Type</th><th>Contact</th><th>Website</th><th>Status</th><th>Actions</th></tr></thead><tbody>
      {carriers.filter((carrier) => carrier.is_active).map((carrier) => <tr className={editingId === carrier.id ? "admin-row-selected" : undefined} key={carrier.id}>
        <td><strong>{carrier.carrier_name}</strong></td><td>{freightTypeLabel[carrier.freight_type]}</td><td>{carrier.contact_name || "-"}{carrier.contact_email ? <><br />{carrier.contact_email}</> : null}</td><td>{carrier.website ? <a className="text-action" href={carrier.website} rel="noreferrer" target="_blank">{carrier.website}</a> : "-"}</td><td><StatusBadge tone="good" value="Active" /></td><td><button className="text-action text-action--button" data-replaces-editor onClick={() => { setEditingId(carrier.id); }} type="button">Edit</button></td>
      </tr>)}
      {!carriers.some((carrier) => carrier.is_active) ? <tr><td colSpan={6}>No freight carriers have been configured.</td></tr> : null}
    </tbody></table></div>
  </section>;
}

function FreightCarrierEditor({ carrier, onCancel, error, saveAction }: { carrier: FreightCarrier | null; onCancel: () => void; error?: string; saveAction: ErpEditorAction }) {
  return <CompactEditor title={carrier ? "Edit Freight Carrier" : "Add Freight Carrier"} layout="carrier"
    saveAction={saveAction} submitLabel={carrier ? "Save Changes" : "Create Freight Carrier"}
    cancel={onCancel} error={error} errorField={message => /website/i.test(message) ? "website" : "carrier_name"}>
    {carrier ? <input name="freight_carrier_id" type="hidden" value={carrier.id} /> : null}
    <label>Carrier Name<input defaultValue={carrier?.carrier_name ?? ""} name="carrier_name" required /></label>
    <label>Freight Type<select defaultValue={carrier?.freight_type ?? "small_parcel_ground"} name="freight_type"><option value="small_parcel_ground">Small Parcel / Ground</option><option value="ltl">{truckFreightLabel}</option><option value="sea_freight">Sea Freight</option></select></label>
    <label className="checkbox-label"><input defaultChecked={carrier?.is_active ?? true} name="is_active" type="checkbox" /> Active freight carrier</label>
    <label>Contact Name<input defaultValue={carrier?.contact_name ?? ""} name="contact_name" /></label>
    <label className="carrier-email">Contact Email<input defaultValue={carrier?.contact_email ?? ""} name="contact_email" type="email" /></label>
    <label className="full-width-field">Website<input defaultValue={carrier?.website ?? ""} inputMode="url" name="website" placeholder="www.example.com" type="text" /></label>
  </CompactEditor>;
}
