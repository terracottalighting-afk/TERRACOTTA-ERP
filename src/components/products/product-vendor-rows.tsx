"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatVendorPrice } from "@/lib/vendor-price-currency";
import { productEditHref, type ProductEditReturn } from "@/lib/product-navigation";

type ProductVendor = {
  id: string;
  lead_time_days: number | null;
  minimum_order_quantity: number | null;
  unit_cost: number | null;
  currency: string | null;
  updated_at?: string;
  vendor_id: string;
  vendor_item_number: string | null;
  vendor_item_name: string | null;
  vendor_name: string;
};

export function ProductVendorRows({ compact = false, listState, productId, returnContext, setupFlow = false, vendors }: {
  compact?: boolean;
  listState?: string;
  productId: string;
  returnContext?: ProductEditReturn;
  setupFlow?: boolean;
  vendors: ProductVendor[];
}) {
  const router = useRouter();
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const selection = vendors.filter((vendor) => selectedIds.has(vendor.id));
  const context = { listState, ...returnContext, tab: "vendors" } as const;
  const addVendor = <Link className="small-action" href={productEditHref("edit-product-vendors", productId, context, { vendor_action: "add" })}>Add Vendor</Link>;

  const toggle = (id: string) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const openAction = (action: "edit" | "delete") => {
    if (!selection.length) return;
    router.push(productEditHref("edit-product-vendors", productId, context, {
      vendor_action: action,
      selected_vendor_products: selection.map((vendor) => vendor.id).join(","),
    }));
  };

  if (!vendors.length) {
    if (compact) return null;
    return (
      <section aria-label="Vendors" className="info-card product-vendors-toolbar">
        <p className="empty-state">No vendors are linked to this product yet.</p>
        {addVendor}
      </section>
    );
  }

  return (
    <section aria-label={compact ? "Saved vendor links" : "Vendors"} className="detail-section">
      {compact ? <h3 className="saved-vendor-links-heading">Saved Vendor Links</h3> : <div className="product-vendors-toolbar">
        <div className="product-vendors-counts">
          <span>{vendors.length} vendor{vendors.length === 1 ? "" : "s"}</span>
          <span role="status">{selection.length} selected</span>
        </div>
        <div className="list-actions">
          <button className="text-action text-action--button" disabled={!selection.length} onClick={() => openAction("edit")} type="button">
            Edit Selected
          </button>
          <button className="text-action text-action--button text-action--danger" disabled={!selection.length} onClick={() => openAction("delete")} type="button">
            Delete Selected
          </button>
          {addVendor}
        </div>
      </div>}
      <div aria-label="Linked vendors" className={`table-wrap product-vendors-table${compact ? " product-vendors-table--compact" : ""}`} role="region" tabIndex={0}>
        <table className="data-table">
          <thead>
            <tr>
              {!compact ? <th className="select-column" scope="col">Select</th> : null}
              <th scope="col">Vendor</th>
              <th scope="col">Vendor Item No.</th>
              <th scope="col">Vendor Item Name</th>
              <th scope="col">Price &amp; Currency</th>
              <th scope="col">MOQ</th>
              <th scope="col">Lead Time</th>
              {!compact ? <th scope="col">Last Updated</th> : null}
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {vendors.map((vendor) => (
              <tr key={vendor.id}>
                {!compact ? <td className="select-column">
                  <input
                    aria-label={`Select ${vendor.vendor_name}${vendor.vendor_item_number ? `, item ${vendor.vendor_item_number}` : ""}`}
                    checked={selectedIds.has(vendor.id)}
                    onChange={() => toggle(vendor.id)}
                    type="checkbox"
                  />
                </td> : null}
                <td><Link className="table-link" href={`/?module=purchasing&vendor=${vendor.vendor_id}`}>{vendor.vendor_name}</Link></td>
                <td>{vendor.vendor_item_number ?? "Not set"}</td>
                <td>{vendor.vendor_item_name ?? "Not set"}</td>
                <td>{formatVendorPrice(vendor.unit_cost, vendor.currency)}</td>
                <td>{vendor.minimum_order_quantity ?? "Not set"}</td>
                <td>{vendor.lead_time_days === null ? "Not set" : `${vendor.lead_time_days} days`}</td>
                {!compact ? <td>{vendor.updated_at ? new Intl.DateTimeFormat("en-US", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(vendor.updated_at)) : "Not set"}</td> : null}
                <td>
                  <Link
                    aria-label={`Edit ${vendor.vendor_name} vendor link`}
                    className="table-link"
                    href={productEditHref("edit-product-vendors", productId, context, {
                      vendor_action: "edit", selected_vendor_products: vendor.id, ...(setupFlow ? { setup: "product" } : {}),
                    })}
                  >Edit</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
