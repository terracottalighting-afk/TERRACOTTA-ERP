"use client";

import Link from "next/link";
import { useState } from "react";

import { customerFreightTermsHref } from "@/components/customers/customer-breadcrumb";
import { money } from "@/lib/formatters";

type FreightLevelOption = {
  freeFreightAllowance: number;
  freightRatePercent: number;
  id: string;
  levelName: string;
};

type FreightPolicy = {
  dropship_freight_level_id?: string | null;
  dropship_freight_allowance_amount?: number | null;
  dropship_freight_rate_percent?: number | null;
  dropship_freight_terms?: string | null;
  dropship_default_ground_carrier?: string | null;
  dropship_default_ground_carrier_account_number?: string | null;
  dropship_default_ltl_carrier?: string | null;
  dropship_default_ltl_carrier_account_number?: string | null;
  dropship_is_active?: boolean | null;
  dropship_rate_percent?: number | null;
  residential_surcharge_is_active?: boolean | null;
  residential_surcharge_rate_percent?: number | null;
  freight_terms?: string | null;
  default_ground_carrier?: string | null;
  default_ground_carrier_account_number?: string | null;
  default_ltl_carrier?: string | null;
  default_ltl_carrier_account_number?: string | null;
};

function DropshipRateField({
  adminRate,
  initialRate,
  initialOverride,
  legend,
  overrideLabel,
  overrideName,
  rateLabel,
  rateName,
}: {
  adminRate: number;
  initialRate?: number | null;
  initialOverride: boolean;
  legend: string;
  overrideLabel: string;
  overrideName: string;
  rateLabel: string;
  rateName: string;
}) {
  const [overridesAdminRate, setOverridesAdminRate] = useState(initialOverride);
  const [rate, setRate] = useState(initialRate?.toString() ?? "");

  return (
    <fieldset className="dropship-override-panel">
      <legend>{legend}</legend>
      <label className="settings-toggle">
        <input checked={overridesAdminRate} name={overrideName} onChange={(event) => setOverridesAdminRate(event.target.checked)} type="checkbox" />
        {overrideLabel}
      </label>
      {overridesAdminRate ? (
        <>
          <label className="dropship-account-rate">
            {rateLabel}
            <input aria-describedby={`${rateName}-help`} min="0" name={rateName} onChange={(event) => setRate(event.target.value)} step="0.01" type="number" value={rate} />
          </label>
          <p className="fieldset-note" id={`${rateName}-help`}>Leave blank to use the admin rate of {adminRate}%.</p>
        </>
      ) : (
        <p className="fieldset-note">Using admin rate: <strong>{adminRate}%</strong></p>
      )}
    </fieldset>
  );
}

