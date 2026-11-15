"use client";

import { useState } from "react";

import type { PaymentRiskSettings } from "@/lib/payment-risk";
import { StatusBadge } from "@/components/ui";

export function PaymentRiskSettingsManager({
  error,
  saveAction,
  settings,
}: {
  error?: string;
  saveAction: (formData: FormData) => void | Promise<void>;
  settings: PaymentRiskSettings;
}) {
  const [isEditing, setIsEditing] = useState(Boolean(error));
  const [minimum, medium, high, alarming] = settings.ranks;

  return (
    <section className="product-settings-manager" id="payment-risk-settings">
      <div className="section-title product-settings-title">
        <div>
          <h3>Payment Risk Rank</h3>
          <p className="fieldset-note">
            Ranks customers by average days paid after invoice due dates. Only
            fully paid invoices whose final posted payment falls inside the
            lookback period are included.
          </p>
        </div>
      </div>
      {error ? <p className="form-error">{decodeURIComponent(error)}</p> : null}
      {isEditing ? (
        <form action={saveAction} className="product-setting-editor">
          <fieldset>
            <legend>Payment Risk Settings</legend>
            <div className="form-grid">
              <label>
                Backtracking Period (Months)
                <input
                  defaultValue={settings.lookbackMonths}
                  max="120"
                  min="1"
                  name="lookback_months"
                  required
                  step="1"
                  type="number"
                />
              </label>
            </div>
            <div className="table-wrap">
              <table className="data-table payment-risk-settings-table">
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Average Payment Delay</th>
                  </tr>
                </thead>
                <tbody>
                  <RiskRankEditor
                    fromDays={0}
                    label={minimum.label}
                    maxDays={minimum.maxDelayDays as number}
                    rankKey="minimum"
                  />
                  <RiskRankEditor
                    fromDays={(minimum.maxDelayDays as number) + 1}
                    label={medium.label}
                    maxDays={medium.maxDelayDays as number}
                    rankKey="medium"
                  />
                  <RiskRankEditor
                    fromDays={(medium.maxDelayDays as number) + 1}
                    label={high.label}
                    maxDays={high.maxDelayDays as number}
                    rankKey="high"
                  />
                  <tr>
                    <td>
                      <input
                        aria-label="Alarming rank name"
                        defaultValue={alarming.label}
                        name="alarming_label"
                        required
                      />
                    </td>
                    <td>Over {high.maxDelayDays} days</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </fieldset>
          <div className="form-actions">
            <button className="primary-action" type="submit">
              Save Payment Risk Settings
            </button>
            <button
              className="secondary-action secondary-action--light"
              onClick={() => setIsEditing(false)}
              type="button"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Lookback</th>
                <th>Rank</th>
                <th>Average Payment Delay</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {settings.ranks.map((rank, index) => (
                <tr key={rank.key}>
                  {index === 0 ? (
                    <td rowSpan={settings.ranks.length}>
                      <strong>{settings.lookbackMonths} months</strong>
                    </td>
                  ) : null}
                  <td>
                    <strong>{rank.label}</strong>
                  </td>
                  <td>
                    {index === 0
                      ? `0–${rank.maxDelayDays} days`
                      : rank.maxDelayDays === null
                        ? `Over ${settings.ranks[index - 1].maxDelayDays} days`
                        : `${(settings.ranks[index - 1].maxDelayDays as number) + 1}–${rank.maxDelayDays} days`}
                  </td>
                  {index === 0 ? (
                    <>
                      <td rowSpan={settings.ranks.length}>
                        <StatusBadge tone="good" value="Active" />
                      </td>
                      <td rowSpan={settings.ranks.length}>
                        <button
                          className="text-action text-action--button"
                          onClick={() => setIsEditing(true)}
                          type="button"
                        >
                          Edit
                        </button>
                      </td>
                    </>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function RiskRankEditor({
  fromDays,
  label,
  maxDays,
  rankKey,
}: {
  fromDays: number;
  label: string;
  maxDays: number;
  rankKey: "minimum" | "medium" | "high";
}) {
  return (
    <tr>
      <td>
        <input
          aria-label={`${rankKey} rank name`}
          defaultValue={label}
          name={`${rankKey}_label`}
          required
        />
      </td>
      <td className="payment-risk-range-editor">
        <span>{fromDays} to</span>
        <input
          aria-label={`${rankKey} maximum delay days`}
          defaultValue={maxDays}
          min={fromDays}
          name={`${rankKey}_max_days`}
          required
          step="1"
          type="number"
        />
        <span>days</span>
      </td>
    </tr>
  );
}

