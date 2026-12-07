import type { ContainerSchedule } from "./container-schedule";

export type PurchasingExpenseContainer = ContainerSchedule & {
  id: string;
  container_number: string;
};

export type PurchasingExpenseRow = PurchasingExpenseContainer & {
  vendorAmount: number;
  customsAmount: number;
  freightAmount: number;
  truckingAmount: number;
  totalAmount: number;
};

type VendorInvoice = { id: string; import_container_id: string };
type VendorInvoiceLine = { container_vendor_invoice_id: string; quantity: number | string; unit_price: number | string };
type ServiceInvoice = { import_container_id: string; service_type: string; total_amount: number | string };

export function defaultPurchasingExpenseRange(today = new Date()) {
  const dateParts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(today);
  const part = (name: string) => dateParts.find((item) => item.type === name)?.value ?? "";
  const end = `${part("year")}-${part("month")}-${part("day")}`;
  const startDate = new Date(`${end}T00:00:00Z`);
  startDate.setUTCFullYear(startDate.getUTCFullYear() - 1);
  return { from: startDate.toISOString().slice(0, 10), to: end };
}

export function validReportDate(value: string | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}

export function buildPurchasingExpenseRows(
  containers: PurchasingExpenseContainer[],
  vendorInvoices: VendorInvoice[],
  vendorLines: VendorInvoiceLine[],
  serviceInvoices: ServiceInvoice[],
): PurchasingExpenseRow[] {
  const vendorByInvoice = new Map(vendorInvoices.map((invoice) => [invoice.id, invoice.import_container_id]));
  const amounts = new Map<string, { vendor: number; customs: number; freight: number; trucking: number }>();
  const amountFor = (id: string) => {
    const current = amounts.get(id) ?? { vendor: 0, customs: 0, freight: 0, trucking: 0 };
    amounts.set(id, current);
    return current;
  };
  for (const invoice of vendorInvoices) amountFor(invoice.import_container_id);
  for (const line of vendorLines) {
    const containerId = vendorByInvoice.get(line.container_vendor_invoice_id);
    if (containerId) amountFor(containerId).vendor += Number(line.quantity) * Number(line.unit_price);
  }
  for (const invoice of serviceInvoices) {
    const amount = amountFor(invoice.import_container_id);
    if (invoice.service_type === "tariff_broker") amount.customs += Number(invoice.total_amount);
    if (invoice.service_type === "shipping_agency") amount.freight += Number(invoice.total_amount);
    if (invoice.service_type === "container_trucking") amount.trucking += Number(invoice.total_amount);
  }
  return containers.flatMap((container) => {
    const amount = amounts.get(container.id);
    if (!amount) return [];
    const vendorAmount = Math.round(amount.vendor * 100) / 100;
    const customsAmount = Math.round(amount.customs * 100) / 100;
    const freightAmount = Math.round(amount.freight * 100) / 100;
    const truckingAmount = Math.round(amount.trucking * 100) / 100;
    return [{ ...container, vendorAmount, customsAmount, freightAmount, truckingAmount, totalAmount: vendorAmount + customsAmount + freightAmount + truckingAmount }];
  });
}

export function purchasingExpenseTotals(rows: PurchasingExpenseRow[]) {
  return rows.reduce((totals, row) => ({
    count: totals.count + 1,
    vendorAmount: totals.vendorAmount + row.vendorAmount,
    customsAmount: totals.customsAmount + row.customsAmount,
    freightAmount: totals.freightAmount + row.freightAmount,
    truckingAmount: totals.truckingAmount + row.truckingAmount,
    totalAmount: totals.totalAmount + row.totalAmount,
  }), { count: 0, vendorAmount: 0, customsAmount: 0, freightAmount: 0, truckingAmount: 0, totalAmount: 0 });
}
