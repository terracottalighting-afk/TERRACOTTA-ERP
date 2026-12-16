"use client";

import { Fragment, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ConfirmRemoveButton } from "@/components/ui/confirm-remove-button";
import type { PermissionGrants } from "@/lib/erp-permission-catalog";
import { grantedPermissionGroups, PermissionSummary } from "./permission-summary";
import { notifyPermissionsChanged } from "./permission-refresh";
import { manageStaff, type StaffFormState } from "./staff-management-actions";

type Role = {
  id: string;
  name: string;
  userCount: number;
  assigned: boolean;
  systemAdmin: boolean;
  protectedRole: boolean;
  grants: PermissionGrants | null;
};

function Preview({ role }: { role: Role }) {
  return role.grants || role.systemAdmin
    ? <PermissionSummary grants={role.grants ?? {}} systemAdmin={role.systemAdmin} />
    : <p role="alert">Permissions could not be loaded. Refresh the page to retry.</p>;
}

function PreviewButton({ role, open, toggle }: { role: Role; open: boolean; toggle: () => void }) {
  return <button type="button" className="text-action text-action--button" aria-expanded={open}
    aria-label={`${open ? "Hide" : "View"} Permissions for ${role.name}`} onClick={toggle}>
    {open ? "Hide Permissions" : "View Permissions"}
  </button>;
}

export function EmployeeRoles({ employee, roles, editable }: {
  employee: { id: string; name: string; email: string };
  roles: Role[];
  editable: boolean;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [expanded, setExpanded] = useState<string[]>([]);
  const [preview, setPreview] = useState("");
  const [checked, setChecked] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<StaffFormState>({});
  const [dialogError, setDialogError] = useState("");
  const assigned = roles.filter((role) => role.assigned);
  const available = roles.filter((role) => !role.assigned);
  const person = `${employee.name} (${employee.email})`;
  const selected = available.filter((role) => checked.includes(role.id));

  async function submit(event: FormEvent<HTMLFormElement>, remove?: Role) {
    event.preventDefault();
    if (pending || !editable || remove?.protectedRole || (!remove && !selected.length)) return;
    const form = new FormData();
    form.set("target", employee.id);
    form.set("operation", remove ? "remove" : "assign");
    for (const role of remove ? [remove] : selected) form.append("roles", role.id);
    setResult({});
    setDialogError("");
    setPending(true);
    try {
      const response = await manageStaff({}, form);
      if (response.error) {
        if (remove) setResult(response);
        else setDialogError(response.error);
        return;
      }
      if (remove) setExpanded((ids) => ids.filter((id) => id !== remove.id));
      else dialog.current?.close();
      setResult({ notice: remove ? `${remove.name} removed.` : response.notice });
      notifyPermissionsChanged();
      router.refresh();
    } catch {
      const error = "Could not confirm the role change. Refresh before retrying.";
      if (remove) setResult({ error });
      else setDialogError(error);
    } finally {
      setPending(false);
    }
  }

  return <div className="employee-roles">
    <header>
      <h2>Assigned Roles ({assigned.length})</h2>
      <button type="button" className="primary-action" aria-haspopup="dialog"
        disabled={!editable || pending || !available.length} onClick={() => dialog.current?.showModal()}>+ Assign Role</button>
    </header>
    {result.notice && <p className="role-save-notice" role="status">{result.notice}</p>}
    {result.error && <p className="form-error" role="alert">{result.error}</p>}
    {!editable && <p>Role changes require an active account linked to sign-in.</p>}
    {assigned.length ? <table className="employee-role-table" aria-label="Assigned roles">
      <thead><tr><th scope="col">Role Name</th><th scope="col">Accessible Modules</th><th scope="col">Granted Functions</th><th scope="col">Actions</th></tr></thead>
      <tbody>{assigned.map((role) => {
        const groups = role.grants || role.systemAdmin ? grantedPermissionGroups(role.grants ?? {}, role.systemAdmin) : null;
        const open = expanded.includes(role.id);
        return <Fragment key={role.id}>
          <tr>
            <th scope="row">{role.name}</th>
            <td data-label="Accessible Modules">{groups?.size ?? "—"}</td>
            <td data-label="Granted Functions">{groups ? [...groups.values()].flat().length : "—"}</td>
            <td><div className="employee-role-actions">
              <PreviewButton role={role} open={open} toggle={() => setExpanded(open ? expanded.filter((id) => id !== role.id) : [...expanded, role.id])} />
              {role.protectedRole ? <small>Protected</small> : editable && <form onSubmit={(event) => submit(event, role)}>
                <ConfirmRemoveButton variant="text" disabled={pending} title={`Remove ${role.name}?`} confirmLabel="Remove Role"
                  message={`Remove ${role.name} from ${person}? ${assigned.length === 1
                    ? "This will leave the employee without any assigned roles."
                    : "The employee will retain access granted by their other roles."}`} />
              </form>}
            </div></td>
          </tr>
          {open && <tr><td colSpan={4}><Preview role={role} /></td></tr>}
        </Fragment>;
      })}</tbody>
    </table> : <p>No roles assigned.</p>}
    <dialog className="role-members employee-role-dialog" ref={dialog} aria-labelledby="assign-role-title"
      onCancel={(event) => { if (pending) event.preventDefault(); }}
      onClose={() => { setChecked([]); setPreview(""); setDialogError(""); }}>
      <h3 id="assign-role-title">Assign Roles</h3>
      <p>{person}</p>
      <form onSubmit={(event) => submit(event)}>
        <div className="employee-role-options">
          {available.map((role) => <div key={role.id}>
            <div className="employee-role-option">
              <label><input type="checkbox" disabled={pending} checked={checked.includes(role.id)}
                onChange={(event) => setChecked(event.target.checked ? [...checked, role.id] : checked.filter((id) => id !== role.id))} />
                {role.name}</label>
              <span>{role.userCount} {role.userCount === 1 ? "user" : "users"}</span>
              <PreviewButton role={role} open={preview === role.id} toggle={() => setPreview(preview === role.id ? "" : role.id)} />
            </div>
            {preview === role.id && <Preview role={role} />}
          </div>)}
        </div>
        {dialogError && <p className="form-error" role="alert">{dialogError}</p>}
        <div className="invite-actions">
          <button className="primary-action" disabled={pending || !editable || !selected.length}>{pending ? "Assigning…" : "Assign Selected Roles"}</button>
          <button type="button" className="secondary-action" disabled={pending} onClick={() => dialog.current?.close()}>Cancel</button>
        </div>
      </form>
    </dialog>
  </div>;
}
