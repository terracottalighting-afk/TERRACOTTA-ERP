import { permissionCatalog, normalizeLevel, mergePermissionGrants, permissionMode } from "@/lib/erp-permission-catalog";
import { summarizeEffectiveStaffGrants } from "@/lib/staff-role-permissions";
import { grantedPermissionGroups, PermissionSummary, type PermissionSource } from "./permission-summary";

export async function EffectivePermissions({ account, sources }: {
  account: { id: string; is_active: boolean; auth_user_id: string | null; last_login_at: string | null };
  sources: PermissionSource[];
}) {
  const unavailable = !account.is_active ? "This account is inactive."
    : !account.auth_user_id ? "Sign-in is not linked."
    : !account.last_login_at ? "This employee has not completed their first sign-in." : null;
  const systemAdmin = sources.some((role) => role.systemAdmin);
  const configured = sources.map((role) => role.systemAdmin ? Object.fromEntries(permissionCatalog.map(({code})=>[code, normalizeLevel(code,"write")])) : role.grants);
  const effective = unavailable || !sources.length ? {}
    : await summarizeEffectiveStaffGrants(account.id, configured).catch(() => null);
  if (!effective) return <p role="alert">Effective permissions could not be verified. Refresh the page to retry.</p>;

  const groups = grantedPermissionGroups(effective, false);
  const entries = [...groups.values()].flat();
  const actions = entries.filter(({code})=>permissionMode(code)==="action").length;
  const writes = entries.filter(({ level }) => level === "write").length - actions;
  return <>
    <div className="role-review-counts" role="group" aria-label="Effective permission totals">
      <span>Assigned Roles <strong>{sources.length}</strong></span>
      <span>Accessible Modules <strong>{groups.size}</strong></span>
      <span>Granted Functions <strong>{entries.length}</strong></span>
      <span data-level="view">View Only <strong>{entries.length - actions - writes}</strong></span>
      <span data-level="write">View + Write <strong>{writes}</strong></span>{actions>0&&<span data-level="write">Allowed <strong>{actions}</strong></span>}
    </div>
    {unavailable && <p>{unavailable} No ERP access is currently available.</p>}
    {!sources.length ? <p>No roles are currently assigned to this staff member.</p>
      : unavailable ? <details className="configured-permissions">
        <summary>Configured role permissions (currently unavailable)</summary>
        <PermissionSummary grants={mergePermissionGrants(configured)} systemAdmin={systemAdmin} sources={sources} />
      </details>
      : <><PermissionSummary grants={effective} systemAdmin={false} sources={sources} />
        <details className="configured-permissions"><summary>Show all permissions including No Access</summary>
          {permissionCatalog.filter(item=>!entries.some(e=>e.code===item.code)).map(item=><p key={item.code}>{item.group} / {item.name} <span className="permission-badge" data-level="none">No Access</span></p>)}
        </details></>}
  </>;
}
