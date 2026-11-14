import "server-only";
import { summarizeCustomerSupport, type SupportCase, type SupportItem, type SupportMemo,
  type SupportMemoLine, type SupportReplacement } from "@/lib/customer-support-overview";
import { salesActivityRange } from "@/lib/sales-activity-data";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";

type Rga = { id: string; customer_account_id: string; customer_name_snapshot: string; request_date: string; status: string };
type RgaLine = { id: string; rga_id: string; product_id: string; product_sku_snapshot: string;
  product_name_snapshot: string; brand_id_snapshot: string; sales_order_line_id: string; quantity_requested: number | string };
type SourceOrderLine = { id: string; sales_order_id: string; unit_price: number | string; discount_percent: number | string };
type Memo = { id: string; rga_id: string; brand_id: string; total_credit_amount: number | string };
type MemoLine = { credit_memo_id: string; rga_line_id: string | null; product_id: string | null; line_total: number | string };
type ReplacementOrder = { rga_id: string; sales_order_id: string };

async function allRows<T>(load: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const rows: T[] = [];
  for (let start = 0; ; start += 1000) {
    const { data, error } = await load(start, start + 999);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if ((data ?? []).length < 1000) return rows;
  }
}
function batches<T>(items: T[], size = 100) {
  const result: T[][] = [];
  for (let index = 0; index < items.length; index += size) result.push(items.slice(index, index + size));
  return result;
}

export async function getCustomerSupportOverview(from: string, to: string, brandId: string) {
  const db = createSupabaseUntypedAdminClient();
  const last12 = salesActivityRange("12m");
  const [{ data: brands, error: brandError }, rgas] = await Promise.all([
    db.from("brand").select("id,name").order("name"),
    allRows<Rga>((start, end) => db.from("rga")
      .select("id,customer_account_id,customer_name_snapshot,request_date,status")
      .in("status", ["pending_review", "authorized", "awaiting_return", "received", "awaiting_credit_memo", "resolved", "closed"])
      .gte("request_date", from < last12.from ? from : last12.from)
      .lte("request_date", to > last12.to ? to : last12.to)
      .order("id").range(start, end)),
  ]);
  if (brandError) throw new Error(brandError.message);
  const rgaIds = rgas.map((rga) => rga.id);
  const rgaLines: RgaLine[] = [];
  for (const ids of batches(rgaIds)) {
    rgaLines.push(...await allRows<RgaLine>((start, end) => db.from("rga_line")
      .select("id,rga_id,product_id,product_sku_snapshot,product_name_snapshot,brand_id_snapshot,sales_order_line_id,quantity_requested")
      .in("rga_id", ids).order("id").range(start, end)));
  }

  const sourceLines = new Map<string, SourceOrderLine>();
  for (const ids of batches([...new Set(rgaLines.map((line) => line.sales_order_line_id))])) {
    const { data, error } = await db.from("sales_order_line").select("id,sales_order_id,unit_price,discount_percent").in("id", ids);
    if (error) throw new Error(error.message);
    for (const line of data ?? []) sourceLines.set(line.id, line);
  }
  const orderCurrency = new Map<string, string>();
  for (const ids of batches([...new Set([...sourceLines.values()].map((line) => line.sales_order_id))])) {
    const { data, error } = await db.from("sales_order").select("id,currency").in("id", ids);
    if (error) throw new Error(error.message);
    for (const order of data ?? []) orderCurrency.set(order.id, order.currency);
  }
  const rgaCurrency = new Map<string, string>();
  for (const line of rgaLines) {
    const sourceLine = sourceLines.get(line.sales_order_line_id);
    if (sourceLine) rgaCurrency.set(line.rga_id, orderCurrency.get(sourceLine.sales_order_id) ?? "USD");
  }

  const memos: Memo[] = [];
  const replacementOrders: ReplacementOrder[] = [];
  for (const ids of batches(rgaIds)) {
    const [memoRows, replacementRows] = await Promise.all([
      allRows<Memo>((start, end) => db.from("credit_memo")
        .select("id,rga_id,brand_id,total_credit_amount").in("rga_id", ids)
        .in("status", ["posted", "partially_applied", "fully_applied"]).order("id").range(start, end)),
      allRows<ReplacementOrder>((start, end) => db.from("rga_replacement_order")
        .select("id,rga_id,sales_order_id").in("rga_id", ids).neq("status", "cancelled")
        .order("id").range(start, end)),
    ]);
    memos.push(...memoRows);
    replacementOrders.push(...replacementRows);
  }
  const memoLines: MemoLine[] = [];
  for (const ids of batches(memos.map((memo) => memo.id))) {
    memoLines.push(...await allRows<MemoLine>((start, end) => db.from("credit_memo_line")
      .select("id,credit_memo_id,rga_line_id,product_id,line_total")
      .in("credit_memo_id", ids).order("id").range(start, end)));
  }
  const replacements: SupportReplacement[] = [];
  const rgaByReplacementOrder = new Map(replacementOrders.map((row) => [row.sales_order_id, row.rga_id]));
  for (const ids of batches([...rgaByReplacementOrder.keys()])) {
    const rows = await allRows<{ sales_order_id: string; product_id: string; quantity_shipped: number | string }>((start, end) => db.from("sales_order_line")
      .select("id,sales_order_id,product_id,quantity_shipped").in("sales_order_id", ids)
      .gt("quantity_shipped", 0).order("id").range(start, end));
    for (const row of rows) replacements.push({ rgaId: rgaByReplacementOrder.get(row.sales_order_id)!,
      productId: row.product_id, pieces: Number(row.quantity_shipped) });
  }

  const source = {
    cases: rgas.map((rga): SupportCase => ({ id: rga.id, customerId: rga.customer_account_id,
      customerName: rga.customer_name_snapshot, requestDate: rga.request_date, status: rga.status })),
    items: rgaLines.map((line): SupportItem => {
      const original = sourceLines.get(line.sales_order_line_id);
      return { id: line.id, rgaId: line.rga_id, productId: line.product_id,
        sku: line.product_sku_snapshot, name: line.product_name_snapshot, brandId: line.brand_id_snapshot,
        quantity: Number(line.quantity_requested), unitPrice: Number(original?.unit_price ?? 0),
        discountPercent: Number(original?.discount_percent ?? 0),
        currency: original ? orderCurrency.get(original.sales_order_id) ?? "USD" : "USD" };
    }),
    memos: memos.map((memo): SupportMemo => ({ id: memo.id, rgaId: memo.rga_id, brandId: memo.brand_id,
      amount: Number(memo.total_credit_amount), currency: rgaCurrency.get(memo.rga_id) ?? "USD" })),
    memoLines: memoLines.map((line): SupportMemoLine => ({ memoId: line.credit_memo_id,
      rgaLineId: line.rga_line_id, productId: line.product_id, amount: Number(line.line_total) })),
    replacements,
  };
  return { brands: brands ?? [], last12: summarizeCustomerSupport(source, last12.from, last12.to),
    selected: summarizeCustomerSupport(source, from, to, brandId), last12From: last12.from, last12To: last12.to };
}
