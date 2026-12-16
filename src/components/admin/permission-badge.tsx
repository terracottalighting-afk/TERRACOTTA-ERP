import { permissionLevelLabels, type PermissionLevel } from "@/lib/erp-permission-catalog";

export function PermissionBadge({ level, action }: { action?:boolean; level: PermissionLevel | "system-admin" }) {
  const label = level === "system-admin" ? "System Admin" : level === "none" ? "No Access" : action ? "Allowed" : permissionLevelLabels[level];
  return <span className="permission-badge" data-level={level}>{label}</span>;
}
