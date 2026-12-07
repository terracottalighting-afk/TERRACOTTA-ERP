import Link from "next/link";

import { StatusBadge } from "@/components/ui";
import { commissionStatementDate, commissionStatementStatusLabel, dateLabel, label, money, numberFormatter, paymentMethodLabel } from "@/lib/formatters";
import { createSupabaseAdminClient, createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";
import { FinancialInvoiceTable } from "@/components/financial/financial-invoice-table";
import { FinancialListPagination, financialPage } from "@/components/financial/financial-list-pagination";
import { CreditMemoSearch } from "@/components/financial/credit-memo-search";
import { creditMemoApplicationLabels, creditMemoApplicationState, searchCreditMemos } from "@/lib/credit-memo-list";
import { CommissionStatementActions } from "@/components/financial/commission-statement-actions";
import { OutstandingInvoicesLoading } from "@/components/financial/outstanding-invoices-loading";
import { financialRows, relatedFinancialRows } from "@/lib/financial-rows";
import { invoiceDraftHref, pendingInvoiceListHref } from "@/lib/invoice-setup-draft";
import {
  PaymentListControls,
} from "@/components/financial/payment-list-controls";
import { paymentBrandLabel, paymentListHref, type PaymentListFilters } from "@/lib/financial-payment-list";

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

export type FinancialDashboardPackingList = {
  brandSummaries: {
    brand_id: string;
    brand_name: string;
    subtotal_amount: number;
  }[];
  created_at: string | null;
  customer_account_id: string;
  customer_name: string;
  customer_po_number_snapshot: string | null;
  id: string;
  invoiceFreightCharge: number;
  packing_list_number: string;
  ship_date: string | null;
  shipping_fee: number | null;
};

type FinancialInvoice = {
  balance_due: number | null;
  brand: { name: string } | null;
  brand_id: string;
  brand_name_snapshot: string;
  created_at: string;
  customer_account_id: string;
  customer_name_snapshot: string;
  due_date: string | null;
  id: string;
  invoice_date: string;
  invoice_number: string;
  invoice_status: string;
  payment_status: string;
  sales_order?: { customer_po_number: string | null } | null;
  sales_order_id: string;
  total_amount: number | null;
};

type FinancialPayment = {
  amount_applied: number | null;
  amount_received: number | null;
  amount_unapplied: number | null;
  created_at: string;
  customer_account_id: string;
  id: string;
  payment_date: string;
  payment_method: string;
  payment_number: string;
  reference_number: string | null;
  status: string;
};

type FinancialPaymentApplication = {
  amount_applied: number | null;
  application_status: string;
  applied_date: string;
  customer_invoice_id: string;
  customer_payment_id: string;
};

type FinancialCommissionPayment = {
  commission_payment_number: string;
  created_at: string;
  id: string;
  payment_date: string;
  payment_reference: string | null;
  payment_type: string;
  sales_rep_agency_id: string;
  status: string;
  updated_at: string;
};

type FinancialCommissionPaymentLine = {
  amount_paid: number;
  commission_payment_id: string;
};

type FinancialCreditMemo = {
  amount_applied: number | null;
  amount_remaining: number | null;
  brand_name_snapshot: string;
  credit_memo_number: string;
  customer_account_id: string;
  customer_name_snapshot: string;
  id: string;
  issue_date: string;
  status: string;
  total_credit_amount: number | null;
};

type SupplierBill = {
  id: string;
  container_id: string;
  container_number: string;
  loaded_date: string | null;
  vendor_id: string;
  vendor_name: string;
  erp_invoice_number: string;
  vendor_invoice_number: string | null;
  invoice_date: string | null;
  due_date: string | null;
  total_amount: number;
  invoice_status: "open" | "paid";
};

type ServiceBill = {
  id: string;
  service_type: "shipping_agency" | "tariff_broker" | "container_trucking";
  container_id: string;
  container_number: string;
  loaded_date: string | null;
  agency_id: string | null;
  agency_name: string;
  erp_invoice_number: string;
  provided_invoice_number: string;
  invoice_date: string | null;
  due_date: string | null;
  total_amount: number;
  invoice_status: "open" | "paid";
};

type PayableBill = SupplierBill | ServiceBill;

function isServiceBill(bill: PayableBill): bill is ServiceBill {
  return "service_type" in bill;
}

function payableBillKey(bill: PayableBill) {
  return `${isServiceBill(bill) ? "service" : "supplier"}-${bill.id}`;
}

function PayableBillTable({
  alertBillKeys,
  bills,
  emptyText,
  start,
}: {
  alertBillKeys: Set<string>;
  bills: PayableBill[];
  emptyText: string;
  start: number;
}) {
  if (!bills.length) return <div className="empty-state">{emptyText}</div>;
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr><th>No.</th><th>Invoice Number</th><th>Container Number</th><th>Payee</th><th>Container Loaded Date</th><th>Invoice Date</th><th>Due Date</th><th>Total Amount</th><th>Status</th></tr>
        </thead>
        <tbody>
          {bills.map((bill, index) => {
            const serviceBill = isServiceBill(bill);
            const key = payableBillKey(bill);
            return (
              <tr className={alertBillKeys.has(key) ? "payable-bill-row--alert" : undefined} key={key}>
                <td>{numberFormatter.format(start + index + 1)}</td>
                <td>
                  <Link className="table-link" href={serviceBill ? `/?module=service-invoice&service_invoice=${bill.id}` : `/?module=vendor-invoice&vendor_invoice=${bill.id}`}>{bill.erp_invoice_number}</Link>
                  <br />
                  <small>{serviceBill ? "Agency" : "Vendor"}: {serviceBill ? bill.provided_invoice_number : bill.vendor_invoice_number ?? "Not set"}</small>
                </td>
                <td><Link className="table-link" href={`/?module=container&container=${bill.container_id}`}>{bill.container_number}</Link></td>
                <td>{serviceBill ? bill.agency_id ? <Link className="table-link" href={`/?module=purchasing-agency&purchasing_agency=${bill.agency_id}`}>{bill.agency_name}</Link> : bill.agency_name : <Link className="table-link" href={`/?module=vendor&vendor=${bill.vendor_id}`}>{bill.vendor_name}</Link>}</td>
                <td>{dateLabel(bill.loaded_date)}</td>
                <td>{dateLabel(bill.invoice_date)}</td>
                <td>{dateLabel(bill.due_date)}</td>
                <td>{money(bill.total_amount)}</td>
                <td><StatusBadge tone={bill.invoice_status === "paid" ? "good" : "primary"} value={bill.invoice_status} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function SupplierBillTable({ bills, start }: { bills: SupplierBill[]; start: number }) {
  return bills.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>No.</th><th>Invoice Number</th><th>Container Number</th><th>Vendor</th><th>Container Loaded Date</th><th>Invoice Date</th><th>Due Date</th><th>Total Amount</th><th>Status</th></tr></thead><tbody>{bills.map((bill, index) => <tr key={bill.id}><td>{numberFormatter.format(start + index + 1)}</td><td><Link className="table-link" href={`/?module=vendor-invoice&vendor_invoice=${bill.id}`}>{bill.erp_invoice_number}</Link>{bill.vendor_invoice_number ? <><br /><small>Vendor: {bill.vendor_invoice_number}</small></> : null}</td><td><Link className="table-link" href={`/?module=container&container=${bill.container_id}`}>{bill.container_number}</Link></td><td><Link className="table-link" href={`/?module=vendor&vendor=${bill.vendor_id}`}>{bill.vendor_name}</Link></td><td>{dateLabel(bill.loaded_date)}</td><td>{dateLabel(bill.invoice_date)}</td><td>{dateLabel(bill.due_date)}</td><td>{money(bill.total_amount)}</td><td><StatusBadge tone={bill.invoice_status === "paid" ? "good" : "primary"} value={bill.invoice_status} /></td></tr>)}</tbody></table></div> : <div className="empty-state">No supplier bills have been recorded.</div>;
}

function ServiceBillTable({ bills, emptyLabel, start }: { bills: ServiceBill[]; emptyLabel: string; start: number }) {
  return bills.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>No.</th><th>Invoice Number</th><th>Container Number</th><th>Agency</th><th>Container Loaded Date</th><th>Invoice Date</th><th>Due Date</th><th>Total Amount</th><th>Status</th></tr></thead><tbody>{bills.map((bill, index) => <tr key={bill.id}><td>{numberFormatter.format(start + index + 1)}</td><td><Link className="table-link" href={`/?module=service-invoice&service_invoice=${bill.id}`}>{bill.erp_invoice_number}</Link><br /><small>Agency: {bill.provided_invoice_number}</small></td><td><Link className="table-link" href={`/?module=container&container=${bill.container_id}`}>{bill.container_number}</Link></td><td>{bill.agency_id ? <Link className="table-link" href={`/?module=purchasing-agency&purchasing_agency=${bill.agency_id}`}>{bill.agency_name}</Link> : bill.agency_name}</td><td>{dateLabel(bill.loaded_date)}</td><td>{dateLabel(bill.invoice_date)}</td><td>{dateLabel(bill.due_date)}</td><td>{money(bill.total_amount)}</td><td><StatusBadge tone={bill.invoice_status === "paid" ? "good" : "primary"} value={bill.invoice_status} /></td></tr>)}</tbody></table></div> : <div className="empty-state">No {emptyLabel} bills have been recorded.</div>;
}

function PendingInvoicePackingLists({
  packingLists,
  page,
}: {
  packingLists: FinancialDashboardPackingList[];
  page?: string;
}) {
  const pagination = financialPage(packingLists, page);
  return (
    <section className="record-section" id="pending-invoicing-list">
      <h3>Packing Lists Pending for Invoicing</h3>
      {packingLists.length === 0 ? (
        <div className="empty-state">
          No shipped packing lists are awaiting invoice creation.
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Packing List</th>
                <th>Customer</th>
                <th>Customer PO</th>
                <th>Ship Date</th>
                <th>Brands</th>
                <th>Shipped Product Total</th>
                <th>Freight</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {pagination.rows.map((packingList) => (
                <tr key={packingList.id}>
                  <td>
                    <Link
                      className="table-link"
                      href={`/?module=packing-list-document&packing_list=${packingList.id}`}
                    >
                      {packingList.packing_list_number}
                    </Link>
                  </td>
                  <td>
                    <Link
                      className="table-link"
                      href={`/?customer=${packingList.customer_account_id}`}
                    >
                      {packingList.customer_name}
                    </Link>
                  </td>
                  <td>{packingList.customer_po_number_snapshot}</td>
                  <td>{dateLabel(packingList.ship_date)}</td>
                  <td>
                    {packingList.brandSummaries
                      .map((brand) => brand.brand_name)
                      .join(", ")}
                  </td>
                  <td>
                    {money(
                      packingList.brandSummaries.reduce(
                        (total, brand) => total + brand.subtotal_amount,
                        0,
                      ),
                    )}
                  </td>
                  <td>{money(packingList.invoiceFreightCharge)}</td>
                  <td>
                    <Link
                      className="small-action"
                      href={invoiceDraftHref("invoice-create", packingList.id, { financial_page: String(pagination.page) })}
                    >
                      Create Invoice
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <FinancialListPagination {...pagination} noun="packing lists" href={pendingInvoiceListHref} />
    </section>
  );
}

export async function FinancialDashboardTabs({
  financialFilters,
  paymentFilters,
  financialCommissionTab,
  financialCreditMemoTab,
  creditMemoSearch,
  financialBillsTab,
  financialSection,
  financialTab,
  loadPackingLists,
  voidCommissionAction,
}: {
  financialFilters: FinancialInvoiceFilters;
  paymentFilters: PaymentListFilters;
  financialCommissionTab?: string;
  financialCreditMemoTab?: string;
  creditMemoSearch: string;
  financialBillsTab?: string;
  financialSection?: string;
  financialTab?: string;
  loadPackingLists: () => Promise<FinancialDashboardPackingList[]>;
  voidCommissionAction: (previousError: string, data: FormData) => Promise<string>;
}) {
  const supabase = createSupabaseAdminClient();
  const supplierSupabase = createSupabaseUntypedAdminClient();
  const today = new Date().toISOString().slice(0, 10);
  const viewingInvoices = financialSection === "invoices";
  const viewingPayments = financialSection === "payments";
  const viewingCommission = financialSection === "commission";
  const [
    { data: invoices, error: invoicesError },
    { data: payments, error: paymentsError },
    { data: paymentApplications, error: paymentApplicationsError },
    { data: commissionPayments, error: commissionPaymentsError },
    { data: commissionPaymentLines, error: commissionPaymentLinesError },
    { data: creditMemos, error: creditMemosError },
    { data: supplierBills, error: supplierBillsError },
    { data: serviceBills, error: serviceBillsError },
    { data: billContainers, error: billContainersError },
    packingLists,
  ] = await Promise.all([
    financialRows((from, to) => supabase
      .from("customer_invoice")
      .select(
        "id, invoice_number, sales_order_id, brand_id, brand(name), brand_name_snapshot, customer_name_snapshot, customer_account_id, invoice_date, due_date, invoice_status, payment_status, total_amount, balance_due, created_at, sales_order(customer_po_number)",
      )
      .neq("invoice_status", "void")
      .order("invoice_date", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id").range(from, to)),
    financialRows((from, to) => supabase
      .from("customer_payment")
      .select(
        "id, payment_number, customer_account_id, payment_date, payment_method, reference_number, amount_received, amount_applied, amount_unapplied, status, created_at",
      )
      .order("payment_date", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id").range(from, to)),
    viewingPayments ? financialRows((from, to) => supabase
      .from("customer_payment_application")
      .select(
        "customer_payment_id, customer_invoice_id, amount_applied, applied_date, application_status",
      )
      .eq("application_status", "posted")
      .order("id").range(from, to)) : { data: [], error: null },
    financialRows((from, to) => supabase
      .from("commission_payment")
      .select("id, commission_payment_number, created_at, sales_rep_agency_id, payment_date, payment_type, payment_reference, status, updated_at")
      .order("created_at", { ascending: false })
      .order("id").range(from, to)),
    viewingCommission ? financialRows((from, to) => supabase
      .from("commission_payment_line")
      .select("commission_payment_id, amount_paid")
      .order("id").range(from, to)) : { data: [], error: null },
    financialRows((from, to) => supabase
      .from("credit_memo")
      .select("id, credit_memo_number, customer_account_id, customer_name_snapshot, brand_name_snapshot, issue_date, status, total_credit_amount, amount_applied, amount_remaining")
      .in("status", ["posted", "partially_applied", "fully_applied"])
      .order("issue_date", { ascending: false })
      .order("id").range(from, to)),
    financialRows((from, to) => supplierSupabase
      .from("container_vendor_invoice")
      .select("id, import_container_id, vendor_id, vendor_name_snapshot, erp_invoice_number, vendor_invoice_number, invoice_date, due_date, invoice_status")
      .order("invoice_date", { ascending: false, nullsFirst: false })
      .order("id").range(from, to)),
    financialRows((from, to) => supplierSupabase
      .from("container_service_invoice")
      .select("id, import_container_id, purchasing_agency_id, service_type, agency_name_snapshot, erp_invoice_number, agency_invoice_number, invoice_date, due_date, total_amount, invoice_status")
      .order("invoice_date", { ascending: false, nullsFirst: false })
      .order("id").range(from, to)),
    financialSection === "bills-to-pay" ? financialRows((from, to) => supplierSupabase
      .from("import_container")
      .select("id, container_number, loaded_date")
      .order("id").range(from, to)) : { data: [], error: null },
    loadPackingLists(),
  ]);
  if (invoicesError) throw new Error(invoicesError.message);
  if (paymentsError) throw new Error(paymentsError.message);
  if (paymentApplicationsError)
    throw new Error(paymentApplicationsError.message);
  if (commissionPaymentsError) throw new Error(commissionPaymentsError.message);
  if (commissionPaymentLinesError)
    throw new Error(commissionPaymentLinesError.message);
  if (creditMemosError) throw new Error(creditMemosError.message);
  if (supplierBillsError) throw new Error(supplierBillsError.message);
  if (serviceBillsError) throw new Error(serviceBillsError.message);
  if (billContainersError) throw new Error(billContainersError.message);

  const supplierBillIds = (supplierBills ?? []).map((bill) => bill.id);
  const searchInvoiceLines = viewingInvoices && Boolean(financialFilters.query?.trim() || financialFilters.skus?.trim());
  const invoiceIds = searchInvoiceLines ? (invoices ?? []).map((invoice) => invoice.id) : [];
  const customerIds = [
    ...new Set([
      ...(viewingPayments ? (payments ?? []).map((payment) => payment.customer_account_id) : []),
      ...(viewingInvoices && financialFilters.customer?.trim() ? (invoices ?? []).map((invoice) => invoice.customer_account_id) : []),
    ]),
  ];
  const commissionAgencyIds = viewingCommission
    ? [...new Set((commissionPayments ?? []).map((payment) => payment.sales_rep_agency_id))]
    : [];
  const [
    { data: supplierBillLines, error: supplierBillLinesError },
    { data: invoiceLines, error: invoiceLinesError },
    { data: financialCustomers, error: financialCustomersError },
    { data: commissionAgencies, error: commissionAgenciesError },
  ] = await Promise.all([
    relatedFinancialRows(supplierBillIds, (ids, from, to) =>
      supplierSupabase.from("container_vendor_invoice_line").select("container_vendor_invoice_id, quantity, unit_price").in("container_vendor_invoice_id", ids).order("id").range(from, to)),
    relatedFinancialRows(invoiceIds, (ids, from, to) =>
      supabase.from("customer_invoice_line").select("customer_invoice_id, product_sku_snapshot").in("customer_invoice_id", ids).order("id").range(from, to)),
    relatedFinancialRows(customerIds, (ids, from, to) =>
      supabase.from("customer_account").select("id, name, account_number").in("id", ids).order("id").range(from, to)),
    relatedFinancialRows(commissionAgencyIds, (ids, from, to) =>
      supabase.from("sales_rep_agency").select("id, name").in("id", ids).order("id").range(from, to)),
  ]);
  if (supplierBillLinesError) throw new Error(supplierBillLinesError.message);
  if (invoiceLinesError) throw new Error(invoiceLinesError.message);
  if (financialCustomersError) throw new Error(financialCustomersError.message);
  if (commissionAgenciesError) throw new Error(commissionAgenciesError.message);
  const paymentCustomerNames = new Map(
    (financialCustomers ?? []).map((customer) => [customer.id, customer.name]),
  );
  const customerAccountNumbers = new Map(
    (financialCustomers ?? []).map((customer) => [
      customer.id,
      customer.account_number,
    ]),
  );
  const commissionAgencyNames = new Map((commissionAgencies ?? []).map((agency) => [agency.id, agency.name]));
  const commissionAmountsByPaymentId = new Map<string, number>();
  const commissionItemCountsByPaymentId = new Map<string, number>();
  for (const line of commissionPaymentLines ?? []) {
    commissionAmountsByPaymentId.set(line.commission_payment_id, (commissionAmountsByPaymentId.get(line.commission_payment_id) ?? 0) + Number(line.amount_paid ?? 0));
    commissionItemCountsByPaymentId.set(line.commission_payment_id, (commissionItemCountsByPaymentId.get(line.commission_payment_id) ?? 0) + 1);
  }
  const paidCommissionStatements = ((commissionPayments ?? []) as FinancialCommissionPayment[]).filter((statement) => statement.status === "posted");
  const draftCommissionStatements = ((commissionPayments ?? []) as FinancialCommissionPayment[]).filter((statement) => statement.status === "draft");
  const availableCreditMemos = (creditMemos ?? []) as FinancialCreditMemo[];
  const appliedCreditMemos = availableCreditMemos.filter((memo) => creditMemoApplicationState(memo) === "applied");
  const partiallyAppliedCreditMemos = availableCreditMemos.filter((memo) => creditMemoApplicationState(memo) === "partially-applied");
  const outstandingCreditMemos = availableCreditMemos.filter((memo) => creditMemoApplicationState(memo) === "outstanding");
  const allInvoices = (invoices ?? []) as FinancialInvoice[];
  const billContainerById = new Map((billContainers ?? []).map((container) => [container.id, container]));
  const orderedSupplierBills: SupplierBill[] = (supplierBills ?? []).map((bill) => {
    const container = billContainerById.get(bill.import_container_id);
    const totalAmount = (supplierBillLines ?? []).filter((line) => line.container_vendor_invoice_id === bill.id).reduce((sum, line) => sum + Number(line.quantity) * Number(line.unit_price), 0);
    return { id: bill.id, container_id: bill.import_container_id, container_number: container?.container_number ?? "Unavailable", loaded_date: container?.loaded_date ?? null, vendor_id: bill.vendor_id, vendor_name: bill.vendor_name_snapshot ?? "Unknown vendor", erp_invoice_number: bill.erp_invoice_number, vendor_invoice_number: bill.vendor_invoice_number, invoice_date: bill.invoice_date, due_date: bill.due_date, total_amount: totalAmount, invoice_status: (bill.invoice_status === "paid" ? "paid" : "open") as "open" | "paid" };
  }).sort((left, right) => `${right.invoice_date ?? ""}${right.erp_invoice_number}`.localeCompare(`${left.invoice_date ?? ""}${left.erp_invoice_number}`));
  const orderedServiceBills: ServiceBill[] = (serviceBills ?? []).map((bill) => {
    const container = billContainerById.get(bill.import_container_id);
    return { id: bill.id, service_type: (bill.service_type === "container_trucking" ? "container_trucking" : bill.service_type === "tariff_broker" ? "tariff_broker" : "shipping_agency") as ServiceBill["service_type"], container_id: bill.import_container_id, container_number: container?.container_number ?? "Unavailable", loaded_date: container?.loaded_date ?? null, agency_id: bill.purchasing_agency_id, agency_name: bill.agency_name_snapshot ?? "Unknown agency", erp_invoice_number: bill.erp_invoice_number, provided_invoice_number: bill.agency_invoice_number, invoice_date: bill.invoice_date, due_date: bill.due_date, total_amount: Number(bill.total_amount), invoice_status: (bill.invoice_status === "paid" ? "paid" : "open") as ServiceBill["invoice_status"] };
  }).sort((left, right) => `${right.invoice_date ?? ""}${right.erp_invoice_number}`.localeCompare(`${left.invoice_date ?? ""}${left.erp_invoice_number}`));
  const allPayableBills: PayableBill[] = [
    ...orderedSupplierBills,
    ...orderedServiceBills,
  ].sort((left, right) =>
    `${right.invoice_date ?? ""}${right.erp_invoice_number}`.localeCompare(
      `${left.invoice_date ?? ""}${left.erp_invoice_number}`,
    ),
  );
  const pendingBills = allPayableBills
    .filter((bill) => bill.invoice_status === "open")
    .sort((left, right) =>
      `${left.invoice_date ?? "9999-12-31"}${left.erp_invoice_number}`.localeCompare(
        `${right.invoice_date ?? "9999-12-31"}${right.erp_invoice_number}`,
      ),
    );
  const pendingBillAmount = pendingBills.reduce(
    (total, bill) => total + bill.total_amount,
    0,
  );
  const overduePendingBillCount = pendingBills.filter(
    (bill) => Boolean(bill.due_date) && bill.due_date! < today,
  ).length;
  const overduePendingBillKeys = new Set(
    pendingBills
      .filter((bill) => Boolean(bill.due_date) && bill.due_date! < today)
      .map(payableBillKey),
  );
  const unpaidBillKeys = new Set(
    allPayableBills
      .filter((bill) => bill.invoice_status === "open")
      .map(payableBillKey),
  );
  const shippingAgencyBills = orderedServiceBills.filter((bill) => bill.service_type === "shipping_agency");
  const customsServiceBills = orderedServiceBills.filter((bill) => bill.service_type === "tariff_broker");
  const containerTruckingBills = orderedServiceBills.filter((bill) => bill.service_type === "container_trucking");
  const invoiceSkusById = new Map<string, string[]>();
  for (const line of invoiceLines ?? []) {
    const skus = invoiceSkusById.get(line.customer_invoice_id) ?? [];
    if (line.product_sku_snapshot) skus.push(line.product_sku_snapshot);
    invoiceSkusById.set(line.customer_invoice_id, skus);
  }
  const allPayments = (payments ?? []) as FinancialPayment[];
  const orderedPayments = [...allPayments].sort((left, right) =>
    `${right.payment_date}${right.created_at}`.localeCompare(
      `${left.payment_date}${left.created_at}`,
    ),
  );
  const invoiceById = new Map(
    allInvoices.map((invoice) => [invoice.id, invoice]),
  );
  const paymentApplicationsByPaymentId = new Map<
    string,
    FinancialPaymentApplication[]
  >();
  for (const application of (paymentApplications ??
    []) as FinancialPaymentApplication[]) {
    const applications =
      paymentApplicationsByPaymentId.get(application.customer_payment_id) ?? [];
    applications.push(application);
    paymentApplicationsByPaymentId.set(
      application.customer_payment_id,
      applications,
    );
  }
  const paymentQuery = (paymentFilters.query ?? "").trim().toLowerCase();
  const paymentDateFrom = paymentFilters.dateFrom ?? "";
  const paymentDateTo = paymentFilters.dateTo ?? "";
  const paymentCustomer = (paymentFilters.customer ?? "").trim().toLowerCase();
  const paymentPo = (paymentFilters.po ?? "").trim().toLowerCase();
  const paymentInvoice = (paymentFilters.invoice ?? "").trim().toLowerCase();
  const paymentMethod = ["credit_card", "check", "ach", "other"].includes(
    paymentFilters.method ?? "",
  )
    ? paymentFilters.method ?? ""
    : "";
  const paymentStatus = [
    "fully_applied",
    "partially_applied",
    "pending",
  ].includes(paymentFilters.status ?? "")
    ? paymentFilters.status ?? ""
    : "";
  const primaryPaymentMethods = ["credit_card", "check", "ach"];
  const filteredPayments = orderedPayments.filter((payment) => {
    if (paymentDateFrom && payment.payment_date < paymentDateFrom) return false;
    if (paymentDateTo && payment.payment_date > paymentDateTo) return false;
    const customerName = (
      paymentCustomerNames.get(payment.customer_account_id) ?? ""
    ).toLowerCase();
    if (paymentCustomer && !customerName.includes(paymentCustomer)) return false;
    const appliedInvoices = (
      paymentApplicationsByPaymentId.get(payment.id) ?? []
    )
      .map((application) => invoiceById.get(application.customer_invoice_id))
      .filter((invoice): invoice is FinancialInvoice => Boolean(invoice));
    const invoiceNumbers = appliedInvoices.map((invoice) =>
      invoice.invoice_number.toLowerCase(),
    );
    const poNumbers = appliedInvoices
      .map((invoice) => invoice.sales_order?.customer_po_number?.toLowerCase())
      .filter((po): po is string => Boolean(po));
    if (
      paymentInvoice &&
      !invoiceNumbers.some((number) => number.includes(paymentInvoice))
    )
      return false;
    if (paymentPo && !poNumbers.some((po) => po.includes(paymentPo)))
      return false;
    if (
      paymentMethod === "other"
        ? primaryPaymentMethods.includes(payment.payment_method)
        : paymentMethod && payment.payment_method !== paymentMethod
    )
      return false;
    if (paymentStatus && payment.status !== paymentStatus) return false;
    if (
      paymentQuery &&
      ![
        customerName,
        ...invoiceNumbers,
        ...poNumbers,
      ].some((value) => value.includes(paymentQuery))
    )
      return false;
    return true;
  });
  const paymentPageSize = [10, 20, 30, 50, 100].includes(
    Number(paymentFilters.pageSize),
  )
    ? Number(paymentFilters.pageSize)
    : 10;
  const paymentPagination = financialPage(filteredPayments, paymentFilters.page, paymentPageSize);
  const paymentPageRows = paymentPagination.rows;
  const filteredPaymentAmount = filteredPayments
    .filter((payment) => payment.status !== "voided")
    .reduce(
      (total, payment) => total + Number(payment.amount_received ?? 0),
      0,
    );
  const paymentDateRange = filteredPayments.length
    ? `${dateLabel(filteredPayments.at(-1)!.payment_date)} – ${dateLabel(filteredPayments[0].payment_date)}`
    : "No payments";
  const currentPaymentFilters = {
    ...paymentFilters,
    page: String(paymentPagination.page),
    pageSize: String(paymentPageSize),
    method: paymentMethod,
    status: paymentStatus,
  };
  const paymentPageHref = (page: number) => paymentListHref({ ...currentPaymentFilters, page: String(page) });
  const oldestInvoiceFirst = (invoiceList: FinancialInvoice[]) =>
    [...invoiceList].sort((left, right) =>
      `${left.invoice_date}${left.created_at}`.localeCompare(
        `${right.invoice_date}${right.created_at}`,
      ),
    );
  const newestInvoiceFirst = (invoiceList: FinancialInvoice[]) =>
    [...invoiceList].sort((left, right) =>
      `${right.invoice_date}${right.created_at}`.localeCompare(
        `${left.invoice_date}${left.created_at}`,
      ),
    );
  const outstandingInvoices = oldestInvoiceFirst(
    allInvoices.filter(
      (invoice) =>
        invoice.payment_status !== "paid" && Number(invoice.balance_due) > 0,
    ),
  );
  const overdueInvoices = outstandingInvoices.filter(
    (invoice) => Boolean(invoice.due_date) && invoice.due_date! < today,
  );
  const outstandingInvoiceAmount = outstandingInvoices.reduce(
    (total, invoice) => total + Number(invoice.balance_due),
    0,
  );
  const paidInvoices = newestInvoiceFirst(
    allInvoices.filter((invoice) => invoice.payment_status === "paid"),
  );
  const orderedAllInvoices = newestInvoiceFirst(allInvoices);
  const twelveMonthPaymentStart = new Date(`${today}T00:00:00Z`);
  twelveMonthPaymentStart.setUTCFullYear(
    twelveMonthPaymentStart.getUTCFullYear() - 1,
  );
  const twelveMonthPaymentStartDate = twelveMonthPaymentStart
    .toISOString()
    .slice(0, 10);
  const twelveMonthPaymentAmount = orderedPayments
    .filter(
      (payment) =>
        payment.status !== "voided" &&
        payment.payment_date >= twelveMonthPaymentStartDate &&
        payment.payment_date <= today,
    )
    .reduce(
      (total, payment) => total + Number(payment.amount_received ?? 0),
      0,
    );
  const financialInvoiceQuery = (financialFilters.query ?? "")
    .trim()
    .toLowerCase();
  const financialInvoiceDateFrom = financialFilters.dateFrom ?? "";
  const financialInvoiceDateTo = financialFilters.dateTo ?? "";
  const financialInvoiceStatus = ["unpaid", "partially_paid", "paid"].includes(
    financialFilters.status ?? "",
  )
    ? (financialFilters.status ?? "")
    : "";
  const financialInvoiceCustomer = (financialFilters.customer ?? "")
    .trim()
    .toLowerCase();
  const financialInvoiceSkus = (financialFilters.skus ?? "")
    .split(",")
    .map((sku) => sku.trim().toLowerCase())
    .filter(Boolean);
  const filterFinancialInvoices = (invoiceList: FinancialInvoice[]) =>
    invoiceList.filter((invoice) => {
      if (
        financialInvoiceDateFrom &&
        invoice.invoice_date < financialInvoiceDateFrom
      )
        return false;
      if (
        financialInvoiceDateTo &&
        invoice.invoice_date > financialInvoiceDateTo
      )
        return false;
      if (
        financialInvoiceStatus &&
        invoice.payment_status !== financialInvoiceStatus
      )
        return false;
      if (
        financialInvoiceCustomer &&
        ![
          invoice.customer_name_snapshot,
          customerAccountNumbers.get(invoice.customer_account_id),
          invoice.customer_account_id,
        ]
          .filter(Boolean)
          .some((value) =>
            String(value).toLowerCase().includes(financialInvoiceCustomer),
          )
      )
        return false;
      if (
        financialInvoiceSkus.length &&
        !financialInvoiceSkus.some((requestedSku) =>
          (invoiceSkusById.get(invoice.id) ?? []).some((invoiceSku) =>
            invoiceSku.toLowerCase().includes(requestedSku),
          ),
        )
      )
        return false;
      if (!financialInvoiceQuery) return true;
      return [
        invoice.invoice_number,
        invoice.customer_name_snapshot,
        invoice.brand_name_snapshot,
        invoice.invoice_status,
        invoice.payment_status,
        ...(invoiceSkusById.get(invoice.id) ?? []),
      ]
        .filter(Boolean)
        .some((value) =>
          String(value).toLowerCase().includes(financialInvoiceQuery),
        );
    });
  const newestUninvoiced = [...packingLists].sort((left, right) =>
    `${right.ship_date ?? ""}${right.created_at ?? ""}`.localeCompare(
      `${left.ship_date ?? ""}${left.created_at ?? ""}`,
    ),
  );
  const tabs = [
    {
      key: "outstanding",
      label: "Outstanding",
      count: outstandingInvoices.length,
    },
    {
      key: "overdue",
      label: "Overdue",
      count: overdueInvoices.length,
    },
    { key: "paid", label: "Paid", count: paidInvoices.length },
    { key: "all", label: "All", count: orderedAllInvoices.length },
  ];
  const selectedTab = tabs.some((tab) => tab.key === financialTab)
    ? financialTab!
    : "outstanding";
  const selectedSection = [
    "pending-invoicing",
    "invoices",
    "payments",
    "commission",
    "credit-memo",
    "bills-to-pay",
  ].includes(financialSection ?? "")
    ? financialSection!
    : "pending-invoicing";
  const commissionTabs = [
    { key: "paid", label: "Paid Commission", statements: paidCommissionStatements },
    { key: "draft", label: commissionStatementStatusLabel("draft"), statements: draftCommissionStatements },
  ];
  const selectedCommissionTab = commissionTabs.some((tab) => tab.key === financialCommissionTab)
    ? financialCommissionTab!
    : "paid";
  const creditMemoTabs = [
    { key: "applied", label: "Applied Credit Memos", memos: appliedCreditMemos },
    { key: "partially-applied", label: "Partially Applied", memos: partiallyAppliedCreditMemos },
    { key: "outstanding", label: "Ready to be Applied", memos: outstandingCreditMemos },
    { key: "all", label: "All Credit Memos", memos: availableCreditMemos },
  ];
  const selectedCreditMemoTab = creditMemoTabs.some((tab) => tab.key === financialCreditMemoTab)
    ? financialCreditMemoTab!
    : "outstanding";
  const billsTabs = [
    { key: "pending", label: "Pending Bills" },
    { key: "suppliers", label: "Suppliers" },
    { key: "shipping-agency", label: "Shipping Agency" },
    { key: "customs-services", label: "Customs Services" },
    { key: "container-trucking", label: "Container Trucking" },
    { key: "all", label: "All" },
  ];
  const selectedBillsTab = billsTabs.some((tab) => tab.key === financialBillsTab)
    ? financialBillsTab!
    : "pending";
  const commissionPage = financialPage(commissionTabs.find((tab) => tab.key === selectedCommissionTab)!.statements, financialFilters.page);
  const activeMemoTab = creditMemoTabs.find((tab) => tab.key === selectedCreditMemoTab)!;
  const memoPage = financialPage(searchCreditMemos(activeMemoTab.memos, creditMemoSearch), financialFilters.page);
  const showMemoActions = selectedCreditMemoTab !== "applied";
  const memoListHref = (tab: string, query: string, page = 1) => {
    const search = new URLSearchParams({
      module: "invoices",
      financial_section: "credit-memo",
      financial_credit_memo_tab: tab,
    });
    if (query) search.set("credit_memo_q", query);
    if (page > 1) search.set("financial_page", String(page));
    return `/?${search.toString()}`;
  };
  const billPageHref = (page: number) => `/?module=invoices&financial_section=bills-to-pay&financial_bills_tab=${selectedBillsTab}&financial_page=${page}`;
  const billPage = financialPage(({
    pending: pendingBills,
    suppliers: orderedSupplierBills,
    "shipping-agency": shippingAgencyBills,
    "customs-services": customsServiceBills,
    "container-trucking": containerTruckingBills,
    all: allPayableBills,
  } as Record<string, PayableBill[]>)[selectedBillsTab], financialFilters.page);

  return (
    <>
      <nav aria-label="Financial dashboard sections" className="metric-grid financial-dashboard-section-tabs">
        <Link aria-current={selectedSection === "pending-invoicing" ? "page" : undefined} className="metric" href="/?module=invoices&financial_section=pending-invoicing">
          <span>Pending For Invoicing</span>
          <strong>{numberFormatter.format(newestUninvoiced.length)}</strong>
        </Link>
        <Link aria-current={selectedSection === "invoices" ? "page" : undefined} className="metric" href="/?module=invoices&financial_section=invoices&financial_tab=outstanding">
          <span>Invoices</span>
          <div className="financial-outstanding-summary">
            <small>Outstanding balance</small>
            <strong className="financial-outstanding-amount">{money(outstandingInvoiceAmount)}</strong>
            <div className="financial-three-value-summary">
              <span>
                <small>Invoices</small>
                <strong>{numberFormatter.format(outstandingInvoices.length)}</strong>
              </span>
              <span>
                <small>Overdue invoices</small>
                <strong>{numberFormatter.format(overdueInvoices.length)}</strong>
              </span>
            </div>
          </div>
          <OutstandingInvoicesLoading />
        </Link>
        <Link aria-current={selectedSection === "payments" ? "page" : undefined} className="metric" href="/?module=invoices&financial_section=payments">
          <span>Payments</span>
          <small>Received in the last 12 months</small>
          <strong>{money(twelveMonthPaymentAmount)}</strong>
        </Link>
        <Link aria-current={selectedSection === "bills-to-pay" ? "page" : undefined} className="metric" href="/?module=invoices&financial_section=bills-to-pay&financial_bills_tab=pending">
          <span>Pending Bills</span>
          <div className="financial-three-value-summary">
            <span>
              <small>Total Number</small>
              <strong>{numberFormatter.format(pendingBills.length)}</strong>
            </span>
            <span>
              <small>Total Amount</small>
              <strong className="financial-bills-amount">{money(pendingBillAmount)}</strong>
            </span>
            <span>
              <small>Number Overdue</small>
              <strong>{numberFormatter.format(overduePendingBillCount)}</strong>
            </span>
          </div>
        </Link>
        <Link aria-current={selectedSection === "commission" ? "page" : undefined} className="metric" href="/?module=invoices&financial_section=commission&financial_commission_tab=paid">
          <span>Commission Statements</span>
          <strong>{numberFormatter.format(paidCommissionStatements.length + draftCommissionStatements.length)}</strong>
          <small>{numberFormatter.format(paidCommissionStatements.length)} paid · {numberFormatter.format(draftCommissionStatements.length)} ready for payment</small>
        </Link>
        <Link aria-current={selectedSection === "credit-memo" ? "page" : undefined} className="metric" href="/?module=invoices&financial_section=credit-memo&financial_credit_memo_tab=outstanding">
          <span>Credit Memos</span>
          <strong>{numberFormatter.format(availableCreditMemos.length)}</strong>
        </Link>
      </nav>
      {selectedSection === "pending-invoicing" ? (
        <PendingInvoicePackingLists packingLists={newestUninvoiced} page={financialFilters.page} />
      ) : null}
      {selectedSection === "invoices" ? <>
      <nav
        className="tab-nav financial-tab-nav"
        aria-label="Financial dashboard lists"
      >
        {tabs.map((tab) => (
          <Link
            aria-current={tab.key === selectedTab ? "page" : undefined}
            href={`/?module=invoices&financial_section=invoices&financial_tab=${tab.key}`}
            key={tab.key}
          >
            {tab.label} ({numberFormatter.format(tab.count)})
          </Link>
        ))}
      </nav>
      {selectedTab === "outstanding" ? (
        <section className="record-section">
          <h3>Outstanding Invoices</h3>
          <FinancialInvoiceTable
            emptyText="No outstanding invoices."
            filters={financialFilters}
            invoices={filterFinancialInvoices(outstandingInvoices)}
            tab="outstanding"
          />
        </section>
      ) : null}
      {selectedTab === "overdue" ? (
        <section className="record-section">
          <h3>Overdue Invoices</h3>
          <FinancialInvoiceTable
            emptyText="No overdue invoices."
            filters={financialFilters}
            invoices={filterFinancialInvoices(overdueInvoices)}
            tab="overdue"
          />
        </section>
      ) : null}
      {selectedTab === "paid" ? (
        <section className="record-section">
          <h3>Paid Invoices</h3>
          <FinancialInvoiceTable
            emptyText="No paid invoices."
            filters={financialFilters}
            invoices={filterFinancialInvoices(paidInvoices)}
            tab="paid"
          />
        </section>
      ) : null}
      {selectedTab === "all" ? (
        <section className="record-section">
          <h3>All Invoices</h3>
          <FinancialInvoiceTable
            emptyText="No invoices have been recorded."
            filters={financialFilters}
            invoices={filterFinancialInvoices(orderedAllInvoices)}
            tab="all"
          />
        </section>
      ) : null}
      </> : null}
      {selectedSection === "payments" ? (
        <section className="record-section">
          <h3>Payments</h3>
          <PaymentListControls {...paymentFilters} />
          {filteredPayments.length === 0 ? (
            <div className="empty-state">
              No payment transactions match the selected filters.
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table financial-payments-table">
                <thead>
                  <tr>
                    <th>Payment No.</th>
                    <th>Paid Invoice No.</th>
                    <th scope="col" className="financial-payment-brand">Brand</th>
                    <th>Customer</th>
                    <th>Payment Date</th>
                    <th>Method</th>
                    <th>Received</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {paymentPageRows.map((payment) => {
                    const applications =
                      paymentApplicationsByPaymentId.get(payment.id) ?? [];
                    const paidInvoices = applications
                      .map((application) => invoiceById.get(application.customer_invoice_id))
                      .filter((invoice) => invoice !== undefined);
                    return (
                      <tr key={payment.id}>
                        <td>
                          <Link
                            className="table-link"
                            href={paymentListHref(currentPaymentFilters, payment.id)}
                          >
                            {payment.payment_number}
                          </Link>
                        </td>
                        <td>
                          {applications.length
                            ? paidInvoices.map((invoice, index) => (
                                <span key={invoice.id}>
                                  {index ? ", " : ""}
                                  <Link
                                    className="table-link"
                                    href={`/?module=invoice-document&invoice=${invoice.id}`}
                                  >
                                    {invoice.invoice_number}
                                  </Link>
                                </span>
                              ))
                            : "Not applied"}
                        </td>
                        <td>{paymentBrandLabel(paidInvoices)}</td>
                        <td>
                          {paymentCustomerNames.get(
                            payment.customer_account_id,
                          ) ?? "Unknown customer"}
                        </td>
                        <td>{dateLabel(payment.payment_date)}</td>
                        <td>{paymentMethodLabel(payment.payment_method)}</td>
                        <td>{money(payment.amount_received)}</td>
                        <td>
                          <StatusBadge
                            tone={
                              payment.status === "fully_applied"
                                ? "good"
                                : payment.status === "voided"
                                  ? "danger"
                                  : "primary"
                            }
                            value={payment.status}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <FinancialListPagination {...paymentPagination} noun="payments" href={paymentPageHref} />
          <footer className="payment-list-footer">
            <span>Date Range: <strong>{paymentDateRange}</strong></span>
            <span>Total Number of Payments: <strong>{numberFormatter.format(filteredPayments.length)}</strong></span>
            <span>Total Amount: <strong>{money(filteredPaymentAmount)}</strong></span>
          </footer>
        </section>
      ) : null}
      {selectedSection === "bills-to-pay" ? <>
        <nav className="tab-nav financial-tab-nav" aria-label="Bills to pay lists">
          {billsTabs.map((tab) => <Link aria-current={tab.key === selectedBillsTab ? "page" : undefined} href={`/?module=invoices&financial_section=bills-to-pay&financial_bills_tab=${tab.key}`} key={tab.key}>{tab.label}</Link>)}
        </nav>
        {selectedBillsTab === "pending" ? <section className="record-section"><h3>Pending Bills</h3><PayableBillTable alertBillKeys={overduePendingBillKeys} bills={pendingBills.slice(billPage.start, billPage.end)} start={billPage.start} emptyText="No pending bills." /></section> : null}
        {selectedBillsTab === "suppliers" ? <section className="record-section"><h3>Supplier Bills</h3><SupplierBillTable bills={orderedSupplierBills.slice(billPage.start, billPage.end)} start={billPage.start} /></section> : null}
        {selectedBillsTab === "shipping-agency" ? <section className="record-section"><h3>Shipping Agency Bills</h3><ServiceBillTable bills={shippingAgencyBills.slice(billPage.start, billPage.end)} start={billPage.start} emptyLabel="shipping agency" /></section> : null}
        {selectedBillsTab === "customs-services" ? <section className="record-section"><h3>Customs Services Bills</h3><ServiceBillTable bills={customsServiceBills.slice(billPage.start, billPage.end)} start={billPage.start} emptyLabel="customs service" /></section> : null}
        {selectedBillsTab === "container-trucking" ? <section className="record-section"><h3>Container Trucking Bills</h3><ServiceBillTable bills={containerTruckingBills.slice(billPage.start, billPage.end)} start={billPage.start} emptyLabel="container trucking" /></section> : null}
        {selectedBillsTab === "all" ? <section className="record-section"><h3>All Bills</h3><PayableBillTable alertBillKeys={unpaidBillKeys} bills={allPayableBills.slice(billPage.start, billPage.end)} start={billPage.start} emptyText="No bills have been recorded." /></section> : null}
        <FinancialListPagination {...billPage} noun="bills" href={billPageHref} />
      </> : null}
      {selectedSection === "commission" ? <>
        <nav className="tab-nav financial-tab-nav" aria-label="Commission statement lists">
          {commissionTabs.map((tab) => <Link aria-current={tab.key === selectedCommissionTab ? "page" : undefined} href={`/?module=invoices&financial_section=commission&financial_commission_tab=${tab.key}`} key={tab.key}>{tab.label} ({numberFormatter.format(tab.statements.length)})</Link>)}
        </nav>
        <section className="record-section">
          <h3>{selectedCommissionTab === "paid" ? "Paid Commission" : commissionStatementStatusLabel("draft")}</h3>
          {commissionPage.total ? (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Commission Statement</th><th>Sales Agency</th><th>Statement Date</th><th>Included Invoices</th>
                    {selectedCommissionTab === "paid" ? <><th>Payment Date</th><th>Payment Method</th><th>Reference</th></> : null}
                    <th>Commission Total</th><th>Status</th>
                    {selectedCommissionTab === "draft" ? <th>Action</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {commissionPage.rows.map((statement) => (
                    <tr key={statement.id}>
                      <td><Link className="table-link" href={`/?module=commission-statement&commission_payment=${statement.id}`}>{statement.commission_payment_number}</Link></td>
                      <td><Link className="table-link" href={`/?module=sales-rep-agency&agency=${statement.sales_rep_agency_id}`}>{commissionAgencyNames.get(statement.sales_rep_agency_id) ?? "Unknown agency"}</Link></td>
                      <td>{dateLabel(commissionStatementDate(statement.created_at))}</td>
                      <td>{numberFormatter.format(commissionItemCountsByPaymentId.get(statement.id) ?? 0)}</td>
                      {selectedCommissionTab === "paid" ? <><td>{dateLabel(statement.payment_date)}</td><td>{paymentMethodLabel(statement.payment_type)}</td><td>{statement.payment_reference ?? "Not set"}</td></> : null}
                      <td>{money(commissionAmountsByPaymentId.get(statement.id) ?? 0)}</td>
                      <td><StatusBadge tone={statement.status === "posted" ? "good" : "primary"} value={commissionStatementStatusLabel(statement.status)} /></td>
                      {selectedCommissionTab === "draft" ? (
                        <td><div className="section-actions"><CommissionStatementActions statementId={statement.id} statementNumber={statement.commission_payment_number} statementVersion={statement.updated_at} voidAction={voidCommissionAction} /></div></td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <div className="empty-state">{selectedCommissionTab === "paid" ? "No paid commission statements have been recorded." : "No commission statements are ready for payment."}</div>}
          <FinancialListPagination {...commissionPage} noun="commission statements" href={(page) => `/?module=invoices&financial_section=commission&financial_commission_tab=${selectedCommissionTab}&financial_page=${page}`} />
        </section>
      </> : null}
      {selectedSection === "credit-memo" ? <>
        <nav className="tab-nav financial-tab-nav" aria-label="Credit memo lists">
          {creditMemoTabs.map((tab) => <Link aria-current={tab.key === selectedCreditMemoTab ? "page" : undefined} href={memoListHref(tab.key, creditMemoSearch)} key={tab.key}>{tab.label} ({numberFormatter.format(tab.memos.length)})</Link>)}
        </nav>
        <section className="record-section">
          <h3>{activeMemoTab.label}</h3>
          {memoPage.rows.some((memo) => creditMemoApplicationState(memo) !== "applied") ? <p className="invoice-section-description">Find the customer’s outstanding invoices, then use Record Payment on an eligible invoice to apply the credit memo.</p> : null}
          <CreditMemoSearch clearHref={memoListHref(selectedCreditMemoTab, "")} query={creditMemoSearch} scope={{ module: "invoices", financial_section: "credit-memo", financial_credit_memo_tab: "all" }} />
          {memoPage.total ? (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Credit Memo</th><th>Customer</th><th>Brand</th><th>Issue Date</th>
                    <th>Credit Total</th><th>Applied</th><th>Remaining</th><th>Status</th>
                    {showMemoActions ? <th>Actions</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {memoPage.rows.map((memo) => {
                    const applicationState = creditMemoApplicationState(memo);
                    return (
                      <tr key={memo.id}>
                        <td><Link className="table-link" href={`/?module=credit-memo-document&credit_memo=${memo.id}`}>{memo.credit_memo_number}</Link></td>
                        <td>{memo.customer_name_snapshot}</td>
                        <td>{memo.brand_name_snapshot}</td>
                        <td>{dateLabel(memo.issue_date)}</td>
                        <td>{money(memo.total_credit_amount)}</td>
                        <td>{money(memo.amount_applied)}</td>
                        <td>{money(memo.amount_remaining)}</td>
                        <td><StatusBadge tone={applicationState === "applied" ? "good" : "primary"} value={creditMemoApplicationLabels[applicationState]} /></td>
                        {showMemoActions ? (
                          <td>{applicationState !== "applied" ? <Link className="table-link" href={`/?module=invoices&financial_section=invoices&financial_tab=outstanding&financial_advanced=1&financial_customer=${memo.customer_account_id}`}>Find Outstanding Invoices</Link> : null}</td>
                        ) : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : <div className="empty-state">{creditMemoSearch ? "No credit memos match this number in the selected list." : selectedCreditMemoTab === "all" ? "No posted credit memos have been recorded." : selectedCreditMemoTab === "applied" ? "No fully applied credit memos have been recorded." : selectedCreditMemoTab === "partially-applied" ? "No partially applied credit memos have been recorded." : "No credit memos are ready to be applied."}</div>}
          <FinancialListPagination {...memoPage} noun="credit memos" href={(page) => memoListHref(selectedCreditMemoTab, creditMemoSearch, page)} />
        </section>
      </> : null}
    </>
  );
}
