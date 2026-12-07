import type { ReactNode } from "react";
import Link from "next/link";
import { FinancialListPagination, financialPage } from "@/components/financial/financial-list-pagination";
import { RgaHistorySearch } from "@/components/rga/rga-history-search";
import { StatusBadge } from "@/components/ui";
import { financialRows, relatedFinancialRows } from "@/lib/financial-rows";
import { dateLabel, money, numberFormatter } from "@/lib/formatters";
import type { listPageRange } from "@/lib/list-pagination";
import { orderDetailHref, withOrderNavigation } from "@/lib/order-navigation";
import { CREDIT_USAGE_STATUSES, matchesRgaHistory, REPLACEMENT_SHIPMENT_STATUSES, rgaHistoryDateRange, type RgaHistoryFilters } from "@/lib/rga-history";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { Constants } from "@/types/supabase";

export const RGA_HISTORY_VIEWS = [
  { key: "credit-memos", label: "Credit Memos", noun: "credit memos", numberLabel: "Memo number", statusOptions: { usage: CREDIT_USAGE_STATUSES } },
  { key: "replacement-history", label: "Replacement Orders", noun: "replacement orders", numberLabel: "Order number", statusOptions: {
    orderStatus: Constants.public.Enums.sales_order_status, shipmentStatus: REPLACEMENT_SHIPMENT_STATUSES,
  } },
] as const;

type HistoryView = (typeof RGA_HISTORY_VIEWS)[number];
type HistoryProps = {
  orderId?: string;
  requestedPage?: string;
  href: (page: number) => string;
  baseHref: string;
  pageSize: number;
  filters: RgaHistoryFilters;
};

