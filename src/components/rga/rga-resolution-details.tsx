import { shipmentTrackingReference } from "@/lib/order-shipping-policy";
import Link from "next/link";
import { StatusBadge } from "@/components/ui";
import { relatedFinancialRows } from "@/lib/financial-rows";
import { dateLabel, label, money } from "@/lib/formatters";
import { orderDetailHref, withOrderNavigation } from "@/lib/order-navigation";
import { rgaResolutionMessage } from "@/lib/rga-dashboard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { RgaWorkflowContext } from "@/lib/rga-workflow-navigation";

export async function loadRgaResolutionRecords(supabase: ReturnType<typeof createSupabaseAdminClient>, rgaIds: string[]) {
  const [memos, replacements] = await Promise.all([
    relatedFinancialRows(rgaIds, (ids, from, to) => supabase.from("credit_memo")
      .select("id, rga_id, credit_memo_number, issue_date, total_credit_amount, status")
      .in("rga_id", ids).order("issue_date", { ascending: false }).order("id").range(from, to)),
    relatedFinancialRows(rgaIds, (ids, from, to) => supabase.from("rga_replacement_order")
      .select("id, rga_id, sales_order_id, status, shipped_date, tracking_number, order:sales_order!rga_replacement_order_sales_order_id_fkey(sales_order_number,status)")
      .in("rga_id", ids).order("created_at", { ascending: false }).order("id").range(from, to)),
  ]);
  if (memos.error || replacements.error) throw new Error(memos.error?.message ?? replacements.error?.message);

  const orderIds = [...new Set((replacements.data ?? []).map((replacement) => replacement.sales_order_id))];
  const packingLists = await relatedFinancialRows(orderIds, (ids, from, to) => supabase.from("packing_list")
    .select("id, sales_order_id, packing_list_number, ship_date, status, carrier_snapshot, tracking_number, shipment:freight_shipment!packing_list_freight_shipment_id_fkey(ship_date,carrier,shipping_type,master_tracking_number,pro_number,bol_number,status)")
    .in("sales_order_id", ids).order("ship_date", { nullsFirst: false }).order("id").range(from, to));
  if (packingLists.error) throw new Error(packingLists.error.message);
  return { memos: memos.data ?? [], replacements: replacements.data ?? [], packingLists: packingLists.data ?? [] };
}

type ResolutionRecords = Awaited<ReturnType<typeof loadRgaResolutionRecords>>;
type PackingList = ResolutionRecords["packingLists"][number];

function packingListHasShipped(packingList: PackingList) {
  return packingList.status !== "cancelled" && (
    ["shipped", "invoiced"].includes(packingList.status) ||
    ["shipped", "delivered"].includes(packingList.shipment?.status ?? "")
  );
}

export function RgaResolutionDetails({ rgaId, status, approvedResolution, records, context, showApprovedResolution = true }: {
  rgaId: string;
  status: string;
  approvedResolution: "credit" | "replacement" | null;
  records: ResolutionRecords;
  context: RgaWorkflowContext;
  showApprovedResolution?: boolean;
}) {
  const memos = records.memos.filter((memo) => memo.rga_id === rgaId);
  const replacements = records.replacements.filter((replacement) => replacement.rga_id === rgaId).map((replacement) => {
    const packingLists = records.packingLists.filter((list) => list.sales_order_id === replacement.sales_order_id);
    const cancelled = replacement.status === "cancelled" || ["cancelled", "void", "deleted"].includes(replacement.order?.status ?? "");
    const hasShipped = Boolean(replacement.shipped_date)
      || ["partially_shipped", "shipped"].includes(replacement.status)
      || ["partially_shipped", "shipped"].includes(replacement.order?.status ?? "")
      || packingLists.some(packingListHasShipped);
    return { ...replacement, packingLists, cancelled, hasShipped };
  });
  const activeReplacements = replacements.filter((replacement) => replacement.order && !replacement.cancelled);
  const message = rgaResolutionMessage(status, approvedResolution, {
    hasIssuedMemo: memos.some((memo) => ["posted", "partially_applied", "fully_applied"].includes(memo.status)),
    hasReplacementOrder: activeReplacements.length > 0,
    awaitingShipment: activeReplacements.some((replacement) => !replacement.hasShipped),
  });

  return (
    <div className="rga-resolution-panel">
      {showApprovedResolution ? <p className="rga-resolution-title">Approved resolution <strong>{approvedResolution ? label(approvedResolution) : "Not approved"}</strong></p> : null}
      {message ? <p className="rga-resolution-message">{message}</p> : null}
      {memos.length ? (
        <ul aria-label="Linked credit memos" className="rga-resolution-records">
          {memos.map((memo) => (
            <li key={memo.id} className="rga-resolution-record">
              <dl className="rga-resolution-facts">
                <div><dt>Credit Memo</dt><dd><Link className="table-link" href={withOrderNavigation("/?module=credit-memo-document", { credit_memo: memo.id, ...context })}>{memo.credit_memo_number}</Link></dd></div>
                <div><dt>Issue Date</dt><dd>{dateLabel(memo.issue_date)}</dd></div>
                <div><dt>Amount</dt><dd>{money(memo.total_credit_amount)}</dd></div>
                <div><dt>Status</dt><dd><StatusBadge tone={memo.status === "void" ? "danger" : "neutral"} value={memo.status} /></dd></div>
              </dl>
            </li>
          ))}
        </ul>
      ) : null}
      {replacements.length ? (
        <ul aria-label="Linked replacement orders" className="rga-resolution-records">
          {replacements.map((replacement) => (
            <li key={replacement.id} className="rga-resolution-record">
              <dl className="rga-resolution-facts">
                <div><dt>Replacement Order</dt><dd><Link className="table-link" href={orderDetailHref(replacement.sales_order_id)}>{replacement.order?.sales_order_number ?? "Open replacement order"}</Link></dd></div>
                <div><dt>Order Status</dt><dd><StatusBadge tone={replacement.cancelled ? "danger" : "neutral"} value={replacement.cancelled ? "Cancelled" : replacement.order?.status ?? replacement.status} /></dd></div>
              </dl>
              {replacement.packingLists.length ? (
                <ul aria-label="Packing lists" className="rga-resolution-records">
                  {replacement.packingLists.map((packingList) => (
                    <li key={packingList.id}>
                      <dl className="rga-resolution-facts">
                        <div><dt>Packing List</dt><dd><Link className="table-link" href={`/?module=packing-list-document&packing_list=${packingList.id}`}>{packingList.packing_list_number}</Link></dd></div>
                        <div><dt>Shipped Date</dt><dd>{packingListHasShipped(packingList) ? dateLabel(packingList.ship_date ?? packingList.shipment?.ship_date) : "—"}</dd></div>
                        <div><dt>Carrier</dt><dd>{packingList.shipment?.carrier?.trim() || packingList.carrier_snapshot?.trim() || "—"}</dd></div>
                        <div><dt>Tracking</dt><dd>{shipmentTrackingReference(packingList.shipment ?? {})?.value || packingList.tracking_number?.trim() || "—"}</dd></div>
                      </dl>
                    </li>
                  ))}
                </ul>
              ) : replacement.shipped_date || replacement.tracking_number ? (
                <dl className="rga-resolution-facts">
                  <div><dt>Shipped Date</dt><dd>{dateLabel(replacement.shipped_date)}</dd></div>
                  <div><dt>Tracking</dt><dd>{replacement.tracking_number || "—"}</dd></div>
                </dl>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
