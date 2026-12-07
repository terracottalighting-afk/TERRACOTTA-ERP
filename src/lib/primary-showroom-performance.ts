export type ShowroomPerformanceType = "total" | "itemized";

export type ShowroomPerformance = {
  startDate: string;
  endDate: string;
  error: string | null;
  orderCount: number;
  orderAmount: number;
  shippedAmount: number;
  itemized: {
    sku: string;
    brandName: string;
    quantityShipped: number;
    salesAmount: number;
    displayStatus: "current" | "past" | "never";
  }[];
};

export function showroomPerformanceType(value?: string): ShowroomPerformanceType {
  return value === "itemized" ? "itemized" : "total";
}
