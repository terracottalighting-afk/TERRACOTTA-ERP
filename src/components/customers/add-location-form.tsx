import { ModulePlaceholder } from "@/components/ui";
import { ErpFormGrid, ErpFormPage, ErpFormSection, ErpRequiredKey } from "@/components/ui/erp-form";
import { LocationEntryForm, type LocationSaveAction } from "./location-entry-form";
import { LocationRegionFields } from "./location-region-fields";
import { LocationRoleFields } from "./location-role-fields";

export async function AddLocationForm({
  customerId,
  error,
  loadCustomer,
  saveAction,
}: {
  customerId?: string;
  error?: string;
  loadCustomer: (customerId: string) => Promise<{ name: string; account_number: string }>;
  saveAction: LocationSaveAction;
}) {
  if (!customerId) {
    return <ModulePlaceholder moduleName="Add Location requires a selected customer" />;
  }

  const customer = await loadCustomer(customerId);
  const locationsHref = `/?customer=${encodeURIComponent(customerId)}&tab=locations`;

  return (
    <ErpFormPage className="add-location" title="Add Location"
      description={`${customer.name} · Account No. ${customer.account_number}`}
      backHref={locationsHref} backLabel="Back to Locations">
      <LocationEntryForm key={customerId} locationsHref={locationsHref} error={error} saveAction={saveAction}>
        <input name="customer_id" type="hidden" value={customerId} />
        <ErpRequiredKey />
        <ErpFormSection title="Location Information">
          <ErpFormGrid>
            <label>Location Name<input name="location_name" required /></label>
            <label>Contact Email<input name="location_contact_email" type="email" /></label>
          </ErpFormGrid>
        </ErpFormSection>
        <ErpFormSection title="Location Address">
          <ErpFormGrid className="location-street">
            <label>Address Line 1<input name="address_line_1" /></label>
            <label>Address Line 2<input name="address_line_2" /></label>
          </ErpFormGrid>
          <ErpFormGrid className="location-locality">
            <label>City<input name="city" /></label>
            <LocationRegionFields defaultPostalCode="" postalLabel="ZIP / Postal Code" />
          </ErpFormGrid>
        </ErpFormSection>
        <ErpFormSection title="Location Usage"
          help="Choose all that apply. Select Showroom location to see the Primary Showroom option.">
          <ErpFormGrid className="checkbox-cluster">
            <LocationRoleFields requireShippingForDefault />
          </ErpFormGrid>
        </ErpFormSection>
      </LocationEntryForm>
    </ErpFormPage>
  );
}
