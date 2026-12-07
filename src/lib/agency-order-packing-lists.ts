import type { Database } from "@/types/supabase";

type PackingList = Pick<Database["public"]["Tables"]["packing_list"]["Row"], "id" | "sales_order_id" | "packing_list_number" | "ship_date">;
export type AgencyPackingInvoice = Pick<Database["public"]["Tables"]["customer_invoice"]["Row"], "id" | "packing_list_id" | "brand_name_snapshot" | "invoice_number" | "invoice_status" | "payment_status">;
export type AgencyPackingList = PackingList & { invoices: AgencyPackingInvoice[] };

export function groupAgencyOrderPackingLists(packingLists: PackingList[], invoices: AgencyPackingInvoice[]) {
  const invoicesByPackingList = new Map<string, AgencyPackingInvoice[]>();
  for (const invoice of invoices) {
    const group = invoicesByPackingList.get(invoice.packing_list_id) ?? [];
    group.push(invoice);
    invoicesByPackingList.set(invoice.packing_list_id, group);
  }

  const packingListsByOrder = new Map<string, AgencyPackingList[]>();
  for (const packingList of packingLists) {
    const group = packingListsByOrder.get(packingList.sales_order_id) ?? [];
    group.push({ ...packingList, invoices: invoicesByPackingList.get(packingList.id) ?? [] });
    packingListsByOrder.set(packingList.sales_order_id, group);
  }
  return packingListsByOrder;
}
