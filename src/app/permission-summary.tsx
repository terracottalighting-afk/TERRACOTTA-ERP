import { permissionMode, permissionCatalog, permits, type PermissionCode, type PermissionGrants } from "@/lib/erp-permission-catalog";
import { PermissionBadge } from "./permission-badge";

export function grantedPermissionGroups(grants: PermissionGrants, systemAdmin = false) {
  const groups = new Map<string, { code: PermissionCode; name: string; level: "view" | "write" }[]>();
  for (const { code, group, name } of permissionCatalog) {
    if (!systemAdmin && !permits(grants, code, "view")) continue;
    const entries = groups.get(group) ?? [];
    entries.push({ code, name, level: permissionMode(code)!=="view" && (systemAdmin || permits(grants, code, "write")) ? "write" : "view" });
    groups.set(group, entries);
  }
  return groups;
}

export type PermissionSource = { id: string; name: string; systemAdmin: boolean; grants: PermissionGrants };

function GrantedBy({ sources, code, name, level }: {
  sources: PermissionSource[]; code: PermissionCode; name: string; level: "view" | "write";
}) {
  const contributors = sources.flatMap((role) => {
    const grant = role.systemAdmin ? permissionMode(code)==="view"?"view":"write" : role.grants[code];
    return grant && grant !== "none" ? [{ id: role.id, name: role.name, grant }] : [];
  });
  return <details className="permission-sources">
    <summary aria-label={`Granted by (${contributors.length}) — ${name}`}>Granted by ({contributors.length})</summary>
    <ul>{contributors.map((role) => <li key={role.id}>
      <span>{role.name}</span><PermissionBadge action={permissionMode(code)==="action"} level={role.grant} />
    </li>)}</ul>
    {level === "view" && contributors.some(({ grant }) => grant === "write") &&
      <p>A dependency or approval restriction limits this function to View.</p>}
  </details>;
}

export function PermissionSummary({ grants, empty = "No permissions granted.", systemAdmin = false, sources }: {
  grants: PermissionGrants; empty?: string; systemAdmin?: boolean;
  sources?: PermissionSource[];
}) {
  const groups = grantedPermissionGroups(grants, systemAdmin);
  if (!groups.size) return <p className="permission-status"><PermissionBadge level="none" />{empty}</p>;

  return <div className="permission-summary">
    {[...groups].map(([group, entries]) => <section className="permission-summary-module" key={group}>
      <h5>{group}</h5>
      <table aria-label={`${group} permissions`}>
        <tbody>{entries.map(({ code, name, level }) => <tr key={code}>
          <th scope="row" className="permission-function-name">{name}{sources && <GrantedBy sources={sources} code={code} name={name} level={level} />}</th>
          <td><PermissionBadge action={permissionMode(code)==="action"} level={level} /></td>
        </tr>)}</tbody>
      </table>
    </section>)}
  </div>;
}
