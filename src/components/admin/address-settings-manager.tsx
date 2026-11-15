import type { AddressCountry } from "@/lib/address-region-settings";

export function AddressSettingsManager({ countries, error, saveAction }: { countries: AddressCountry[]; error?: string; saveAction: (formData: FormData) => Promise<void> }) {
  return (
    <section className="section-stack" id="country-settings">
      <div className="section-title"><div><h3>Countries and States / Provinces</h3><p>These options are used by shipping and billing address forms.</p></div></div>
      {error ? <p className="form-error">{decodeURIComponent(error)}</p> : null}
      <form action={saveAction} className="form-stack">
        <input name="country_codes" type="hidden" value={countries.map((country) => country.code).join(",")} />
        {countries.map((country) => (
          <fieldset key={country.code}>
            <legend>{country.name}</legend>
            <div className="form-grid form-grid--two">
              <label>Country Code<input name={`country_code_${country.code}`} readOnly value={country.code} /></label>
              <label>Country Name<input defaultValue={country.name} name={`country_name_${country.code}`} required /></label>
              <label>Status<select defaultValue={country.isActive ? "active" : "inactive"} name={`country_status_${country.code}`}><option value="active">Active</option><option value="inactive">Inactive</option></select></label>
              <label className="full-width-field">States / Provinces<textarea defaultValue={country.regions.map((region) => `${region.code} | ${region.name}`).join("\n")} name={`country_regions_${country.code}`} rows={Math.min(12, Math.max(4, country.regions.length))} /><span>Enter one per line as CODE | Name.</span></label>
            </div>
          </fieldset>
        ))}
        <fieldset><legend>Add Country</legend><div className="form-grid form-grid--two"><label>Country Code<input maxLength={3} name="new_country_code" placeholder="For example, GBR" /></label><label>Country Name<input name="new_country_name" placeholder="For example, United Kingdom" /></label><label className="full-width-field">States / Provinces<textarea name="new_country_regions" placeholder={'ENG | England\nSCT | Scotland'} rows={4} /></label></div></fieldset>
        <div className="form-actions"><button className="primary-action" type="submit">Save Address Settings</button></div>
      </form>
    </section>
  );
}
