type PrimaryShowroomTab = "profile" | "displays" | "history" | "registration" | "performance";

export function customerPrimaryShowroomsHref(customerId: string) {
  return `/?customer=${encodeURIComponent(customerId)}&tab=primary-showrooms`;
}

export function primaryShowroomDashboardUrl(customerId: string, enrollmentId: string, tab?: PrimaryShowroomTab) {
  const params = new URLSearchParams({ module: "primary-showroom", customer: customerId, primary_showroom: enrollmentId });
  if (tab) params.set("primary_showroom_tab", tab);
  return `/?${params}`;
}

export function primaryShowroomDisplayReturnTab(value?: string) {
  return value === "history" ? "history" : "displays";
}

export function primaryShowroomProfileEditHref(customerId: string, enrollmentId: string) {
  return `/?${new URLSearchParams({ module: "edit-primary-showroom", customer: customerId, primary_showroom: enrollmentId, primary_showroom_section: "profile" })}`;
}

export function showroomLocationEditHref(customerId: string, locationId: string, enrollmentId?: string) {
  const params = new URLSearchParams({ module: "edit-location", customer: customerId, location: locationId });
  if (enrollmentId) params.set("primary_showroom", enrollmentId);
  return `/?${params}`;
}
