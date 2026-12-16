"use client";

import { useEffect, useState } from "react";
import { ErpSectionTitle } from "@/components/ui/erp-section-title";

type Option = { id: string; name: string };
type Coverage = {
  territoryId: string | null;
  agencies: Option[];
  reps: (Option & { agencyId: string })[];
  territoryRepIds: string[];
};
export type CoverageLoader = (territoryId: string | null, zip: string) => Promise<Coverage>;

type Props = {
  eligible: boolean;
  zip: string;
  territories: Option[];
  loadCoverageAction: CoverageLoader;
};

export function AccountSalesFields(props: Props) {
  // Null follows the postal code. An empty string explicitly leaves the territory unassigned.
  const [choice, setChoice] = useState<string | null>(null);
  const zip = choice === null && /^\d{5}(-\d{4})?$/.test(props.zip) ? props.zip.slice(0, 5) : "";
  return (
    <fieldset>
      <legend><ErpSectionTitle title="Sales Rep &amp; Territory" help="Sales rep assignments apply to shipping addresses and showrooms." /></legend>
      <CoverageFields {...props} zip={zip} choice={choice} onChoose={setChoice} />
    </fieldset>
  );
}

function CoverageFields({ eligible, zip, territories, loadCoverageAction, choice, onChoose }: Props & {
  choice: string | null;
  onChoose: (value: string | null) => void;
}) {
  const key = JSON.stringify([choice, zip]);
  const [result, setResult] = useState<{ key: string; data?: Coverage }>();
  const [retry, setRetry] = useState(0);
  const needsLookup = eligible && !!(choice || zip);
  const current = needsLookup && result?.key === key ? result : undefined;
  const data = current?.data;
  const loading = needsLookup && !current;
  const error = current && !data ? "Could not load sales coverage." : "";
  const message = loading ? "Loading sales coverage…" : error;

  useEffect(() => {
    if (!needsLookup) return;
    let active = true;
    const timer = setTimeout(() => {
      loadCoverageAction(choice, zip).then(
        data => { if (active) setResult({ key, data }); },
        () => { if (active) setResult({ key }); },
      );
    }, zip ? 250 : 0);
    return () => { active = false; clearTimeout(timer); };
  }, [choice, key, zip, loadCoverageAction, needsLookup, retry]);

  const territory = choice ?? data?.territoryId ?? "";
  return (
    <>
      <div className="form-grid territory-fields">
        <label>
          Territory
          <select name="territory_id" disabled={!eligible} value={eligible ? territory : ""}
            ref={element => { element?.setCustomValidity(message); }}
            onChange={event => onChoose(event.target.value === "auto" ? null : event.target.value)}>
            <option value="">Not assigned</option>
            {choice !== null && <option value="auto">Use postal code</option>}
            {territories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <AgencyAndRep key={eligible ? key : "disabled"} coverage={data} eligible={eligible} />
      </div>
      {eligible && choice === null && <input type="hidden" name="territory_auto" value="1" />}
      {!eligible && <p className="coverage-note">Select Shipping address or Showroom location to assign sales coverage.</p>}
      {message && <p className="coverage-note" role="status">{message} {error &&
        <button type="button" onClick={() => { setResult(undefined); setRetry(n => n + 1); }}>Retry</button>}
      </p>}
    </>
  );
}

function AgencyAndRep({ coverage, eligible }: { coverage?: Coverage; eligible: boolean }) {
  const [agency, setAgency] = useState("");
  const [rep, setRep] = useState("");
  const agencies = coverage?.agencies ?? [];
  const single = agencies.length === 1 ? agencies[0] : null;
  const agencyId = single?.id ?? agency;
  const reps = coverage?.reps.filter(item => item.agencyId === agencyId) ?? [];
  const automatic = reps.length === 1 && coverage?.territoryRepIds.includes(reps[0].id) ? reps[0] : null;

  return (
    <>
      {coverage && <input type="hidden" name="displayed_agency_id" value={agencyId} />}
      {coverage && <input type="hidden" name="displayed_rep_id" value={automatic?.id ?? rep} />}
      <label>
        Sales Agency
        {agencies.length > 1 ? (
          <select name="sales_rep_agency_id" value={agency} onChange={event => {
            setAgency(event.target.value);
            setRep("");
          }}>
            <option value="">Not assigned</option>
            {agencies.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        ) : <input readOnly disabled={!eligible} value={single?.name ?? "Not assigned"} />}
      </label>
      <label>
        Sales Rep
        <select name="sales_rep_id" disabled={!reps.length} value={rep} onChange={event => setRep(event.target.value)}>
          <option value="">{automatic?.name ?? "Not assigned"}</option>
          {reps.filter(item => item !== automatic).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
    </>
  );
}
