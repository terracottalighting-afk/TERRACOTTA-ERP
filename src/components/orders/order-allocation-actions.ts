"use server";

import { requireErpPermission } from "@/lib/erp-workspace-access";

import { redirect } from "next/navigation";
import { orderDetailHref, withOrderNavigation } from "@/lib/order-navigation";
import { createSupabaseAdminClient, createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";
import { calculateReservationRelease } from "@/lib/order-allocation";
import { getOrderReservationAccess } from "@/lib/order-reservation-access";

type AllocationSnapshot = {
  orderId: string;
  lineId: string;
  warehouseId: string;
  reservedSets: number;
  awaitingAllocation: number;
  allocationCeiling: number | null;
  orderList?: string;
  returnCustomerId?: string;
};

export async function updateOrderLineAllocationHold(
  snapshot: AllocationSnapshot,
  operation: "release" | "resume",
  formData: FormData,
) {
  await requireErpPermission("orders.sales", "write", "order.edit");
  const returnHref = orderDetailHref(snapshot.orderId, snapshot.orderList, "profile", snapshot.returnCustomerId);
  if (operation !== "release" && operation !== "resume") {
    redirect(withOrderNavigation(returnHref, { error: "Select a reservation action." }));
  }
  const quantity = operation === "release" ? Number(formData.get("release_sets")) : null;
  const reason = String(formData.get("release_reason") ?? "").trim();
  if (quantity !== null && !calculateReservationRelease(snapshot.reservedSets, snapshot.awaitingAllocation, quantity)) {
    redirect(withOrderNavigation(returnHref, { error: "Enter a whole quantity up to the number of sets currently reserved." }));
  }
  if (quantity !== null && (!reason || reason.length > 500)) {
    redirect(withOrderNavigation(returnHref, { error: "Enter a release reason of 1 to 500 characters." }));
  }
  const access = await getOrderReservationAccess(createSupabaseAdminClient());
  if (access.error) redirect(withOrderNavigation(returnHref, { error: access.error }));

  const { data: eventId, error } = await createSupabaseUntypedAdminClient().rpc("manage_order_line_reservation", {
    p_order_id: snapshot.orderId,
    p_line_id: snapshot.lineId,
    p_warehouse_id: snapshot.warehouseId,
    p_expected_reserved: snapshot.reservedSets,
    p_expected_ceiling: snapshot.allocationCeiling,
    p_expected_awaiting: snapshot.awaitingAllocation,
    p_release_sets: quantity,
    p_reason: quantity === null ? null : reason,
    p_actor_user_id: access.staffId,
    p_development_test: access.developmentTest,
  });
  if (error) redirect(withOrderNavigation(returnHref, { error: error.message }));
  redirect(withOrderNavigation(returnHref, {
    notice: `reservation-event:${eventId}`,
  }));
}
