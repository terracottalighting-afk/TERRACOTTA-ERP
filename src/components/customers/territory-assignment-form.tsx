"use client";

import Link from "next/link";
import { useState } from "react";
import { AgencyLocalListPagination, useAgencyLocalPaging } from "@/components/customers/agency-local-paging";

export type AssignableTerritory = { id: string; territory_code: string; name: string; description: string | null };

export function TerritoryAssignmentForm({ territories, legend, description, emptyMessage, owner, returnUrl, saveAction }: {
  territories: AssignableTerritory[];
  legend: string;
  description?: string;
  emptyMessage: string;
  owner: { field: "agency_id" | "sales_rep_id"; id: string };
  returnUrl: string;
  saveAction: (formData: FormData) => void | Promise<void>;
}) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const paging = useAgencyLocalPaging();
  const search = query.trim().toLowerCase();
  const visible = territories.filter((territory) =>
    [territory.name, territory.territory_code, territory.description].some((value) => value?.toLowerCase().includes(search)));

  const page = paging.page(visible);

  return <form action={saveAction} className="customer-form">
    <input name={owner.field} type="hidden" value={owner.id} />
    {selected.map((id) => <input key={id} name="territory_ids" type="hidden" value={id} />)}
    <fieldset>
      <legend>{legend}</legend>
      {description ? <p className="fieldset-note">{description}</p> : null}
      {territories.length ? <>
        <div className="agency-territory-toolbar">
          <label>Search territories<input onChange={(event) => { setQuery(event.target.value); paging.setPageNumber(1); }} onKeyDown={(event) => {
            if (event.key === "Enter") event.preventDefault();
          }} placeholder="Name, code, or description" type="search" value={query} /></label>
          <span role="status">{selected.length} selected · {visible.length} of {territories.length} shown</span>
        </div>
        {visible.length ? <div className="territory-assignment-grid">
          {page.rows.map((territory) => <label className="checkbox-label" key={territory.id}>
            <input checked={selected.includes(territory.id)} onChange={(event) => {
              const checked = event.target.checked;
              setSelected((ids) => checked ? [...ids, territory.id] : ids.filter((id) => id !== territory.id));
            }} type="checkbox" />
            <span><strong>{territory.name}</strong><small>{territory.territory_code}{territory.description ? ` · ${territory.description}` : ""}</small></span>
          </label>)}
        </div> : <p className="fieldset-note">No territories match your search.</p>}
      </> : <p className="fieldset-note">{emptyMessage}</p>}
    </fieldset>
    <AgencyLocalListPagination noun="territories" page={page} paging={paging} />
    <div className="form-actions">
      <button className="primary-action" disabled={!selected.length} type="submit">Save Territories</button>
      <Link className="secondary-action secondary-action--light" href={returnUrl}>Cancel</Link>
    </div>
  </form>;
}
