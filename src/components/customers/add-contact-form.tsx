import { ContactEntryForm, type ContactSaveAction, type ContactLocationOption } from "./contact-entry-form";

import { ModulePlaceholder } from "@/components/ui";

type CustomerName = {
  name: string;
};

export async function AddContactForm({
  customerId,
  error,
  loadCustomer,
  loadLocations,
  saveAction,
}: {
  customerId?: string;
  error?: string;
  loadCustomer: (customerId: string) => Promise<CustomerName>;
  loadLocations: (customerId: string) => Promise<ContactLocationOption[]>;
  saveAction: ContactSaveAction;
}) {
  if (!customerId) {
    return (
      <ModulePlaceholder moduleName="Add Contact requires a selected customer" />
    );
  }

  const [customer, locations] = await Promise.all([
    loadCustomer(customerId),
    loadLocations(customerId),
  ]);

  return (
    <ContactEntryForm
      key={customerId}
      customerId={customerId}
      customerName={customer.name}
      locations={locations}
      error={error}
      saveAction={saveAction}
    />
  );
}
