"use client";

import { useEffect, useId, useState } from "react";

export type ParentProductOption = {
  brandName: string;
  id: string;
  name: string;
  sku: string;
};

export function PartParentProductPicker({
  emptyMessage = "No matching regular products found.",
  helperText = "Enter at least part of a SKU or product name, then check each product to link.",
  inputName = "parent_product_ids",
  itemLabel = "product",
  placeholder = "Enter a SKU or product name",
  products = [],
  searchProducts,
  searchLabel = "Search by SKU or product name",
}: {
  emptyMessage?: string;
  helperText?: string;
  inputName?: string;
  itemLabel?: string;
  placeholder?: string;
  products?: ParentProductOption[];
  searchProducts?: (query: string) => Promise<ParentProductOption[]>;
  searchLabel?: string;
}) {
  const [query, setQuery] = useState("");
  const [selectedProducts, setSelectedProducts] = useState<ParentProductOption[]>([]);
  const [result, setResult] = useState<{ query: string; products: ParentProductOption[] | null }>();
  const helperId = useId();
  const searchTerm = query.trim();
  const normalizedQuery = searchTerm.toLowerCase();
  const matches = searchProducts ? result?.query === searchTerm ? result.products : undefined
    : products.filter((product) => `${product.sku} ${product.name} ${product.brandName}`.toLowerCase().includes(normalizedQuery)).slice(0, 20);

  useEffect(() => {
    if (!searchProducts || !searchTerm) return;
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const products = await searchProducts(searchTerm);
        if (current) setResult({ query: searchTerm, products });
      } catch {
        if (current) setResult({ query: searchTerm, products: null });
      }
    }, 225);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [searchProducts, searchTerm]);

  const toggleProduct = (product: ParentProductOption) => {
    setSelectedProducts((current) => current.some(({ id }) => id === product.id)
      ? current.filter(({ id }) => id !== product.id)
      : [...current, product]);
  };

  return (
    <div className="part-parent-product-picker">
      {selectedProducts.map(({ id }) => (
        <input key={id} name={inputName} type="hidden" value={id} />
      ))}
      <label>
        {searchLabel}
        <input
          aria-describedby={helperId}
          autoComplete="off"
          onChange={(event) => setQuery(event.target.value)}
          placeholder={placeholder}
          type="search"
          value={query}
        />
      </label>
      <p className="fieldset-note" id={helperId}>{helperText}</p>

      {normalizedQuery ? (
        matches === undefined ? <p className="fieldset-note" role="status">Searching products…</p>
          : matches === null ? <p className="form-alert" role="alert">Product search failed. Edit the search and try again.</p>
          : matches.length > 0 ? (
          <div aria-label="Matching products" className="checkbox-option-list" role="group">
            {matches.map((product) => (
              <label className="checkbox-label" key={product.id}>
                <input
                  checked={selectedProducts.some(({ id }) => product.id === id)}
                  onChange={() => toggleProduct(product)}
                  type="checkbox"
                />
                <span className="part-parent-product-match">
                  <strong>{product.sku}</strong>
                  <span>{product.name}</span>
                  <small>{product.brandName}</small>
                </span>
              </label>
            ))}
          </div>
        ) : (
          <p className="fieldset-note" role="status">{emptyMessage}</p>
        )
      ) : null}

      {selectedProducts.length > 0 ? (
        <div className="selected-product-summary">
          <strong>{selectedProducts.length} {itemLabel}{selectedProducts.length === 1 ? "" : "s"} selected</strong>
          <div>
            {selectedProducts.map((product) => (
              <button aria-label={`Remove ${product.sku}`} className="selected-product-chip" key={product.id} onClick={() => toggleProduct(product)} type="button">
                {product.sku} ×
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
