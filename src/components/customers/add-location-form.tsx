import Link from "next/link";

import { LocationRegionFields } from "@/components/customers/location-region-fields";
import { LocationRoleFields } from "@/components/customers/location-role-fields";
import { ModulePlaceholder } from "@/components/ui";

type CustomerName = {
  name: string;
};

export async function AddLocationForm({
  customerId,
  error,
  loadCustomer,
  saveAction,
}: {
  customerId?: string;
  error?: string;
  loadCustomer: (customerId: string) => Promise<CustomerName>;
  saveAction: (formData: FormData) => void | Promise<void>;
}) {
  if (!customerId) {
    return (
      <ModulePlaceholder moduleName="Add Location requires a selected customer" />
    );
  }

  const customer = await loadCustomer(customerId);
  const locationsHref = `/?customer=${encodeURIComponent(customerId)}&tab=locations`;

  return (
    <section className="dashboard-panel customer-account-editor customer-location-editor">
      <header className="record-hero customer-account-editor-header">
        <div>
          <h1>Add Location</h1>
          <p>{customer.name}</p>
        </div>
      </header>

      {error ? (
        <div className="form-alert" role="alert">
          {error === "missing_required"
            ? "Location name is required."
            : decodeURIComponent(error)}
        </div>
      ) : null}

      <form action={saveAction} className="customer-form customer-account-editor-form">
        <input name="customer_id" type="hidden" value={customerId} />
        <fieldset>
          <legend>Location details</legend>
          <div className="form-grid">
            <label>
              Location Name
              <input name="location_name" required />
            </label>
            <label>
              Contact Email
              <input name="location_contact_email" type="email" />
            </label>
          </div>
        </fieldset>
        <fieldset>
          <legend>Address</legend>
          <div className="form-grid">
            <label>
              Address Line 1
              <input name="address_line_1" />
            </label>
            <label>
              Address Line 2
              <input name="address_line_2" />
            </label>
            <label>
              City
              <input name="city" />
            </label>
            <LocationRegionFields defaultPostalCode="" />
          </div>
        </fieldset>
        <fieldset>
          <legend>Location use</legend>
          <div className="form-grid checkbox-cluster">
            <LocationRoleFields requireShippingForDefault />
          </div>
        </fieldset>
        <div className="form-actions">
          <button className="primary-action" type="submit">
            Save Location
          </button>
          <Link
            className="secondary-action secondary-action--light"
            href={locationsHref}
          >
            Cancel
          </Link>
        </div>
      </form>
    </section>
  );
}
