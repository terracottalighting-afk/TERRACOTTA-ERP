"use client";

import { useState } from "react";

export type ProductRelationshipOption = {
  brandName: string;
  id: string;
  isPart: boolean;
  name: string;
  sku: string;
};

export function ProductRelationshipFields({
  currentProductId,
  initialRelatedProductIds = [],
  products,
  showRelatedProducts = true,
  showParentProduct,
}: {
  currentProductId?: string;
  initialRelatedProductIds?: string[];
  products: ProductRelationshipOption[];
  showRelatedProducts?: boolean;
  showParentProduct: boolean;
}) {
  const [query, setQuery] = useState("");
  const [relatedProductIds, setRelatedProductIds] = useState<Set<string>>(
    new Set(initialRelatedProductIds),
  );
  const availableProducts = products.filter((product) => product.id !== currentProductId);
  const parentProducts = availableProducts.filter((product) => !product.isPart);
  const normalizedQuery = query.trim().toLowerCase();
  const matches = normalizedQuery
    ? availableProducts
        .filter((product) =>
          `${product.sku} ${product.name} ${product.brandName}`
            .toLowerCase()
            .includes(normalizedQuery),
        )
        .slice(0, 20)
    : [];
  const selectedProducts = availableProducts.filter((product) =>
    relatedProductIds.has(product.id),
  );

  const toggleRelatedProduct = (productId: string) => {
    setRelatedProductIds((current) => {
      const next = new Set(current);
      if (next.has(productId)) next.delete(productId);
      else next.add(productId);
      return next;
    });
  };

  return (
    <>
      <input name="product_relationships_present" type="hidden" value="1" />
      {showParentProduct ? (
        <label>
          Parent Product
          <select name="parent_product_id">
            <option value="">Not set</option>
            {parentProducts.map((product) => (
              <option key={product.id} value={product.id}>
                {product.sku} / {product.name} / {product.brandName}
              </option>
            ))}
          </select>
          <span className="fieldset-note">Available only when the product subcategory is Part.</span>
        </label>
      ) : null}

      {showRelatedProducts ? <div className="full-width-field">
        {[...relatedProductIds].map((productId) => (
          <input key={productId} name="related_product_ids" type="hidden" value={productId} />
        ))}
        <label>
          Related Products
          <input
            autoComplete="off"
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by SKU, product name, or brand"
            type="search"
            value={query}
          />
        </label>
        <p className="fieldset-note">
          Select multiple products to recommend with this product in ecommerce displays.
        </p>

        {normalizedQuery ? (
          matches.length ? (
            <div className="checkbox-option-list">
              {matches.map((product) => (
                <label className="checkbox-label" key={product.id}>
                  <input
                    checked={relatedProductIds.has(product.id)}
                    onChange={() => toggleRelatedProduct(product.id)}
                    type="checkbox"
                  />
                  <span>
                    <strong>{product.sku}</strong> / {product.name} / {product.brandName}
                  </span>
                </label>
              ))}
            </div>
          ) : (
            <p className="fieldset-note">No matching products found.</p>
          )
        ) : null}

        {selectedProducts.length ? (
          <div className="selected-product-summary">
            <strong>
              {selectedProducts.length} related product
              {selectedProducts.length === 1 ? "" : "s"} selected
            </strong>
            <div>
              {selectedProducts.map((product) => (
                <button
                  className="selected-product-chip"
                  key={product.id}
                  onClick={() => toggleRelatedProduct(product.id)}
                  type="button"
                >
                  {product.sku} ×
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div> : null}
    </>
  );
}
