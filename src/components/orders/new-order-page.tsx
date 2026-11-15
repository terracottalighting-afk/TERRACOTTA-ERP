import Link from "next/link";
import { ModulePlaceholder } from "@/components/ui";
import { OrderEntryForm, type OrderPartOption, type OrderProductOption, type OrderSalesRepOption, type OrderShipToOption, type OrderTerritoryOption } from "./order-entry-form";
import type { OrderStatusReasonOption } from "./order-status-fields";

type OrderEntryData = {
  customer: {
    default_discount_percent: number | null;
    defaultFreightLevel?: {
      freeFreightAllowance: number;
      freightRatePercent: number;
      levelName: string;
    } | null;
    defaultDropshipFreightLevel?: {
      freeFreightAllowance: number;
      freightRatePercent: number;
      levelName: string;
    } | null;
    freightTerms: string;
    name: string;
    dropshipSettings: {
      freightTerms: "prepaid" | "collect";
      isActive: boolean;
      ratePercent: number;
      residentialSurchargeActive: boolean;
      residentialSurchargeRatePercent: number;
    };
  };
  partOptions: OrderPartOption[];
  products: OrderProductOption[];
  reasons: OrderStatusReasonOption[];
  salesReps: OrderSalesRepOption[];
  shipToOptions: OrderShipToOption[];
  territories: OrderTerritoryOption[];
};

export async function NewOrderPage({
  customerId,
  error,
  agencyId,
  getOrderEntryData,
  isAgencyOrder = false,
  locationId,
  saveAction,
}: {
  customerId?: string;
  error?: string;
  agencyId?: string;
  getOrderEntryData: (customerId: string) => Promise<OrderEntryData | null>;
  isAgencyOrder?: boolean;
  locationId?: string;
  saveAction: (formData: FormData) => Promise<void>;
}) {
  if (!customerId) {
    return <ModulePlaceholder moduleName="Choose a customer account before entering a new order" />;
  }

  const data = await getOrderEntryData(customerId);
  if (!data) return <ModulePlaceholder moduleName="Customer account not found" />;

  return (
    <section className="dashboard-panel">
      <section className="form-header">
        <div>
          <span className="eyebrow">Order Entry</span>
          <Link className="context-parent-link" href={isAgencyOrder && agencyId ? `/?module=sales-rep-agency&agency=${agencyId}&agency_tab=orders` : `/?customer=${customerId}`}>
            {data.customer.name}
          </Link>
          <h2>{isAgencyOrder ? "Place Agency Order" : "Enter New Order"}</h2>
        </div>
      </section>
      {error ? <p className="form-alert">{error}</p> : null}
      <OrderEntryForm
        accountName={data.customer.name}
        agencyId={agencyId}
        customerId={customerId}
        defaultDiscountPercent={Number(data.customer.default_discount_percent ?? 0)}
        dropshipSettings={data.customer.dropshipSettings}
        defaultFreightLevel={data.customer.defaultFreightLevel}
        defaultDropshipFreightLevel={data.customer.defaultDropshipFreightLevel}
        defaultLocationId={locationId}
        freightTerms={data.customer.freightTerms}
        isAgencyOrder={isAgencyOrder}
        parts={data.partOptions}
        products={data.products}
        reasons={data.reasons}
        salesReps={data.salesReps}
        saveAction={saveAction}
        shipToOptions={data.shipToOptions}
        territories={data.territories}
      />
    </section>
  );
}
