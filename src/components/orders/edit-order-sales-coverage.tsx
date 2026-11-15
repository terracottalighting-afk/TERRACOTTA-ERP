"use client";

import { useMemo, useState } from "react";

export type CoverageTerritoryOption = {
  agencyId: string | null;
  agencyName: string | null;
  id: string;
  name: string;
};

export type CoverageSalesRepOption = {
  agency_id: string;
  agency_name: string;
  id: string;
  name: string;
};

export function EditOrderSalesCoverage({
  disabled,
  initialAgencyId,
  initialRepId,
  initialTerritoryId,
  salesRepOptions,
  territoryOptions,
}: {
  disabled: boolean;
  initialAgencyId: string | null;
  initialRepId: string | null;
  initialTerritoryId: string | null;
  salesRepOptions: CoverageSalesRepOption[];
  territoryOptions: CoverageTerritoryOption[];
}) {
  const initialTerritory = territoryOptions.find((territory) => territory.id === initialTerritoryId);
  const initialSelectedAgencyId = initialAgencyId ?? initialTerritory?.agencyId ?? null;
  const [territoryId, setTerritoryId] = useState(initialTerritoryId ?? "");
  const [salesRepSelection, setSalesRepSelection] = useState(
    initialSelectedAgencyId ? `${initialRepId ?? ""}|${initialSelectedAgencyId}` : "",
  );
  const [, selectedAgencyId = ""] = salesRepSelection.split("|");
  const selectedTerritory = territoryOptions.find((territory) => territory.id === territoryId);
  const selectedAgencyName = selectedTerritory?.agencyId === selectedAgencyId
    ? selectedTerritory.agencyName
    : salesRepOptions.find((rep) => rep.agency_id === selectedAgencyId)?.agency_name ?? null;
  const agencyReps = useMemo(
    () => salesRepOptions.filter((rep) => rep.agency_id === selectedAgencyId),
    [salesRepOptions, selectedAgencyId],
  );

  function selectTerritory(nextTerritoryId: string) {
    const territory = territoryOptions.find((option) => option.id === nextTerritoryId);
    setTerritoryId(nextTerritoryId);
    setSalesRepSelection(territory?.agencyId ? `|${territory.agencyId}` : "");
  }

  return (
    <div className="form-grid form-grid--two">
      <label>
        Territory
        <select disabled={disabled} name="territory_id" onChange={(event) => selectTerritory(event.target.value)} value={territoryId}>
          <option value="">Not assigned</option>
          {territoryOptions.map((territory) => <option key={territory.id} value={territory.id}>{territory.name}</option>)}
        </select>
      </label>
      <label>
        Sales Rep
        <select disabled={disabled || !selectedAgencyId} name="sales_rep_selection" onChange={(event) => setSalesRepSelection(event.target.value)} value={salesRepSelection}>
          {selectedAgencyId ? <option value={`|${selectedAgencyId}`}>Agency default - {selectedAgencyName ?? "Assigned agency"}</option> : <option value="">Not assigned</option>}
          {agencyReps.map((rep) => <option key={rep.id} value={`${rep.id}|${rep.agency_id}`}>{rep.name} - {rep.agency_name}</option>)}
        </select>
      </label>
    </div>
  );
}
