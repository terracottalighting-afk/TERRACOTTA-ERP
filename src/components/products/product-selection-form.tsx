"use client";

import { type ReactNode, useCallback, useState } from "react";
import { ConfirmRemoveButton } from "@/components/ui/confirm-remove-button";

export function ProductSelectionForm({ action, children }: {
  action: (formData: FormData) => void | Promise<void>;
  children: ReactNode;
}) {
  const [selectedCount, setSelectedCount] = useState(0);
  const countSelected = useCallback((form: HTMLFormElement | null) => {
    if (form) setSelectedCount(new FormData(form).getAll("product_ids").length);
  }, []);

  return (
    <form action={action} className="product-selection-form" onChange={(event) => countSelected(event.currentTarget)} ref={countSelected}>
      <div className="product-selection-actions">
        <p className="product-list-status-note">Active and Sellable are product statuses. Available Inventory shows current stock availability.</p>
        <div className="product-selection-controls">
          <span className="accounts-selection-count" role="status">{selectedCount} selected</span>
          <ConfirmRemoveButton
            confirmLabel="Delete Selected"
            disabled={selectedCount === 0}
            label="Delete Selected"
            message={`This will move ${selectedCount} ${selectedCount === 1 ? "product" : "products"} to Deleted Products.`}
            title="Delete selected products?"
          />
        </div>
      </div>
      {children}
    </form>
  );
}
