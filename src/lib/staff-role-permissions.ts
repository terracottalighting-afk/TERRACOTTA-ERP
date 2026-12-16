import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { cache } from "react";
import { normalizeLevel, mergePermissionGrants, permissionCatalog, permits, type PermissionCode, type PermissionGrants } from "@/lib/erp-permission-catalog";
import { internalErpUserHasPermission } from "@/lib/internal-approval-access";

export async function findMissingRolePermissions() {
  const codes = permissionCatalog.filter(({ configurable }) => configurable).map(({ code }) => code);
  const { data, error } = await createSupabaseAdminClient().from("permission")
    .select("permission_code").in("permission_code", codes);
  if (error) throw error;
  const saved = new Set((data ?? []).map(({ permission_code }) => permission_code));
  return codes.filter((code) => !saved.has(code));
}

export async function readRoleGrants(roleIds: string[]) {
  const grantsByRole = new Map<string, PermissionGrants>();
  if (!roleIds.length) return grantsByRole;

  const codes = permissionCatalog.filter(({ configurable }) => configurable).map(({ code }) => code);
  // Keep catalog-wide previews below the default Supabase 1,000-row response limit.
  const batchSize = Math.max(1, Math.floor(1000 / codes.length));
  if (roleIds.length > batchSize) {
    for (let start = 0; start < roleIds.length; start += batchSize) {
      const batch = await readRoleGrants(roleIds.slice(start, start + batchSize));
      for (const [id, grants] of batch) grantsByRole.set(id, grants);
    }
    return grantsByRole;
  }
  const { data, error } = await createSupabaseAdminClient().from("role_permission")
    .select("role_id, permission_level, permission!inner(permission_code)")
    .in("role_id", roleIds).in("permission.permission_code", codes);
  if (error) throw error;

  for (const row of data ?? []) {
    const code = codes.find((value) => value === row.permission?.permission_code);
    if (!code || !["view", "edit", "approve_post", "admin"].includes(row.permission_level)) continue;
    if (["purchasing.vendor_po.review","purchasing.factory_qa.report.send","purchasing.container.qa_exception.approve"].includes(code) && !["approve_post","admin"].includes(row.permission_level)) continue;
    const grants = grantsByRole.get(row.role_id) ?? {};
    grants[code] = normalizeLevel(code,row.permission_level === "view" ? "view" : "write");
    grantsByRole.set(row.role_id, grants);
  }
  return grantsByRole;
}

// Two employees with identical roles may have different restrictions.
const readEffectiveGrants = cache(async (staffId: string, roleKey: string) => {
  const grants = await readRoleGrants(roleKey ? roleKey.split(",") : []);
  return summarizeEffectiveStaffGrants(staffId, [...grants.values()]);
});

export function resolveRoleGrants(staffId: string, roleIds: string[]) {
  return readEffectiveGrants(staffId, [...roleIds].sort().join(","));
}

export async function summarizeEffectiveStaffGrants(staffId: string, assignedGrants: readonly PermissionGrants[]) {
  const merged = mergePermissionGrants(assignedGrants);
  const approvalChecks: [PermissionCode, readonly string[]][] = [
    ["purchasing.vendor_po.review", ["approve_post","admin"]],
    ["purchasing.vendor_po.email", ["edit","approve_post","admin"]],
    ["order.edit", ["edit", "approve_post", "admin"]],
    ["ar.payment.post", ["approve_post", "admin"]],
    ["purchasing.container.qa_exception.approve", ["approve_post", "admin"]],
    ["purchasing.factory_qa.report.send", ["approve_post", "admin"]],
    ["purchasing.factory_qa.edit", ["edit", "approve_post", "admin"]],
  ];
  const restricted = await Promise.all(approvalChecks.filter(([code]) => permits(merged, code, "write"))
    .map(async ([code, levels]) => ({
      code,
      allowed: await internalErpUserHasPermission(createSupabaseAdminClient(), staffId, code, levels),
    })));
  for (const { code, allowed } of restricted) if (!allowed) merged[code] = normalizeLevel(code,"view");
  return merged;
}
