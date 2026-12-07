import { EmptyState, StatusBadge } from "@/components/ui";

export type ContactRoleFlags = {
  is_billing_contact: boolean;
  is_primary: boolean;
  is_purchasing_contact: boolean;
  is_showroom_floor_sales?: boolean;
  is_showroom_manager?: boolean;
  is_primary_showroom_contact?: boolean;
  is_warehouse_receiver?: boolean;
};

const contactRoleDefinitions = [
  { flag: "is_primary", label: "Primary", tone: "good" },
  { flag: "is_purchasing_contact", label: "Purchasing", tone: "neutral" },
  { flag: "is_billing_contact", label: "Billing", tone: "neutral" },
  { flag: "is_warehouse_receiver", label: "Warehouse Receiver", tone: "neutral" },
  { flag: "is_showroom_floor_sales", label: "Showroom Floor Sales", tone: "neutral" },
  { flag: "is_showroom_manager", label: "Showroom Manager", tone: "neutral" },
  { flag: "is_primary_showroom_contact", label: "Primary Showroom Contact", tone: "primary" },
] as const;

export function getContactRoles(contact: ContactRoleFlags) {
  return contactRoleDefinitions.filter(({ flag }) => contact[flag]);
}

export function ContactRoleBadges({ contact, showEmpty = true }: { contact: ContactRoleFlags; showEmpty?: boolean }) {
  const roles = getContactRoles(contact);
  if (roles.length === 0 && !showEmpty) return null;

  return (
    <div className="badge-row badge-row--left">
      {roles.map(({ flag, label, tone }) => <StatusBadge key={flag} tone={tone} value={label} />)}
      {roles.length === 0 ? <EmptyState text="No contact roles are selected." /> : null}
    </div>
  );
}
