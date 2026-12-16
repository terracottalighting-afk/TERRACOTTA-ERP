"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { FinancialListPagination } from "@/components/financial/financial-list-pagination";
import { RowsPerPage } from "@/components/ui/rows-per-page";
import { listPageRange, normalizeRowsPerPage, requestedPageNumber } from "@/lib/list-pagination";
import { manageStaff, type StaffFormState } from "./staff-management-actions";
import { notifyPermissionsChanged } from "./permission-refresh";

type Role = { id: string; name: string };
type StaffRow = {
  id: string;
  name: string;
  email: string;
  status: string;
  roles: Role[];
  lastSignIn: string;
  href: string;
};

const emptyFilters = { query: "", status: "", role: "" };

export function StaffList({ staff, roles }: { staff: StaffRow[]; roles: Role[] }) {
  const router = useRouter();
  const searchForm = useRef<HTMLFormElement>(null);
  const [invitation, setInvitation] = useState<StaffFormState>({});
  const params = useSearchParams();
  const filters = {
    query: params.get("staff_query") ?? "",
    status: params.get("staff_status") ?? "",
    role: params.get("staff_role") ?? "",
  };
  const page = requestedPageNumber(params.get("staff_page") ?? "");
  const size = normalizeRowsPerPage(params.get("staff_size") ?? "");
  useEffect(() => {
    if (!invitation.notice) return;
    const timer = window.setTimeout(() => setInvitation((current) => ({ ...current, notice: undefined })), 6000);
    return () => window.clearTimeout(timer);
  }, [invitation.notice]);
  const statuses = [...new Set(staff.map((member) => member.status))].sort();
  const matches = staff.filter((member) =>
    (!filters.status || member.status === filters.status) &&
    (!filters.role || (filters.role === "unassigned" ? !member.roles.length : member.roles.some(({ id }) => id === filters.role))) &&
    [member.name, member.email].some((value) => value.toLowerCase().includes(filters.query.toLowerCase())));
  const invitedIndex = invitation.invitedId ? matches.findIndex(({ id }) => id === invitation.invitedId) : -1;
  const range = listPageRange(matches.length, invitedIndex < 0 ? page : Math.floor(invitedIndex / size) + 1, size);
  function listQuery(next: number, values = filters, limit = size) {
    const query = new URLSearchParams();
    if (values.query) query.set("staff_query", values.query);
    if (values.status) query.set("staff_status", values.status);
    if (values.role) query.set("staff_role", values.role);
    if (limit !== 10) query.set("staff_size", String(limit));
    if (next > 1) query.set("staff_page", String(next));
    return query.size ? "&" + query : "";
  }
  function goToPage(next: number, values = filters, limit = size) {
    setInvitation({});
    window.history.replaceState(null, "", "/?module=admin&admin_tab=users" + listQuery(next, values, limit));
  }

  return <div className="staff-list">
    <header className="section-title">
      <h2>Staff &amp; Access</h2>
      <InviteStaff roles={roles} onComplete={(result) => {
        searchForm.current?.reset();
        setInvitation(result);
        notifyPermissionsChanged();
        router.refresh();
      }} />
    </header>
    {invitation.notice && <p className="staff-invite-result" role="status">{invitation.notice}</p>}
    {invitation.warning && <p className="form-error" role="alert">{invitation.warning}</p>}
    <form key={JSON.stringify(filters)} ref={searchForm} className="staff-filters form-grid" role="search" onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      goToPage(1, { query: String(data.get("query")).trim(), status: String(data.get("status")), role: String(data.get("role")) });
    }} onReset={() => goToPage(1, emptyFilters)}>
      <label>Staff Member<input name="query" defaultValue={filters.query} type="search" placeholder="Search by name or email" /></label>
      <label>Account Status<select name="status" defaultValue={filters.status}>
        <option value="">All statuses</option>
        {statuses.map((status) => <option key={status}>{status}</option>)}
      </select></label>
      <label>Assigned Role<select name="role" defaultValue={filters.role}>
        <option value="">All roles</option>
        <option value="unassigned">No roles assigned</option>
        {roles.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select></label>
      <button className="secondary-action">Search</button>
      <button className="text-action" type="reset">Clear Filters</button>
    </form>
    <table className="staff-directory-table" aria-label="ERP staff accounts">
      <thead><tr>{["Staff Member", "Status", "Assigned Roles", "Last Sign-in", "Actions"].map((title) =>
        <th key={title} scope="col">{title}</th>)}</tr></thead>
      <tbody>{matches.slice(range.start, range.end).map((member) =>
        <tr key={member.id} data-current={member.id === invitation.invitedId || undefined}>
          <td><strong>{member.name}</strong><small>{member.email}</small></td>
          <td><span className="staff-chip" data-status={member.status}>{member.status}</span></td>
          <td data-label="Assigned Roles"><div className="staff-chips">{member.roles.length ?
            member.roles.map(({ id, name }) => <span className="staff-chip" key={id}>{name}</span>) : "No roles assigned"}</div></td>
          <td data-label="Last Sign-in">{member.lastSignIn}</td>
          <td><Link className="text-action"
            aria-label={`Manage Access for ${member.name} (${member.email})`} href={member.href + listQuery(range.page)}>Manage Access</Link></td>
        </tr>)}</tbody>
    </table>
    {!matches.length && <p className="staff-empty">No staff members match these filters.</p>}
    <FinancialListPagination {...range} noun="staff members" alwaysShowControls onPageChange={goToPage}
      pageSizeControl={<RowsPerPage size={size} onSizeChange={(next) => goToPage(1, filters, next)} />} />
  </div>;
}

