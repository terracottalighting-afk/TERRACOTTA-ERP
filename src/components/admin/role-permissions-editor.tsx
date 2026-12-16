"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { permissionMode, permissionCatalog, permissionDependencyErrors, type PermissionGrants } from "@/lib/erp-permission-catalog";
import { ConfirmRemoveButton } from "@/components/ui/confirm-remove-button";
import { manageRole, type RoleFormState } from "./role-management-actions";
import { PermissionRefresh, notifyPermissionsChanged } from "./permission-refresh";
import { grantedPermissionGroups, PermissionSummary } from "./permission-summary";
import { PermissionBadge } from "./permission-badge";

export type EditableStaffRole = {
  id: string;
  name: string;
  role_code: string;
  is_system_role: boolean;
  members: {
    name: string;
    email: string;
    status: string;
    accessHref: string;
    assigned: { id: string; name: string }[];
  }[];
  grants: PermissionGrants;
};

export function RolePermissionsEditor({ roles, missingPermissions = false }: { roles: EditableStaffRole[]; missingPermissions?: boolean }) {
  const router = useRouter();
  const roleId = useSearchParams().get("role_id") ?? "";
  const [draftRoleId, setDraftRoleId] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string>();
  function selectRole(id: string) {
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("role_id", id);
    else url.searchParams.delete("role_id");
    window.history.replaceState(null, "", url);
  }
  const [removal, remove, removing] = useActionState(async (current: RoleFormState, form: FormData) => {
    const result = await manageRole(current, form);
    if (result.notice) {
      selectRole("");
      setSaveNotice(result.notice);
      notifyPermissionsChanged();
      router.refresh();
    }
    return result;
  }, {});
  // Leave role_id in the URL for Cancel, but never pass it to the creation form.
  const creating = draftRoleId === "";
  const role = creating ? undefined : roles.find(({ id }) => id === roleId);
  const systemAdmin = role?.role_code === "system_admin";
  const canDelete = role && !role.is_system_role && !["system_admin", "operations_manager", "reports_viewer"].includes(role.role_code);
  const editing = creating || (draftRoleId === role?.id && !systemAdmin);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const busy = removing || saving;
  function switchMode(next: string | null) {
    if (next !== draftRoleId && dirty && !window.confirm("Discard unsaved changes to this role?")) return false;
    if (next !== draftRoleId) setDirty(false);
    setDraftRoleId(next);
    setSaveNotice(undefined);
    return true;
  }

  useEffect(() => {
    if (!dirty) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  return <section className="staff-directory-section role-permissions" aria-labelledby="role-permissions-heading">
    <PermissionRefresh />
    <h3 id="role-permissions-heading">Roles &amp; Permissions</h3>
    {missingPermissions && <p className="form-error" role="alert">Role permissions are missing from the database. Apply the ERP role-permission migrations before saving a role.</p>}
    {saveNotice && <p className="role-save-notice" role="status">{saveNotice}</p>}
    <div className="role-review-toolbar">
      <div className="role-permissions-selector">
        <label htmlFor="role-permissions-role">Role</label>
        <select id="role-permissions-role" value={role?.id ?? ""} disabled={busy || creating} onChange={(event) => {
          if (switchMode(null)) selectRole(event.target.value);
        }}>
          <option value="">Select a role</option>
          {roles.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
        </select>
      </div>
      <button type="button" className="secondary-action" disabled={!role || busy}
        aria-pressed={Boolean(role && !editing)} onClick={() => switchMode(null)}>View Permissions</button>
      <button type="button" className="secondary-action" disabled={!role || systemAdmin || busy || missingPermissions}
        aria-pressed={Boolean(editing && role)} onClick={() => role && switchMode(role.id)}>Edit Permissions</button>
      <button type="button" className="primary-action" disabled={busy || creating || missingPermissions}
        onClick={() => switchMode("")}>+ Create Role</button>
    </div>
    {editing ? <>
      <h4>{role ? `Edit permissions for ${role.name}` : "Create New Role"}</h4>
      <RoleEditorForm key={role?.id ?? "create"} role={role} roles={roles} savingDisabled={missingPermissions}
        onDirty={setDirty} onSaving={setSaving}
        onCancel={() => switchMode(null)} onSaved={(result) => {
          if (!result.notice) return;
          if (result.roleId) selectRole(result.roleId);
          setDirty(false);
          setDraftRoleId(null);
          setSaveNotice(result.notice);
          notifyPermissionsChanged();
          router.refresh();
        }} />
    </> : <>
      {removal.error && <p className="form-error" role="alert">{removal.error}</p>}
      {role && <RoleReview role={role} />}
      {canDelete && <form className="role-delete-form" action={remove}>
        <input type="hidden" name="operation" value="remove" />
        <input type="hidden" name="roleId" value={role.id} />
        <ConfirmRemoveButton disabled={removing} label="Delete Role" confirmLabel="Delete Role" title={`Delete ${role.name}?`} message="Staff assigned this role will lose the access it grants." />
      </form>}
    </>}
  </section>;
}

function RoleReview({ role }: { role: EditableStaffRole }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const systemAdmin = role.role_code === "system_admin";
  const groups = grantedPermissionGroups(role.grants, systemAdmin);
  const entries = [...groups.values()].flat();
  const actions = entries.filter(({code})=>permissionMode(code)==="action").length;
  const writeCount = entries.filter(({ level }) => level === "write").length - actions;
  return <>
    <div className="role-review-heading">
      <div className="role-review-counts">
        <button type="button" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>Users <strong>{role.members.length}</strong></button>
        <span>Modules <strong>{groups.size}</strong></span>
        <span>Functions <strong>{entries.length}</strong></span>
        <span data-level="view">View Only <strong>{entries.length - actions - writeCount}</strong></span>
        <span data-level="write">View + Write <strong>{writeCount}</strong></span>{actions>0&&<span data-level="write">Allowed <strong>{actions}</strong></span>}
      </div>
      {systemAdmin && <p className="permission-status"><PermissionBadge level="system-admin" />Protected role with full ERP access.</p>}
      <dialog ref={dialog} className="role-members" aria-labelledby="role-members-title">
        <header>
          <h4 id="role-members-title">Users assigned to {role.name}</h4>
          <button type="button" className="secondary-action" onClick={() => dialog.current?.close()}>Close</button>
        </header>
        {role.members.length === 0 ? <p>No staff members are assigned to this role.</p> :
          <ul>{role.members.map((member) => <li key={member.accessHref}>
            <div><strong>{member.name}</strong><br />{member.email}</div>
            <div><small>Status</small>{member.status}</div>
            <div><small>Assigned roles</small>{member.assigned.map(({ name }) => name).join(", ")}</div>
            <a className="text-action" href={member.accessHref} aria-label={`Manage Access for ${member.name} (${member.email})`}>Manage Access</a>
          </li>)}</ul>}
      </dialog>
    </div>
    <section className="saved-permissions" aria-labelledby="saved-permissions-heading">
      <h4 id="saved-permissions-heading">Saved permissions</h4>
      <PermissionSummary grants={role.grants} systemAdmin={systemAdmin} />
    </section>
  </>;
}

const levels = [
  { value: "none", label: "No Access" },
  { value: "view", label: "View" },
  { value: "write", label: "View + Write" },
] as const;

const groups = [...new Set(permissionCatalog.map(({ group }) => group))];

function RoleEditorForm({ role, roles, savingDisabled, onDirty, onSaving, onCancel, onSaved }: {
  roles: EditableStaffRole[];
  onDirty: (dirty: boolean) => void; onSaving: (saving: boolean) => void;
  role?: EditableStaffRole; savingDisabled: boolean; onCancel: () => void; onSaved: (state: RoleFormState) => void;
}) {
  const [query, setQuery] = useState("");
  const [name, setName] = useState(role?.name ?? "");
  const nameField = useRef<HTMLInputElement>(null);
  const [nameTouched, setNameTouched] = useState(false);
  const trimmedName = name.trim();
  const duplicate = roles.some((other) => other.id !== role?.id && other.name.trim().toLowerCase() === trimmedName.toLowerCase());
  const nameError = !trimmedName ? "Enter a role name." : duplicate ? "An active role already has this name." : "";
  useEffect(() => {
    if (!role) nameField.current?.focus();
  }, [role]);
  const [grants, setGrants] = useState(role?.grants ?? {});
  const [state, action, pending] = useActionState(async (current: RoleFormState, form: FormData) => {
    onSaving(true);
    try {
      const result = await manageRole(current, form);
      onSaved(result);
      return result;
    } finally {
      onSaving(false);
    }
  }, {});
  const changed = name !== (role?.name ?? "") || permissionCatalog.some(({ code }) =>
    (grants[code] ?? "none") !== (role?.grants[code] ?? "none"));
  useEffect(() => onDirty(changed), [changed, onDirty]);
  const search = query.trim().toLowerCase();
  const dependencyErrors = permissionDependencyErrors(grants);
  const hasDependencies = Object.keys(dependencyErrors).length > 0;
  const matches = (item: typeof permissionCatalog[number]) =>
    [item.group, item.name, item.description].some((value) => value.toLowerCase().includes(search));

  return <form action={action} className="role-permissions-form" noValidate onSubmit={(event) => {
    if (nameError) {
      event.preventDefault();
      setNameTouched(true);
      nameField.current?.focus();
      return;
    }
    setName(trimmedName);
  }}>
      <input type="hidden" name="operation" value={role ? "save" : "create"} />
      {role && <input type="hidden" name="roleId" value={role.id} />}
      <div className="role-permissions-fields">
        <label>Role Name
          <input ref={nameField} name="name" required maxLength={100} value={name}
            aria-label="Role Name"
            aria-invalid={nameTouched && Boolean(nameError)}
            aria-describedby={nameTouched && nameError ? "role-name-error" : undefined}
            onBlur={() => setName(trimmedName)}
            onChange={(event) => setName(event.target.value)} />
          {nameTouched && nameError && <span className="form-error" id="role-name-error" role="alert">{nameError}</span>}
        </label>
        <label>Search Permissions<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      </div>
      <div role="region" aria-label="Permission catalog">
        <table className="role-permissions-table">
          <thead><tr><th scope="col">Function</th>{levels.map(({ value, label }) => <th key={value} scope="col">{value==="write"?"View + Write / Allowed":label}</th>)}</tr></thead>
          {groups.map((group) => {
            const entries = permissionCatalog.filter((item) => item.group === group);
            return <tbody key={group} hidden={!entries.some(matches)}>
              <tr><th colSpan={4} scope="rowgroup">{group}</th></tr>
              {entries.map((item) => <tr key={item.code} hidden={!matches(item)}>
                <th scope="row">
                  <span className="permission-function-name">{item.name}</span>
                  <div className="role-permissions-description">{item.description}</div>
                  {dependencyErrors[item.code] && <p className="form-error" id={`dependency-${item.code}`}>{dependencyErrors[item.code]}</p>}
                </th>
                {item.configurable ? levels.map(({ value, label }) => value!=="none" && ((value==="view" && permissionMode(item.code)==="action") || (value==="write" && permissionMode(item.code)==="view")) ? <td key={value}>—</td> : (
                  <td key={value} className="role-level">
                    <label>
                      <input type="radio" name={item.code} value={value}
                        checked={(grants[item.code] ?? "none") === value}
                        aria-label={`${item.name}, ${value==="write"&&permissionMode(item.code)==="action"?"Allowed":label}`}
                        aria-describedby={dependencyErrors[item.code] ? `dependency-${item.code}` : undefined}
                        onChange={() => setGrants((current) => ({ ...current, [item.code]: value }))} />
                      {value==="write"&&permissionMode(item.code)==="action"&&<small>Allowed</small>}
                    </label>
                  </td>
                )) : <td colSpan={3}><span className="permission-status"><PermissionBadge level="system-admin" />Protected</span></td>}
              </tr>)}
            </tbody>;
          })}
        </table>
      </div>
      {!permissionCatalog.some(matches) && <p>No permissions match your search.</p>}
      <div className="role-permissions-actions">
        <button className="primary-action" disabled={pending || savingDisabled || hasDependencies}>{pending ? "Saving…" : role ? "Save Changes" : "Create Role"}</button>
        <button type="button" className="secondary-action" disabled={pending} onClick={onCancel}>Cancel</button>
        {hasDependencies && <p className="form-error" role="status">Resolve the highlighted permission dependencies before saving.</p>}
        {state.error && <p className="form-error" role="alert">{state.error}</p>}
      </div>
    </form>;
}
