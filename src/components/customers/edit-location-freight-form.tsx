import Link from "next/link";

import { customerFreightTermsHref } from "@/components/customers/customer-breadcrumb";
import { LocationFreightLevelFields } from "@/components/customers/location-freight-level-fields";
import { ModulePlaceholder } from "@/components/ui";
import { addressSnapshotLines } from "@/lib/formatters";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";

type CustomerName = {
  account_type_id: string;
  name: string;
};

type FreightLevel = {
  free_freight_allowance: number | string;
  freight_rate_percent: number | string;
  id: string;
  level_name: string;
};

export async function EditLocationFreightForm({
  customerId,
  error,
  loadCustomer,
  loadFreightLevel,
  locationId,
  saveAction,
}: {
  customerId?: string;
  error?: string;
  loadCustomer: (customerId: string) => Promise<CustomerName>;
  loadFreightLevel: (customerId: string, accountTypeId: string, locationId: string, ignoreLocationLevel: boolean) => Promise<{ level_name: string; source: string } | null>;
  locationId?: string;
  saveAction: (formData: FormData) => void | Promise<void>;
}) {
  if (!customerId || !locationId) {
    return (
      <ModulePlaceholder moduleName="Select a customer and shipping address to edit its freight level" />
    );
  }

  const supabase = createSupabaseUntypedAdminClient();
  const [
    customer,
    locationResult,
    freightLevelsResult,
    locationPolicyResult,
  ] = await Promise.all([
    loadCustomer(customerId),
    supabase
      .from("customer_location")
      .select("location_name, address_line_1, address_line_2, city, state_province, postal_code, country, is_shipping_address")
      .eq("id", locationId)
      .eq("customer_account_id", customerId)
      .maybeSingle(),
    supabase
      .from("freight_level")
      .select("id, level_name, free_freight_allowance, freight_rate_percent")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("level_name", { ascending: true }),
    supabase
      .from("customer_freight_policy")
      .select("freight_level_id, freight_allowance_amount, flat_rate_percent")
      .eq("customer_account_id", customerId)
      .eq("customer_location_id", locationId)
      .eq("is_active", true)
      .order("is_default", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  const lookupError = [
    locationResult,
    freightLevelsResult,
    locationPolicyResult,
  ].find((result) => result.error)?.error;
  if (lookupError) throw new Error(lookupError.message);
  if (!locationResult.data?.is_shipping_address) {
    return <ModulePlaceholder moduleName="This location is not a saved shipping address" />;
  }

  const address = locationResult.data;
  const [locationName, ...addressLines] = addressSnapshotLines(address, "Shipping address");
  const freightLevels = (freightLevelsResult.data ?? []) as FreightLevel[];
  const policy = locationPolicyResult.data;
  const savedLevelId = policy?.freight_level_id;
  const hasCustomOverride = !savedLevelId && policy?.freight_allowance_amount != null && policy?.flat_rate_percent != null;
  const hasOverride = Boolean(savedLevelId || hasCustomOverride);
  const [inheritedLevel, overrideLevel] = await Promise.all([
    loadFreightLevel(customerId, customer.account_type_id, locationId, true),
    hasOverride ? loadFreightLevel(customerId, customer.account_type_id, locationId, false) : Promise.resolve(null),
  ]);
  const effectiveLevel = hasOverride ? overrideLevel : inheritedLevel;
  const returnHref = customerFreightTermsHref(customerId);
  let unavailableOverride: string | undefined;
  if (savedLevelId && !freightLevels.some((level) => level.id === savedLevelId)) {
    const { data: savedLevel, error: savedLevelError } = await supabase.from("freight_level").select("level_name").eq("id", savedLevelId).maybeSingle();
    if (savedLevelError) throw new Error(savedLevelError.message);
    unavailableOverride = savedLevel ? `${savedLevel.level_name} (saved override, inactive)` : "Saved override (unavailable)";
  }

  return (
    <section className="dashboard-panel customer-account-editor shipping-freight-editor">
      <header className="record-hero customer-account-editor-header">
        <div>
          <h1>Edit Shipping Address Freight Level</h1>
          <p><strong>{locationName}</strong></p>
          <p>{addressLines.length ? addressLines.join(" · ") : "Address details not provided"}</p>
        </div>
        <Link className="table-link" href={returnHref}>Back to Freight Terms</Link>
      </header>

      {error ? <div className="form-alert" role="alert">{error}</div> : null}

      <form action={saveAction} className="customer-form customer-account-editor-form">
        <input name="customer_id" type="hidden" value={customerId} />
        <input name="location_id" type="hidden" value={locationId} />
        <fieldset>
          <legend>Shipping Address Freight Level</legend>
          <p className="fieldset-note">
            Currently effective{" "}
            <strong>{effectiveLevel
              ? `${effectiveLevel.level_name} — ${effectiveLevel.source}`
              : hasOverride ? "No active level — saved address override unavailable" : "No freight level configured"}</strong>
          </p>
          <p className="fieldset-note" id="shipping-freight-default">
            Default for this address{" "}
            <strong>{inheritedLevel ? `${inheritedLevel.level_name} — ${inheritedLevel.source}` : "No freight level configured"}</strong>.
            {" "}An active primary showroom uses Level I when configured. Other addresses use the account freight level or its account-type default.
          </p>
          <LocationFreightLevelFields
            defaultCustomFreightAllowance={policy?.freight_allowance_amount?.toString() ?? ""}
            defaultCustomFreightRate={policy?.flat_rate_percent?.toString() ?? ""}
            initialFreightLevelId={savedLevelId ?? (hasCustomOverride ? "custom" : "address_default")}
            unavailableOverride={unavailableOverride}
            freightLevels={freightLevels.map((level) => ({
              freeFreightAllowance: Number(level.free_freight_allowance),
              freightRatePercent: Number(level.freight_rate_percent),
              id: level.id,
              levelName: level.level_name,
            }))}
          />
        </fieldset>
        <div className="form-actions">
          <button className="primary-action" type="submit">
            Save Freight Level
          </button>
          <Link
            className="secondary-action secondary-action--light"
            href={returnHref}
          >
            Cancel
          </Link>
        </div>
      </form>
    </section>
  );
}
