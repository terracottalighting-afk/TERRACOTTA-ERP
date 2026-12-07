"use client";

import { useState } from "react";

type Brand = {
  brand_id: string;
  brand_name: string;
};

export function InvoiceCommissionFields({
  brands,
  defaultOverrides,
  defaultPayable,
  defaultPercent,
  defaultReasons,
}: {
  brands: Brand[];
  defaultOverrides: Record<string, { payable: boolean; percent: number | null }>;
  defaultPayable: boolean;
  defaultPercent: number | null;
  defaultReasons: Record<string, string>;
}) {
  const [payableByBrand, setPayableByBrand] = useState<Record<string, boolean>>(
    () => Object.fromEntries(
      brands.map((brand) => [brand.brand_id, defaultOverrides[brand.brand_id]?.payable ?? defaultPayable]),
    ),
  );

  return (
    <>
      <div className="table-wrap">
        <table className="editable-table invoice-commission-table" role="table">
          <thead role="rowgroup">
            <tr role="row">
              <th role="columnheader" scope="col">Brand</th>
              <th role="columnheader" scope="col">Pay commission</th>
              <th role="columnheader" scope="col">Commission rate (%)</th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            {brands.map((brand) => (
              <tr key={brand.brand_id} role="row">
                <td role="cell">{brand.brand_name}</td>
                <td role="cell">
                  <input
                    name={`commission_payable_choice_${brand.brand_id}`}
                    type="hidden"
                    value={
                      payableByBrand[brand.brand_id] ?? defaultPayable
                        ? "true"
                        : "false"
                    }
                  />
                  <label className="inline-checkbox">
                    <input
                      checked={payableByBrand[brand.brand_id] ?? defaultPayable}
                      onChange={(event) => {
                        const checked = event.target.checked;
                        setPayableByBrand((current) => ({
                          ...current,
                          [brand.brand_id]: checked,
                        }));
                      }}
                      type="checkbox"
                    />
                    Pay commission
                  </label>
                </td>
                <td role="cell">
                  <span aria-hidden="true" className="invoice-create-cell-label">Commission rate (%)</span>
                  <input
                    aria-label={`Commission rate (%) for ${brand.brand_name}`}
                    defaultValue={defaultOverrides[brand.brand_id]?.percent ?? defaultPercent ?? 0}
                    max={100}
                    min={0}
                    name={`commission_rate_${brand.brand_id}`}
                    step="0.01"
                    type="number"
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="form-grid">
        {brands.map((brand) =>
          (payableByBrand[brand.brand_id] ?? defaultPayable) !== defaultPayable ? (
            <label className="full-width-field" key={brand.brand_id}>
              {brand.brand_name} commission decision-change note
              <textarea
                defaultValue={defaultReasons[brand.brand_id] ?? ""}
                name={`commission_change_reason_${brand.brand_id}`}
                placeholder="Explain why the Pay commission decision changed from the original order"
                required
                rows={2}
              />
            </label>
          ) : null,
        )}
      </div>
    </>
  );
}
