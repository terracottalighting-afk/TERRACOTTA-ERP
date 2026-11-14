import Link from "next/link";
import { ProductPerformanceReport, type ProductPerformanceReportProps } from "@/components/reports/product-performance-report";
import { BestSellersReport } from "@/components/reports/best-sellers-report";
import { WorstSellersReport } from "@/components/reports/worst-sellers-report";
import { ClaimsReport } from "@/components/reports/claims-report";
import { StockReport } from "@/components/reports/stock-report";
import { ProductDistributionsReport } from "@/components/reports/product-distributions-report";
import { ProductDataAuditReport } from "@/components/reports/product-data-audit-report";
import { getProductDataAudit, auditFields, type AuditResult } from "@/lib/product-data-audit";
import { CustomerPerformanceReport } from "@/components/reports/customer-performance-report";
import { PrimaryShowroomsReport } from "@/components/reports/primary-showrooms-report";
import { CustomerOverviewReport } from "@/components/reports/customer-overview-report";
import { SalesActivityReport } from "@/components/reports/sales-activity-report";
import { BackorderedItemsReport } from "@/components/reports/backordered-items-report";
import { DisplayOrdersReport } from "@/components/reports/display-orders-report";
import { CustomerSupportOverviewReport } from "@/components/reports/customer-support-overview-report";
import { PurchasingExpensesReport } from "@/components/reports/purchasing-expenses-report";
import { ProductsPurchasedReport } from "@/components/reports/products-purchased-report";
import { getCustomerPerformance, getCustomerPerformanceOptions } from "@/lib/customer-performance-data";
import { getCustomerOverview } from "@/lib/customer-overview-data";
import { getSalesActivity, salesActivityRange } from "@/lib/sales-activity-data";
import { getBackorderedItems } from "@/lib/backordered-items-data";
import { getDisplayOrders } from "@/lib/display-orders-data";
import { getCustomerSupportOverview } from "@/lib/customer-support-overview-data";
import { getPurchasingExpenseReport } from "@/lib/purchasing-expense-report-data";
import { getPurchasingProductsOverview } from "@/lib/purchasing-products-overview-data";
import { purchasingExpenseRange } from "@/lib/purchasing-expense-summary";
import { getPrimaryShowroomsReport } from "@/lib/primary-showrooms-report-data";
import { getBestSellers, getBestSellerTerritories, getSellerBrands, type BestSellersData } from "@/lib/best-sellers-data";
import { getWorstSellers } from "@/lib/worst-sellers-data";
import { getClaimsReport, type ClaimsSort } from "@/lib/claims-report-data";
import { getStockReport, type StockSort } from "@/lib/stock-report-data";
import { getProductDistributions, type PriceBasis, type ProductDistributionsData } from "@/lib/product-distributions-data";
import { getPerformanceProduct, getProductPerformance, searchPerformanceProducts } from "@/lib/product-performance-data";
import { productPerformanceRange, validProductPerformanceDate } from "@/lib/product-performance";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";

type ReportTab = {
  id: string;
  label: string;
  description: string;
  reportCode?: string;
  href?: string;
  action?: string;
};

type ReportCategory = { id: string; label: string; tabs: ReportTab[] };

