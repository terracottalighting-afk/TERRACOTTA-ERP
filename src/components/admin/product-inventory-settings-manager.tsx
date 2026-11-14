export function ProductInventorySettingsManager({ error, holdUnassigned, saveAction }: {
  error?: string;
  holdUnassigned: boolean;
  saveAction: (formData: FormData) => Promise<void>;
}) {
  return <section className="product-settings-manager">
    <div className="section-title"><div><h3>Inventory</h3><p className="fieldset-note">Choose how stock without a warehouse section is treated.</p></div></div>
    {error ? <p className="form-error">{decodeURIComponent(error)}</p> : null}
    <form action={saveAction} className="customer-form">
      <fieldset><legend>Location Unassigned</legend>
        <label>Inventory status
          <select defaultValue={holdUnassigned ? "hold" : "regular"} name="unassigned_inventory_condition">
            <option value="hold">Hold — excluded from sales and allocations</option>
            <option value="regular">Regular — available for sales and allocations</option>
          </select>
        </label>
        <p className="fieldset-note">Save to apply this choice to existing and future stock at Location Unassigned. Changing to Hold requires its current allocations to be released or moved first.</p>
      </fieldset>
      <div className="form-actions"><button className="primary-action" type="submit">Save Inventory Setting</button></div>
    </form>
  </section>;
}
