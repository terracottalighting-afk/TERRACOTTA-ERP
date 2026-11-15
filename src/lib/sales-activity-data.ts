import "server-only";
import { chicagoToday, validProductPerformanceDate } from "@/lib/product-performance";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";

export type SalesActivityPeriod = "ytd" | "1m" | "3m" | "6m" | "12m" | "custom";
type MetricKind = "orders" | "shipped" | "credits";
type Event = { kind: MetricKind; date: string; amount: number; currency: string; territoryId: string | null; accountTypeId: string | null };
export type SalesActivityMetric = { count: number; countPercent: number; amounts: { currency: string; amount: number; percent: number }[] };
export type SalesActivityTotals = Record<MetricKind, SalesActivityMetric>;
export type SalesActivityRow = { id: string; name: string; totals: SalesActivityTotals };
export type SalesActivityData = {
  last12Months: SalesActivityTotals;
  last12From: string;
  last12To: string;
  periodTotals: SalesActivityTotals;
  territories: SalesActivityRow[];
  accountTypes: SalesActivityRow[];
  from: string;
  to: string;
};

type Order = { id: string; customer_account_id: string; order_date: string; subtotal_amount: number | string; currency: string; territory_id_snapshot: string | null };
type PackingList = { id: string; sales_order_id: string; ship_date: string };
type Memo = { id: string; customer_account_id: string; issue_date: string; total_credit_amount: number | string; customer_invoice_id: string | null; rga_id: string | null };

