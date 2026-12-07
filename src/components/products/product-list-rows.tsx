"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import { productCategoryLabel, productCustomerEligibilityLabel } from "@/lib/formatters";
import { linkedPartHref, productDetailHref } from "@/lib/product-navigation";

type ProductListRow = {
  brand_name: string;
  category_name: string | null;
  subcategory_name: string | null;
  customer_eligibility_tag: string;
  default_price: number | null;
  id: string;
  incoming_quantity: number | null;
  name: string;
  next_incoming_eta: string | null;
  sellability_status: string;
  sellable_quantity: number | null;
  sku: string;
  status: string;
  parts: ProductPartRow[];
};

type ProductPartRow = {
  component_name: string;
  component_product_id: string;
  component_sellability_status: string;
  component_sku: string;
  component_status: string;
  id: string;
  incoming_quantity: number | null;
  next_incoming_eta: string | null;
  product_type_name: string | null;
  quantity_required: number;
  sellable_quantity: number | null;
};

const currencyFormatter = new Intl.NumberFormat("en-US", {
  currency: "USD",
  style: "currency"
});

const numberFormatter = new Intl.NumberFormat("en-US");

function label(value: string | null | undefined) {
  if (!value) {
    return "Not set";
  }

  return value
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function money(value: number | null | undefined) {
  return value === null || value === undefined ? "Not set" : currencyFormatter.format(Number(value));
}

function dateLabel(value: string | null | undefined) {
  if (!value) {
    return "Not set";
  }

  return new Intl.DateTimeFormat("en-US", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  }).format(new Date(`${value}T00:00:00`));
}

function IncomingEta({ item }: { item: Pick<ProductListRow, "sellable_quantity" | "next_incoming_eta" | "incoming_quantity"> }) {
  if (Number(item.sellable_quantity ?? 0) > 0) {
    return <span title="Sellable stock available"><span aria-hidden="true">—</span><span className="sr-only">Sellable stock available</span></span>;
  }
  if (!item.next_incoming_eta) return "No ETA";
  return `${dateLabel(item.next_incoming_eta)} (${numberFormatter.format(Number(item.incoming_quantity ?? 0))})`;
}

function StatusBadge({ tone = "neutral", value }: { tone?: "good" | "neutral" | "warn"; value: string }) {
  return <span className={`status-badge status-badge--${tone}`}>{label(value)}</span>;
}

export function ProductListRows({ listState, products }: { listState: string; products: ProductListRow[] }) {
  const [expandedProductIds, setExpandedProductIds] = useState<Set<string>>(new Set());

  const toggleExpanded = (productId: string) => {
    setExpandedProductIds((current) => {
      const next = new Set(current);

      if (next.has(productId)) {
        next.delete(productId);
      } else {
        next.add(productId);
      }

      return next;
    });
  };

  if (products.length === 0) {
    return (
      <tr>
        <td colSpan={11}>No products match the current search or filters.</td>
      </tr>
    );
  }

  return (
    <>
      {products.map((product) => {
        const isExpanded = expandedProductIds.has(product.id);
        const hasParts = product.parts.length > 0;

        return (
          <Fragment key={product.id}>
            <tr>
              <td className="select-column">
                <input aria-label={`Select ${product.sku}`} name="product_ids" type="checkbox" value={product.id} />
              </td>
              <td className="expand-column">
                <button
                  aria-expanded={isExpanded}
                  aria-label={hasParts ? `${isExpanded ? "Hide" : "Show"} parts for ${product.sku}` : `No linked parts for ${product.sku}`}
                  className="row-expand-button"
                  disabled={!hasParts}
                  onClick={() => toggleExpanded(product.id)}
                  title={product.parts.length > 0 ? `${product.parts.length} linked parts` : "No linked parts"}
                  type="button"
                >
                  {isExpanded ? "-" : "+"}
                </button>
              </td>
              <td>
                <Link className="table-link" href={productDetailHref(product.id, listState)}>
                  {product.sku}
                </Link>
              </td>
              <td className="product-list-table__name-cell">{product.name}</td>
              <td>{product.brand_name}</td>
              <td>{productCategoryLabel(product.subcategory_name ?? "Not set")}</td>
              <td>{productCustomerEligibilityLabel(product.customer_eligibility_tag)}</td>
              <td className="product-list-number">
                <div className="inventory-cell">
                  <strong>{numberFormatter.format(Number(product.sellable_quantity ?? 0))}</strong>
                  <span>{Number(product.sellable_quantity ?? 0) > 0 ? "Available" : "None available"}</span>
                </div>
              </td>
              <td><IncomingEta item={product} /></td>
              <td className="product-list-number">{money(product.default_price)}</td>
              <td>
                <div className="badge-row">
                  <StatusBadge tone={product.status === "active" ? "good" : "warn"} value={product.status} />
                  <StatusBadge value={product.sellability_status} />
                </div>
              </td>
            </tr>
            {isExpanded ? (
              <tr className="product-parts-row">
                <td colSpan={11}>
                  <div className="parts-panel">
                    <div className="parts-panel-title">Linked parts for {product.sku}</div>
                    <table className="parts-table">
                      <thead>
                        <tr>
                          <th>Part SKU</th>
                          <th>Part Name</th>
                          <th className="product-list-number">Qty Required</th>
                          <th>Product Type</th>
                          <th className="product-list-number" title="Sellable quantity available now">Inventory</th>
                          <th>Incoming ETA</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {product.parts.map((part) => (
                          <tr key={part.id}>
                            <td>
                              <Link className="table-link" href={linkedPartHref(part.component_product_id, { productId: product.id, listState })}>
                                {part.component_sku}
                              </Link>
                            </td>
                            <td>{part.component_name}</td>
                            <td className="product-list-number">{numberFormatter.format(Number(part.quantity_required))}</td>
                            <td>{productCategoryLabel(part.product_type_name ?? "Not classified")}</td>
                            <td className="product-list-number">
                              <div className="inventory-cell">
                                <strong>{numberFormatter.format(Number(part.sellable_quantity ?? 0))}</strong>
                                <span>{Number(part.sellable_quantity ?? 0) > 0 ? "Available" : "None available"}</span>
                              </div>
                            </td>
                            <td><IncomingEta item={part} /></td>
                            <td>
                              <div className="badge-row">
                                <StatusBadge tone={part.component_status === "active" ? "good" : "warn"} value={part.component_status} />
                                <StatusBadge value={part.component_sellability_status} />
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </td>
              </tr>
            ) : null}
          </Fragment>
        );
      })}
    </>
  );
}
