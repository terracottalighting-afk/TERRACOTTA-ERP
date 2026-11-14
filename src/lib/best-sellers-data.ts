import "server-only";
import { creditedPieces } from "@/lib/product-performance";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";

export type BestSeller = { productId: string; sku: string; name: string; pieces: number; amount: number };
export type BestSellersData = { rows: BestSeller[]; currency: string; mixedCurrencies: boolean; unlinkedCredits: number };
type Invoice = { id: string; invoice_status: string; currency: string; territory_id_snapshot: string | null; sales_order_id: string };
type Sale = { id: string; product_id: string; quantity_invoiced: number | string; line_total: number | string; invoice: Invoice };
type Memo = { customer_invoice_id: string | null; reason_code: string };
type Credit = { product_id: string; rga_line_id: string | null; customer_invoice_line_id: string | null; quantity: number | string; line_total: number | string; memo: Memo };
type Order = { id: string; order_type: string; territory_id_snapshot: string | null; currency: string };

function chunks<T>(items: T[], size = 100) {
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += size) result.push(items.slice(i, i + size));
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

export async function getBestSellerTerritories() {
  const { data, error } = await createSupabaseUntypedAdminClient().from("territory").select("id,name").order("name");
  if (error) throw new Error(error.message);
  return (data ?? []) as { id: string; name: string }[];
}

export async function getSellerBrands() {
  const { data, error } = await createSupabaseUntypedAdminClient().from("brand").select("id,name").order("name");
  if (error) throw new Error(error.message);
  return (data ?? []) as { id: string; name: string }[];
}

export async function getNetProductSalesTotals(from: string, to: string, territoryId: string) {
  const db = createSupabaseUntypedAdminClient();
  const [sales, credits] = await Promise.all([
    paged<Sale>(async (start, end) => {
      const { data, error } = await db.from("customer_invoice_line")
        .select("id,product_id,quantity_invoiced,line_total,invoice:customer_invoice!inner(id,invoice_date,invoice_status,currency,territory_id_snapshot,sales_order_id)")
        .gte("invoice.invoice_date", from).lte("invoice.invoice_date", to)
        .in("invoice.invoice_status", ["open", "closed", "written_off"]).order("id").range(start, end);
      return { data: (data ?? []).map((row) => ({ ...row, invoice: (Array.isArray(row.invoice) ? row.invoice[0] : row.invoice) as Invoice })), error };
    }),
    paged<Credit>(async (start, end) => {
      const { data, error } = await db.from("credit_memo_line")
        .select("product_id,rga_line_id,customer_invoice_line_id,quantity,line_total,memo:credit_memo!inner(customer_invoice_id,reason_code,issue_date,status)")
        .gte("memo.issue_date", from).lte("memo.issue_date", to)
        .in("memo.status", ["posted", "partially_applied", "fully_applied"]).order("id").range(start, end);
      return { data: (data ?? []).map((row) => ({ ...row, memo: (Array.isArray(row.memo) ? row.memo[0] : row.memo) as Memo })), error };
    }),
  ]);

  const invoiceById = new Map<string, Invoice>(sales.map((line) => [line.invoice.id, line.invoice]));
  const linkedLineIds = [...new Set(credits.map((line) => line.customer_invoice_line_id).filter((id): id is string => Boolean(id)))];
  const invoiceIdByLine = new Map<string, string>();
  for (const ids of chunks(linkedLineIds)) {
    const { data, error } = await db.from("customer_invoice_line").select("id,customer_invoice_id").in("id", ids);
    if (error) throw new Error(error.message);
    for (const line of data ?? []) invoiceIdByLine.set(line.id, line.customer_invoice_id);
  }
  const missingInvoiceIds = [...new Set(credits.map((line) => invoiceIdByLine.get(line.customer_invoice_line_id ?? "") ?? line.memo.customer_invoice_id)
    .filter((id): id is string => Boolean(id) && !invoiceById.has(id as string)))];
  for (const ids of chunks(missingInvoiceIds)) {
    const { data, error } = await db.from("customer_invoice")
      .select("id,invoice_status,currency,territory_id_snapshot,sales_order_id").in("id", ids);
    if (error) throw new Error(error.message);
    for (const invoice of data ?? []) invoiceById.set(invoice.id, invoice);
  }

  const rgaIds = [...new Set(credits.map((line) => line.rga_line_id).filter((id): id is string => Boolean(id)))];
  const salesLineIdByRga = new Map<string, string>();
  for (const ids of chunks(rgaIds)) {
    const { data, error } = await db.from("rga_line").select("id,sales_order_line_id").in("id", ids);
    if (error) throw new Error(error.message);
    for (const line of data ?? []) salesLineIdByRga.set(line.id, line.sales_order_line_id);
  }
  const orderIdBySalesLine = new Map<string, string>();
  for (const ids of chunks([...new Set(salesLineIdByRga.values())])) {
    const { data, error } = await db.from("sales_order_line").select("id,sales_order_id").in("id", ids);
    if (error) throw new Error(error.message);
    for (const line of data ?? []) orderIdBySalesLine.set(line.id, line.sales_order_id);
  }
  const orderIds = [...new Set([...invoiceById.values()].map((invoice) => invoice.sales_order_id).concat([...orderIdBySalesLine.values()]))];
  const orderById = new Map<string, Order>();
  for (const ids of chunks(orderIds)) {
    const { data, error } = await db.from("sales_order").select("id,order_type,territory_id_snapshot,currency").in("id", ids);
    if (error) throw new Error(error.message);
    for (const order of data ?? []) orderById.set(order.id, order);
  }

  const totals = new Map<string, { pieces: number; amount: number }>();
  const currencies = new Set<string>();
  const currenciesByProduct = new Map<string, Set<string>>();
  function add(productId: string, pieces: number, amount: number, currency: string) {
    const total = totals.get(productId) ?? { pieces: 0, amount: 0 };
    total.pieces += pieces;
    total.amount += amount;
    totals.set(productId, total);
    currencies.add(currency);
    const productCurrencies = currenciesByProduct.get(productId) ?? new Set<string>();
    productCurrencies.add(currency);
    currenciesByProduct.set(productId, productCurrencies);
  }
  for (const line of sales) {
    if (orderById.get(line.invoice.sales_order_id)?.order_type !== "regular") continue;
    if (territoryId && line.invoice.territory_id_snapshot !== territoryId) continue;
    add(line.product_id, Number(line.quantity_invoiced), Number(line.line_total), line.invoice.currency);
  }
  let unlinkedCredits = 0;
  const unlinkedCreditsByProduct = new Map<string, number>();
  for (const line of credits) {
    const invoiceId = invoiceIdByLine.get(line.customer_invoice_line_id ?? "") ?? line.memo.customer_invoice_id;
    const invoice = invoiceId ? invoiceById.get(invoiceId) : undefined;
    const rgaOrder = orderById.get(orderIdBySalesLine.get(salesLineIdByRga.get(line.rga_line_id ?? "") ?? "") ?? "");
    const order = invoice ? orderById.get(invoice.sales_order_id) : rgaOrder;
    if (!order) {
      unlinkedCredits += 1;
      unlinkedCreditsByProduct.set(line.product_id, (unlinkedCreditsByProduct.get(line.product_id) ?? 0) + 1);
      continue;
    }
    if (order.order_type !== "regular" || (invoice && !["open", "closed", "written_off"].includes(invoice.invoice_status))) continue;
    const sourceTerritory = invoice?.territory_id_snapshot ?? order.territory_id_snapshot;
    if (territoryId && sourceTerritory !== territoryId) continue;
    add(line.product_id, -creditedPieces(line.memo.reason_code, line.rga_line_id, Number(line.quantity)), -Number(line.line_total), invoice?.currency ?? order.currency);
  }

  return { totals, currencies: [...currencies], currenciesByProduct, unlinkedCredits, unlinkedCreditsByProduct };
}

