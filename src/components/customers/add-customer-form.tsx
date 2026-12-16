import { ErpCheckbox, ErpFormPage, ErpFormSection, ErpFormGrid, ErpRequiredKey } from "@/components/ui/erp-form";
import type { CoverageLoader } from "./account-sales-fields";
import { AccountContactFields } from "./account-contact-fields";
import { AccountEntryForm, type AccountSaveResult } from "./account-entry-form";

import { FreightTermsFields } from "@/components/customers/customer-terms-fields";
import { LocationRegionFields } from "@/components/customers/location-region-fields";
import { LocationRoleFields } from "@/components/customers/location-role-fields";

type SelectOption = {
  id: string;
  name: string;
};


export function AddCustomerForm({
  accountsHref,
  accountTypeOptions,
  businessTypeOptions,
  error,
  freightLevels,
  loadCoverageAction,
  saveAction,
  statusOptions,
  territoryOptions,
}: {
  accountsHref: string;
  accountTypeOptions: SelectOption[];
  businessTypeOptions: SelectOption[];
  error?: string;
  freightLevels: { id: string; levelName: string; freeFreightAllowance: number; freightRatePercent: number }[];
  loadCoverageAction: CoverageLoader;
  saveAction: (formData: FormData) => Promise<AccountSaveResult>;
  statusOptions: SelectOption[];
  territoryOptions: SelectOption[];
}) {
  return (
    <ErpFormPage
      className="create-account"
      title="Create Account"
      description="Account number is generated automatically."
      backHref={accountsHref}
      backLabel="Back to Accounts"
    >

      {error ? (
        <div className="form-alert">
          {error === "missing_required"
            ? "Customer name, account type, and business type are required."
            : decodeURIComponent(error)}
        </div>
      ) : null}

      <AccountEntryForm saveAction={saveAction} accountsHref={accountsHref}
        territoryOptions={territoryOptions} loadCoverageAction={loadCoverageAction}>
        <ErpRequiredKey />
        <ErpFormSection title="Account Information">
          <ErpFormGrid columns={4} className="account-fields">
            <label className="account-wide">
              Customer Name
              <input name="name" required />
            </label>
            <label className="account-wide">
              Legal Name
              <input name="legal_name" />
            </label>
            <label>
              Account Type
              <select name="account_type_id" required>
                <option value="">Select account type</option>
                {accountTypeOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Business Type
              <select name="business_type_id" required>
                <option value="">Select business type</option>
                {businessTypeOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Status
              <select name="status" defaultValue="active">{statusOptions.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}</select>
            </label>
            <label>
              Default Discount %
              <input
                defaultValue="0"
                min="0"
                name="default_discount_percent"
                step="0.01"
                type="number"
              />
            </label>
            <label>
              Legacy Account No.
              <input name="legacy_account_id" />
            </label>
            <label className="account-wide">
              State Resale Certificate No.
              <input name="state_resale_certificate_number" />
            </label>
            <ErpCheckbox name="is_sales_tax_exempt" label="Sales Tax Exempt" />
          </ErpFormGrid>
        </ErpFormSection>

        <ErpFormSection title="Main Location / Address" help="Additional locations can be added later.">
          <ErpFormGrid className="address-fields">
            <div className="address-street">
              <label>
                Location Name
                <input
                  name="location_name"
                  placeholder="Main showroom, warehouse, billing office..."
                />
              </label>
              <label>
                Address Line 1
                <input name="address_line_1" />
              </label>
              <label>
                Address Line 2
                <input name="address_line_2" />
              </label>
            </div>
            <div className="address-locality">
              <label>
                City
                <input name="city" />
              </label>
              <LocationRegionFields defaultPostalCode="" postalLabel="ZIP / Postal Code" />
            </div>
            <div className="checkbox-cluster">
              <LocationRoleFields defaultBillingAddress defaultDefaultShipTo />
            </div>
          </ErpFormGrid>
        </ErpFormSection>

        <AccountContactFields showRoles={Boolean(error)} />

        <FreightTermsFields includePaymentTerms freightLevels={freightLevels} />
      </AccountEntryForm>
    </ErpFormPage>
  );
}
