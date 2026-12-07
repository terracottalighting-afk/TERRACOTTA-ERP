export const showroomDisplayStatuses = [
  ["active", "On floor"],
  ["sold", "Sold"],
  ["swapped", "Swapped"],
  ["removed", "Removed"],
  ["needs_refresh", "Needs refresh"],
  ["expired", "Expired"],
] as const;

export type ShowroomDisplayProduct = { id: string; sku: string; name: string };

export type ShowroomDisplayOrder = {
  lineId: string;
  lineNumber: number;
  orderId: string;
  orderNumber: string;
  orderDate: string;
  poNumber: string;
  discountPercent: number;
  shipments: { id: string; number: string; date: string; discountPercent: number }[];
};

export type AddShowroomDisplayState = { error: string } | null;