function HistoryTable({ view, page, href, baseHref, pageSize, filters, dates, columns, children }: Pick<HistoryProps, "href" | "baseHref" | "pageSize" | "filters"> & {
  view: HistoryView;
  page: ReturnType<typeof listPageRange>;
  dates: ReturnType<typeof rgaHistoryDateRange>;
  columns: string[];
  children: ReactNode;
}) {
  const filtered = Object.keys(filters).length > 0;
  return (
    <section className="data-section rga-history-list">
      <div className="section-title">
        <h3>{view.label}</h3>
        <span className="section-count">{numberFormatter.format(page.total)}{filtered ? " matching" : ""}</span>
      </div>
      <RgaHistorySearch baseHref={baseHref} filters={filters} numberLabel={view.numberLabel} pageSize={pageSize} statusOptions={view.statusOptions} />
      {page.total ? (
        <div className="table-wrap" role="region" aria-label={view.label} tabIndex={0}>
          <table className="data-table">
            <thead><tr>{columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr></thead>
            <tbody>{children}</tbody>
          </table>
        </div>
      ) : <p className="empty-state">{filtered ? `No matching ${view.noun}. Try a different search or clear filters.` : `No ${view.noun} for these RGAs.`}</p>}
      <FinancialListPagination {...page} alwaysShowControls emptySummary="0 matching records" href={href} noun={view.noun}
        summaryNote={dates ? `Created dates: ${dateLabel(dates.earliest)} – ${dateLabel(dates.latest)}` : undefined} />
    </section>
  );
}

type HistoryClient = ReturnType<typeof createSupabaseAdminClient>;
type CountOnly = { count: "exact"; head: true };

function creditMemos(supabase: HistoryClient, orderId?: string, options?: CountOnly) {
  const query = supabase.from("credit_memo")
    .select("id, credit_memo_number, customer_account_id, customer_name_snapshot, created_at, total_credit_amount, amount_applied, amount_remaining, rga!inner(id, rga_number, sales_order_id, original_customer_po_number_snapshot)", options)
    .in("status", ["posted", "partially_applied", "fully_applied"]);
  return orderId ? query.eq("rga.sales_order_id", orderId) : query;
}

function replacementOrders(supabase: HistoryClient, orderId?: string, options?: CountOnly) {
  const query = supabase.from("sales_order")
    .select("id, sales_order_number, customer_account_id, customer_name_snapshot, created_at, status, replacements:rga_replacement_order!rga_replacement_order_sales_order_id_fkey!inner(rga!inner(sales_order_id, rga_number, original_customer_po_number_snapshot))", options)
    .eq("order_type", "rga_replacement");
  return orderId ? query.eq("replacements.rga.sales_order_id", orderId) : query;
}

export async function loadRgaHistoryCounts(supabase: HistoryClient, orderId?: string) {
  const options = { count: "exact", head: true } as const;
  const [credit, replacement] = await Promise.all([creditMemos(supabase, orderId, options), replacementOrders(supabase, orderId, options)]);
  const error = credit.error ?? replacement.error;
  if (error) throw new Error(error.message);
  return { "credit-memos": credit.count ?? 0, "replacement-history": replacement.count ?? 0 };
}

function creditUsage(memo: { amount_applied: number; amount_remaining: number | null }) {
  if (!(Number(memo.amount_applied) > 0)) return "Unused";
  return Number(memo.amount_remaining) <= 0 ? "Fully Used" : "Partially Used";
}

export async function RgaCreditMemoHistory(props: HistoryProps) {
  const { orderId, requestedPage, href, filters, pageSize } = props;
  const supabase = createSupabaseAdminClient();
  const { data, error } = await financialRows((from, to) => creditMemos(supabase, orderId)
    .order("created_at", { ascending: false }).order("id").range(from, to));
  if (error) throw new Error(error.message);
  const matching = (data ?? []).filter((memo) => (!filters.usage || creditUsage(memo) === filters.usage) &&
    matchesRgaHistory({
      number: memo.credit_memo_number, customer: memo.customer_name_snapshot, createdAt: memo.created_at,
      references: memo.rga ? [{ rga: memo.rga.rga_number, po: memo.rga.original_customer_po_number_snapshot }] : [],
    }, filters));
  const page = financialPage(matching, requestedPage, pageSize);
  const context = { rga_return: href(page.page).slice(2) };

  return (
    <HistoryTable {...props} view={RGA_HISTORY_VIEWS[0]} page={page} dates={rgaHistoryDateRange(matching)}
      columns={["Credit Memo No.", "Issued to Customer", "Created Date", "RGA No.", "Original PO", "Amount", "Credit Usage"]}>
      {page.rows.map((memo) => {
        const usage = creditUsage(memo);
        const rga = memo.rga;
        const po = rga?.original_customer_po_number_snapshot;
        return (
          <tr key={memo.id}>
            <td><Link className="table-link" href={withOrderNavigation("/?module=credit-memo-document", { credit_memo: memo.id, ...context })}>{memo.credit_memo_number}</Link></td>
            <td><Link className="table-link" href={`/?customer=${memo.customer_account_id}`}>{memo.customer_name_snapshot}</Link></td>
            <td>{dateLabel(memo.created_at)}</td>
            <td>{rga ? <Link className="table-link" href={withOrderNavigation("/?module=rga-detail", { rga: rga.id, ...context })}>{rga.rga_number}</Link> : "—"}</td>
            <td>{po && rga?.sales_order_id ? <Link className="table-link" href={orderDetailHref(rga.sales_order_id)}>{po}</Link> : po ?? "—"}</td>
            <td>{money(memo.total_credit_amount)}</td>
            <td><StatusBadge tone={usage === "Fully Used" ? "good" : usage === "Partially Used" ? "primary" : "neutral"} value={usage} /></td>
          </tr>
        );
      })}
    </HistoryTable>
  );
}

async function loadReplacementProgress(supabase: HistoryClient, orderIds: string[]) {
  const [lines, shipments] = await Promise.all([
    relatedFinancialRows(orderIds, (ids, from, to) => supabase.from("sales_order_line")
      .select("sales_order_id, quantity_ordered, quantity_shipped, quantity_cancelled, quantity_cleared")
      .in("sales_order_id", ids).order("id").range(from, to)),
    relatedFinancialRows(orderIds, (ids, from, to) => supabase.from("packing_list")
      .select("sales_order_id, freight_shipment!packing_list_freight_shipment_id_fkey!inner(status)")
      .in("sales_order_id", ids).in("freight_shipment.status", ["pending", "in_progress"])
      .order("id").range(from, to)),
  ]);
  if (lines.error || shipments.error) throw new Error(lines.error?.message ?? shipments.error?.message);
  const inProgress = new Set(shipments.data?.map((row) => row.sales_order_id));
  const quantities = new Map<string, { ordered: number; required: number; shipped: number }>();
  for (const line of lines.data ?? []) {
    const totals = quantities.get(line.sales_order_id) ?? { ordered: 0, required: 0, shipped: 0 };
    totals.ordered += Number(line.quantity_ordered);
    totals.required += Math.max(0, Number(line.quantity_ordered) - Number(line.quantity_cancelled) - Number(line.quantity_cleared));
    totals.shipped += Number(line.quantity_shipped);
    quantities.set(line.sales_order_id, totals);
  }
  return (order: { id: string; status: string }) => {
    const { ordered, required, shipped } = quantities.get(order.id) ?? { ordered: 0, required: 0, shipped: 0 };
    const cancelled = ["cancelled", "void", "deleted"].includes(order.status);
    const complete = required > 0 && shipped >= required;
    const shipping = inProgress.has(order.id);
    const status = cancelled ? "Cancelled" : shipping ? "In Progress" : complete ? "Fully Shipped" : shipped > 0 ? "Partially Shipped" : "Pending Shipping";
    const tone = cancelled ? "danger" : shipping ? "primary" : complete ? "good" : "warn";
    return { ordered, status, tone } as const;
  };
}

export async function RgaReplacementHistory(props: HistoryProps) {
  const { orderId, requestedPage, filters, pageSize } = props;
  const supabase = createSupabaseAdminClient();
  const { data, error } = await financialRows((from, to) => replacementOrders(supabase, orderId)
    .order("created_at", { ascending: false }).order("id").range(from, to));
  if (error) throw new Error(error.message);
  const candidates = (data ?? []).filter((order) => (!filters.orderStatus || order.status === filters.orderStatus) &&
    matchesRgaHistory({
      number: order.sales_order_number, customer: order.customer_name_snapshot, createdAt: order.created_at,
      references: order.replacements.flatMap(({ rga }) => rga ? [{ rga: rga.rga_number, po: rga.original_customer_po_number_snapshot }] : []),
    }, filters));
  const filteredProgress = filters.shipmentStatus ? await loadReplacementProgress(supabase, candidates.map(({ id }) => id)) : undefined;
  const matching = filteredProgress ? candidates.filter((order) => filteredProgress(order).status === filters.shipmentStatus) : candidates;
  const page = financialPage(matching, requestedPage, pageSize);
  const progress = filteredProgress ?? await loadReplacementProgress(supabase, page.rows.map(({ id }) => id));
  return (
    <HistoryTable {...props} view={RGA_HISTORY_VIEWS[1]} page={page} dates={rgaHistoryDateRange(matching)}
      columns={["Replacement Order No.", "Customer", "Created Date", "Items (units)", "Shipment Status"]}>
      {page.rows.map((order) => {
        const { ordered, status, tone } = progress(order);
        return (
          <tr key={order.id}>
            <td><Link className="table-link" href={orderDetailHref(order.id)}>{order.sales_order_number}</Link></td>
            <td><Link className="table-link" href={`/?customer=${order.customer_account_id}`}>{order.customer_name_snapshot}</Link></td>
            <td>{dateLabel(order.created_at)}</td>
            <td>{numberFormatter.format(ordered)}</td>
            <td><StatusBadge tone={tone} value={status} /></td>
          </tr>
        );
      })}
    </HistoryTable>
  );
}