const categories: ReportCategory[] = [
  { id: "products", label: "Products", tabs: [
    { id: "performance", label: "Product Performance", reportCode: "product.performance_audit", description: "Sales, returns, and territory performance by product." },
    { id: "best-sellers", label: "Best Sellers", reportCode: "product.best_seller", description: "Ranked best sellers by pieces or sales amount." },
    { id: "worst-sellers", label: "Worst Sellers", description: "Find products with low or no net sales in a selected period." },
    { id: "claims", label: "Claims", description: "Rank products by customer claims or defect rate." },
    { id: "stock", label: "Stock", description: "Low available stock and estimated days to sell out." },
    { id: "distributions", label: "Distributions", description: "SKU distribution by product type, Style / Suite, and price range." },
    { id: "data-audit", label: "Product Data Audit", description: "Find products with missing profile, specifications, channel data, boxes, images, locations, or documents." },
  ] },
  { id: "customers", label: "Customers", tabs: [
    { id: "overview", label: "Overview", description: "Account activity and distribution by account type and sales territory." },
    { id: "performance", label: "Customer Performance", description: "Customer sales and shipped displays by account type, territory, and showroom." },
    { id: "showroom", label: "Primary Showrooms", description: "Primary showroom locations, displays, expiration dates, and recent sales." },
  ] },
  { id: "sales-orders", label: "Sales & Orders", tabs: [
    { id: "sales-activity", label: "Sales Activity", description: "Orders, shipments, and issued credits by period, territory, and account type." },
    { id: "backorders", label: "Backordered Items", reportCode: "shipping.backordered_items", description: "Current backordered SKUs, next ETA, and linked customer PO numbers." },
    { id: "display-orders", label: "Display Orders", description: "Display orders grouped by customer with pieces, discounts, and values." },
  ] },
  { id: "business-analysis", label: "Business Analysis", tabs: [
    { id: "financial", label: "Financial Overview", reportCode: "finance.company_dashboard", description: "Invoices, payments, balances, and payables.", href: "/?module=invoices", action: "Open financial workspace" },
  ] },
  { id: "purchasing", label: "Purchasing", tabs: [
    { id: "expenses", label: "Purchasing Expenses", description: "Orders placed and payments to vendors, freight agencies, and customs brokers." },
    { id: "products-purchased", label: "Products Purchased", description: "Purchased SKUs ranked by quantity, with linked POs and containers." },
    { id: "open-pos", label: "Open Vendor POs", reportCode: "purchasing.open_vendor_pos", description: "Open purchase orders, expected dates, and quantities.", href: "/?module=purchasing", action: "Open purchasing" },
  ] },
  { id: "customer-support", label: "Customer Support", tabs: [
    { id: "overview", label: "Overview", description: "RGA activity, credits, and replacement shipments by SKU and customer." },
    { id: "rga", label: "RGA Action Queue", reportCode: "rga.action_dashboard", description: "Returns, replacements, credits, and open RGA actions.", href: "/?module=rga", action: "Open RGA" },
  ] },
];

