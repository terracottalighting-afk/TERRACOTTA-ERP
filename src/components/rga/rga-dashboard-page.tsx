import Link from "next/link";
import { StatusBadge } from "@/components/ui";
import { dateLabel, label, numberFormatter } from "@/lib/formatters";
import { rgaDashboardStatus, rgaDashboardView, rgaResolutionType, RGA_RESOLUTION_QUEUES, RGA_STATUS_QUEUES } from "@/lib/rga-dashboard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { withOrderNavigation } from "@/lib/order-navigation";
import { loadRgaHistoryCounts, RGA_HISTORY_VIEWS, RgaCreditMemoHistory, RgaReplacementHistory } from "@/components/rga/rga-history-list";
import { ExpandableTableRow } from "@/components/expandable-table-row";
import { FinancialListPagination, financialPage } from "@/components/financial/financial-list-pagination";
import { loadRgaResolutionRecords, RgaResolutionDetails } from "@/components/rga/rga-resolution-details";
import { RowsPerPage } from "@/components/ui/rows-per-page";
import { normalizeRowsPerPage } from "@/lib/list-pagination";
import { parseRgaHistoryFilters, rgaHistoryParams, type RgaHistorySearchParams } from "@/lib/rga-history";

async function loadRgaRows(supabase: ReturnType<typeof createSupabaseAdminClient>, orderId?: string) {
  let query = supabase.from("rga")
    .select("id, rga_number, customer_account_id, customer_name_snapshot, original_customer_po_number_snapshot, sales_order_id, request_date, requested_resolution_type, approved_resolution_type, status")
    .order("request_date", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });
  if (orderId) query = query.eq("sales_order_id", orderId);

  const batchSize = 200;
  const rows = [];
  for (let offset = 0; ; offset += batchSize) {
    const { data: rgas, error } = await query.range(offset, offset + batchSize - 1);
    if (error) throw new Error(error.message);
    if (!rgas.length) break;

    const ids = rgas.map((rga) => rga.id);
    const [replacements, creditMemos] = await Promise.all([
      supabase.from("rga_replacement_order").select("rga_id, sales_order!rga_replacement_order_sales_order_id_fkey(status)").in("rga_id", ids),
      supabase.from("credit_memo").select("rga_id").in("rga_id", ids),
    ]);
    if (replacements.error || creditMemos.error) throw new Error(replacements.error?.message ?? creditMemos.error?.message);
    const replacementStatusByRga = new Map(replacements.data?.map((link) => [link.rga_id, link.sales_order?.status]));
    const creditedRgaIds = new Set(creditMemos.data?.map((memo) => memo.rga_id));
    rows.push(...rgas.map((rga) => ({
      ...rga,
      workflowStatus: rga.status,
      status: rgaDashboardStatus(rga.status, rga.approved_resolution_type, creditedRgaIds.has(rga.id), replacementStatusByRga.get(rga.id)),
    })));
    if (rgas.length < batchSize) break;
  }
  return rows;
}

