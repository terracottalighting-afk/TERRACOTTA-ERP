import {
  FinancialDashboardTabs,
  type FinancialDashboardPackingList,
} from "@/components/financial/financial-dashboard-tabs";
import type { PaymentListFilters } from "@/lib/financial-payment-list";

type FinancialInvoiceFilters = {
  advanced?: string;
  customer?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: string;
  pageSize?: string;
  query?: string;
  skus?: string;
  status?: string;
};

export async function InvoiceQueuePage({
  error,
  financialFilters,
  paymentFilters,
  financialCommissionTab,
  financialCreditMemoTab,
  creditMemoSearch,
  financialBillsTab,
  financialSection,
  financialTab,
  loadPackingLists,
  notice,
  voidCommissionAction,
}: {
  error?: string;
  financialFilters: FinancialInvoiceFilters;
  paymentFilters: PaymentListFilters;
  financialCommissionTab?: string;
  financialCreditMemoTab?: string;
  creditMemoSearch: string;
  financialBillsTab?: string;
  financialSection?: string;
  financialTab?: string;
  loadPackingLists: () => Promise<FinancialDashboardPackingList[]>;
  notice?: string;
  voidCommissionAction: (previousError: string, data: FormData) => Promise<string>;
}) {
  return (
    <section className="dashboard-panel">
      {error ? (
        <div className="form-alert">{decodeURIComponent(error)}</div>
      ) : null}
      {notice ? (
        <div className="notice-banner">{decodeURIComponent(notice)}</div>
      ) : null}
      <FinancialDashboardTabs
        financialFilters={financialFilters}
        paymentFilters={paymentFilters}
        financialCommissionTab={financialCommissionTab}
        financialCreditMemoTab={financialCreditMemoTab}
        creditMemoSearch={creditMemoSearch}
        financialBillsTab={financialBillsTab}
        financialSection={financialSection}
        financialTab={financialTab}
        loadPackingLists={loadPackingLists}
        voidCommissionAction={voidCommissionAction}
      />
    </section>
  );
}