function addMonths(date: string, offset: number) {
  const [year, month, day] = date.split("-").map(Number);
  const target = new Date(Date.UTC(year, month - 1 + offset, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return target.toISOString().slice(0, 10);
}

function addDay(date: string) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}

export function salesActivityRange(periodValue?: string, fromValue?: string, toValue?: string, today = chicagoToday()) {
  const period: SalesActivityPeriod = ["ytd", "1m", "3m", "6m", "12m", "custom"].includes(periodValue ?? "")
    ? periodValue as SalesActivityPeriod : "ytd";
  const from = period === "custom" ? (validProductPerformanceDate(fromValue) ? fromValue : "")
    : period === "ytd" ? `${today.slice(0, 4)}-01-01`
      : addDay(addMonths(today, -({ "1m": 1, "3m": 3, "6m": 6, "12m": 12 } as const)[period]));
  const to = period === "custom" ? (validProductPerformanceDate(toValue) ? toValue : "") : today;
  const error = period === "custom" && (!from || !to) ? "Enter both valid dates for a custom period."
    : from > to ? "Start date must be on or before end date." : null;
  return { period, from, to, error };
}

function chunks<T>(values: T[], size = 100) {
  const result: T[][] = [];
  for (let index = 0; index < values.length; index += size) result.push(values.slice(index, index + size));
  return result;
}

async function paged<T>(load: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const rows: T[] = [];
  for (let start = 0; ; start += 1000) {
    const { data, error } = await load(start, start + 999);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if ((data ?? []).length < 1000) return rows;
  }
}

function emptyMetric(): SalesActivityMetric { return { count: 0, countPercent: 0, amounts: [] }; }
function emptyTotals(): SalesActivityTotals { return { orders: emptyMetric(), shipped: emptyMetric(), credits: emptyMetric() }; }

function summarize(events: Event[], overall?: SalesActivityTotals): SalesActivityTotals {
  const totals = emptyTotals();
  const currencies: Record<MetricKind, Map<string, number>> = { orders: new Map(), shipped: new Map(), credits: new Map() };
  for (const event of events) {
    totals[event.kind].count += 1;
    currencies[event.kind].set(event.currency, (currencies[event.kind].get(event.currency) ?? 0) + event.amount);
  }
  for (const kind of ["orders", "shipped", "credits"] as const) {
    const totalByCurrency = new Map((overall?.[kind].amounts ?? []).map((entry) => [entry.currency, entry.amount]));
    totals[kind].countPercent = overall?.[kind].count ? Math.round((totals[kind].count / overall[kind].count) * 1000) / 10 : 0;
    totals[kind].amounts = [...currencies[kind]].map(([currency, rawAmount]) => {
      const denominator = totalByCurrency.get(currency) ?? 0;
      return { currency, amount: Math.round(rawAmount * 100) / 100,
        percent: denominator ? Math.round((rawAmount / denominator) * 1000) / 10 : 0 };
    }).sort((a, b) => a.currency.localeCompare(b.currency));
  }
  return totals;
}

export async function getSalesActivity(from: string, to: string): Promise<SalesActivityData> {
  const db = createSupabaseUntypedAdminClient();
  const [orders, packingLists, memos, accountTypes, territories] = await Promise.all([
    paged<Order>((start, end) => db.from("sales_order")
      .select("id,customer_account_id,order_date,subtotal_amount,currency,territory_id_snapshot")
      .eq("order_type", "regular").in("status", ["open", "partially_shipped", "shipped", "pending_invoicing", "partial_closed", "closed"])
      .is("deleted_at", null).order("id").range(start, end)),
    paged<PackingList>((start, end) => db.from("packing_list")
      .select("id,sales_order_id,ship_date").in("status", ["shipped", "invoiced"])
      .not("ship_date", "is", null).order("id").range(start, end)),
    paged<Memo>((start, end) => db.from("credit_memo")
      .select("id,customer_account_id,issue_date,total_credit_amount,customer_invoice_id,rga_id")
      .in("status", ["posted", "partially_applied", "fully_applied"]).order("id").range(start, end)),
    paged<{ id: string; name: string }>((start, end) => db.from("customer_account_type")
      .select("id,name").order("id").range(start, end)),
    paged<{ id: string; name: string }>((start, end) => db.from("territory")
      .select("id,name").order("id").range(start, end)),
  ]);

  const orderById = new Map(orders.map((order) => [order.id, order]));
  const customerIds = [...new Set([...orders.map((order) => order.customer_account_id), ...memos.map((memo) => memo.customer_account_id)])];
  const accountById = new Map<string, { account_type_id: string; currency: string }>();
  for (const ids of chunks(customerIds)) {
    const { data, error } = await db.from("customer_account").select("id,account_type_id,currency").in("id", ids);
    if (error) throw new Error(error.message);
    for (const account of data ?? []) accountById.set(account.id, account);
  }

  const shipmentAmountById = new Map<string, number>();
  const relevantPackingLists = packingLists.filter((packingList) => orderById.has(packingList.sales_order_id));
  for (const ids of chunks(relevantPackingLists.map((packingList) => packingList.id))) {
    const lines = await paged<{ packing_list_id: string; line_total: number | string }>((start, end) => db.from("packing_list_line")
      .select("id,packing_list_id,line_total").in("packing_list_id", ids).order("id").range(start, end));
    for (const line of lines) shipmentAmountById.set(line.packing_list_id, (shipmentAmountById.get(line.packing_list_id) ?? 0) + Number(line.line_total));
  }

  const invoiceById = new Map<string, { territory_id_snapshot: string | null; currency: string; sales_order_id: string }>();
  for (const ids of chunks([...new Set(memos.map((memo) => memo.customer_invoice_id).filter((id): id is string => Boolean(id)))])) {
    const { data, error } = await db.from("customer_invoice").select("id,territory_id_snapshot,currency,sales_order_id").in("id", ids);
    if (error) throw new Error(error.message);
    for (const invoice of data ?? []) invoiceById.set(invoice.id, invoice);
  }
  const rgaOrderById = new Map<string, string>();
  for (const ids of chunks([...new Set(memos.map((memo) => memo.rga_id).filter((id): id is string => Boolean(id)))])) {
    const { data, error } = await db.from("rga").select("id,sales_order_id").in("id", ids);
    if (error) throw new Error(error.message);
    for (const rga of data ?? []) if (rga.sales_order_id) rgaOrderById.set(rga.id, rga.sales_order_id);
  }
  const missingOrderIds = [...new Set([...invoiceById.values()].map((invoice) => invoice.sales_order_id).concat([...rgaOrderById.values()]))].filter((id) => !orderById.has(id));
  const sourceOrderById = new Map<string, { territory_id_snapshot: string | null; currency: string }>();
  for (const ids of chunks(missingOrderIds)) {
    const { data, error } = await db.from("sales_order").select("id,territory_id_snapshot,currency").in("id", ids);
    if (error) throw new Error(error.message);
    for (const order of data ?? []) sourceOrderById.set(order.id, order);
  }

  const events: Event[] = [];
  for (const order of orders) events.push({
    kind: "orders", date: order.order_date, amount: Number(order.subtotal_amount), currency: order.currency,
    territoryId: order.territory_id_snapshot, accountTypeId: accountById.get(order.customer_account_id)?.account_type_id ?? null,
  });
  for (const packingList of relevantPackingLists) {
    const order = orderById.get(packingList.sales_order_id)!;
    events.push({
      kind: "shipped", date: packingList.ship_date, amount: shipmentAmountById.get(packingList.id) ?? 0, currency: order.currency,
      territoryId: order.territory_id_snapshot, accountTypeId: accountById.get(order.customer_account_id)?.account_type_id ?? null,
    });
  }
  for (const memo of memos) {
    const invoice = invoiceById.get(memo.customer_invoice_id ?? "");
    const sourceOrderId = invoice?.sales_order_id ?? rgaOrderById.get(memo.rga_id ?? "") ?? "";
    const sourceOrder = orderById.get(sourceOrderId) ?? sourceOrderById.get(sourceOrderId);
    events.push({
      kind: "credits", date: memo.issue_date, amount: Number(memo.total_credit_amount),
      currency: invoice?.currency ?? sourceOrder?.currency ?? accountById.get(memo.customer_account_id)?.currency ?? "USD",
      territoryId: invoice?.territory_id_snapshot ?? sourceOrder?.territory_id_snapshot ?? null,
      accountTypeId: accountById.get(memo.customer_account_id)?.account_type_id ?? null,
    });
  }

  const selected = events.filter((event) => event.date >= from && event.date <= to);
  const last12Range = salesActivityRange("12m");
  const last12Months = summarize(events.filter((event) => event.date >= last12Range.from && event.date <= last12Range.to));
  const periodTotals = summarize(selected);
  function breakdown(labels: { id: string; name: string }[], key: (event: Event) => string | null): SalesActivityRow[] {
    return [...labels, { id: "unassigned", name: "Unassigned" }].map((label) => ({
      id: label.id, name: label.name,
      totals: summarize(selected.filter((event) => (key(event) ?? "unassigned") === label.id), periodTotals),
    })).filter((row) => ["orders", "shipped", "credits"].some((kind) => row.totals[kind as MetricKind].count > 0))
      .sort((a, b) => b.totals.orders.count - a.totals.orders.count || a.name.localeCompare(b.name));
  }
  return { last12Months, last12From: last12Range.from, last12To: last12Range.to,
    periodTotals, territories: breakdown(territories, (event) => event.territoryId),
    accountTypes: breakdown(accountTypes, (event) => event.accountTypeId), from, to };
}
