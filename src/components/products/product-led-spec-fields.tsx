"use client";

import { useState } from "react";

type LedSpecField = {
  existingId: string | null;
  inputType?: "yesNo";
  key: string;
  label: string;
  showUnit?: boolean;
  unit: string;
  value: string;
};

export function ProductLedSpecFields({ fields }: { fields: LedSpecField[] }) {
  const integratedField = fields.find((field) => field.key === "integrated_led");
  const initialIntegrated = ["yes", "true", "included", "1"].includes((integratedField?.value ?? "").toLowerCase());
  const [isIntegratedLed, setIsIntegratedLed] = useState(initialIntegrated);

  return (
    <div className="form-grid">
      {fields.map((field) => {
        const isIntegratedControl = field.key === "integrated_led";
        const isDisabled = !isIntegratedControl && !isIntegratedLed;
        const isChecked = ["yes", "true", "included", "1"].includes(field.value.toLowerCase());

        return (
          <div className={field.showUnit === false ? undefined : "full-width-field"} key={field.key}>
            <input disabled={isDisabled} name="spec_fields" type="hidden" value={`${field.key}|${field.label}`} />
            {field.existingId ? <input name={`spec_id_${field.key}`} type="hidden" value={field.existingId} /> : null}
            {/* Supply the required Yes/No value for validation without updating the disabled spec. */}
            {isDisabled && field.key === "dimmable" ? <input name="spec_value_dimmable" type="hidden" value={isChecked ? "Yes" : "No"} /> : null}
            {field.inputType === "yesNo" ? (
              <label>
                {field.label}
                <select
                  defaultValue={isChecked ? "Yes" : "No"}
                  name={`spec_value_${field.key}`}
                  onChange={isIntegratedControl ? (event) => setIsIntegratedLed(event.currentTarget.value === "Yes") : undefined}
                  required
                >
                  <option value="Yes">Yes</option>
                  <option value="No">No</option>
                </select>
              </label>
            ) : field.showUnit !== false ? (
              <label>
                {field.label}
                <span className="spec-fixed-unit-field">
                  <input defaultValue={field.value} disabled={isDisabled} name={`spec_value_${field.key}`} />
                  {field.unit ? <span className="spec-unit-suffix">{field.unit}</span> : null}
                  <input disabled={isDisabled} name={`spec_unit_${field.key}`} type="hidden" value={field.unit} />
                </span>
              </label>
            ) : (
              <label>
                {field.label}
                <input defaultValue={field.value} disabled={isDisabled} name={`spec_value_${field.key}`} />
              </label>
            )}
            {field.showUnit === false ? <input name={`spec_unit_${field.key}`} type="hidden" value="" /> : null}
          </div>
        );
      })}
    </div>
  );
}
