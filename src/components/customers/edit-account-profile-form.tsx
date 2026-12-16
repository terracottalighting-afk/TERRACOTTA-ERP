import type { ErpEditorAction } from "@/components/ui/erp-form";
import { ModulePlaceholder } from "@/components/ui";
import { ErpCheckbox, ErpFormGrid, ErpFormPage, ErpFormSection, ErpRequiredKey } from "@/components/ui/erp-form";
import { ProfileEntryForm } from "./profile-entry-form";
import { customerProfileBillingHref } from "./customer-breadcrumb";

type CustomerAccount = {
  account_number: string | null;
  account_type_id: string;
  business_type_id: string;
  default_discount_percent: number;
  is_sales_tax_exempt: boolean;
  legal_name: string | null;
  name: string;
  state_resale_certificate_number?: string | null;
};

type SelectOption = {
  id: string;
  name: string;
};

type CustomerDashboardForAccountProfile = {
  customer: CustomerAccount;
};

export async function EditAccountProfileForm({
  accountTypeOptions,
  businessTypeOptions,
  customerId,
  error,
  loadCustomerDashboard,
  saveAction,
}: {
  accountTypeOptions: SelectOption[];
  businessTypeOptions: SelectOption[];
  customerId?: string;
  error?: string;
  loadCustomerDashboard: (
    customerId: string,
  ) => Promise<CustomerDashboardForAccountProfile>;
  saveAction: ErpEditorAction;
}) {
  if (!customerId) {
    return (
      <ModulePlaceholder moduleName="Edit Account Profile requires a selected customer" />
    );
  }

  const dashboard = await loadCustomerDashboard(customerId);
  const customer = dashboard.customer;

  const backHref = customerProfileBillingHref(customerId);

  return (
    <ErpFormPage className="profile-entry" title="Edit Account Profile"
      description={[customer.name, customer.account_number].filter(Boolean).join(" · ")}
      backHref={backHref} backLabel="Back to Customer Account">
      <ProfileEntryForm key={customerId} backHref={backHref} saveAction={saveAction} error={error}>
        <input name="customer_id" type="hidden" value={customerId} />
        <ErpRequiredKey />
        <ErpFormSection title="Account Information">
          <ErpFormGrid className="profile-fields">
            <label>
              Customer Name
              <input defaultValue={customer.name} name="name" required />
            </label>
            <label>
              Legal Name
              <input
                defaultValue={customer.legal_name ?? ""}
                name="legal_name"
              />
            </label>
            <label className="profile-type">
              Account Type
              <select
                defaultValue={customer.account_type_id}
                name="account_type_id"
                required
              >
                {accountTypeOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="profile-type">
              Business Type
              <select
                defaultValue={customer.business_type_id}
                name="business_type_id"
                required
              >
                {businessTypeOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="profile-discount">
              Default Discount %
              <input
                defaultValue={customer.default_discount_percent}
                min="0"
                name="default_discount_percent"
                step="0.01"
                type="number"
              />
            </label>
            <label>
              State Resale Certificate No.
              <input
                defaultValue={customer.state_resale_certificate_number ?? ""}
                name="state_resale_certificate_number"
              />
            </label>
            <ErpCheckbox defaultChecked={customer.is_sales_tax_exempt}
              name="is_sales_tax_exempt" label="Sales Tax Exempt" />
          </ErpFormGrid>
        </ErpFormSection>
      </ProfileEntryForm>
    </ErpFormPage>
  );
}
