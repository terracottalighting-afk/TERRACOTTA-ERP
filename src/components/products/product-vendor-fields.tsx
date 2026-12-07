"use client";

import Link from "next/link";
import { useState } from "react";

type Terms = {
  vendor_item_number: string | null;
  vendor_item_name: string | null;
  unit_cost: number | null;
  currency: string | null;
  minimum_order_quantity: number | null;
  lead_time_days: number | null;
};

export function ProductVendorTermsFields({ terms, suffix = "" }: { terms?: Terms; suffix?: string }) {
  const [hasPrice, setHasPrice] = useState(terms?.unit_cost != null);
  return <>
    <label>Vendor Item No.<input defaultValue={terms?.vendor_item_number ?? ""} name={`vendor_item_number${suffix}`} /></label>
    <label>Vendor Item Name<input defaultValue={terms?.vendor_item_name ?? ""} name={`vendor_item_name${suffix}`} /></label>
    <label>Vendor Price
      <input defaultValue={terms?.unit_cost ?? ""} min={0} name={`unit_cost${suffix}`} onChange={(event) => setHasPrice(event.target.value !== "")} step="0.0001" type="number" />
    </label>
    <label>Price Currency
      <select defaultValue={terms?.currency ?? ""} name={`currency${suffix}`} required={hasPrice}>
        <option value="">Select currency</option>
        <option value="USD">USD — US Dollar</option>
        <option value="CNY">CNY — Chinese Yuan</option>
      </select>
    </label>
    <label>MOQ<input defaultValue={terms?.minimum_order_quantity ?? ""} min={0} name={`minimum_order_quantity${suffix}`} step={1} type="number" /></label>
    <label>Lead Time (days)<input defaultValue={terms?.lead_time_days ?? ""} min={0} name={`lead_time_days${suffix}`} step={1} type="number" /></label>
  </>;
}

export function ProductVendorSelector({ vendors, initialVendorId = "", summaryHref }: {
  vendors: { id: string; name: string; editHref?: string; inactiveLink?: boolean }[];
  initialVendorId?: string;
  summaryHref: string;
}) {
  const existing = vendors.find((vendor) => vendor.id === initialVendorId && vendor.editHref);
  const [vendorId, setVendorId] = useState(existing ? "" : initialVendorId);
  const linkedVendors = vendors.filter((vendor) => vendor.editHref);
  const inactiveVendors = linkedVendors.filter((vendor) => vendor.inactiveLink);
  return (
    <div className="full-width-field">
      <label>Vendor
        <select aria-describedby={linkedVendors.length ? "existing-product-vendor" : undefined} name="vendor_id" onChange={(event) => setVendorId(event.target.value)} required value={vendorId}>
          <option value="">Select vendor</option>
          {vendors.map((vendor) => <option disabled={Boolean(vendor.editHref)} key={vendor.id} value={vendor.id}>{vendor.name}{vendor.inactiveLink ? " (inactive link)" : vendor.editHref ? " (already linked)" : ""}</option>)}
        </select>
      </label>
      {linkedVendors.length ? (
        <p className="fieldset-note" id="existing-product-vendor">
          Vendors already linked are unavailable here because each vendor can have one link to this product. To change its terms, {existing?.editHref
            ? <Link className="table-link" href={existing.editHref}>edit the existing link</Link>
            : <Link className="table-link" href={summaryHref}>open the saved vendor links</Link>}.
        </p>
      ) : null}
      {inactiveVendors.length ? (
        <details className="fieldset-note">
          <summary>Inactive vendor links</summary>
          <ul>{inactiveVendors.map((vendor) => <li key={vendor.id}><Link className="table-link" href={vendor.editHref!}>{vendor.name}</Link></li>)}</ul>
        </details>
      ) : null}
    </div>
  );
}
