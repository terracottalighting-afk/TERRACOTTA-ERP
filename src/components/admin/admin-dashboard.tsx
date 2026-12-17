import type { ErpEditorAction } from "@/components/ui/erp-form";
import Link from "next/link";
import { StaffDirectory } from "./staff-directory";
import { StaffRoleSettings } from "./staff-role-settings";
import { loadStaffIdentity } from "@/lib/staff-access";
import { staffMayUse } from "@/lib/erp-workspace-access";
import { SignInAppearanceSettings } from "./sign-in-appearance-settings";
import { DataImport } from "./data-import";
import { AdminTabs } from "./admin-tabs";
import { adminAreaGroups } from "./admin-tab-config";
import { BrandSettingsManager, type BrandProfile } from "./brand-settings-manager";
import { createSupabaseAdminClient, createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";
import { ProductSettingsSections } from "./product-settings-sections";
import { CustomerSettingsManager } from "./customer-settings-manager";
import { TerritoryDirectory } from "./territory-directory";
import { WarehouseDirectory } from "./warehouse-directory";
import { FreightLevelManager } from "./freight-level-manager";
import { FreightCarrierManager } from "./freight-carrier-manager";
import { DropshipSettingsManager } from "./dropship-settings-manager";
import { PrimaryShowroomSettingsManager } from "./primary-showroom-settings-manager";
import { PaymentRiskSettingsManager } from "./payment-risk-settings-manager";
import { savePaymentRiskSettingsAction } from "./payment-risk-settings-actions";
import { PurchasingSettingsManager } from "./purchasing-settings-manager";
import { ReportSettingsManager } from "./report-settings-manager";
import { ExFactoryQaSettingsManager } from "./ex-factory-qa-settings-manager";
import { DataExportSettingsManager } from "./data-export-settings-manager";
import { OrderSettingsManager, type OrderStatusReasonSetting } from "./order-settings-manager";
import { saveOrderStatusSettingsAction } from "./order-settings-actions";
import { AddressSettingsManager } from "./address-settings-manager";
import { saveAddressRegionSettingsAction } from "./address-settings-actions";
import { configuredAddressCountries } from "@/lib/address-region-settings";
import { getErpMarketLogos } from "@/lib/erp-identity";
import { getSignInAppearance } from "@/lib/sign-in-appearance";
import { configuredOrderStatusSettings, ORDER_STATUS_SETTING_KEY } from "@/lib/order-status-settings";
import { getProductDataExportWorkspace } from "@/lib/product-data-export-workspace";
import { configuredContainerStatusOptions, DEFAULT_CONTAINER_STATUSES } from "@/lib/purchasing";
import { UNASSIGNED_INVENTORY_SETTING_KEY } from "@/lib/unassigned-inventory-policy";
import { configuredPaymentRiskSettings, PAYMENT_RISK_SETTING_KEY } from "@/lib/payment-risk";
import { REPORT_TYPE_OPTIONS, reportMappingObjectSources, type ReportDefinition, type ReportFieldMapping, type ReportMappingObjectSourceSetting, type ReportSettingType } from "@/lib/report-settings";

export async function AdminDashboard({ addReportAction, addReportTypeAction, assignReportTypeAction, assignStyleAction, createDataExportProfileAction, createReportMappingAction, deactivateCustomerSettingAction, deactivateOrderStatusReasonAction, deactivateProductSettingAction, deactivateQaSettingAction, deactivateWarehousesAction, deleteReportMappingAction, editReportMappingAction, editReportTypeAction, erpLogoUrl, error, saveBrandAction, saveErpIdentityAction, setBrandActiveAction, saveCustomerSettingAction, saveDataExportProfileAction, saveDropshipSettingsAction, saveFreightCarrierAction, saveFreightLevelAction, saveMappingObjectSourcesAction, saveOrderStatusReasonAction, savePrimaryShowroomSettingsAction, saveProductPricingSettingsAction, saveProductSettingAction, saveUnassignedInventorySettingsAction, savePurchasingSettingsAction, saveQaAreaAction, saveQaPointAction, selectedDataExportProfileId, selectedFreightTab, selectedQaAreaId, selectedProductSettingsSection, selectedTab, uploadXoMappingAction }: { addReportAction: (formData: FormData) => Promise<void>; addReportTypeAction: ErpEditorAction; assignReportTypeAction: (formData: FormData) => Promise<void>; assignStyleAction: (formData: FormData) => Promise<void>; createDataExportProfileAction: (formData: FormData) => Promise<void>; createReportMappingAction: (formData: FormData) => Promise<void>; deactivateCustomerSettingAction: (formData: FormData) => Promise<void>; deactivateOrderStatusReasonAction: (formData: FormData) => Promise<void>; deactivateProductSettingAction: (formData: FormData) => Promise<void>; deactivateQaSettingAction: (formData: FormData) => Promise<void>; deactivateWarehousesAction: (formData: FormData) => Promise<void>; deleteReportMappingAction: (formData: FormData) => Promise<void>; editReportMappingAction: (formData: FormData) => Promise<void>; editReportTypeAction: ErpEditorAction; erpLogoUrl: string | null; error?: string; saveBrandAction: (formData: FormData) => Promise<void>; saveErpIdentityAction: (formData: FormData) => Promise<void>; setBrandActiveAction: (formData: FormData) => Promise<void>; saveCustomerSettingAction: ErpEditorAction; saveDataExportProfileAction: (formData: FormData) => Promise<void>; saveDropshipSettingsAction: (formData: FormData) => Promise<void>; saveFreightCarrierAction: ErpEditorAction; saveFreightLevelAction: (formData: FormData) => Promise<void>; saveMappingObjectSourcesAction: (formData: FormData) => Promise<void>; saveOrderStatusReasonAction: ErpEditorAction; savePrimaryShowroomSettingsAction: ErpEditorAction; saveProductPricingSettingsAction: (formData: FormData) => Promise<void>; saveProductSettingAction: (formData: FormData) => Promise<void>; saveUnassignedInventorySettingsAction: (formData: FormData) => Promise<void>; savePurchasingSettingsAction: (formData: FormData) => Promise<void>; saveQaAreaAction: (formData: FormData) => Promise<void>; saveQaPointAction: (formData: FormData) => Promise<void>; selectedDataExportProfileId?: string; selectedFreightTab?: string; selectedQaAreaId?: string; selectedProductSettingsSection?: string; selectedTab?: string; uploadXoMappingAction: (formData: FormData) => Promise<void> }) {
  const activeArea = adminAreaGroups.flatMap((group) => [...group.areas]).find((area) => area.id === selectedTab) ?? adminAreaGroups[0].areas[0];
  const activeTab = activeArea.id;
  const identity = await loadStaffIdentity();
  const systemAdmin = identity.state === "active" && !identity.needsMfa && Boolean(identity.staff.last_login_at) && identity.isAdmin;
  if (!systemAdmin && (activeTab !== "data_export" || !await staffMayUse(identity, "export.settings"))) {
    return <p role="alert">You do not have access to this Admin area.</p>;
  }
  if (activeTab === "data_import") return <section className="dashboard-panel admin-dashboard">
    <AdminTabs activeArea={activeArea} />
    <DataImport />
  </section>;
  if (activeTab === "users") return <section className="dashboard-panel admin-dashboard">
    <AdminTabs activeArea={activeArea} />
    <StaffDirectory />
  </section>;
  if (activeTab === "roles") return <section className="dashboard-panel admin-dashboard">
    <AdminTabs activeArea={activeArea} />
    <StaffRoleSettings />
  </section>;
  if (activeTab === "sign_in_appearance") {
    const [appearance, brands] = await Promise.all([getSignInAppearance(), getErpMarketLogos()]);
    return <section className="dashboard-panel admin-dashboard">
      <AdminTabs activeArea={activeArea} />
      {appearance.error ? <p className="form-error" role="alert">Could not load Sign-in Appearance. Reload this page to try again.</p>
        : <SignInAppearanceSettings artworkUrl={appearance.artworkUrl} revision={appearance.revision} logos={brands} />}
    </section>;
  }

  const supabase = createSupabaseAdminClient();
  if (activeTab === "data_export") {
    const [brands, categories, attributes, canWrite, canDownload] = await Promise.all([
      supabase.from("brand").select("id, brand_code, name, is_active").order("name"),
      supabase.from("product_category").select("id, category_code, name, is_active").order("name"),
      supabase.from("product_spec_attribute").select("attribute_name").eq("is_active", true).order("attribute_name"),
      staffMayUse(identity, "export.settings", "write"),
      staffMayUse(identity, "export.workbooks"),
    ]);
    if (brands.error || categories.error || attributes.error) return <p role="alert">Data Export settings could not be loaded.</p>;
    const workspace = await getProductDataExportWorkspace(brands.data ?? [], categories.data ?? []);
    const sources = reportMappingObjectSources("product", [...new Set((attributes.data ?? []).map(({ attribute_name }) => attribute_name).filter(Boolean))]);
    return <section className="dashboard-panel admin-dashboard">
      <AdminTabs activeArea={activeArea} onlyActive={!systemAdmin} />
      <section aria-label={activeArea.label} className="section-stack admin-area-content">
        <article className="data-section tab-panel--flush">
          <DataExportSettingsManager createAction={createDataExportProfileAction} definitions={workspace.definitions} error={error} key={selectedDataExportProfileId ?? "data-mappings"} profiles={workspace.profiles} samples={workspace.samples} saveAction={saveDataExportProfileAction} selectedProfileId={selectedDataExportProfileId} sources={sources} uploadXoMappingAction={uploadXoMappingAction} xoDraft={workspace.xoDraft} xoMapping={workspace.xoMapping} canWrite={canWrite} canDownload={canDownload} />
        </article>
      </section>
    </section>;
  }
  const untypedSupabase = createSupabaseUntypedAdminClient();
  const [subcategoriesResult, productTypesResult] = selectedTab === "products" ? await Promise.all([
    untypedSupabase.from("product_subcategory").select("id, product_category_id, subcategory_code, name, is_active").order("name"),
    untypedSupabase.from("product_type").select("id, product_subcategory_id, type_code, name, is_active").order("name"),
  ]) : [{ data: [], error: null }, { data: [], error: null }];
  const taxonomyError = [subcategoriesResult.error, productTypesResult.error].find((queryError) => queryError && !["42P01", "PGRST205"].includes(queryError.code));
  if (taxonomyError) throw new Error(taxonomyError.message);
  const [finishCategoriesResult, finishSubcategoriesResult, surfaceProcessesResult, finishClassificationResult] = selectedTab === "products" ? await Promise.all([
    untypedSupabase.from("finish_category").select("id, category_code, name, is_active").order("sort_order").order("name"),
    untypedSupabase.from("finish_subcategory").select("id, finish_category_id, subcategory_code, name, is_active").order("name"),
    untypedSupabase.from("finish_surface_process").select("id, finish_subcategory_id, process_code, name, is_active").order("name"),
    untypedSupabase.from("finish").select("id, finish_surface_process_id"),
  ]) : [{ data: [], error: null }, { data: [], error: null }, { data: [], error: null }, { data: [], error: null }];
  const finishTaxonomyError = [finishCategoriesResult.error, finishSubcategoriesResult.error, surfaceProcessesResult.error, finishClassificationResult.error].find((queryError) => queryError && !["42P01", "42703", "PGRST204", "PGRST205"].includes(queryError.code));
  if (finishTaxonomyError) throw new Error(finishTaxonomyError.message);
  const finishProcessById = new Map((finishClassificationResult.data ?? []).map((row) => [row.id, row.finish_surface_process_id]));
  const { data: brandPricing, error: brandPricingError } = await untypedSupabase.from("brand_product_pricing_setting").select("brand_id, imap_multiplier, msrp_multiplier, non_stocking_multiplier");
  if (brandPricingError && !["42P01", "PGRST205"].includes(brandPricingError.code)) throw new Error(brandPricingError.message);
  const [warehousesResult, deactivatedWarehousesResult, territoriesResult, brandsResult, suitesResult, stylesResult, categoriesResult, materialsResult, finishesResult, customerAccountTypesResult, customerBusinessTypesResult, customerStatusesResult, orderStatusReasonsResult, orderStatusesResult, freightLevelsResult, freightLevelGroupsResult, freightCarriersResult, dropshipSettingsResult, unassignedInventorySettingsResult, primaryShowroomSettingsResult, purchasingTariffRateResult, purchasingCommitmentResult, purchasingContainerStatusesResult, reportMappingsResult, productSpecificationAttributesResult, mappingObjectSourcesResult, reportDefinitionsResult, reportSettingTypesResult, qaAreasResult, qaPointsResult] = await Promise.all([
    supabase.from("warehouse").select("id, warehouse_code, name, is_active").eq("is_active", true).order("name", { ascending: true }),
    supabase.from("warehouse").select("id, warehouse_code, name, is_active").eq("is_active", false).order("name", { ascending: true }),
    supabase.from("territory").select("id, territory_code, name, description, state_codes_json, status").order("name", { ascending: true }),
    supabase.from("brand").select("id, brand_code, name, legal_company_name, is_active").order("name", { ascending: true }),
    supabase.from("product_signature_suite").select("id, suite_code, name, description, brand_id, is_active").order("name", { ascending: true }),
    untypedSupabase.from("product_style").select("id, style_code, name, description, brand_id, signature_suite_id, is_active").order("name", { ascending: true }),
    supabase.from("product_category").select("id, category_code, name, is_active").order("name", { ascending: true }),
    untypedSupabase.from("material").select("id, material_name, description, is_active").order("material_name", { ascending: true }),
    supabase.from("finish").select("id, finish_name, description, is_active").order("finish_name", { ascending: true }),
    supabase.from("customer_account_type").select("id, type_code, name, description, is_active, is_rep_type").order("name", { ascending: true }),
    supabase.from("customer_business_type").select("id, type_code, name, description, is_active").order("name", { ascending: true }),
    untypedSupabase.from("customer_status_setting").select("id, status_code, name, description, is_active").order("sort_order", { ascending: true }),
    untypedSupabase.from("order_status_reason_setting").select("id, order_status, reason_code, name, description, is_other, sort_order, is_active").order("order_status").order("sort_order").order("name"),
    untypedSupabase.from("system_setting").select("setting_value").eq("setting_key", ORDER_STATUS_SETTING_KEY).maybeSingle(),
    untypedSupabase.from("freight_level").select("id, level_name, free_freight_allowance, freight_rate_percent, sort_order, is_active").order("sort_order", { ascending: true }).order("level_name", { ascending: true }),
    untypedSupabase.from("freight_level_customer_group").select("id, freight_level_id, account_type_id, primary_showroom_requirement"),
    untypedSupabase.from("freight_carrier").select("id, carrier_name, freight_type, contact_name, contact_email, website, is_active").order("carrier_name", { ascending: true }),
    untypedSupabase.from("system_setting").select("setting_value").eq("setting_key", "dropship_settings").maybeSingle(),
    untypedSupabase.from("system_setting").select("setting_value").eq("setting_key", UNASSIGNED_INVENTORY_SETTING_KEY).maybeSingle(),
    untypedSupabase.from("system_setting").select("setting_value").eq("setting_key", "BackTrack_Display_PO_Period").maybeSingle(),
    untypedSupabase.from("system_setting").select("setting_value").eq("setting_key", "purchasing_import_tariff_rate_percent").maybeSingle(),
    untypedSupabase.from("system_setting").select("setting_value").eq("setting_key", "purchasing_vendor_production_commitment").maybeSingle(),
    untypedSupabase.from("system_setting").select("setting_value").eq("setting_key", "purchasing_container_statuses").maybeSingle(),
    untypedSupabase.from("report_field_mapping").select("id, report_type, field_code, display_label, data_source, sort_order").order("report_type").order("sort_order"),
    supabase.from("product_spec_attribute").select("attribute_name").eq("is_active", true).order("attribute_name"),
    untypedSupabase.from("report_mapping_object_source").select("id, object_code, source_code, source_label, sort_order").order("object_code").order("sort_order"),
    untypedSupabase.from("report_definition").select("id, report_type, setting_type_code, name, description, sort_order").order("sort_order").order("name"),
    untypedSupabase.from("report_setting_type").select("id, type_code, name, description, sort_order").order("sort_order").order("name"),
    untypedSupabase.from("factory_inspection_area_setting").select("id, area_name, sort_order, is_active").order("sort_order").order("area_name"),
    untypedSupabase.from("factory_inspection_point_setting").select("id, area_id, point_name, expected_result, sort_order, is_active").order("sort_order").order("point_name"),
  ]);
  const failedResult = [warehousesResult, deactivatedWarehousesResult, territoriesResult, brandsResult, suitesResult, stylesResult, categoriesResult, materialsResult, finishesResult, customerAccountTypesResult, customerBusinessTypesResult, customerStatusesResult, orderStatusReasonsResult, orderStatusesResult, freightLevelsResult, freightLevelGroupsResult, freightCarriersResult, dropshipSettingsResult, unassignedInventorySettingsResult, primaryShowroomSettingsResult, purchasingTariffRateResult, purchasingCommitmentResult, purchasingContainerStatusesResult, reportMappingsResult, productSpecificationAttributesResult].find((result) => result.error);
  if (failedResult?.error) throw new Error(failedResult.error.message);
  if (unassignedInventorySettingsResult.error) throw new Error(unassignedInventorySettingsResult.error.message);
  const qaConfigurationError = [qaAreasResult.error, qaPointsResult.error].find((queryError) => queryError && !["42P01", "PGRST205"].includes(queryError.code));
  if (qaConfigurationError) throw new Error(qaConfigurationError.message);
  const addressSettingsResult = selectedTab === "customers"
    ? await untypedSupabase.from("system_setting").select("setting_value").eq("setting_key", "shipping_address_regions").maybeSingle()
    : { data: null, error: null };
  if (addressSettingsResult.error) throw new Error(addressSettingsResult.error.message);
  const paymentRiskSettingsResult = selectedTab === "customers"
    ? await untypedSupabase.from("system_setting").select("setting_value").eq("setting_key", PAYMENT_RISK_SETTING_KEY).maybeSingle()
    : { data: null, error: null };
  if (paymentRiskSettingsResult.error) throw new Error(paymentRiskSettingsResult.error.message);
  const addressCountries = configuredAddressCountries(addressSettingsResult.data?.setting_value);
  const paymentRiskSettings = configuredPaymentRiskSettings(paymentRiskSettingsResult.data?.setting_value);

  const warehouses = warehousesResult.data ?? [];
  const deactivatedWarehouses = deactivatedWarehousesResult.data ?? [];
  const territories = territoriesResult.data ?? [];
  const dropshipSettings = dropshipSettingsResult.data?.setting_value as { isActive?: unknown; ratePercent?: unknown; residentialSurchargeActive?: unknown; residentialSurchargeRatePercent?: unknown } | null;
  const dropshipRatePercent = Number(dropshipSettings?.ratePercent ?? 0);
  const residentialSurchargeRatePercent = Number(dropshipSettings?.residentialSurchargeRatePercent ?? 0);
  const primaryShowroomBacktrackPeriod = Number(primaryShowroomSettingsResult.data?.setting_value ?? 12);
  const purchasingTariffRatePercent = Number(purchasingTariffRateResult.data?.setting_value ?? 39);
  const purchasingCommitment = String(purchasingCommitmentResult.data?.setting_value ?? "By accepting this purchase order, the vendor confirms its commitment to complete production by the stated Expected Ready Date. Delays may be subject to a late-performance charge of up to 1% of the applicable purchase-order value for each day of delay, subject to the agreed terms between Terracotta Designs / Kanova & Co. and the vendor.");
  const purchasingContainerStatuses = configuredContainerStatusOptions(purchasingContainerStatusesResult.data?.setting_value ?? DEFAULT_CONTAINER_STATUSES).map((status) => status.label);

  const brandProfilesResult = activeTab === "brands" ? await untypedSupabase.from("brand").select("id,brand_code,name,legal_company_name,is_active,description,website_url,youtube_url,facebook_url,instagram_url,main_logo_path,market_logo_path").order("name") : null;
  const brandMigrationNeeded = Boolean(brandProfilesResult?.error);
  const brandProfiles = ((brandProfilesResult?.data ?? brandsResult.data ?? []) as BrandProfile[]).map((brand) => ({ ...brand, description: brand.description ?? null, website_url: brand.website_url ?? null, youtube_url: brand.youtube_url ?? null, facebook_url: brand.facebook_url ?? null, instagram_url: brand.instagram_url ?? null, main_logo_path: brand.main_logo_path ?? null, market_logo_path: brand.market_logo_path ?? null, main_logo_url: brand.main_logo_path ? untypedSupabase.storage.from("brand-assets").getPublicUrl(brand.main_logo_path).data.publicUrl : null, market_logo_url: brand.market_logo_path ? untypedSupabase.storage.from("brand-assets").getPublicUrl(brand.market_logo_path).data.publicUrl : null }));
  const activeCategories = activeTab === "products" ? (categoriesResult.data ?? []).filter((category) => category.is_active) : [];
  const countOnly = { count: "exact", head: true } as const;
  const categoryDependencies = Object.fromEntries(await Promise.all(activeCategories.map(async ({ id }) => {
    const [products, subcategories, childCategories] = await Promise.all([
      supabase.from("product").select("id", countOnly).eq("product_category_id", id),
      untypedSupabase.from("product_subcategory").select("id", countOnly).eq("product_category_id", id),
      supabase.from("product_category").select("id", countOnly).eq("parent_category_id", id),
    ]);
    return [id, products.count === null || subcategories.count === null || childCategories.count === null
      ? undefined
      : { products: products.count, subcategories: subcategories.count, childCategories: childCategories.count }] as const;
  })));

  return <section className="dashboard-panel admin-dashboard">
    <AdminTabs activeArea={activeArea} />
    <section aria-label={activeArea.label} className="section-stack admin-area-content">
      {activeTab === "brands" ? <article className="data-section"><BrandSettingsManager brands={brandProfiles} erpLogoUrl={erpLogoUrl} error={error} migrationNeeded={brandMigrationNeeded} saveAction={saveBrandAction} saveErpIdentityAction={saveErpIdentityAction} setActiveAction={setBrandActiveAction} /></article> : null}
      <article className={activeTab === "warehouse" ? "data-section" : "data-section tab-panel-hidden"}>
        <WarehouseDirectory deactivateAction={deactivateWarehousesAction} deactivatedWarehouses={deactivatedWarehouses} warehouses={warehouses} />
      </article>
      <article className={activeTab === "territory" ? "data-section" : "data-section tab-panel-hidden"}><TerritoryDirectory territories={territories} /></article>
      <article className={activeTab === "customers" ? "data-section tab-panel--flush" : "data-section tab-panel-hidden"}><CustomerSettingsManager accountTypes={customerAccountTypesResult.data ?? []} businessTypes={customerBusinessTypesResult.data ?? []} countryCount={addressCountries.filter((country) => country.isActive).length} deactivateAction={deactivateCustomerSettingAction} error={error} saveAction={saveCustomerSettingAction} statuses={(customerStatusesResult.data ?? []).map((status) => ({ ...status, type_code: status.status_code }))} /><PaymentRiskSettingsManager error={error} saveAction={savePaymentRiskSettingsAction} settings={paymentRiskSettings} /><PrimaryShowroomSettingsManager error={error} periodMonths={Number.isInteger(primaryShowroomBacktrackPeriod) && primaryShowroomBacktrackPeriod > 0 ? primaryShowroomBacktrackPeriod : 12} saveAction={savePrimaryShowroomSettingsAction} /><AddressSettingsManager countries={addressCountries} error={error} saveAction={saveAddressRegionSettingsAction} /></article>
      <article className={activeTab === "orders" ? "data-section tab-panel--flush" : "data-section tab-panel-hidden"}><OrderSettingsManager deactivateAction={deactivateOrderStatusReasonAction} error={error} reasons={(orderStatusReasonsResult.data ?? []) as OrderStatusReasonSetting[]} saveAction={saveOrderStatusReasonAction} saveStatusesAction={saveOrderStatusSettingsAction} statuses={configuredOrderStatusSettings(orderStatusesResult.data?.setting_value)} /></article>
      <article className={activeTab === "freight" ? "data-section tab-panel--flush" : "data-section tab-panel-hidden"}>
        <nav className="tab-strip" aria-label="Freight settings">
          <Link aria-current={selectedFreightTab !== "carriers" && selectedFreightTab !== "dropship" ? "page" : undefined} href="/?module=admin&admin_tab=freight&freight_tab=levels">Freight Levels</Link>
          <Link aria-current={selectedFreightTab === "carriers" ? "page" : undefined} href="/?module=admin&admin_tab=freight&freight_tab=carriers">Freight Carriers</Link>
          <Link aria-current={selectedFreightTab === "dropship" ? "page" : undefined} href="/?module=admin&admin_tab=freight&freight_tab=dropship">Dropship Settings</Link>
        </nav>
        {selectedFreightTab === "carriers" ? <FreightCarrierManager carriers={freightCarriersResult.data ?? []} error={error} saveAction={saveFreightCarrierAction} /> : selectedFreightTab === "dropship" ? <DropshipSettingsManager error={error} isActive={dropshipSettings?.isActive !== false} ratePercent={Number.isFinite(dropshipRatePercent) ? dropshipRatePercent : 0} residentialSurchargeActive={dropshipSettings?.residentialSurchargeActive === true} residentialSurchargeRatePercent={Number.isFinite(residentialSurchargeRatePercent) ? residentialSurchargeRatePercent : 0} saveAction={saveDropshipSettingsAction} /> : <FreightLevelManager accountTypes={customerAccountTypesResult.data ?? []} error={error} freightLevels={freightLevelsResult.data ?? []} groups={freightLevelGroupsResult.data ?? []} saveAction={saveFreightLevelAction} />}
      </article>
      <article className={activeTab === "products" ? "data-section tab-panel--flush" : "data-section tab-panel-hidden"}><ProductSettingsSections attributeSettings={{ assignStyleAction, categoryDependencies, brands: brandsResult.data ?? [], categories: categoriesResult.data ?? [], subcategories: subcategoriesResult.data ?? [], productTypes: productTypesResult.data ?? [], finishCategories: finishCategoriesResult.data ?? [], finishSubcategories: finishSubcategoriesResult.data ?? [], surfaceProcesses: surfaceProcessesResult.data ?? [], deactivateAction: deactivateProductSettingAction, error, finishes: (finishesResult.data ?? []).map((finish) => ({ ...finish, finish_surface_process_id: finishProcessById.get(finish.id) ?? null })), materials: materialsResult.data ?? [], saveAction: saveProductSettingAction, styles: stylesResult.data ?? [], suites: suitesResult.data ?? [] }} inventorySettings={{ error, holdUnassigned: unassignedInventorySettingsResult.data?.setting_value !== false, saveAction: saveUnassignedInventorySettingsAction }} pricingSettings={{ brands: brandsResult.data ?? [], error, pricing: (brandPricing ?? []).map((row) => ({ brand_id: row.brand_id as string, imap_multiplier: Number(row.imap_multiplier), msrp_multiplier: Number(row.msrp_multiplier), non_stocking_multiplier: Number(row.non_stocking_multiplier) })), saveAction: saveProductPricingSettingsAction }} selectedSection={selectedProductSettingsSection} /></article>
      <article className={activeTab === "purchasing" ? "data-section tab-panel--flush" : "data-section tab-panel-hidden"}><PurchasingSettingsManager commitment={purchasingCommitment} containerStatuses={purchasingContainerStatuses} error={error} saveAction={savePurchasingSettingsAction} tariffRatePercent={Number.isFinite(purchasingTariffRatePercent) ? purchasingTariffRatePercent : 39} /></article>
      <article className={activeTab === "ex_factory_qa" ? "data-section tab-panel--flush" : "data-section tab-panel-hidden"}><ExFactoryQaSettingsManager areas={qaAreasResult.data ?? []} deactivateAction={deactivateQaSettingAction} error={error} points={qaPointsResult.data ?? []} saveAreaAction={saveQaAreaAction} savePointAction={saveQaPointAction} selectedAreaId={selectedQaAreaId} /></article>
      <article className={activeTab === "reports" ? "data-section tab-panel--flush" : "data-section tab-panel-hidden"}><ReportSettingsManager addReportAction={addReportAction} addReportTypeAction={addReportTypeAction} assignReportTypeAction={assignReportTypeAction} createMappingAction={createReportMappingAction} deleteMappingAction={deleteReportMappingAction} editMappingAction={editReportMappingAction} editReportTypeAction={editReportTypeAction} error={error} mappingObjectSources={(mappingObjectSourcesResult.data ?? []) as ReportMappingObjectSourceSetting[]} mappings={(reportMappingsResult.data ?? []) as ReportFieldMapping[]} productSpecificationAttributes={[...new Set((productSpecificationAttributesResult.data ?? []).map((attribute) => attribute.attribute_name).filter(Boolean))]} reportDefinitions={((reportDefinitionsResult.data?.length ? reportDefinitionsResult.data : REPORT_TYPE_OPTIONS.map((option, index) => ({ id: option.code, report_type: option.code, setting_type_code: "container_documents", name: option.name, description: option.description, sort_order: index + 1 }))) as ReportDefinition[])} reportSettingTypes={(reportSettingTypesResult.data ?? []) as ReportSettingType[]} saveMappingObjectSourcesAction={saveMappingObjectSourcesAction} /></article>
    </section>
  </section>;
}
