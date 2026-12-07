"use client";

import type { ReactNode } from "react";
import { ExpandableTableRow } from "@/components/expandable-table-row";

export function AgencyCustomerOrderRow({ children, columnCount, details, orderNumber }: {
  children: ReactNode;
  columnCount: number;
  details: ReactNode;
  orderNumber: string;
}) {
  return (
    <ExpandableTableRow columnCount={columnCount} details={details} detailLabel={`packing lists for ${orderNumber}`} detailsClassName="agency-order-packing-row">
      {children}
    </ExpandableTableRow>
  );
}
