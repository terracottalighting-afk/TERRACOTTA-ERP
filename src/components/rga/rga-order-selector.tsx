import Link from "next/link";
import { FinancialListPagination } from "@/components/financial/financial-list-pagination";
import { RgaWorkflowPage } from "@/components/rga/rga-workflow-header";
import { dateLabel } from "@/lib/formatters";
import { listPageRange } from "@/lib/list-pagination";
import { withOrderNavigation } from "@/lib/order-navigation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

async function searchOrdersByPo(search: string, requestedPage?: string) {
  const supabase = createSupabaseAdminClient();
  // A PO is literal text, even when it contains regex or LIKE metacharacters.
  const partialPattern = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const exactPattern = "^\\s*" + partialPattern + "\\s*$";
  const eligibleOrders = (options?: { count: "exact"; head: true }) => supabase.from("sales_order")
    .select("id, sales_order_number, customer_name_snapshot, customer_po_number, order_date, eligible:rga_available_sales_order_lines!inner()", options)
    .neq("order_type", "quote");

  const { count, error: countError } = await eligibleOrders({ count: "exact", head: true }).regexIMatch("customer_po_number", partialPattern);
  if (countError) throw new Error(countError.message);
  const page = listPageRange(count ?? 0, requestedPage, 10);
  if (!page.total) {
    const { data, error } = await supabase.from("sales_order").select("id")
      .neq("order_type", "quote").regexIMatch("customer_po_number", partialPattern).limit(1);
    if (error) throw new Error(error.message);
    return { page, orders: [], hasMatchingPo: Boolean(data?.length) };
  }

  const { count: exactCount, error: exactError } = await eligibleOrders({ count: "exact", head: true }).regexIMatch("customer_po_number", exactPattern);
  if (exactError) throw new Error(exactError.message);
  const exactEnd = Math.min(exactCount ?? 0, page.total);
  // Page over exact matches first, then partial-only matches without re-reading either group.
  const sortedOrders = () => eligibleOrders().order("order_date", { ascending: false }).order("id");
  const [exact, partial] = await Promise.all([
    page.start < exactEnd
      ? sortedOrders().regexIMatch("customer_po_number", exactPattern).range(page.start, Math.min(page.end, exactEnd) - 1)
      : { data: [], error: null },
    page.end > exactEnd
      ? sortedOrders().regexIMatch("customer_po_number", partialPattern)
          .not("customer_po_number", "imatch", exactPattern).range(Math.max(0, page.start - exactEnd), page.end - exactEnd - 1)
      : { data: [], error: null },
  ]);
  if (exact.error || partial.error) throw new Error(exact.error?.message ?? partial.error?.message);
  return { page, orders: [...(exact.data ?? []), ...(partial.data ?? [])], hasMatchingPo: true };
}

export async function RgaOrderSelector({ query, requestedPage, dashboardState }: {
  query?: string;
  requestedPage?: string;
  dashboardState?: string;
}) {
  const search = typeof query === "string" ? query.trim() : "";
  const result = search ? await searchOrdersByPo(search, requestedPage) : null;

  const selectorHref = (pageNumber: number, order?: string) => withOrderNavigation("/?module=create-rga", {
    order,
    rga_return: dashboardState,
    rga_order_q: search,
    rga_order_page: pageNumber > 1 ? String(pageNumber) : undefined,
  });

  return (
    <RgaWorkflowPage context={{ rga_return: dashboardState }} title="Select an Order for RGA">
      {query === undefined ? (
        <p className="rga-dashboard-note">Enter all or part of a customer PO to find eligible orders.</p>
      ) : null}
      <form action="/" method="get" aria-label="Search orders" className="rga-dashboard-filters rga-order-search-form">
        <input name="module" type="hidden" value="create-rga" />
        {dashboardState ? <input name="rga_return" type="hidden" value={dashboardState} /> : null}
        <label className="rga-dashboard-search">
          Customer PO
          <input key={search} name="rga_order_q" type="search" defaultValue={search} />
        </label>
        <button className="secondary-action secondary-action--light" type="submit">Search</button>
        {search ? <Link className="secondary-action secondary-action--light" href={withOrderNavigation("/?module=create-rga", { rga_return: dashboardState })}>Clear search</Link> : null}
      </form>
      {result?.orders.length ? (
        <>
          <div className="table-wrap" role="region" aria-label="Eligible orders" tabIndex={0}>
            <table className="data-table">
              <thead><tr><th>Order No.</th><th>Customer</th><th>Customer PO</th><th>Order Date</th><th>Select Order</th></tr></thead>
              <tbody>
                {result.orders.map((order) => (
                  <tr key={order.id}>
                    <td>{order.sales_order_number}</td>
                    <td>{order.customer_name_snapshot}</td>
                    <td>{order.customer_po_number}</td>
                    <td>{dateLabel(order.order_date)}</td>
                    <td><Link aria-label={`Select Order ${order.sales_order_number}`} className="primary-action small-action" href={selectorHref(result.page.page, order.id)}>Select Order</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <FinancialListPagination {...result.page} noun="orders" href={selectorHref} />
        </>
      ) : query !== undefined ? (
        <p className="rga-dashboard-empty" role="status">
          {!search ? "Enter a Customer PO to search." : result?.hasMatchingPo
            ? "Orders match this Customer PO, but none have shipped items available for an RGA."
            : "No sales orders match this Customer PO. Try a shorter part of the PO number."}
        </p>
      ) : null}
    </RgaWorkflowPage>
  );
}
