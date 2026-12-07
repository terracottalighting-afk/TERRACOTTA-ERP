"use client";

import { useId, useState, type ReactNode } from "react";

export function ExpandableTableRow({ children, columnCount, details, detailLabel, detailsClassName }: {
  children: ReactNode;
  columnCount: number;
  details: ReactNode;
  detailLabel: string;
  detailsClassName: string;
}) {
  const detailsId = useId();
  const [expanded, setExpanded] = useState(false);
  const toggleLabel = `${expanded ? "Hide" : "Show"} ${detailLabel}`;

  return (
    <>
      <tr>
        <td>
          <button
            aria-controls={detailsId}
            aria-expanded={expanded}
            aria-label={toggleLabel}
            className="row-expand-button"
            onClick={() => setExpanded((open) => !open)}
            title={toggleLabel}
            type="button"
          >
            <span aria-hidden="true">{expanded ? "−" : "+"}</span>
          </button>
        </td>
        {children}
      </tr>
      <tr className={detailsClassName} hidden={!expanded} id={detailsId}>
        <td colSpan={columnCount}>{expanded ? details : null}</td>
      </tr>
    </>
  );
}
