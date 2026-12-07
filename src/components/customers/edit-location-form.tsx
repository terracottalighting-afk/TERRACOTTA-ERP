import Link from "next/link";

import { LocationRegionFields } from "@/components/customers/location-region-fields";
import { LocationRoleFields } from "@/components/customers/location-role-fields";
import { ModulePlaceholder } from "@/components/ui";
import { primaryShowroomProfileEditHref } from "@/lib/primary-showroom-navigation";

type CustomerName = {
  name: string;
};

type LocationForEdit = {
  address_line_1: string | null;
  address_line_2: string | null;
  city: string | null;
  country_code: string;
  email: string | null;
  is_billing_address?: boolean;
  is_default_ship_to: boolean;
  is_shipping_address: boolean;
  is_showroom: boolean;
  location_name: string;
  postal_code: string | null;
  state_province: string | null;
  status: string;
};

type LocationEditData = {
  coverage: {
    agencies: { id: string; name: string }[];
    reps: { agencyId: string; id: string; name: string }[];
    salesRepAgencyId: string | null;
    salesRepId: string | null;
  };
  location: LocationForEdit;
  primaryShowroom: unknown | null;
  territory: { id: string; name: string; territory_code: string } | null;
  territoryAssignmentSource: "auto" | "manual_unassigned";
  suggestedTerritory: { id: string; name: string; territory_code: string } | null;
};

export async function EditLocationForm({
  customerId,
  error,
  loadCustomer,
  loadLocation,
  locationId,
  saveAction,
  showroomEnrollmentId,
}: {
  customerId?: string;
  error?: string;
  loadCustomer: (customerId: string) => Promise<CustomerName>;
  loadLocation: (locationId: string) => Promise<LocationEditData>;
  locationId?: string;
  saveAction: (formData: FormData) => void | Promise<void>;
  showroomEnrollmentId?: string;
}) {
  if (!customerId || !locationId) {
    return (
      <ModulePlaceholder moduleName="Edit Location requires a selected customer and location" />
    );
  }

  const [customer, locationData] = await Promise.all([loadCustomer(customerId), loadLocation(locationId)]);
  const {
    location,
    coverage,
    primaryShowroom,
    suggestedTerritory,
    territory,
    territoryAssignmentSource,
  } = locationData;
  const selectableTerritory = territory ?? suggestedTerritory;
  const defaultTerritoryId = territory?.id ?? (
    territoryAssignmentSource === "manual_unassigned" ? "" : suggestedTerritory?.id ?? ""
  );
  const cancelHref = showroomEnrollmentId ? primaryShowroomProfileEditHref(customerId, showroomEnrollmentId) : `/?customer=${encodeURIComponent(customerId)}&tab=locations`;

  return (
    <section className="dashboard-panel customer-account-editor customer-location-editor">
      <header className="record-hero customer-account-editor-header">
        <div>
          <h1>Edit Location</h1>
          <p>{location.location_name} · {customer.name}</p>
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
        <input name="location_id" type="hidden" value={locationId} />
        {showroomEnrollmentId ? <input name="primary_showroom" type="hidden" value={showroomEnrollmentId} /> : null}
        <fieldset>
          <legend>Location details</legend>
          <div className="form-grid">
            <label>
              Location Name
              <input
                defaultValue={location.location_name}
                name="location_name"
                required
              />
            </label>
            <label>
              Status
              <select defaultValue={location.status} name="status">
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </label>
            <label>
              Contact Email
              <input
                defaultValue={location.email ?? ""}
                name="location_contact_email"
                type="email"
              />
            </label>
          </div>
        </fieldset>
        <fieldset>
          <legend>Address</legend>
          <div className="form-grid">
            <label>
              Address Line 1
              <input
                defaultValue={location.address_line_1 ?? ""}
                name="address_line_1"
              />
            </label>
            <label>
              Address Line 2
              <input
                defaultValue={location.address_line_2 ?? ""}
                name="address_line_2"
              />
            </label>
            <label>
              City
              <input defaultValue={location.city ?? ""} name="city" />
            </label>
            <LocationRegionFields
              defaultCountryCode={location.country_code}
              defaultPostalCode={location.postal_code ?? ""}
              defaultStateProvince={location.state_province ?? ""}
            />
          </div>
        </fieldset>
        <fieldset>
          <legend>Sales assignment</legend>
          <div className="form-grid">
            <label>
              Assigned Territory
              <select defaultValue={defaultTerritoryId} name="territory_id">
                {selectableTerritory ? (
                  <option value={selectableTerritory.id}>
                    {selectableTerritory.territory_code} - {selectableTerritory.name}
                  </option>
                ) : null}
                <option value="">Not assigned</option>
              </select>
            </label>
            <label>
              Assigned Sales Agency
              <select
                defaultValue={coverage.salesRepAgencyId ?? ""}
                name="sales_rep_agency_id"
              >
                <option value="">Not assigned</option>
                {coverage.agencies.map((agency) => (
                  <option key={agency.id} value={agency.id}>
                    {agency.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Assigned Sales Rep
              <select
                defaultValue={coverage.salesRepId ?? ""}
                name="sales_rep_id"
              >
                <option value="">Not assigned</option>
                {coverage.reps
                  .filter(
                    (rep) =>
                      !coverage.salesRepAgencyId ||
                      rep.agencyId === coverage.salesRepAgencyId,
                  )
                  .map((rep) => (
                    <option key={rep.id} value={rep.id}>
                      {rep.name}
                    </option>
                  ))}
              </select>
            </label>
          </div>
        </fieldset>
        <fieldset>
          <legend>Location use</legend>
          <div className="form-grid checkbox-cluster">
            <LocationRoleFields
              defaultBillingAddress={Boolean(location.is_billing_address)}
              defaultDefaultShipTo={location.is_default_ship_to}
              defaultPrimaryShowroom={Boolean(primaryShowroom)}
              defaultShippingAddress={location.is_shipping_address}
              defaultShowroom={location.is_showroom}
              requireShippingForDefault
            />
          </div>
          {location.is_shipping_address ? (
            <div className="customer-location-freight-link">
              <Link className="text-action" href={`/?module=edit-location-freight&customer=${customerId}&location=${locationId}`}>Edit Shipping Address Freight Level</Link>
            </div>
          ) : null}
        </fieldset>
        <div className="form-actions">
          <button className="primary-action" type="submit">
            Save Location
          </button>
          <Link
            className="secondary-action secondary-action--light"
            href={cancelHref}
          >
            Cancel
          </Link>
        </div>
      </form>
    </section>
  );
}
