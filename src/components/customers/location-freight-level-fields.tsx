"use client";

import { useState } from "react";

type FreightLevel = {
  freeFreightAllowance: number;
  freightRatePercent: number;
  id: string;
  levelName: string;
};

export function LocationFreightLevelFields({
  defaultCustomFreightAllowance = "",
  defaultCustomFreightRate = "",
  freightLevels,
  initialFreightLevelId,
  unavailableOverride,
}: {
  defaultCustomFreightAllowance?: string;
  defaultCustomFreightRate?: string;
  freightLevels: FreightLevel[];
  initialFreightLevelId: string;
  unavailableOverride?: string;
}) {
  const [freightLevelId, setFreightLevelId] = useState(initialFreightLevelId);
  const isCustomFreightLevel = freightLevelId === "custom";

  return (
    <div className="form-grid">
      <label className="shipping-freight-selection">
        Freight Level
        <select
          aria-describedby="shipping-freight-default"
          name="location_freight_level_id"
          onChange={(event) => setFreightLevelId(event.target.value)}
          value={freightLevelId}
        >
          <option value="address_default">Use default for this address</option>
          {unavailableOverride ? <option value={initialFreightLevelId}>{unavailableOverride}</option> : null}
          {freightLevels.map((level) => (
            <option key={level.id} value={level.id}>
              {level.levelName} override · FFA ${level.freeFreightAllowance.toFixed(2)} / {level.freightRatePercent}%
            </option>
          ))}
          <option value="custom">Custom override</option>
        </select>
      </label>
      {isCustomFreightLevel ? (
        <>
          <label>
            Custom FFA Amount
            <input defaultValue={defaultCustomFreightAllowance} min="0" name="location_custom_freight_allowance_amount" required step="0.01" type="number" />
          </label>
          <label>
            Custom Freight Rate (%)
            <input defaultValue={defaultCustomFreightRate} min="0" name="location_custom_freight_rate_percent" required step="0.01" type="number" />
          </label>
        </>
      ) : null}
    </div>
  );
}
