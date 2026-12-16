"use client";

import { useMemo, useState } from "react";

const usStates = [
  ["AL", "Alabama"], ["AK", "Alaska"], ["AZ", "Arizona"], ["AR", "Arkansas"], ["CA", "California"], ["CO", "Colorado"], ["CT", "Connecticut"], ["DE", "Delaware"], ["FL", "Florida"], ["GA", "Georgia"], ["HI", "Hawaii"], ["ID", "Idaho"], ["IL", "Illinois"], ["IN", "Indiana"], ["IA", "Iowa"], ["KS", "Kansas"], ["KY", "Kentucky"], ["LA", "Louisiana"], ["ME", "Maine"], ["MD", "Maryland"], ["MA", "Massachusetts"], ["MI", "Michigan"], ["MN", "Minnesota"], ["MS", "Mississippi"], ["MO", "Missouri"], ["MT", "Montana"], ["NE", "Nebraska"], ["NV", "Nevada"], ["NH", "New Hampshire"], ["NJ", "New Jersey"], ["NM", "New Mexico"], ["NY", "New York"], ["NC", "North Carolina"], ["ND", "North Dakota"], ["OH", "Ohio"], ["OK", "Oklahoma"], ["OR", "Oregon"], ["PA", "Pennsylvania"], ["RI", "Rhode Island"], ["SC", "South Carolina"], ["SD", "South Dakota"], ["TN", "Tennessee"], ["TX", "Texas"], ["UT", "Utah"], ["VT", "Vermont"], ["VA", "Virginia"], ["WA", "Washington"], ["WV", "West Virginia"], ["WI", "Wisconsin"], ["WY", "Wyoming"],
] as const;

export function StateProvinceAutocomplete({ defaultValue }: { defaultValue: string }) {
  const [value, setValue] = useState(defaultValue);
  const [isOpen, setIsOpen] = useState(false);
  const matches = useMemo(() => {
    const search = value.trim().toLowerCase();
    if (!search) return [];
    return usStates.filter(([code, name]) => code.toLowerCase().includes(search) || name.toLowerCase().includes(search)).slice(0, 8);
  }, [value]);

  return (
    <label className="state-province-autocomplete">
      <span>State / Province</span>
      <input
        autoComplete="address-level1"
        name="state_province"
        onBlur={() => window.setTimeout(() => setIsOpen(false), 120)}
        onChange={(event) => { setValue(event.target.value); setIsOpen(true); }}
        onFocus={() => setIsOpen(true)}
        value={value}
      />
      {isOpen && matches.length ? <div className="state-province-autocomplete__menu" role="listbox">{matches.map(([code, name]) => <button key={code} onMouseDown={(event) => { event.preventDefault(); setValue(code); setIsOpen(false); }} role="option" aria-selected={value === code} type="button"><span>{name}</span><small>{code}</small></button>)}</div> : null}
    </label>
  );
}
