export const ORDER_STATUS_SETTING_KEY = "sales_order_filter_statuses";

export const ORDER_STATUS_CODES = [
  "draft",
  "open",
  "pending",
  "hold",
  "partially_shipped",
  "shipped",
  "pending_invoicing",
  "partial_closed",
  "closed",
  "cancelled",
  "deleted",
  "converted",
] as const;

export type OrderStatusCode = (typeof ORDER_STATUS_CODES)[number];

export type OrderStatusSetting = {
  code: OrderStatusCode;
  isActive: boolean;
  label: string;
  sortOrder: number;
};

export const DEFAULT_ORDER_STATUS_SETTINGS: OrderStatusSetting[] = [
  { code: "draft", isActive: true, label: "Draft", sortOrder: 10 },
  { code: "open", isActive: true, label: "Open", sortOrder: 20 },
  { code: "pending", isActive: true, label: "Pending", sortOrder: 30 },
  { code: "hold", isActive: true, label: "Hold", sortOrder: 40 },
  { code: "partially_shipped", isActive: true, label: "Partially Shipped", sortOrder: 50 },
  { code: "shipped", isActive: true, label: "Shipped", sortOrder: 60 },
  { code: "pending_invoicing", isActive: true, label: "Pending Invoicing", sortOrder: 70 },
  { code: "partial_closed", isActive: true, label: "Partial Closed", sortOrder: 80 },
  { code: "closed", isActive: true, label: "Closed", sortOrder: 90 },
  { code: "cancelled", isActive: true, label: "Cancelled", sortOrder: 100 },
  { code: "deleted", isActive: true, label: "Deleted", sortOrder: 110 },
  { code: "converted", isActive: true, label: "Converted", sortOrder: 120 },
];

export function configuredOrderStatusSettings(value: unknown): OrderStatusSetting[] {
  const saved = Array.isArray(value) ? value : [];
  const savedByCode = new Map(saved.map((item) => {
    const record = item && typeof item === "object" ? item as Record<string, unknown> : {};
    return [String(record.code ?? ""), record];
  }));

  return DEFAULT_ORDER_STATUS_SETTINGS.map((fallback) => {
    const record = savedByCode.get(fallback.code);
    const label = String(record?.label ?? "").trim();
    const sortOrder = Number(record?.sortOrder);
    return {
      code: fallback.code,
      isActive: typeof record?.isActive === "boolean" ? record.isActive : fallback.isActive,
      label: label || fallback.label,
      sortOrder: Number.isInteger(sortOrder) && sortOrder >= 0 ? sortOrder : fallback.sortOrder,
    };
  }).sort((left, right) => left.sortOrder - right.sortOrder || left.label.localeCompare(right.label));
}
