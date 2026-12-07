import Link from "next/link";

import { customerFreightTermsHref } from "@/components/customers/customer-breadcrumb";
import { FreightTermsFields } from "@/components/customers/customer-terms-fields";
import { ModulePlaceholder } from "@/components/ui";
import { money } from "@/lib/formatters";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";

type CustomerName = {
  account_type_id: string;
  name: string;
};

type FreightPolicy = {
  default_ground_carrier?: string | null;
  default_ground_carrier_account_number?: string | null;
  default_ltl_carrier?: string | null;
  default_ltl_carrier_account_number?: string | null;
  flat_rate_percent?: number | null;
  freight_allowance_amount?: number | null;
  freight_level_id?: string | null;
  freight_terms?: string;
  id?: string;
  ltl_freight_terms: string;
};

export async function EditFreightForm({
  customerId,
  error,
  loadCustomer,
  loadInheritedFreightLevel,
  loadFreightPolicy,
  saveAction,
}: {
  customerId?: string;
  error?: string;
  loadCustomer: (customerId: string) => Promise<CustomerName>;
  loadInheritedFreightLevel: (customerId: string, accountTypeId: string) => Promise<{
    level_name: string;
    free_freight_allowance: number;
    freight_rate_percent: number;
  } | null>;
  loadFreightPolicy: (customerId: string) => Promise<FreightPolicy | null>;
  saveAction: (formData: FormData) => void | Promise<void>;
}) {
  if (!customerId) {
    return (
      <ModulePlaceholder moduleName="Edit Account Freight Terms requires a selected customer" />
    );
  }

  const [customer, freightPolicy, freightLevelsResult] = await Promise.all([
    loadCustomer(customerId),
    loadFreightPolicy(customerId),
    createSupabaseUntypedAdminClient().from("freight_level").select("id, level_name, free_freight_allowance, freight_rate_percent").eq("is_active", true).order("sort_order", { ascending: true }).order("level_name", { ascending: true }),
  ]);
  if (freightLevelsResult.error) throw new Error(freightLevelsResult.error.message);
  const inheritedLevel = await loadInheritedFreightLevel(customerId, customer.account_type_id);
  const freightTerms =
    freightPolicy?.freight_terms ??
    freightPolicy?.ltl_freight_terms ??
    "prepaid";
  const freightLevels = freightLevelsResult.data ?? [];
  const savedLevelId = freightPolicy?.freight_level_id;
  const hasCustomLevel = freightPolicy?.freight_allowance_amount != null && freightPolicy?.flat_rate_percent != null;
  const defaultFreightLevelId = savedLevelId ?? (hasCustomLevel ? "custom" : "account_type_default");
  const inheritedLevelLabel = inheritedLevel
    ? `No saved level · Use ${inheritedLevel.level_name} (account-type default)`
    : "No saved level · No account-type default configured";
  let savedUnavailableFreightLevel: string | undefined;
  if (savedLevelId && !freightLevels.some((level) => level.id === savedLevelId)) {
    const { data: savedLevel, error: savedLevelError } = await createSupabaseUntypedAdminClient()
      .from("freight_level")
      .select("level_name")
      .eq("id", savedLevelId)
      .maybeSingle();
    if (savedLevelError) throw new Error(savedLevelError.message);
    savedUnavailableFreightLevel = savedLevel ? `${savedLevel.level_name} (saved, inactive)` : "Saved level (unavailable)";
  }
  const savedNamedLevel = freightLevels.find((level) => level.id === savedLevelId);
  const savedPickupFreightLevelLabel = freightTerms === "customer_pickup"
    ? savedUnavailableFreightLevel ?? savedNamedLevel?.level_name ?? (hasCustomLevel ? "Custom" : inheritedLevelLabel)
    : undefined;

  return (
    <section className="dashboard-panel customer-account-editor">
      <header className="record-hero customer-account-editor-header">
        <div>
          <h1>Edit Account Freight Terms</h1>
          <p>{customer.name}</p>
        </div>
      </header>

      {error ? (
        <div className="form-alert" role="alert">{error}</div>
      ) : null}

      <form action={saveAction} className="customer-form customer-account-editor-form">
        <input name="customer_id" type="hidden" value={customerId} />
        <input
          name="freight_policy_id"
          type="hidden"
          value={freightPolicy?.id ?? ""}
        />
        {!freightPolicy ? (
          <p className="fieldset-note">No account freight terms are saved. Prepaid is the default.</p>
        ) : null}
        <FreightTermsFields
          inheritedFreightLevelLabel={inheritedLevelLabel}
          savedPickupFreightLevelLabel={savedPickupFreightLevelLabel}
          savedUnavailableFreightLevel={savedUnavailableFreightLevel}
          defaultFlatRatePercent={
            freightPolicy?.flat_rate_percent?.toString() ?? ""
          }
          defaultFreightAllowance={
            freightPolicy?.freight_allowance_amount?.toString() ?? ""
          }
          defaultFreightLevelId={defaultFreightLevelId}
          defaultFreightTerms={freightTerms}
          defaultGroundCollectAccount={
            freightPolicy?.default_ground_carrier_account_number ?? ""
          }
          defaultGroundCollectCarrier={
            freightPolicy?.default_ground_carrier ?? ""
          }
          defaultLtlCollectAccount={
            freightPolicy?.default_ltl_carrier_account_number ?? ""
          }
          defaultLtlCollectCarrier={freightPolicy?.default_ltl_carrier ?? ""}
          freightLevels={freightLevels.map((level) => ({ id: level.id, levelName: level.level_name, freeFreightAllowance: Number(level.free_freight_allowance), freightRatePercent: Number(level.freight_rate_percent) }))}
        />
        {defaultFreightLevelId === "account_type_default" ? (
          <p className="fieldset-note">
            No account freight level is saved. {inheritedLevel
              ? `The account-type default is ${inheritedLevel.level_name}, with a ${money(inheritedLevel.free_freight_allowance)} FFA and a ${inheritedLevel.freight_rate_percent}% freight rate.`
              : "No default freight level is configured for this account type."}
          </p>
        ) : null}
        <div className="form-actions">
          <button className="primary-action" type="submit">
            Save Freight Terms
          </button>
          <Link
            className="secondary-action secondary-action--light"
            href={customerFreightTermsHref(customerId)}
          >
            Cancel
          </Link>
        </div>
      </form>
    </section>
  );
}
