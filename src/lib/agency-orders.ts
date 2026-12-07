export type AgencyOrderTab = "customer-orders" | "agency-orders";

export function agencyOrderAccountScope(agencyId: string, accountOwners: ReadonlyMap<string, string>) {
  const ownAccountIds = [...accountOwners]
    .filter(([, owner]) => owner === agencyId)
    .map(([id]) => id);
  return { ownAccountIds, agencyAccountIds: [...accountOwners.keys()] };
}