export async function ReportsDashboard({ categoryId, tabId, productId, productQuery, period, from, to, territoryId, sort, threshold, brandId, priceBasis, accountTypeId, showroom, expiresBy, sent, emailError, auditTab, auditField, auditRun }: {
  categoryId?: string;
  tabId?: string;
  productId?: string;
  productQuery?: string;
  period?: string;
  from?: string;
  to?: string;
  territoryId?: string;
  sort?: string;
  threshold?: string;
  brandId?: string;
  priceBasis?: string;
  accountTypeId?: string;
  showroom?: string;
  expiresBy?: string;
  sent?: string;
  emailError?: string;
  auditTab?: string;
  auditField?: string;
  auditRun?: string;
}) {
  const category = categories.find((item) => item.id === categoryId) ?? categories[0];
  const tab = category.tabs.find((item) => item.id === tabId) ?? category.tabs[0];
  const { data, error } = await createSupabaseUntypedAdminClient()
    .from("report_definition")
    .select("report_code,name,description")
    .in("report_code", categories.flatMap((item) => item.tabs.map((report) => report.reportCode).filter((code): code is string => Boolean(code))));
  const definitions = new Map((data ?? []).map((item) => [item.report_code, item]));
  const definition = tab.reportCode ? definitions.get(tab.reportCode) : undefined;
  const isProductPerformance = category.id === "products" && tab.id === "performance";
  const isBestSellers = category.id === "products" && tab.id === "best-sellers";
  const isWorstSellers = category.id === "products" && tab.id === "worst-sellers";
  const isClaims = category.id === "products" && tab.id === "claims";
  const isStock = category.id === "products" && tab.id === "stock";
  const isDistributions = category.id === "products" && tab.id === "distributions";
  const isProductDataAudit = category.id === "products" && tab.id === "data-audit";
  const isCustomerPerformance = category.id === "customers" && tab.id === "performance";
  const isCustomerOverview = category.id === "customers" && tab.id === "overview";
  const isPrimaryShowrooms = category.id === "customers" && tab.id === "showroom";
  const isSalesActivity = category.id === "sales-orders" && tab.id === "sales-activity";
  const isBackorderedItems = category.id === "sales-orders" && tab.id === "backorders";
  const isDisplayOrders = category.id === "sales-orders" && tab.id === "display-orders";
  const isCustomerSupportOverview = category.id === "customer-support" && tab.id === "overview";
  const isPurchasingExpenses = category.id === "purchasing" && tab.id === "expenses";
  const isProductsPurchased = category.id === "purchasing" && tab.id === "products-purchased";
  const isLiveReport = isProductPerformance || isBestSellers || isWorstSellers || isClaims || isStock || isDistributions || isProductDataAudit || isCustomerPerformance || isCustomerOverview || isPrimaryShowrooms || isSalesActivity || isBackorderedItems || isDisplayOrders || isCustomerSupportOverview || tab.id === "expenses" || tab.id === "products-purchased";
  let productDataAudit: AuditResult | null = null;
  let productDataAuditError: string | null = null;
  if (isProductDataAudit && auditRun === "1") {
    if (!auditFields(auditTab ?? "profile").some((field) => field.key === auditField)) {
      productDataAuditError = "Choose an attribute or check before searching.";
    } else {
      try { productDataAudit = await getProductDataAudit(auditTab ?? "profile", auditField!); }
      catch (cause) { productDataAuditError = cause instanceof Error ? cause.message : "The audit could not be loaded."; }
    }
  }
  let performanceReport: ProductPerformanceReportProps | null = null;
  if (isProductPerformance) {
    const range = productPerformanceRange(period, from, to);
    let reportError = range.error;
    let product: ProductPerformanceReportProps["product"] = null;
    let results: ProductPerformanceReportProps["results"] = [];
    let performance: Awaited<ReturnType<typeof getProductPerformance>> | null = null;
    try {
      [product, results] = await Promise.all([
        productId ? getPerformanceProduct(productId) : Promise.resolve(null),
        productQuery ? searchPerformanceProducts(productQuery) : Promise.resolve([]),
      ]);
      if (productId && !product) reportError = "The selected product could not be found.";
      if (product && !reportError) performance = await getProductPerformance(product.id, range.from, range.to);
    } catch (cause) {
      reportError = cause instanceof Error ? cause.message : "The product report could not be loaded.";
    }
    performanceReport = {
      product, results, query: productQuery?.slice(0, 80) ?? "", ...range,
      error: reportError, summary: performance?.summary ?? null,
      currency: performance?.currencies[0] ?? "USD",
      mixedCurrencies: (performance?.currencies.length ?? 0) > 1,
      invoiceLineCount: performance?.invoiceLineCount ?? 0,
      creditLineCount: performance?.creditLineCount ?? 0,
      unlinkedCreditCount: performance?.unlinkedCreditCount ?? 0,
      purchasedOrderedPieces: performance?.purchasedOrderedPieces ?? 0,
      purchasedDeliveredPieces: performance?.purchasedDeliveredPieces ?? 0,
    };
  }
  const bestRange = productPerformanceRange(["2y", "1y", "6m", "3m", "custom"].includes(period ?? "") ? period : "1y", from, to);
  const bestSort = sort === "amount" ? "amount" : "pieces";
  let bestData: BestSellersData | null = null;
  let bestTerritories: { id: string; name: string }[] = [];
  let sellerBrands: { id: string; name: string }[] = [];
  let bestError = bestRange.error;
  let sellerFilterError: string | null = null;
  if (isBestSellers || isWorstSellers || isDistributions) {
    try {
      sellerBrands = await getSellerBrands();
      if (brandId && !sellerBrands.some((item) => item.id === brandId)) sellerFilterError = "Select a valid brand.";
    } catch (cause) {
      sellerFilterError = cause instanceof Error ? cause.message : "Brands could not be loaded.";
    }
  }
  if (isBestSellers) {
    try {
      bestTerritories = await getBestSellerTerritories();
      if (territoryId && !bestTerritories.some((item) => item.id === territoryId)) bestError = "Select a valid territory.";
      if (!bestError && !sellerFilterError) bestData = await getBestSellers(bestRange.from, bestRange.to, territoryId ?? "", bestSort, brandId ?? "");
    } catch (cause) {
      bestError = cause instanceof Error ? cause.message : "Best Sellers could not be loaded.";
    }
  }
  const worstThreshold = threshold === undefined ? 10 : Number(threshold);
  let worstData: Awaited<ReturnType<typeof getWorstSellers>> | null = null;
  let worstError = bestRange.error;
  if (isWorstSellers && !worstError && !sellerFilterError) {
    try {
      worstData = await getWorstSellers(bestRange.from, bestRange.to, worstThreshold, brandId ?? "");
    } catch (cause) {
      worstError = cause instanceof Error ? cause.message : "Worst Sellers could not be loaded.";
    }
  }
  const claimsSort: ClaimsSort = sort === "defect_rate" ? "defect_rate" : "claims";
  let claimsData: Awaited<ReturnType<typeof getClaimsReport>> | null = null;
  let claimsError = bestRange.error;
  if (isClaims && !claimsError) {
    try {
      claimsData = await getClaimsReport(bestRange.from, bestRange.to, claimsSort);
    } catch (cause) {
      claimsError = cause instanceof Error ? cause.message : "Claims report could not be loaded.";
    }
  }
  const stockSort: StockSort = sort === "sellout_days" ? "sellout_days" : "stock";
  let stockData: Awaited<ReturnType<typeof getStockReport>> | null = null;
  let stockError: string | null = null;
  if (isStock) {
    try {
      stockData = await getStockReport(worstThreshold, stockSort);
    } catch (cause) {
      stockError = cause instanceof Error ? cause.message : "Stock report could not be loaded.";
    }
  }
  const selectedPriceBasis: PriceBasis = priceBasis === "imap_price" || priceBasis === "msrp_price" ? priceBasis : "default_price";
  let distributionsData: ProductDistributionsData | null = null;
  let distributionsError: string | null = sellerFilterError;
  if (isDistributions && !distributionsError) {
    try {
      distributionsData = await getProductDistributions(brandId ?? "", selectedPriceBasis);
    } catch (cause) {
      distributionsError = cause instanceof Error ? cause.message : "Distributions could not be loaded.";
    }
  }
  const customerRange = productPerformanceRange(["2y", "1y", "6m", "3m", "custom"].includes(period ?? "") ? period : "1y", from, to);
  const customerSort = sort === "asc" ? "asc" : "desc";
  const selectedShowroom = showroom === "yes" || showroom === "no" ? showroom : "all";
  let customerOptions: Awaited<ReturnType<typeof getCustomerPerformanceOptions>> = { accountTypes: [], territories: [] };
  let customerData: Awaited<ReturnType<typeof getCustomerPerformance>> | null = null;
  let customerError = customerRange.error;
  if (isCustomerPerformance) {
    try {
      customerOptions = await getCustomerPerformanceOptions();
      if (accountTypeId && !customerOptions.accountTypes.some((item) => item.id === accountTypeId)) customerError = "Select a valid account type.";
      if (territoryId && !customerOptions.territories.some((item) => item.id === territoryId)) customerError = "Select a valid territory.";
      if (!customerError) customerData = await getCustomerPerformance(customerRange.from, customerRange.to, accountTypeId ?? "", territoryId ?? "", selectedShowroom, customerSort);
    } catch (cause) {
      customerError = cause instanceof Error ? cause.message : "Customer Performance could not be loaded.";
    }
  }
  const showroomRange = productPerformanceRange("1y");
  let primaryShowroomTerritories: { id: string; name: string }[] = [];
  let primaryShowroomData: Awaited<ReturnType<typeof getPrimaryShowroomsReport>> | null = null;
  let primaryShowroomError: string | null = expiresBy && !validProductPerformanceDate(expiresBy) ? "Enter a valid expiration date." : null;
  if (isPrimaryShowrooms) {
    try {
      primaryShowroomTerritories = await getBestSellerTerritories();
      if (territoryId && !primaryShowroomTerritories.some((item) => item.id === territoryId)) primaryShowroomError = "Select a valid territory.";
      if (!primaryShowroomError) primaryShowroomData = await getPrimaryShowroomsReport(territoryId ?? "", expiresBy ?? "");
    } catch (cause) {
      primaryShowroomError = cause instanceof Error ? cause.message : "Primary Showrooms could not be loaded.";
    }
  }
  let customerOverview: Awaited<ReturnType<typeof getCustomerOverview>> | null = null;
  let customerOverviewError: string | null = null;
  if (isCustomerOverview) {
    try {
      customerOverview = await getCustomerOverview();
    } catch (cause) {
      customerOverviewError = cause instanceof Error ? cause.message : "Customer Overview could not be loaded.";
    }
  }
  const salesRange = salesActivityRange(period, from, to);
  let salesActivity: Awaited<ReturnType<typeof getSalesActivity>> | null = null;
  let salesActivityError = salesRange.error;
  if (isSalesActivity && !salesActivityError) {
    try {
      salesActivity = await getSalesActivity(salesRange.from, salesRange.to);
    } catch (cause) {
      salesActivityError = cause instanceof Error ? cause.message : "Sales Activity could not be loaded.";
    }
  }
  let backorderedItems: Awaited<ReturnType<typeof getBackorderedItems>> | null = null;
  let backorderedItemsError: string | null = null;
  if (isBackorderedItems) {
    try {
      backorderedItems = await getBackorderedItems();
    } catch (cause) {
      backorderedItemsError = cause instanceof Error ? cause.message : "Backordered items could not be loaded.";
    }
  }
  const displayRange = salesActivityRange(period ?? "12m", from, to);
  let displayOrders: Awaited<ReturnType<typeof getDisplayOrders>> | null = null;
  let displayOrdersError = displayRange.error;
  if (isDisplayOrders && !displayOrdersError) {
    try {
      displayOrders = await getDisplayOrders(displayRange.from, displayRange.to);
    } catch (cause) {
      displayOrdersError = cause instanceof Error ? cause.message : "Display orders could not be loaded.";
    }
  }
  const supportRange = salesActivityRange(period ?? "12m", from, to);
  let supportData: Awaited<ReturnType<typeof getCustomerSupportOverview>> | null = null;
  let supportError = supportRange.error;
  if (isCustomerSupportOverview && !supportError) {
    try {
      supportData = await getCustomerSupportOverview(supportRange.from, supportRange.to, brandId ?? "");
      if (brandId && !supportData.brands.some((brand) => brand.id === brandId)) supportError = "Select a valid brand.";
    } catch (cause) {
      supportError = cause instanceof Error ? cause.message : "Customer Support Overview could not be loaded.";
    }
  }
  const expenseRange = purchasingExpenseRange(period, from, to);
  let expenseData: Awaited<ReturnType<typeof getPurchasingExpenseReport>> | null = null;
  let expenseError = expenseRange.error;
  if (isPurchasingExpenses && !expenseError) {
    try {
      expenseData = await getPurchasingExpenseReport(expenseRange.from, expenseRange.to);
    } catch (cause) {
      expenseError = cause instanceof Error ? cause.message : "Purchasing Expenses could not be loaded.";
    }
  }
  let purchasedData: Awaited<ReturnType<typeof getPurchasingProductsOverview>> | null = null;
  let purchasedError = expenseRange.error;
  if (isProductsPurchased && !purchasedError) {
    try {
      purchasedData = await getPurchasingProductsOverview(expenseRange.from, expenseRange.to);
    } catch (cause) {
      purchasedError = cause instanceof Error ? cause.message : "Products Purchased could not be loaded.";
    }
  }

  return <section className="reports-dashboard">
    <div className="reports-dashboard-header"><h2>Report Categories</h2><p>Select a category and report to view its available workspace.</p></div>
    <nav aria-label="Report categories" className="reports-category-tabs">
      {categories.map((item) => <Link aria-current={category.id === item.id ? "page" : undefined} className="reports-category-tab" href={`/?module=reports&report_category=${item.id}`} key={item.id}>
        <strong>{item.label}</strong><span>{item.tabs.length} {item.tabs.length === 1 ? "report" : "reports"}</span>
      </Link>)}
    </nav>
    <div className="reports-category-content">
      <nav aria-label={`${category.label} reports`} className="tab-strip tab-strip--nested reports-subtabs">
        {category.tabs.map((item) => <Link aria-current={tab.id === item.id ? "page" : undefined} href={`/?module=reports&report_category=${category.id}&report_tab=${item.id}`} key={item.id}>{item.label}</Link>)}
      </nav>
      <div className="reports-selected-report">
        <div className="reports-selected-heading"><div><span className="eyebrow">{category.label}</span><h3>{isBackorderedItems ? tab.label : definition?.name ?? tab.label}</h3></div><span className={isLiveReport ? "reports-availability reports-availability--live" : "reports-availability"}>{isLiveReport ? "Available" : definition ? "Configured" : tab.href ? "Workspace" : "Not configured"}</span></div>
        <p>{isBackorderedItems ? tab.description : definition?.description ?? tab.description}</p>
        {isProductPerformance && performanceReport ? <ProductPerformanceReport report={performanceReport} />
          : isBestSellers ? <BestSellersReport brandId={brandId ?? ""} brands={sellerBrands} data={bestData} emailConfigured={Boolean(process.env.POSTMARK_SERVER_TOKEN && process.env.POSTMARK_FROM_EMAIL)} emailError={emailError} error={sellerFilterError ?? bestError} from={bestRange.from} period={bestRange.period} sent={sent === "1"} sort={bestSort} territoryId={territoryId ?? ""} territories={bestTerritories} to={bestRange.to} />
          : isWorstSellers ? <WorstSellersReport brandId={brandId ?? ""} brands={sellerBrands} data={worstData} error={sellerFilterError ?? worstError} from={bestRange.from} period={bestRange.period} threshold={worstThreshold} to={bestRange.to} />
          : isClaims ? <ClaimsReport data={claimsData} error={claimsError} from={bestRange.from} period={bestRange.period} sort={claimsSort} to={bestRange.to} />
          : isStock ? <StockReport data={stockData} error={stockError} sort={stockSort} threshold={worstThreshold} />
          : isDistributions ? <ProductDistributionsReport brandId={brandId ?? ""} brands={sellerBrands} data={distributionsData} error={distributionsError} priceBasis={selectedPriceBasis} />
          : isProductDataAudit ? <ProductDataAuditReport tab={auditTab ?? "profile"} field={auditField ?? ""} searched={auditRun === "1"} result={productDataAudit} error={productDataAuditError} />
          : isCustomerPerformance ? <CustomerPerformanceReport accountTypeId={accountTypeId ?? ""} accountTypes={customerOptions.accountTypes} currencies={customerData?.currencies ?? []} error={customerError} from={customerRange.from} period={customerRange.period} rows={customerData?.rows ?? null} showroom={selectedShowroom} sort={customerSort} territories={customerOptions.territories} territoryId={territoryId ?? ""} to={customerRange.to} unlinkedCredits={customerData?.unlinkedCredits ?? 0} />
          : isCustomerOverview ? <CustomerOverviewReport data={customerOverview} error={customerOverviewError} />
          : isPrimaryShowrooms ? <PrimaryShowroomsReport accounts={primaryShowroomData?.accounts ?? null} error={primaryShowroomError} expiresBy={expiresBy ?? ""} from={primaryShowroomData?.from ?? showroomRange.from} territories={primaryShowroomTerritories} territoryId={territoryId ?? ""} to={primaryShowroomData?.to ?? showroomRange.to} />
          : isSalesActivity ? <SalesActivityReport data={salesActivity} error={salesActivityError} from={salesRange.from} period={salesRange.period} to={salesRange.to} />
          : isBackorderedItems ? <BackorderedItemsReport error={backorderedItemsError} rows={backorderedItems} />
          : isDisplayOrders ? <DisplayOrdersReport error={displayOrdersError} from={displayRange.from} groups={displayOrders} period={displayRange.period} to={displayRange.to} />
          : isCustomerSupportOverview ? <CustomerSupportOverviewReport brandId={brandId ?? ""} data={supportData} error={supportError} from={supportRange.from} period={supportRange.period} to={supportRange.to} />
          : isPurchasingExpenses ? <PurchasingExpensesReport data={expenseData} error={expenseError} from={expenseRange.from} period={expenseRange.period} to={expenseRange.to} />
          : isProductsPurchased ? <ProductsPurchasedReport data={purchasedData} error={purchasedError} from={expenseRange.from} period={expenseRange.period} to={expenseRange.to} />
          : isLiveReport ? <Link className="primary-action" href={tab.href!}>{tab.action}</Link>
          : tab.href ? <><p className="reports-context-note">This opens the existing workspace. A dedicated report view is not connected here yet.</p><Link className="secondary-action secondary-action--light" href={tab.href}>{tab.action}</Link></>
          : <p className="reports-context-note">{definition ? "This report is defined, but its report view is not connected yet." : "This report has not been configured yet."}</p>}
        {error ? <p className="form-error" role="alert">Report definitions could not be loaded: {error.message}</p> : null}
      </div>
    </div>
  </section>;
}
