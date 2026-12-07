import Link from "next/link";
import { ContactRoleBadges, getContactRoles, type ContactRoleFlags } from "./contact-role-badges";

type Contact = ContactRoleFlags & {
  id: string;
  name: string | null;
  title: string | null;
  department: string | null;
  email: string | null;
  phone?: string | null;
  mobile?: string | null;
};

export function CustomerContactRow({ contact, customerId }: { contact: Contact; customerId: string }) {
  const name = contact.name?.trim();
  const email = contact.email?.trim();
  const phone = contact.phone?.trim();
  const mobile = contact.mobile?.trim();
  const missingName = !name || name.toLowerCase() === "unknown";
  const roleLabels = new Set(getContactRoles(contact).flatMap(({ label }) => {
    const normalized = label.toLowerCase();
    return [normalized, `${normalized} contact`];
  }));
  const title = [contact.title, contact.department]
    .flatMap((text) => text?.trim().split(/\s+\/\s+/) ?? [])
    .filter((text) => text && !roleLabels.has(text.toLowerCase().replace(/\s+/g, " ")))
    .join(" / ");
  const params = new URLSearchParams({ customer: customerId, contact: contact.id });

  return (
    <div className="customer-account-list-row">
      <div className="customer-account-list-identity">
        <Link className="record-link" href={`/?module=view-contact&${params}`}>{missingName ? "Name not provided" : name}</Link>
        {title ? <span>{title}</span> : null}
      </div>
      <div className="customer-account-list-details">
        <span>{email || "No email"}</span>
        {phone || mobile ? (
          <div className="customer-contact-phones">
            {phone ? <span>Phone {phone}</span> : null}
            {mobile && mobile !== phone ? <span>Mobile {mobile}</span> : null}
          </div>
        ) : null}
        <ContactRoleBadges contact={contact} showEmpty={false} />
      </div>
      <Link className="text-action customer-account-list-edit" aria-label={`Edit contact: ${missingName ? email || "name not provided" : name}`} href={`/?module=edit-contact&${params}`}>Edit</Link>
    </div>
  );
}