function InviteStaff({ roles, onComplete }: { roles: Role[]; onComplete: (result: StaffFormState) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const name = useRef<HTMLInputElement>(null);
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const data = new FormData(event.currentTarget);
    if (!String(data.get("name") ?? "").trim()) {
      setError("Enter the staff member’s full name.");
      name.current?.focus();
      return;
    }
    submitting.current = true;
    setPending(true);
    setError("");
    try {
      const result = await manageStaff({}, data);
      if (result.error) {
        setError(result.error);
        return;
      }
      dialog.current?.close();
      onComplete(result);
    } catch {
      setError("Could not confirm the invitation. Check Staff & Access before retrying.");
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return <>
    <button type="button" className="primary-action" aria-haspopup="dialog" onClick={() => {
      dialog.current?.showModal();
      name.current?.focus();
    }}>+ Invite Staff</button>
    <dialog ref={dialog} className="role-members staff-invitation" aria-labelledby="invite-heading"
      onCancel={(event) => { if (submitting.current) event.preventDefault(); }}
      onClose={(event) => { event.currentTarget.querySelector("form")?.reset(); setError(""); }}>
      <header>
        <h3 id="invite-heading">Invite Staff</h3>
        <button type="button" aria-label="Close invitation" className="invite-close" disabled={pending} onClick={() => dialog.current?.close()}>×</button>
      </header>
      <form className="staff-invite-form" onSubmit={submit} aria-busy={pending}>
        <input type="hidden" name="operation" value="invite" />
        <label>Full Name<input ref={name} required maxLength={120} name="name" autoComplete="off" readOnly={pending} /></label>
        <label>Work Email<input required maxLength={254} name="email" type="email" autoComplete="off" readOnly={pending} /></label>
        <fieldset disabled={pending}>
          <legend>Assign Roles <span>(optional)</span></legend>
          <div className="invite-roles">
            {roles.map((role) => <label key={role.id}>
              <input type="checkbox" name="roles" value={role.id} />{role.name}
            </label>)}
            {!roles.length && <span>No roles available.</span>}
          </div>
        </fieldset>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="invite-actions">
          <button type="submit" className="primary-action" disabled={pending}>{pending ? "Sending…" : "Send Invitation"}</button>
          <button type="button" className="secondary-action" disabled={pending} onClick={() => dialog.current?.close()}>Cancel</button>
        </div>
      </form>
    </dialog>
  </>;
}