export async function getBestSellers(from: string, to: string, territoryId: string, sort: "pieces" | "amount", brandId = ""): Promise<BestSellersData> {
  const { totals, currencies, currenciesByProduct, unlinkedCredits, unlinkedCreditsByProduct } = await getNetProductSalesTotals(from, to, territoryId);
  let brandProducts: Set<string> | null = null;
  if (brandId) {
    brandProducts = new Set<string>();
    const db = createSupabaseUntypedAdminClient();
    for (let start = 0; ; start += 1000) {
      const { data, error } = await db.from("product").select("id").eq("brand_id", brandId).order("id").range(start, start + 999);
      if (error) throw new Error(error.message);
      for (const product of data ?? []) brandProducts.add(product.id);
      if ((data ?? []).length < 1000) break;
    }
  }
  const selectedCurrencies = brandProducts ? [...new Set([...currenciesByProduct].filter(([id]) => brandProducts?.has(id)).flatMap(([, values]) => [...values]))] : currencies;
  const mixedCurrencies = selectedCurrencies.length > 1;
  const ranked = [...totals.entries()].filter(([productId, total]) => (!brandProducts || brandProducts.has(productId)) && (sort === "amount" && !mixedCurrencies ? total.amount > 0 : total.pieces > 0))
    .sort((a, b) => (sort === "amount" && !mixedCurrencies ? b[1].amount - a[1].amount || b[1].pieces - a[1].pieces : b[1].pieces - a[1].pieces || b[1].amount - a[1].amount) || a[0].localeCompare(b[0]))
    .slice(0, 15);
  const products = new Map<string, { sku: string; name: string }>();
  if (ranked.length) {
    const { data, error } = await createSupabaseUntypedAdminClient().from("product").select("id,sku,name").in("id", ranked.map(([id]) => id));
    if (error) throw new Error(error.message);
    for (const product of data ?? []) products.set(product.id, product);
  }
  return {
    rows: ranked.map(([productId, total]) => ({ productId, sku: products.get(productId)?.sku ?? "Unknown SKU", name: products.get(productId)?.name ?? "Unknown product", pieces: total.pieces, amount: Math.round((total.amount + Number.EPSILON) * 100) / 100 })),
    currency: selectedCurrencies[0] ?? "USD", mixedCurrencies,
    unlinkedCredits: brandProducts ? [...unlinkedCreditsByProduct].reduce((count, [id, value]) => count + (brandProducts?.has(id) ? value : 0), 0) : unlinkedCredits,
  };
}
