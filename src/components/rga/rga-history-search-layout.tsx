"use client";

import { useId, useState, type ReactNode } from "react";

export function RgaHistorySearchLayout({ quickSearch, pageSizeControl, initialOpen, children }: {
  quickSearch: ReactNode;
  pageSizeControl: ReactNode;
  initialOpen: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(initialOpen);
  const panelId = useId();

  return (
    <>
      <div className="rga-history-toolbar">
        {quickSearch}
        <button
          aria-controls={panelId}
          aria-expanded={open}
          className="secondary-action secondary-action--light rga-history-advanced-toggle"
          onClick={() => setOpen((current) => !current)}
          type="button"
        >
          Advanced Search <span aria-hidden="true">{open ? "▴" : "▾"}</span>
        </button>
        {pageSizeControl}
      </div>
      <div className="rga-history-advanced" hidden={!open} id={panelId}>{children}</div>
    </>
  );
}
