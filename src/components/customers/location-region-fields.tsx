"use client";

import { useMemo, useState } from "react";

import { regionOptionsByCountry } from "@/lib/location-regions";

const countryOptions = [
  { code: "USA", name: "United States" },
  { code: "CAN", name: "Canada" },
  { code: "MEX", name: "Mexico" },
  { code: "CHN", name: "China" }
];

function normalizedCountryCode(countryCode: string) {
  const normalized = countryCode.trim().toUpperCase();
  if (normalized === "US") return "USA";
  if (normalized === "CA") return "CAN";
  if (normalized === "MX") return "MEX";
  return countryOptions.some((option) => option.code === normalized)
    ? normalized
    : "USA";
}

function normalizedRegionCode(countryCode: string, stateProvince: string) {
  const regionValue = stateProvince.trim();
  const regionOptions =
    regionOptionsByCountry[
      countryCode as keyof typeof regionOptionsByCountry
    ] ?? [];
  const matchedRegion = regionOptions.find(
    ([code, name]) =>
      code.toUpperCase() === regionValue.toUpperCase() ||
      name.toUpperCase() === regionValue.toUpperCase(),
  );

  return matchedRegion?.[0] ?? regionValue;
}

export function LocationRegionFields({
  defaultCountryCode = "USA",
  defaultPostalCode,
  postalLabel = "Postal Code",
  defaultStateProvince = "",
}: {
  defaultCountryCode?: string;
  defaultPostalCode?: string;
  postalLabel?: string;
  defaultStateProvince?: string;
}) {
  const [countryCode, setCountryCode] = useState(() =>
    normalizedCountryCode(defaultCountryCode),
  );
  const selectedRegionCode = normalizedRegionCode(
    countryCode,
    defaultStateProvince,
  );
  const regionOptions = useMemo(
    () => regionOptionsByCountry[countryCode as keyof typeof regionOptionsByCountry] ?? [],
    [countryCode]
  );

  return (
    <>
      <label>
        State / Province
        {regionOptions.length > 0 ? (
          <select key={countryCode} defaultValue={selectedRegionCode} name="state_province">
            <option value="">Select state / province</option>
            {regionOptions.map(([code, name]) => (
              <option key={`${countryCode}-${code}`} value={code}>
                {name}
              </option>
            ))}
          </select>
        ) : (
          <input key={countryCode} defaultValue={selectedRegionCode} name="state_province" placeholder="Enter state / province" />
        )}
      </label>
      {defaultPostalCode !== undefined ? <label>
        {postalLabel}
        <input defaultValue={defaultPostalCode} name="postal_code" />
      </label> : null}
      <label>
        Country
        <select name="country_code" onChange={(event) => setCountryCode(event.target.value)} value={countryCode}>
          {countryOptions.map((option) => (
            <option key={option.code} value={option.code}>
              {option.name}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}
