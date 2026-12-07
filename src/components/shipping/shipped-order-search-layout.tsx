"use client";

import { useId, useState, type ReactNode } from "react";

export function ShippedOrderSearchLayout({ pageSizeControl, quickSearch, children }: {
  pageSizeControl: ReactNode;
  quickSearch: ReactNode;
  children: ReactNode;
}) {
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const panelId = useId();

  return (
    <>
      <div className="shipping-shipped-controls">
        {pageSizeControl}
        <div className="shipping-shipped-toolbar-actions">
          {quickSearch}
          <button
            aria-controls={panelId}
            aria-expanded={advancedOpen}
            className="secondary-action secondary-action--light shipping-shipped-advanced-toggle"
            onClick={() => setAdvancedOpen((open) => !open)}
            type="button"
          >
            Advanced Search <span aria-hidden="true">{advancedOpen ? "▴" : "▾"}</span>
          </button>
        </div>
      </div>
      <div hidden={!advancedOpen} id={panelId}>{children}</div>
    </>
  );
}
