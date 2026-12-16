import { VendorPurchasingDefaults } from "./vendor-purchasing-defaults";
import type { ErpEditorAction } from "@/components/ui/erp-form";
import { ErpFormGrid, ErpFormPage, ErpFormSection, ErpRequiredKey } from "@/components/ui/erp-form";
import { VendorCountryFields } from "./vendor-country-fields";
import { VendorEntryForm } from "./vendor-entry-form";

export function VendorEditor({ returnHref = "/?module=purchasing", error, saveAction }: {
  returnHref?: string;
  error?: string;
  saveAction: ErpEditorAction;
}) {
  return (
    <ErpFormPage className="create-vendor" title="Create Vendor"
      backHref={returnHref} backLabel="Back to Vendors">
      <VendorEntryForm returnHref={returnHref} error={error} saveAction={saveAction}>
        <ErpRequiredKey />
        <ErpFormSection title="Vendor Information">
          <ErpFormGrid>
            <label>Vendor Name<input name="name" required /></label>
            <label>Legal Name<input name="legal_name" /></label>
          </ErpFormGrid>
          <ErpFormGrid className="vendor-defaults">
            <VendorCountryFields />
            <label>
              Vendor Default Currency
              <select defaultValue="USD" name="currency" required>
                <option value="USD">US Dollar (USD)</option>
                <option value="CNY">Chinese Yuan (CNY)</option>
              </select>
            </label>
            <label>Payment Terms<input name="payment_terms" placeholder="Net 30 or Due on Receipt" /></label>
          </ErpFormGrid>
        </ErpFormSection>
        <VendorPurchasingDefaults />
        <ErpFormSection title="Primary Contact">
          <ErpFormGrid className="vendor-contact">
            <label>Contact Name<input name="contact_name" /></label>
            <label>Email<input name="email" type="email" /></label>
            <label>Phone<input name="phone" type="tel" /></label>
          </ErpFormGrid>
        </ErpFormSection>
        <ErpFormSection title="Vendor Address">
          <ErpFormGrid className="vendor-street">
            <label>Address Line 1<input name="address_line_1" /></label>
            <label>Address Line 2<input name="address_line_2" /></label>
          </ErpFormGrid>
          <ErpFormGrid className="vendor-locality">
            <label>City<input name="city" /></label>
            <label>State / Province<input name="state_province" /></label>
            <label>Postal Code<input name="postal_code" /></label>
            <label>Notes<textarea name="notes" rows={1} /></label>
          </ErpFormGrid>
        </ErpFormSection>
      </VendorEntryForm>
    </ErpFormPage>
  );
}