export function EditDropshipSettingsForm({
  accountFreightLevel,
  adminDropshipSettings,
  customerId,
  customerName,
  error,
  freightLevels,
  freightPolicy,
  saveAction,
}: {
  accountFreightLevel: { level_name: string; free_freight_allowance: number; freight_rate_percent: number } | null;
  adminDropshipSettings: { ratePercent: number; residentialSurchargeRatePercent: number };
  customerId: string;
  customerName: string;
  error?: string;
  freightLevels: FreightLevelOption[];
  freightPolicy: FreightPolicy | null;
  saveAction: (formData: FormData) => void | Promise<void>;
}) {
  const initialFreightLevel = freightPolicy?.dropship_freight_level_id ??
    (freightPolicy?.dropship_freight_allowance_amount !== null &&
    freightPolicy?.dropship_freight_allowance_amount !== undefined &&
    freightPolicy?.dropship_freight_rate_percent !== null &&
    freightPolicy?.dropship_freight_rate_percent !== undefined
      ? "custom"
      : "");
  const [dropshipFreightLevel, setDropshipFreightLevel] = useState(initialFreightLevel);
  const savedLevelId = freightPolicy?.dropship_freight_level_id;
  const savedLevelUnavailable = savedLevelId && !freightLevels.some((level) => level.id === savedLevelId);
  const inheritedTerms = freightPolicy?.freight_terms === "collect" ? "collect" : "prepaid";
  const defaultDropshipFreightTerms = freightPolicy?.dropship_freight_terms === "collect" || freightPolicy?.dropship_freight_terms === "prepaid"
    ? freightPolicy.dropship_freight_terms : "";
  const [dropshipFreightTerms, setDropshipFreightTerms] = useState(defaultDropshipFreightTerms);
  const effectiveTerms = dropshipFreightTerms || inheritedTerms;
  const hasAccountCollectSettings = Boolean(
    freightPolicy?.freight_terms === "collect" &&
      (freightPolicy?.default_ground_carrier ||
        freightPolicy?.default_ground_carrier_account_number ||
        freightPolicy?.default_ltl_carrier ||
        freightPolicy?.default_ltl_carrier_account_number),
  );
  const hasDropshipCollectDetails = Boolean(
    freightPolicy?.dropship_default_ground_carrier ||
    freightPolicy?.dropship_default_ground_carrier_account_number ||
    freightPolicy?.dropship_default_ltl_carrier ||
    freightPolicy?.dropship_default_ltl_carrier_account_number,
  );
  const returnHref = customerFreightTermsHref(customerId);

  return (
    <section className="dashboard-panel customer-account-editor dropship-settings-card">
      <header className="record-hero customer-account-editor-header">
        <div>
          <h1>Edit Dropship Settings</h1>
          <p>{customerName}</p>
        </div>
        <Link className="table-link" href={returnHref}>Back to Freight Terms</Link>
      </header>

      {error ? <div className="form-alert" role="alert">{error}</div> : null}
      {!freightPolicy ? (
        <p className="form-alert">
          <Link className="table-link" href={`/?module=edit-freight&customer=${customerId}`}>Set account Freight Terms</Link> before saving dropship overrides.
        </p>
      ) : null}

      <form action={saveAction} className="customer-form customer-account-editor-form">
        <input name="customer_id" type="hidden" value={customerId} />

        <DropshipRateField
          adminRate={adminDropshipSettings.ratePercent}
          initialRate={freightPolicy?.dropship_rate_percent}
          initialOverride={freightPolicy?.dropship_is_active != null || freightPolicy?.dropship_rate_percent != null}
          legend="Dropship Fee"
          overrideLabel="Override admin dropship fee rate for this account"
          overrideName="override_dropship_settings"
          rateLabel="Account Dropship Fee Rate (%)"
          rateName="dropship_rate_percent"
        />
        <DropshipRateField
          adminRate={adminDropshipSettings.residentialSurchargeRatePercent}
          initialRate={freightPolicy?.residential_surcharge_rate_percent}
          initialOverride={freightPolicy?.residential_surcharge_is_active != null || freightPolicy?.residential_surcharge_rate_percent != null}
          legend="Residential Surcharge"
          overrideLabel="Override admin residential surcharge rate for this account"
          overrideName="override_residential_surcharge"
          rateLabel="Account Residential Surcharge Rate (%)"
          rateName="residential_surcharge_rate_percent"
        />

        <fieldset className="dropship-override-panel">
          <legend>Dropship Freight Terms</legend>
          <div className="dropship-level-field">
            <label>
              Freight Terms
              <select name="dropship_freight_terms" onChange={(event) => setDropshipFreightTerms(event.target.value)} value={dropshipFreightTerms}>
                <option value="">Use account setting ({inheritedTerms === "collect" ? "Collect" : "Prepaid"})</option>
                <option value="prepaid">Override with Prepaid</option>
                <option value="collect">Override with Collect</option>
              </select>
            </label>
            <p>Customer Pickup is unavailable for dropship orders. If the account uses Customer Pickup, inherited dropship terms are Prepaid.</p>
          </div>
          {effectiveTerms === "collect" ? (
            hasAccountCollectSettings && !hasDropshipCollectDetails ? (
              <div className="collect-account-summary">
                <strong>Account Collect Carrier Details</strong>
                <span>Ground: {freightPolicy?.default_ground_carrier ?? "Not set"}{freightPolicy?.default_ground_carrier_account_number ? ` | Account ${freightPolicy.default_ground_carrier_account_number}` : ""}</span>
                <span>Truck Freight / LTL: {freightPolicy?.default_ltl_carrier ?? "Not set"}{freightPolicy?.default_ltl_carrier_account_number ? ` | Account ${freightPolicy.default_ltl_carrier_account_number}` : ""}</span>
              </div>
            ) : (
              <div className="dropship-override-fields">
                <label>
                  Ground Carrier
                  <input defaultValue={freightPolicy?.dropship_default_ground_carrier ?? ""} name="dropship_ground_collect_carrier" placeholder="Customer-provided ground carrier" />
                </label>
                <label>
                  Ground Carrier Account No.
                  <input defaultValue={freightPolicy?.dropship_default_ground_carrier_account_number ?? ""} name="dropship_ground_collect_account_number" />
                </label>
                <label>
                  Truck Freight / LTL Carrier
                  <input defaultValue={freightPolicy?.dropship_default_ltl_carrier ?? ""} name="dropship_ltl_collect_carrier" placeholder="Customer-provided Truck Freight / LTL carrier" />
                </label>
                <label>
                  Truck Freight / LTL Carrier Account No.
                  <input defaultValue={freightPolicy?.dropship_default_ltl_carrier_account_number ?? ""} name="dropship_ltl_collect_account_number" />
                </label>
              </div>
            )
          ) : null}
        </fieldset>

        <fieldset className="dropship-override-panel">
          <legend>Dropship Freight Level</legend>
          <div className="dropship-level-field">
            <label>
              Freight Level
              <select name="dropship_freight_level_id" onChange={(event) => setDropshipFreightLevel(event.target.value)} value={dropshipFreightLevel}>
                <option value="">Use account setting ({accountFreightLevel?.level_name ?? "no level configured"})</option>
                {savedLevelUnavailable ? <option value={savedLevelId}>Saved override (unavailable)</option> : null}
                {freightLevels.map((level) => (
                  <option key={level.id} value={level.id}>
                    {level.levelName} override · {money(level.freeFreightAllowance)} FFA / {level.freightRatePercent}%
                  </option>
                ))}
                <option value="custom">Custom override</option>
              </select>
            </label>
            {accountFreightLevel ? (
              <p>Inherited account level: {accountFreightLevel.level_name} · {money(accountFreightLevel.free_freight_allowance)} FFA / {accountFreightLevel.freight_rate_percent}%</p>
            ) : null}
          </div>
          {dropshipFreightLevel === "custom" ? (
            <div className="dropship-override-fields">
              <label>
                Custom FFA Amount
                <input defaultValue={freightPolicy?.dropship_freight_allowance_amount?.toString() ?? ""} min="0" name="custom_dropship_freight_allowance_amount" required step="0.01" type="number" />
              </label>
              <label>
                Custom Freight Rate (%)
                <input defaultValue={freightPolicy?.dropship_freight_rate_percent?.toString() ?? ""} min="0" name="custom_dropship_freight_rate_percent" required step="0.01" type="number" />
              </label>
            </div>
          ) : null}
        </fieldset>

        <div className="form-actions">
          <button className="primary-action" disabled={!freightPolicy} type="submit">Save Dropship Settings</button>
          <Link className="secondary-action secondary-action--light" href={returnHref}>Cancel</Link>
        </div>
      </form>
    </section>
  );
}
