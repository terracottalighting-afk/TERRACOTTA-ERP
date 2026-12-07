import { AgencyHeader } from "@/components/customers/agency-header";
import { TerritoryAssignmentForm, type AssignableTerritory } from "@/components/customers/territory-assignment-form";

import { ModulePlaceholder } from "@/components/ui";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";

type Agency = { id: string; name: string };
type FormAction = (formData: FormData) => void | Promise<void>;

export async function AgencyTerritoryEditor({ agencyId, error, saveAction }: { agencyId?: string; error?: string; saveAction: FormAction }) {
  if (!agencyId) return <ModulePlaceholder moduleName="Add Territory requires a selected agency" />;
  const supabase = createSupabaseUntypedAdminClient();
  const [{ data: agencyData, error: agencyError }, { data: assignments, error: assignmentsError }, { data: territories, error: territoriesError }] = await Promise.all([
    supabase.from("sales_rep_agency").select("id, name").eq("id", agencyId).maybeSingle(),
    supabase.from("territory_assignment").select("territory_id").eq("sales_rep_agency_id", agencyId).eq("status", "active").is("end_date", null),
    supabase.from("territory").select("id, territory_code, name, description").eq("status", "active").order("name", { ascending: true }),
  ]);
  if (agencyError || assignmentsError || territoriesError) throw new Error(agencyError?.message ?? assignmentsError?.message ?? territoriesError?.message);
  if (!agencyData) return <ModulePlaceholder moduleName="Sales Rep Agency not found" />;
  const agency = agencyData as Agency;
  const assignedIds = new Set((assignments ?? []).map((assignment) => assignment.territory_id));
  const availableTerritories = ((territories ?? []) as AssignableTerritory[]).filter((territory) => !assignedIds.has(territory.id));
  const returnUrl = `/?module=sales-rep-agency&agency=${agency.id}&agency_tab=territories`;

  return <>
    <AgencyHeader agency={agency} title="Add Territory" />
    <section className="dashboard-panel">
      {error ? <div className="form-alert" role="alert">{error}</div> : null}
      <TerritoryAssignmentForm
        description="Select active base territories to assign to this agency."
        emptyMessage="All active territories are already assigned to this agency."
        legend="Available Territories"
        owner={{ field: "agency_id", id: agency.id }}
        returnUrl={returnUrl}
        saveAction={saveAction}
        territories={availableTerritories}
      />
    </section>
  </>;
}
