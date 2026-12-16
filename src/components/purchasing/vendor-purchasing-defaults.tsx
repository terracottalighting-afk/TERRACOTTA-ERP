import { ErpFormGrid, ErpFormSection } from "@/components/ui/erp-form";
import { dayFields, type Defaults } from "@/lib/po-schedule";

export function VendorPurchasingDefaults({ vendor }: { vendor?: Defaults }) {
  const labels = ["Production Lead Time (Days)", "Shipping Preparation (Days)", "Estimated Transit Time (Days)"];
  return <ErpFormSection title="Purchasing Defaults" help="Calendar days. Leave blank for no suggestion, or enter 0 for the same day.">
    <ErpFormGrid columns={3}>
      {dayFields.map((key,i) => <label key={key}>{labels[i]}
        <input type="number" name={key} min="0" max="2147483647" step="1" disabled={!!vendor && !(key in vendor)} defaultValue={vendor?.[key] ?? ""} />
      </label>)}
    </ErpFormGrid>
    {vendor && !("shipping_preparation_days" in vendor) && <small>Shipping and transit defaults require the purchasing database release.</small>}
  </ErpFormSection>;
}
