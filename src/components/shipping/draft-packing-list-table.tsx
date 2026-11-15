"use client";

import { Fragment, useState } from "react";

export type DraftPackingListDisplayLine = {
  boxCount: number;
  details: {
    boxLabel: string;
    id: string;
    locationLabel: string;
    quantity: number;
    warehouseName: string;
  }[];
  id: string;
  itemName: string;
  locationCount: number;
  quantityToShip: number;
  sku: string;
};

const quantityFormatter = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
});

export function DraftPackingListTable({
  lines,
}: {
  lines: DraftPackingListDisplayLine[];
}) {
  const [expandedLineIds, setExpandedLineIds] = useState<Set<string>>(
    () => new Set(),
  );

  function toggleLine(lineId: string) {
    setExpandedLineIds((current) => {
      const next = new Set(current);
      if (next.has(lineId)) next.delete(lineId);
      else next.add(lineId);
      return next;
    });
  }

  return (
    <div className="table-wrap">
      <table className="data-table draft-packing-list-table">
        <thead>
          <tr>
            <th aria-label="Expand details" />
            <th>SKU</th>
            <th>Item</th>
            <th>Quantity to Ship</th>
            <th>Packing Boxes</th>
            <th>Warehouse Locations</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((line) => {
            const expanded = expandedLineIds.has(line.id);
            return (
              <Fragment key={line.id}>
                <tr>
                  <td>
                    <button
                      aria-expanded={expanded}
                      aria-label={`${expanded ? "Hide" : "Show"} box and warehouse locations for ${line.sku}`}
                      className="expand-row-button"
                      onClick={() => toggleLine(line.id)}
                      type="button"
                    >
                      {expanded ? "−" : "+"}
                    </button>
                  </td>
                  <td>{line.sku}</td>
                  <td>{line.itemName}</td>
                  <td>{quantityFormatter.format(line.quantityToShip)}</td>
                  <td>{quantityFormatter.format(line.boxCount)}</td>
                  <td>{quantityFormatter.format(line.locationCount)}</td>
                </tr>
                {expanded ? (
                  <tr className="draft-packing-list-detail-row">
                    <td colSpan={6}>
                      {line.details.length ? (
                        <div className="draft-packing-list-detail-panel">
                          <strong>Boxes and Warehouse Locations for {line.sku}</strong>
                          <table>
                            <thead>
                              <tr>
                                <th>Box</th>
                                <th>Box Quantity</th>
                                <th>Warehouse</th>
                                <th>Location</th>
                              </tr>
                            </thead>
                            <tbody>
                              {line.details.map((detail) => (
                                <tr key={detail.id}>
                                  <td>{detail.boxLabel}</td>
                                  <td>{quantityFormatter.format(detail.quantity)}</td>
                                  <td>{detail.warehouseName}</td>
                                  <td>{detail.locationLabel}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <span className="muted-copy">No saved box or warehouse-location allocations.</span>
                      )}
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
