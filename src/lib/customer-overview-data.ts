import "server-only";
import { productPerformanceRange } from "@/lib/product-performance";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";

export type CustomerOverviewGroup = {
  id: string;
  name: string;
  accounts: number;
  activeAccounts: number;
  percentOfAll: number;
};

export type CustomerOverviewData = {
  totalAccounts: number;
  activeAccounts: number;
  activePercent: number;
  accountTypes: CustomerOverviewGroup[];
  territories: CustomerOverviewGroup[];
  from: string;
  to: string;
};

async function paged<T>(load: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const rows: T[] = [];
  for (let start = 0; ; start += 1000) {
    const { data, error } = await load(start, start + 999);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if ((data ?? []).length < 1000) return rows;
  }
}

function percent(part: number, total: number) {
  return total ? Math.round((part / total) * 1000) / 10 : 0;
}

export async function getCustomerOverview(): Promise<CustomerOverviewData> {
  const db = createSupabaseUntypedAdminClient();
  const range = productPerformanceRange("1y");
  const [accounts, types, territories, locations, repAssignments, orders] = await Promise.all([
    paged<{ id: string; account_type_id: string }>((start, end) => db.from("customer_account")
      .select("id,account_type_id").order("id").range(start, end)),
    paged<{ id: string; name: string }>((start, end) => db.from("customer_account_type")
      .select("id,name").order("id").range(start, end)),
    paged<{ id: string; name: string }>((start, end) => db.from("territory")
      .select("id,name").order("id").range(start, end)),
    paged<{ id: string; customer_account_id: string; territory_id: string | null }>((start, end) => db.from("customer_location")
      .select("id,customer_account_id,territory_id").eq("status", "active").order("id").range(start, end)),
    paged<{ customer_location_id: string; territory_id: string | null }>((start, end) => db.from("customer_location_rep_assignment")
      .select("id,customer_location_id,territory_id").eq("status", "active").eq("coverage_role", "primary")
      .is("end_date", null).order("id").range(start, end)),
    paged<{ customer_account_id: string }>((start, end) => db.from("sales_order")
      .select("id,customer_account_id").gte("order_date", range.from).lte("order_date", range.to)
      .in("status", ["open", "partially_shipped", "shipped", "pending_invoicing", "partial_closed", "closed"])
      .is("deleted_at", null).order("id").range(start, end)),
  ]);

  const totalAccounts = accounts.length;
  const activeIds = new Set(orders.map((order) => order.customer_account_id));
  const activeAccounts = accounts.filter((account) => activeIds.has(account.id)).length;
  const typeCounts = new Map<string, { accounts: number; activeAccounts: number }>();
  for (const account of accounts) {
    const current = typeCounts.get(account.account_type_id) ?? { accounts: 0, activeAccounts: 0 };
    current.accounts += 1;
    if (activeIds.has(account.id)) current.activeAccounts += 1;
    typeCounts.set(account.account_type_id, current);
  }
  const accountTypes = types.map((type) => ({
    id: type.id, name: type.name,
    accounts: typeCounts.get(type.id)?.accounts ?? 0,
    activeAccounts: typeCounts.get(type.id)?.activeAccounts ?? 0,
    percentOfAll: percent(typeCounts.get(type.id)?.accounts ?? 0, totalAccounts),
  })).sort((a, b) => b.accounts - a.accounts || a.name.localeCompare(b.name));

  const primaryTerritoriesByLocation = new Map<string, Set<string>>();
  for (const assignment of repAssignments) {
    if (!assignment.territory_id) continue;
    const ids = primaryTerritoriesByLocation.get(assignment.customer_location_id) ?? new Set<string>();
    ids.add(assignment.territory_id);
    primaryTerritoriesByLocation.set(assignment.customer_location_id, ids);
  }
  const territoriesByAccount = new Map<string, Set<string>>();
  for (const location of locations) {
    const locationTerritories = primaryTerritoriesByLocation.get(location.id);
    const ids = territoriesByAccount.get(location.customer_account_id) ?? new Set<string>();
    if (locationTerritories?.size) for (const id of locationTerritories) ids.add(id);
    else if (location.territory_id) ids.add(location.territory_id);
    territoriesByAccount.set(location.customer_account_id, ids);
  }
  const territoryCounts = new Map<string, { accounts: number; activeAccounts: number }>();
  for (const account of accounts) {
    const ids = territoriesByAccount.get(account.id);
    for (const id of ids?.size ? ids : ["unassigned"]) {
      const current = territoryCounts.get(id) ?? { accounts: 0, activeAccounts: 0 };
      current.accounts += 1;
      if (activeIds.has(account.id)) current.activeAccounts += 1;
      territoryCounts.set(id, current);
    }
  }
  const territoryRows = [...territories.map((territory) => ({ id: territory.id, name: territory.name })),
    { id: "unassigned", name: "Unassigned territory" }]
    .map((territory) => ({
      ...territory,
      accounts: territoryCounts.get(territory.id)?.accounts ?? 0,
      activeAccounts: territoryCounts.get(territory.id)?.activeAccounts ?? 0,
      percentOfAll: percent(territoryCounts.get(territory.id)?.accounts ?? 0, totalAccounts),
    }))
    .sort((a, b) => b.accounts - a.accounts || a.name.localeCompare(b.name));

  return { totalAccounts, activeAccounts, activePercent: percent(activeAccounts, totalAccounts), accountTypes, territories: territoryRows, from: range.from, to: range.to };
}
