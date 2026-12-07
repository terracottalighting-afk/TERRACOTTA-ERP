export type AgencyEditSection = "profile" | "address";

export function agencyEditHref(agencyId: string, section: AgencyEditSection) {
  const query = new URLSearchParams({ module: "sales-rep-agency-edit", agency: agencyId, agency_edit_section: section });
  return "/?" + query.toString();
}

function textValue(formData: FormData, field: string) {
  return String(formData.get(field) ?? "").trim();
}

export function agencyProfileValues(formData: FormData) {
  const commission = Number(textValue(formData, "commission_default_percent") || 0);
  if (!Number.isFinite(commission) || commission < 0) {
    throw new Error("Default commission must be zero or greater.");
  }

  return {
    commission_default_percent: commission,
    email: textValue(formData, "email") || null,
    main_contact_name: textValue(formData, "main_contact_name") || null,
    name: textValue(formData, "name"),
    notes: textValue(formData, "notes") || null,
    phone: textValue(formData, "phone") || null,
    status: textValue(formData, "status") === "inactive" ? "inactive" : "active",
  };
}

export function agencyAddressValues(formData: FormData) {
  return {
    address_line_1: textValue(formData, "address_line_1") || null,
    address_line_2: textValue(formData, "address_line_2") || null,
    city: textValue(formData, "city") || null,
    postal_code: textValue(formData, "postal_code") || null,
    state_province: textValue(formData, "state_province") || null,
  };
}
