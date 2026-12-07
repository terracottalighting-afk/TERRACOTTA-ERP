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
  const [relatedProductIds, setRelatedProductIds] = useState(() => new Set(initialRelatedProductIds));
  const availableProducts = products.filter((product) => !product.isPart && product.id !== currentProductId);
  const availableProductIds = new Set(availableProducts.map((product) => product.id));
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
  const savedParts = products.filter((product) => product.isPart && relatedProductIds.has(product.id));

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
              {availableProducts.map((product) => (
              <option key={product.id} value={product.id}>
                {product.sku} / {product.name} / {product.brandName}
              </option>
            ))}
          </select>
          <span className="fieldset-note">Available only when the product subcategory is Part.</span>
        </label>
      ) : null}

      {showRelatedProducts ? <div className="full-width-field">
        {products.length > 0 ? <input name="related_products_present" type="hidden" value="1" /> : null}
        {[...relatedProductIds].filter((id) => availableProductIds.has(id)).map((id) => (
          <input key={id} name="related_product_ids" type="hidden" value={id} />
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
          Select complete products to recommend with this product. Link parts on the Parts tab.
        </p>
        {savedParts.length ? (
          <p className="fieldset-note">Saved part links requiring review: {savedParts.map((part) => part.sku).join(", ")}.</p>
        ) : null}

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
