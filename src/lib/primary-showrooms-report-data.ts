import "server-only";
import { productPerformanceRange } from "@/lib/product-performance";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";
import { activeShowroomCounts } from "@/lib/primary-showroom-counts";

export type PrimaryShowroomReportLocation = {
  id: string;
  name: string;
  address: string;
  status: string;
  displayCount: number;
  expirationDate: string | null;
  salesAmounts: { currency: string; amount: number }[];
};

export type PrimaryShowroomReportAccount = {
  id: string;
  name: string;
  showrooms: PrimaryShowroomReportLocation[];
};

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

export async function getPrimaryShowroomsReport(territoryId: string, expiresBy: string) {
  const db = createSupabaseUntypedAdminClient();
  const range = productPerformanceRange("1y");
  const enrollments = await paged<{
    id: string; customer_account_id: string; customer_location_id: string; program_status: string;
    current_display_count: number | string; expiration_date: string | null; enrollment_date: string;
  }>((start, end) => db.from("primary_showroom_enrollment")
    .select("id,customer_account_id,customer_location_id,program_status,current_display_count,expiration_date,enrollment_date")
    .neq("program_status", "cancelled")
    .order("id").range(start, end));
  const statusPriority = new Map(["active", "pending_renew", "suspended", "pending", "expired"].map((status, index) => [status, index]));
  const latestByLocation = new Map<string, (typeof enrollments)[number]>();
  for (const enrollment of enrollments) {
    const current = latestByLocation.get(enrollment.customer_location_id);
    if (!current || (statusPriority.get(enrollment.program_status) ?? 99) < (statusPriority.get(current.program_status) ?? 99)
      || ((statusPriority.get(enrollment.program_status) ?? 99) === (statusPriority.get(current.program_status) ?? 99)
        && enrollment.enrollment_date > current.enrollment_date)) latestByLocation.set(enrollment.customer_location_id, enrollment);
  }
  const candidateEnrollments = [...latestByLocation.values()].filter((item) => !expiresBy || (item.expiration_date !== null && item.expiration_date <= expiresBy));
  if (!candidateEnrollments.length) return { accounts: [] as PrimaryShowroomReportAccount[], from: range.from, to: range.to };

  const locationIds = [...new Set(candidateEnrollments.map((item) => item.customer_location_id))];
  const locations = new Map<string, { id: string; customer_account_id: string; location_name: string; address_line_1: string | null; address_line_2: string | null; city: string | null; state_province: string | null; postal_code: string | null; territory_id: string | null }>();
  for (const ids of chunks(locationIds)) {
    const { data, error } = await db.from("customer_location")
      .select("id,customer_account_id,location_name,address_line_1,address_line_2,city,state_province,postal_code,territory_id").in("id", ids);
    if (error) throw new Error(error.message);
    for (const location of data ?? []) locations.set(location.id, location);
  }
  const assignmentTerritories = new Map<string, Set<string>>();
  if (territoryId) {
    for (const ids of chunks(locationIds)) {
      const assignments = await paged<{ customer_location_id: string; territory_id: string | null }>((start, end) => db.from("customer_location_rep_assignment")
        .select("id,customer_location_id,territory_id").in("customer_location_id", ids).eq("status", "active").eq("coverage_role", "primary")
        .is("end_date", null).order("id").range(start, end));
      for (const assignment of assignments) {
        if (!assignment.territory_id) continue;
        const territories = assignmentTerritories.get(assignment.customer_location_id) ?? new Set<string>();
        territories.add(assignment.territory_id);
        assignmentTerritories.set(assignment.customer_location_id, territories);
      }
    }
  }
  const selectedEnrollments = candidateEnrollments.filter((item) => {
    const location = locations.get(item.customer_location_id);
    return location && (!territoryId || location.territory_id === territoryId || assignmentTerritories.get(location.id)?.has(territoryId));
  });
  if (!selectedEnrollments.length) return { accounts: [] as PrimaryShowroomReportAccount[], from: range.from, to: range.to };

  const customerIds = [...new Set(selectedEnrollments.map((item) => item.customer_account_id))];
  const customerNames = new Map<string, string>();
  for (const ids of chunks(customerIds)) {
    const { data, error } = await db.from("customer_account").select("id,name").in("id", ids);
    if (error) throw new Error(error.message);
    for (const account of data ?? []) customerNames.set(account.id, account.name);
  }

  const selectedLocationIds = [...new Set(selectedEnrollments.map((item) => item.customer_location_id))];
  const packingLists: { id: string; customer_location_id: string; sales_order_id: string }[] = [];
  for (const ids of chunks(selectedLocationIds)) {
    packingLists.push(...await paged<{ id: string; customer_location_id: string; sales_order_id: string }>((start, end) => db.from("packing_list")
      .select("id,customer_location_id,sales_order_id").in("customer_location_id", ids).in("status", ["shipped", "invoiced"])
      .gte("ship_date", range.from).lte("ship_date", range.to).order("id").range(start, end)));
  }
  const regularOrders = new Map<string, string>();
  for (const ids of chunks([...new Set(packingLists.map((item) => item.sales_order_id))])) {
    const { data, error } = await db.from("sales_order").select("id,order_type,deleted_at,currency").in("id", ids);
    if (error) throw new Error(error.message);
    for (const order of data ?? []) if (order.order_type === "regular" && !order.deleted_at) regularOrders.set(order.id, order.currency || "USD");
  }
  const regularPackingLists = packingLists.filter((item) => regularOrders.has(item.sales_order_id));
  const locationByPackingList = new Map(regularPackingLists.map((item) => [item.id, item.customer_location_id]));
  const currencyByPackingList = new Map(regularPackingLists.map((item) => [item.id, regularOrders.get(item.sales_order_id) ?? "USD"]));
  const salesByLocation = new Map<string, Map<string, number>>();
  for (const ids of chunks(regularPackingLists.map((item) => item.id))) {
    const lines = await paged<{ packing_list_id: string; line_total: number | string }>((start, end) => db.from("packing_list_line")
      .select("id,packing_list_id,line_total").in("packing_list_id", ids).order("id").range(start, end));
    for (const line of lines) {
      const locationId = locationByPackingList.get(line.packing_list_id);
      if (locationId) {
        const amounts = salesByLocation.get(locationId) ?? new Map<string, number>();
        const currency = currencyByPackingList.get(line.packing_list_id) ?? "USD";
        amounts.set(currency, (amounts.get(currency) ?? 0) + Number(line.line_total));
        salesByLocation.set(locationId, amounts);
      }
    }
  }

  const accountsById = new Map<string, PrimaryShowroomReportAccount>();
  for (const enrollment of await activeShowroomCounts(selectedEnrollments)) {
    const location = locations.get(enrollment.customer_location_id)!;
    const account = accountsById.get(enrollment.customer_account_id) ?? {
      id: enrollment.customer_account_id,
      name: customerNames.get(enrollment.customer_account_id) ?? "Unknown customer",
      showrooms: [],
    };
    const address = [location.address_line_1, location.address_line_2,
      [location.city, location.state_province].filter(Boolean).join(", "), location.postal_code].filter(Boolean).join(", ");
    account.showrooms.push({
      id: enrollment.id, name: location.location_name, address: address || "Not set",
      status: enrollment.program_status, displayCount: Number(enrollment.current_display_count ?? 0),
      expirationDate: enrollment.expiration_date,
      salesAmounts: [...(salesByLocation.get(location.id) ?? new Map<string, number>())]
        .map(([currency, amount]) => ({ currency, amount: Math.round(amount * 100) / 100 }))
        .sort((a, b) => a.currency.localeCompare(b.currency)),
    });
    accountsById.set(account.id, account);
  }
  const accounts = [...accountsById.values()].sort((a, b) => a.name.localeCompare(b.name));
  for (const account of accounts) account.showrooms.sort((a, b) => a.name.localeCompare(b.name));
  return { accounts, from: range.from, to: range.to };
}
