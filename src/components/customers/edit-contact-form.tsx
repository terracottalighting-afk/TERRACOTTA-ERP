import { ContactEntryForm, type ContactSaveAction, type ContactLocationOption, type Contact } from "./contact-entry-form";

import { ModulePlaceholder } from "@/components/ui";

type CustomerName = {
  name: string;
};

export async function EditContactForm({
  contactId,
  customerId,
  error,
  loadContact,
  loadCustomer,
  loadLocations,
  showroomEnrollmentId,
  saveAction,
}: {
  contactId?: string;
  customerId?: string;
  error?: string;
  loadContact: (contactId: string) => Promise<Contact>;
  loadCustomer: (customerId: string) => Promise<CustomerName>;
  loadLocations: (customerId: string) => Promise<ContactLocationOption[]>;
  showroomEnrollmentId?: string;
  saveAction: ContactSaveAction;
}) {
  if (!customerId || !contactId) {
    return (
      <ModulePlaceholder moduleName="Edit Contact requires a selected customer and contact" />
    );
  }

  const [customer, contact, locations] = await Promise.all([
    loadCustomer(customerId),
    loadContact(contactId),
    loadLocations(customerId),
  ]);

  return (
    <ContactEntryForm
      key={contactId}
      customerId={customerId}
      customerName={customer.name}
      locations={locations}
      contact={contact}
      contactId={contactId}
      showroomEnrollmentId={showroomEnrollmentId}
      error={error}
      saveAction={saveAction}
    />
  );
}
