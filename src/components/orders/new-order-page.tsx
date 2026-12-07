import Link from "next/link";
import { AgencyHeader } from "@/components/customers/agency-header";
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
  agencyName,
  getOrderEntryData,
  isAgencyOrder = false,
  locationId,
  saveAction,
}: {
  customerId?: string;
  error?: string;
  agencyId?: string;
  agencyName?: string;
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

  const editorHeader = isAgencyOrder && agencyId ? (
    <div className="form-actions">
      <Link className="secondary-action secondary-action--light" href={`/?module=sales-rep-agency&agency=${agencyId}&agency_tab=agency-orders`}>Back to Agency Orders</Link>
    </div>
  ) : (
    <header className="order-entry-introduction">
      <h1>Enter Order or Quote</h1>
      <Link className="context-parent-link" href={`/?customer=${customerId}`}>{data.customer.name}</Link>
    </header>
  );

  return (
    <>
      {isAgencyOrder && agencyId ? <AgencyHeader agency={{ id: agencyId, name: agencyName ?? data.customer.name }} title="Place Agency Order" /> : null}
      <OrderEntryForm
        accountName={data.customer.name}
        agencyId={agencyId}
        customerId={customerId}
        defaultDiscountPercent={Number(data.customer.default_discount_percent ?? 0)}
        dropshipSettings={data.customer.dropshipSettings}
        defaultFreightLevel={data.customer.defaultFreightLevel}
        defaultDropshipFreightLevel={data.customer.defaultDropshipFreightLevel}
        defaultLocationId={locationId}
        editorHeader={editorHeader}
        error={error}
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
    </>
  );
}