export async function RgaDashboardPage({
  createdRgaId,
  error,
  historySearchParams = {},
  notice,
  rgaOrder,
  rgaPage,
  rgaPageSize,
  rgaQuery,
  rgaResolution,
  rgaTab,
}: {
  createdRgaId?: string;
  error?: string;
  historySearchParams?: RgaHistorySearchParams;
  notice?: string;
  rgaOrder?: string;
  rgaPage?: string;
  rgaPageSize?: string;
  rgaQuery?: string;
  rgaResolution?: string;
  rgaTab?: string;
}) {
  const supabase = createSupabaseAdminClient();
  const [rows, historyCounts, { data: scopedOrder, error: scopedOrderError }] = await Promise.all([
    loadRgaRows(supabase, rgaOrder),
    loadRgaHistoryCounts(supabase, rgaOrder),
    rgaOrder
      ? supabase.from("sales_order")
          .select("id, customer_account_id, customer_name_snapshot, customer_po_number")
          .eq("id", rgaOrder)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  if (scopedOrderError) throw new Error(scopedOrderError.message);

  const { selectedQueue, selectedResolution, query, queueRows } = rgaDashboardView(rows, rgaTab, rgaResolution, rgaQuery);
  const historyView = RGA_HISTORY_VIEWS.find((view) => view.key === rgaTab);
  const visibleRows = queueRows.get(selectedQueue.key) ?? [];
  const pageSize = normalizeRowsPerPage(rgaPageSize);
  const pageSizeParam = pageSize === 10 ? undefined : String(pageSize);
  const page = financialPage(visibleRows, rgaPage, pageSize);
  const resolutionRecords = await loadRgaResolutionRecords(supabase, historyView ? [] : page.rows.map((rga) => rga.id));
  const hasFilters = Boolean(query || selectedResolution);
  const queueHref = (key: string, keepFilters = true) => {
    const params = new URLSearchParams({ module: "rga", rga_tab: key });
    if (rgaOrder) params.set("rga_order", rgaOrder);
    if (pageSizeParam) params.set("rga_page_size", pageSizeParam);
    if (keepFilters && query) params.set("rga_q", query);
    if (keepFilters && selectedResolution) params.set("rga_resolution", selectedResolution);
    return `/?${params}`;
  };
  const historyBaseHref = queueHref(historyView?.key ?? "all", false);
  const historyFilters = parseRgaHistoryFilters(historySearchParams, historyView?.statusOptions ?? {});
  const historyHref = (page: number) => withOrderNavigation(historyBaseHref, {
    ...Object.fromEntries(rgaHistoryParams(historyFilters)),
    rga_page: page > 1 ? String(page) : undefined,
  });
  const historyProps = { href: historyHref, baseHref: historyBaseHref, orderId: rgaOrder, requestedPage: rgaPage, pageSize, filters: historyFilters };
  const queuePageHref = (pageNumber: number) => withOrderNavigation(queueHref(selectedQueue.key), {
    rga_page: pageNumber > 1 ? String(pageNumber) : undefined,
  });
  const dashboardState = { rga_return: (historyView
    ? historyHref(Number(rgaPage))
    : queuePageHref(page.page)).slice(2) };
  const createHref = withOrderNavigation("/?module=create-rga", dashboardState);
  const createdRgaHref = createdRgaId && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(createdRgaId)
    ? withOrderNavigation("/?module=rga-detail", { ...dashboardState, rga: createdRgaId })
    : undefined;
  const queueGroups = [
    { id: "rga-status-queues", label: "Status queues", queues: RGA_STATUS_QUEUES },
    { id: "rga-resolution-queues", label: "Resolution work queues", queues: RGA_RESOLUTION_QUEUES },
  ];
  const emptyMessage = hasFilters ? "Try a different search or resolution type."
    : selectedQueue.key === "all" ? "No RGAs have been recorded" + (rgaOrder ? " for this order." : ".")
      : `No RGAs are in the ${selectedQueue.label} queue.`;
  const listPagination = <FinancialListPagination {...page} href={queuePageHref} noun="RGAs" />;

  return (
    <section className="dashboard-panel rga-dashboard-panel">
      {rgaOrder ? <section className="record-hero">
        <div>
          <span className="eyebrow">RGA / Returns</span>
          <h2>Order RGAs</h2>
          <p>RGAs related to this original sales order.</p>
          {scopedOrder ? (
            <p>
              <Link
                className="context-parent-link"
                href={`/?customer=${scopedOrder.customer_account_id}`}
              >
                {scopedOrder.customer_name_snapshot}
              </Link>{" "}
              | Original PO{" "}
              <Link
                className="table-link"
                href={`/?module=orders&order=${scopedOrder.id}`}
              >
                {scopedOrder.customer_po_number || "Open original order"}
              </Link>
            </p>
          ) : null}
        </div>
      </section> : null}
      {error ? <p className="form-alert">{error}</p> : null}
      {notice ? <p className="form-notice" role="status">{notice}{createdRgaHref ? <> <Link className="table-link" href={createdRgaHref}>Open created RGA</Link></> : null}</p> : null}
      <div className="rga-queue-toolbar">
        <div className="rga-queue-groups">
          {queueGroups.map(({ id, label: groupLabel, queues }) => (
            <nav aria-labelledby={id} aria-describedby={!historyView && id === "rga-resolution-queues" ? "rga-work-queue-help" : undefined} className="accounts-filter-group" key={id}>
              <h2 id={id}>{groupLabel}</h2>
              <div className="accounts-status-options">
                {queues.map((queue) => (
                  <Link aria-current={!historyView && selectedQueue.key === queue.key ? "page" : undefined} href={queueHref(queue.key)} key={queue.key}>
                    {queue.label} <span className="section-count accounts-type-count">{numberFormatter.format(queueRows.get(queue.key)?.length ?? 0)}</span>
                  </Link>
                ))}
              </div>
            </nav>
          ))}
          <nav aria-labelledby="rga-record-history" className="accounts-filter-group">
            <h2 id="rga-record-history">History</h2>
            <div className="accounts-status-options">
              {RGA_HISTORY_VIEWS.map((view) => (
                <Link aria-current={historyView?.key === view.key ? "page" : undefined} href={queueHref(view.key, false)} key={view.key}>
                  {view.label} <span className="section-count accounts-type-count">{numberFormatter.format(historyCounts[view.key])}</span>
                </Link>
              ))}
            </div>
          </nav>
        </div>
        <Link className="primary-action" href={createHref}>Create RGA from Order</Link>
      </div>
      {!historyView ? (
        <p className="rga-dashboard-note" id="rga-work-queue-help">
          Work queues show outstanding credit memo and replacement steps. Resolution Type uses the approved resolution when available and the requested resolution otherwise.
        </p>
      ) : null}
      {historyView ? (
        historyView.key === "credit-memos"
          ? <RgaCreditMemoHistory {...historyProps} />
          : <RgaReplacementHistory {...historyProps} />
      ) : <>
      <form action="/" aria-label="Filter RGAs" className="rga-dashboard-filters" key={queueHref(selectedQueue.key)} method="get">
        <input name="module" type="hidden" value="rga" />
        <input name="rga_tab" type="hidden" value={selectedQueue.key} />
        {rgaOrder ? <input name="rga_order" type="hidden" value={rgaOrder} /> : null}
        <label className="rga-dashboard-search">
          <span className="sr-only">RGA number, customer, or original PO</span>
          <input name="rga_q" type="search" placeholder="RGA number, customer, or original PO" defaultValue={query} />
        </label>
        <label>
          Resolution Type
          <select name="rga_resolution" defaultValue={selectedResolution ?? ""}>
            <option value="">All resolution types</option>
            <option value="credit">Credit</option>
            <option value="replacement">Replacement</option>
          </select>
        </label>
        <button className="secondary-action secondary-action--light" type="submit">Search</button>
        <RowsPerPage key={pageSize} name="rga_page_size" size={pageSize} />
      </form>
      {hasFilters ? (
        <div className="rga-filter-summary">
          <p role="status">
            <strong>{numberFormatter.format(visibleRows.length)}</strong> matching {visibleRows.length === 1 ? "RGA" : "RGAs"}
            {selectedQueue.key !== "all" ? ` in ${selectedQueue.label}` : ""}
          </p>
          <Link className="advanced-search-link" href={queueHref(selectedQueue.key, false)}>Clear filters</Link>
        </div>
      ) : null}
      {visibleRows.length === 0 ? (
        <>
          <section className="rga-dashboard-empty" aria-label={selectedQueue.label}>
            <p>{emptyMessage}</p>
            {selectedQueue.key !== "all" || hasFilters ? (
              <Link className="table-link" href={queueHref("all", false)}>View all RGAs</Link>
            ) : rgaOrder ? (
              <Link className="table-link" href={withOrderNavigation("/?module=rga&rga_tab=all", { rga_page_size: pageSizeParam })}>View RGAs for all orders</Link>
            ) : null}
          </section>
          {listPagination}
        </>
      ) : (
        <section className="detail-section">
          <article className="data-section">
            <div className="section-title">
              <h3>{selectedQueue.label}</h3>
              <span className="section-count">{visibleRows.length}</span>
            </div>
            <div aria-label="RGA results" className="table-wrap rga-results-table" role="region" tabIndex={0}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col" className="rga-expand-cell"><span className="sr-only">Resolution details</span></th>
                    <th>RGA No.</th>
                    <th>Customer</th>
                    <th>Original PO</th>
                    <th>Request Date</th>
                    <th>Resolution Type</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody key={dashboardState.rga_return}>
                  {page.rows.map((rga) => (
                    <ExpandableTableRow key={rga.id} columnCount={7}
                      detailLabel={`resolution details for ${rga.rga_number}`} detailsClassName="rga-resolution-row"
                      details={<RgaResolutionDetails
                        rgaId={rga.id} status={rga.workflowStatus} approvedResolution={rga.approved_resolution_type}
                        records={resolutionRecords} context={dashboardState}
                      />}
                    >
                      <td>
                        <Link
                          className="table-link"
                          href={withOrderNavigation("/?module=rga-detail", { ...dashboardState, rga: rga.id })}
                        >
                          {rga.rga_number}
                        </Link>
                      </td>
                      <td>
                        <Link
                          className="table-link"
                          href={`/?customer=${rga.customer_account_id}`}
                        >
                          {rga.customer_name_snapshot}
                        </Link>
                      </td>
                      <td>
                        {rga.sales_order_id ? (
                          <Link
                            className="table-link"
                            href={`/?module=orders&order=${rga.sales_order_id}`}
                          >
                            {rga.original_customer_po_number_snapshot ||
                              "Original order"}
                          </Link>
                        ) : (
                          rga.original_customer_po_number_snapshot || "Not set"
                        )}
                      </td>
                      <td>{dateLabel(rga.request_date)}</td>
                      <td>{label(rgaResolutionType(rga))}</td>
                      <td>
                        <StatusBadge
                          tone={
                            ["closed", "resolved"].includes(rga.status)
                              ? "neutral"
                              : rga.status === "pending_review"
                                ? "warn"
                                : "primary"
                          }
                          value={rga.status}
                        />
                      </td>
                    </ExpandableTableRow>
                  ))}
                </tbody>
              </table>
            </div>
            {listPagination}
          </article>
        </section>
      )}
      </>}
    </section>
  );
}
