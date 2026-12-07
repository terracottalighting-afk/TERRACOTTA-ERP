"use client";

import { Fragment, useState } from "react";
import { StatusBadge } from "@/components/ui";
import { ConfirmRemoveButton } from "@/components/ui/confirm-remove-button";

type FormAction = (formData: FormData) => Promise<void>;
type SettingType = "brand" | "category" | "subcategory" | "product_type" | "finish_category" | "finish_subcategory" | "surface_process" | "finish" | "material" | "style" | "suite";
type Brand = { id: string; brand_code: string; name: string; legal_company_name: string | null; is_active: boolean };
type Category = { id: string; category_code: string; name: string; is_active: boolean };
type Subcategory = { id: string; product_category_id: string; subcategory_code: string; name: string; is_active: boolean };
type ProductType = { id: string; product_subcategory_id: string; type_code: string; name: string; is_active: boolean };
type Suite = { id: string; suite_code: string; name: string; description: string | null; brand_id: string | null; is_active: boolean };
type Style = { id: string; style_code: string; name: string; description: string | null; brand_id: string | null; signature_suite_id: string | null; is_active: boolean };
type FinishCategory = { id: string; category_code: string; name: string; is_active: boolean };
type FinishSubcategory = { id: string; finish_category_id: string; subcategory_code: string; name: string; is_active: boolean };
type SurfaceProcess = { id: string; finish_subcategory_id: string; process_code: string; name: string; is_active: boolean };
type Finish = { id: string; finish_name: string; finish_surface_process_id: string | null; description: string | null; is_active: boolean };
type Material = { id: string; material_name: string; description: string | null; is_active: boolean };
type RecordItem = Brand | Category | Subcategory | ProductType | Suite | Style | FinishCategory | FinishSubcategory | SurfaceProcess | Finish | Material;
type CategoryDependencies = { products: number; subcategories: number; childCategories: number };
type RecordGroup = { id: string; label: string | null; context: string | null; records: RecordItem[] };

const settingLabels: Record<SettingType, string> = {
  brand: "Brands", category: "Product Categories", subcategory: "Subcategories", product_type: "Product Types", finish_category: "Finish Categories", finish_subcategory: "Finish Subcategories", surface_process: "Surface Processes", finish: "Finishes", material: "Materials", style: "Styles", suite: "Signature Suites",
};
const settingSingularLabels: Record<SettingType, string> = {
  brand: "Brand", category: "Product Category", subcategory: "Subcategory", product_type: "Product Type", finish_category: "Finish Category", finish_subcategory: "Finish Subcategory", surface_process: "Surface Process", finish: "Finish", material: "Material", style: "Style", suite: "Signature Suite",
};
const settingTypes: Exclude<SettingType, "style">[] = ["category", "suite", "material", "finish"];

export function ProductSettingsManager({ assignStyleAction, brands, categoryDependencies, categories, subcategories, productTypes, finishCategories, finishSubcategories, surfaceProcesses, deactivateAction, error, finishes, materials, saveAction, styles, suites }: { assignStyleAction: FormAction; brands: Brand[]; categoryDependencies: Record<string, CategoryDependencies | undefined>; categories: Category[]; subcategories: Subcategory[]; productTypes: ProductType[]; finishCategories: FinishCategory[]; finishSubcategories: FinishSubcategory[]; surfaceProcesses: SurfaceProcess[]; deactivateAction: FormAction; error?: string; finishes: Finish[]; materials: Material[]; saveAction: FormAction; styles: Style[]; suites: Suite[] }) {
  const [settingType, setSettingType] = useState<SettingType>("category");
  const [showDeactivated, setShowDeactivated] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showEditor, setShowEditor] = useState(false);
  const [addingSubstyleForSuiteId, setAddingSubstyleForSuiteId] = useState<string | null>(null);
  const [expandedSuiteId, setExpandedSuiteId] = useState<string | null>(null);
  const [selectedBrandId, setSelectedBrandId] = useState(brands.find((brand) => brand.is_active)?.id ?? "");
  const allRecords = recordsFor(settingType, { brands, categories, subcategories, productTypes, finishCategories, finishSubcategories, surfaceProcesses, finishes, materials, styles, suites });
  const records = settingType === "suite" || settingType === "style" ? allRecords.filter((record) => (record as Suite | Style).brand_id === selectedBrandId) : allRecords;
  const visibleRecords = records.filter((record) => record.is_active !== showDeactivated);
  const recordGroups = groupSettingRecords(settingType, visibleRecords, categories, subcategories, suites);
  const hasParentColumn = settingType === "subcategory" || settingType === "product_type" || settingType === "style";
  const isCategoryTable = settingType === "category";
  const tableColumnCount = isCategoryTable ? 4 : hasParentColumn ? 6 : 5;
  const parentColumnLabel = settingType === "subcategory" ? "Category" : settingType === "product_type" ? "Subcategory" : "Signature Suite";
  const codeColumnLabel = settingType === "subcategory" ? "Subcategory Code" : settingType === "product_type" ? "Product Type Code" : settingType === "style" ? "Style Code" : "Code";
  const activeCount = records.filter((record) => record.is_active).length;
  const deactivatedCount = records.length - activeCount;
  const editingRecord = records.find((record) => record.id === editingId) ?? null;
  const closeEditor = () => { setEditingId(null); setShowEditor(false); };
  const openEditor = (type: SettingType, recordId?: string) => { setSettingType(type); setEditingId(recordId ?? null); setShowEditor(true); };
  const selectType = (type: Exclude<SettingType, "style">) => { setSettingType(type); setShowDeactivated(false); closeEditor(); };

  return <section className="product-settings-manager">
    <div aria-label="Product configuration types" className="metric-grid product-settings-tabs" role="tablist">
      {settingTypes.map((type) => {
        const count = type === "suite" ? suites.filter((record) => record.is_active).length + styles.filter((record) => record.is_active).length : recordsFor(type, { brands, categories, subcategories, productTypes, finishCategories, finishSubcategories, surfaceProcesses, finishes, materials, styles, suites }).filter((record) => record.is_active).length;
        const selected = settingType === type || (type === "suite" && settingType === "style") || (type === "category" && (settingType === "subcategory" || settingType === "product_type")) || (type === "finish" && (settingType === "finish_category" || settingType === "finish_subcategory" || settingType === "surface_process"));
        return <button aria-selected={selected} className={`metric product-settings-tab${selected ? " product-settings-tab--active" : ""}`} key={type} onClick={() => selectType(type)} role="tab" type="button"><span>{type === "suite" ? "Styles / Suites" : settingLabels[type]}</span><small className="admin-count-label">{count} active</small></button>;
      })}
    </div>
    {settingType === "category" || settingType === "subcategory" || settingType === "product_type" ? <div aria-label="Category hierarchy" className="product-settings-subtabs" role="tablist">{(["category", "subcategory", "product_type"] as const).map((type) => <button aria-selected={settingType === type} key={type} onClick={() => { setSettingType(type); setShowDeactivated(false); closeEditor(); }} role="tab" type="button">{settingLabels[type]}</button>)}</div> : null}
    {settingType === "finish" || settingType === "finish_category" || settingType === "finish_subcategory" || settingType === "surface_process" ? <div aria-label="Finish hierarchy" className="product-settings-subtabs" role="tablist">{(["finish_category", "finish_subcategory", "surface_process", "finish"] as const).map((type) => <button aria-selected={settingType === type} key={type} onClick={() => { setSettingType(type); setShowDeactivated(false); closeEditor(); }} role="tab" type="button">{settingLabels[type]}</button>)}</div> : null}
    {settingType === "suite" || settingType === "style" ? <><p className="admin-count-note">The count combines active styles and suites across the catalog. The list below uses the selected brand.</p><div aria-label="Brand" className="product-settings-brand-tabs" role="tablist">{brands.filter((brand) => brand.is_active).map((brand) => <button aria-selected={brand.id === selectedBrandId} key={brand.id} onClick={() => { setSelectedBrandId(brand.id); setShowDeactivated(false); closeEditor(); }} role="tab" type="button">{brand.name}</button>)}</div><div aria-label="Styles and Signature Suites" className="product-settings-subtabs" role="tablist"><button aria-selected={settingType === "suite"} onClick={() => { setSettingType("suite"); setShowDeactivated(false); closeEditor(); }} role="tab" type="button">Signature Suites</button><button aria-selected={settingType === "style"} onClick={() => { setSettingType("style"); setShowDeactivated(false); closeEditor(); }} role="tab" type="button">Styles</button></div></> : null}
    <div className="section-title product-settings-title"><div><h3>{settingLabels[settingType]}</h3><p className="fieldset-note">{showDeactivated ? "Deactivated values are retained for history and cannot be selected for future products." : settingType === "style" ? "Styles can be added independently, then assigned under a Signature Suite." : "Active values are available throughout Product Master."}</p></div><div className="section-actions">
      <button aria-pressed={!showDeactivated} className="admin-status-filter" onClick={() => { setShowDeactivated(false); closeEditor(); }} type="button">Active ({activeCount})</button>
      <button aria-pressed={showDeactivated} className="admin-status-filter" onClick={() => { setShowDeactivated(true); closeEditor(); }} type="button">Deactivated ({deactivatedCount})</button>
      {!showDeactivated ? <button className="primary-action" onClick={() => openEditor(settingType)} type="button">Add {settingSingularLabels[settingType]}</button> : null}
    </div></div>
    {error ? <p className="form-error">{decodeURIComponent(error)}</p> : null}
    {showEditor && !showDeactivated && !(settingType === "style" && editingId) ? <ProductSettingEditor brands={brands.filter((brand) => brand.is_active)} categories={categories} subcategories={subcategories} finishCategories={finishCategories} finishSubcategories={finishSubcategories} surfaceProcesses={surfaceProcesses} initialBrandId={selectedBrandId} onCancel={closeEditor} record={editingRecord} saveAction={saveAction} settingType={settingType} suites={suites.filter((suite) => suite.is_active)} /> : null}
    <div className="table-wrap" role={isCategoryTable ? "region" : undefined} aria-label={isCategoryTable ? "Product Categories table" : undefined} tabIndex={isCategoryTable ? 0 : undefined}>
      <table className={`data-table product-settings-table${hasParentColumn ? " product-settings-table--grouped" : ""}${isCategoryTable ? " product-settings-table--categories" : ""}`}>
        <thead><tr>{hasParentColumn ? <th>{parentColumnLabel}</th> : null}<th>{codeColumnLabel}</th><th>Name</th>{isCategoryTable ? null : <th>{hasParentColumn ? "Detail" : "Details"}</th>}<th>Status</th><th>Actions</th></tr></thead>
        <tbody>{recordGroups.map((group, groupIndex) => <Fragment key={group.id}>
      {group.records.map((record, recordIndex) => {
        const suite = settingType === "suite" ? record as Suite : null;
        const isExpanded = suite?.id === expandedSuiteId;
        const isAddingSubstyle = suite?.id === addingSubstyleForSuiteId;
        const isSelectedStyle = settingType === "style" && editingId === record.id;
        const isSelectedSuite = Boolean(suite && isExpanded);
        const groupHasOpenEditor = settingType === "style" && showEditor && group.records.some((item) => item.id === editingId);
        return <Fragment key={record.id}><ConfigurationRow brands={brands} finishCategories={finishCategories} finishSubcategories={finishSubcategories} surfaceProcesses={surfaceProcesses} expanded={isExpanded} onAddSubstyle={suite?.is_active ? () => { setAddingSubstyleForSuiteId(suite.id); setExpandedSuiteId(suite.id); } : undefined} categoryDependencies={categoryDependencies[record.id]} deactivateAction={deactivateAction} onEdit={() => { if (suite) setExpandedSuiteId(suite.id); openEditor(settingType, record.id); }} onSelect={settingType === "style" ? () => openEditor("style", record.id) : undefined} onToggle={suite ? () => setExpandedSuiteId(isExpanded ? null : suite.id) : undefined} parentGroup={group.label && recordIndex === 0 ? { context: group.context, label: group.label, rowSpan: group.records.length + (groupHasOpenEditor ? 1 : 0) } : undefined} record={record} selected={isSelectedStyle || isSelectedSuite} settingType={settingType} styles={styles} suites={suites} />
          {isSelectedStyle && showEditor ? <tr className="product-setting-editor-row"><td colSpan={5}><ProductSettingEditor brands={brands.filter((brand) => brand.is_active)} categories={categories} subcategories={subcategories} finishCategories={finishCategories} finishSubcategories={finishSubcategories} surfaceProcesses={surfaceProcesses} initialBrandId={selectedBrandId} onCancel={closeEditor} record={record} saveAction={saveAction} settingType="style" suites={suites.filter((suite) => suite.is_active)} /></td></tr> : null}
          {suite && isExpanded ? <SuiteSubstylesRow styles={styles.filter((style) => style.signature_suite_id === suite.id)} /> : null}
          {suite && isAddingSubstyle ? <AssignSubstyleRow assignAction={assignStyleAction} onCancel={() => setAddingSubstyleForSuiteId(null)} styles={styles.filter((style) => style.is_active && style.brand_id === suite.brand_id && !style.signature_suite_id)} suite={suite} /> : null}
        </Fragment>;
      })}
      {hasParentColumn && groupIndex < recordGroups.length - 1 ? <tr aria-hidden="true" className="product-setting-group-spacer"><td colSpan={tableColumnCount} /></tr> : null}
    </Fragment>)}{visibleRecords.length === 0 ? <tr><td colSpan={tableColumnCount}>No {showDeactivated ? "deactivated" : "active"} {settingLabels[settingType].toLowerCase()} have been configured.</td></tr> : null}</tbody>
      </table>
    </div>
  </section>;
}

function categoryDeactivationMessage(dependencies?: CategoryDependencies) {
  const impact = "Existing products keep their category. It will be removed from the standard Product Category choices for new assignments. Linked subcategories and child categories keep their current status.";
  if (!dependencies) return `${impact} Linked record counts were unavailable when this page loaded.`;
  return `${impact} At page load, this category had ${dependencies.products} linked product records, ${dependencies.subcategories} subcategories, and ${dependencies.childCategories} child categories.`;
}

function ConfigurationRow({ brands, categoryDependencies, deactivateAction, finishCategories, finishSubcategories, surfaceProcesses, expanded, onAddSubstyle, onEdit, onSelect, onToggle, parentGroup, record, selected, settingType, styles, suites }: { brands: Brand[]; categoryDependencies?: CategoryDependencies; deactivateAction: FormAction; finishCategories: FinishCategory[]; finishSubcategories: FinishSubcategory[]; surfaceProcesses: SurfaceProcess[]; expanded?: boolean; onAddSubstyle?: () => void; onEdit: () => void; onSelect?: () => void; onToggle?: () => void; parentGroup?: { context: string | null; label: string; rowSpan: number }; record: RecordItem; selected?: boolean; settingType: SettingType; styles: Style[]; suites: Suite[] }) {
  const code = settingType === "brand" ? (record as Brand).brand_code : settingType === "category" ? (record as Category).category_code : settingType === "subcategory" ? (record as Subcategory).subcategory_code : settingType === "product_type" ? (record as ProductType).type_code : settingType === "finish_category" ? (record as FinishCategory).category_code : settingType === "finish_subcategory" ? (record as FinishSubcategory).subcategory_code : settingType === "surface_process" ? (record as SurfaceProcess).process_code : settingType === "style" ? (record as Style).style_code : settingType === "suite" ? (record as Suite).suite_code : "-";
  const finishProcess = settingType === "finish" ? surfaceProcesses.find((process) => process.id === (record as Finish).finish_surface_process_id) : null;
  const detail = settingType === "subcategory" || settingType === "product_type" ? "-" : settingType === "finish_subcategory" ? finishCategories.find((category) => category.id === (record as FinishSubcategory).finish_category_id)?.name ?? "Category unavailable" : settingType === "surface_process" ? finishSubcategories.find((subcategory) => subcategory.id === (record as SurfaceProcess).finish_subcategory_id)?.name ?? "Subcategory unavailable" : settingType === "brand" ? (record as Brand).legal_company_name ?? "-" : settingType === "style" ? (record as Style).description ?? "-" : settingType === "suite" ? [((record as Suite).brand_id ? brands.find((brand) => brand.id === (record as Suite).brand_id)?.name ?? "Brand not set" : "All brands"), (record as Suite).description, styles.filter((style) => style.signature_suite_id === record.id && style.is_active).map((style) => style.name).join(", ") || "No Styles assigned"].filter(Boolean).join(" - ") || "-" : settingType === "finish" ? [finishProcess ? `${finishCategories.find((category) => category.id === finishSubcategories.find((subcategory) => subcategory.id === finishProcess.finish_subcategory_id)?.finish_category_id)?.name ?? "Category"} / ${finishSubcategories.find((subcategory) => subcategory.id === finishProcess.finish_subcategory_id)?.name ?? "Subcategory"} / ${finishProcess.name}` : "Unclassified", (record as Finish).description].filter(Boolean).join(" - ") : settingType === "material" ? (record as Material).description ?? "-" : "-";
  return <tr className={`${onToggle ? "suite-row--expandable" : ""}${selected ? " admin-row-selected style-row--selectable" : onSelect ? " style-row--selectable" : ""}`} onClick={onToggle ?? onSelect}>{parentGroup ? <td className="product-setting-parent-cell" rowSpan={parentGroup.rowSpan}><strong>{parentGroup.label}</strong>{parentGroup.context ? <small>{parentGroup.context}</small> : null}</td> : null}<td>{onToggle ? <span className="suite-row-indicator" aria-hidden="true">{expanded ? "-" : "+"}</span> : null}{code}</td><td><strong>{recordName(settingType, record)}</strong></td>{settingType === "category" ? null : <td className="product-setting-detail-cell">{detail}</td>}<td><div className="setting-row-status"><StatusBadge tone={record.is_active ? "good" : "warn"} value={record.is_active ? "Active" : "Deactivated"} />{settingType === "suite" ? <button className="text-action text-action--button" onClick={(event) => { event.stopPropagation(); onEdit(); }} type="button">Edit</button> : null}</div></td><td><div className="admin-hierarchy-links" onClick={(event) => event.stopPropagation()}>{onAddSubstyle ? <button className="text-action text-action--button" onClick={onAddSubstyle} type="button">Add Substyle</button> : null}{settingType !== "suite" ? <button className="text-action text-action--button" onClick={onEdit} type="button">Edit</button> : null}{record.is_active ? <form action={deactivateAction} className="inline-form"><input name="configuration_type" type="hidden" value={settingType} /><input name="configuration_id" type="hidden" value={record.id} /><ConfirmRemoveButton confirmLabel="Confirm Deactivation" label="Deactivate" message={settingType === "category" ? categoryDeactivationMessage(categoryDependencies) : "This marks the setting inactive. Existing records and links are retained."} title={`Deactivate ${recordName(settingType, record)}?`} variant="text" /></form> : null}</div></td></tr>;
}

function ProductSettingEditor({ brands, categories, subcategories, finishCategories, finishSubcategories, surfaceProcesses, initialBrandId, onCancel, record, saveAction, settingType, suites }: { brands: Brand[]; categories: Category[]; subcategories: Subcategory[]; finishCategories: FinishCategory[]; finishSubcategories: FinishSubcategory[]; surfaceProcesses: SurfaceProcess[]; initialBrandId: string; onCancel: () => void; record: RecordItem | null; saveAction: FormAction; settingType: SettingType; suites: Suite[] }) {
  const editing = Boolean(record);
  const code = settingType === "brand" ? (record as Brand | null)?.brand_code ?? "" : settingType === "category" ? (record as Category | null)?.category_code ?? "" : settingType === "subcategory" ? (record as Subcategory | null)?.subcategory_code ?? "" : settingType === "product_type" ? (record as ProductType | null)?.type_code ?? "" : settingType === "finish_category" ? (record as FinishCategory | null)?.category_code ?? "" : settingType === "finish_subcategory" ? (record as FinishSubcategory | null)?.subcategory_code ?? "" : settingType === "surface_process" ? (record as SurfaceProcess | null)?.process_code ?? "" : settingType === "style" ? (record as Style | null)?.style_code ?? "" : settingType === "suite" ? (record as Suite | null)?.suite_code ?? "" : "";
  const name = settingType === "finish" ? (record as Finish | null)?.finish_name ?? "" : settingType === "material" ? (record as Material | null)?.material_name ?? "" : recordName(settingType, record);
  const [subcategoryName, setSubcategoryName] = useState(settingType === "subcategory" ? name : "");
  const generatedSubcategoryCode = subcategoryName.trim().toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
  const description = settingType === "suite" ? (record as Suite | null)?.description ?? "" : settingType === "style" ? (record as Style | null)?.description ?? "" : settingType === "finish" ? (record as Finish | null)?.description ?? "" : settingType === "material" ? (record as Material | null)?.description ?? "" : "";
  const assignedSuiteId = settingType === "style" ? (record as Style | null)?.signature_suite_id ?? "" : "";
  const assignedSuite = suites.find((suite) => suite.id === assignedSuiteId);
  const recordBrandId = settingType === "suite" ? (record as Suite | null)?.brand_id ?? "" : settingType === "style" ? (record as Style | null)?.brand_id ?? "" : "";
  const [brandId, setBrandId] = useState(recordBrandId || initialBrandId);
  const applicableSuites = suites.filter((suite) => suite.brand_id === brandId);
  const selectedBrand = brands.find((brand) => brand.id === brandId);
  const lockedBrand = settingType === "style" && Boolean(assignedSuite);
  const brandField = lockedBrand ? <><input name="brand_id" type="hidden" value={brandId} /><label>Brand<input readOnly value={selectedBrand?.name ?? "Not set"} /></label></> : <label>Brand<select name="brand_id" onChange={(event) => setBrandId(event.target.value)} required value={brandId}><option value="">Select a Brand</option>{brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}</select></label>;
  const parentField = settingType === "finish_subcategory" ? <label>Finish Category<select defaultValue={(record as FinishSubcategory | null)?.finish_category_id ?? ""} name="finish_category_id" required><option value="">Select category</option>{finishCategories.filter((category) => category.is_active || category.id === (record as FinishSubcategory | null)?.finish_category_id).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label> : settingType === "surface_process" ? <label>Finish Subcategory<select defaultValue={(record as SurfaceProcess | null)?.finish_subcategory_id ?? ""} name="finish_subcategory_id" required><option value="">Select subcategory</option>{finishSubcategories.filter((subcategory) => subcategory.is_active || subcategory.id === (record as SurfaceProcess | null)?.finish_subcategory_id).map((subcategory) => <option key={subcategory.id} value={subcategory.id}>{finishCategories.find((category) => category.id === subcategory.finish_category_id)?.name ?? "Category"} / {subcategory.name}</option>)}</select></label> : settingType === "finish" ? <label>Surface Process<select defaultValue={(record as Finish | null)?.finish_surface_process_id ?? ""} name="finish_surface_process_id" required={!editing}><option value="">Not classified</option>{surfaceProcesses.filter((process) => process.is_active || process.id === (record as Finish | null)?.finish_surface_process_id).map((process) => { const subcategory = finishSubcategories.find((item) => item.id === process.finish_subcategory_id); return <option key={process.id} value={process.id}>{finishCategories.find((category) => category.id === subcategory?.finish_category_id)?.name ?? "Category"} / {subcategory?.name ?? "Subcategory"} / {process.name}</option>; })}</select></label> : null;
  return <form action={saveAction} className="product-setting-editor"><input name="configuration_type" type="hidden" value={settingType} />{editing ? <input name="configuration_id" type="hidden" value={record?.id ?? ""} /> : null}<fieldset><legend>{editing ? `Edit ${settingSingularLabels[settingType]}` : `Add ${settingSingularLabels[settingType]}`}</legend><div className="form-grid">{settingType === "subcategory" ? <label>Code<input name="code" readOnly value={editing ? code : generatedSubcategoryCode} /></label> : settingType !== "finish" && settingType !== "material" ? <label>Code<input defaultValue={code} name="code" required /></label> : null}<label>{settingType === "finish" ? "Finish Name" : settingType === "material" ? "Material Name" : "Name"}<input defaultValue={name} name="name" onChange={settingType === "subcategory" ? (event) => setSubcategoryName(event.target.value) : undefined} required /></label>{parentField}{settingType === "subcategory" ? <label>Product Category<select defaultValue={(record as Subcategory | null)?.product_category_id ?? ""} name="product_category_id" required><option value="">Select category</option>{categories.filter((category) => category.is_active || category.id === (record as Subcategory | null)?.product_category_id).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label> : null}{settingType === "product_type" ? <label>Subcategory<select defaultValue={(record as ProductType | null)?.product_subcategory_id ?? ""} name="product_subcategory_id" required><option value="">Select subcategory</option>{subcategories.filter((subcategory) => subcategory.is_active || subcategory.id === (record as ProductType | null)?.product_subcategory_id).map((subcategory) => <option key={subcategory.id} value={subcategory.id}>{categories.find((category) => category.id === subcategory.product_category_id)?.name ?? "Category"} / {subcategory.name}</option>)}</select></label> : null}{settingType === "brand" ? <label>Legal Company Name<input defaultValue={(record as Brand | null)?.legal_company_name ?? ""} name="legal_company_name" /></label> : null}{settingType === "suite" || settingType === "style" ? brandField : null}{settingType === "style" ? <><input name="current_signature_suite_id" type="hidden" value={assignedSuiteId} />{assignedSuite ? <label className="setting-assignment-toggle"><input defaultChecked name="retain_signature_suite_assignment" type="checkbox" />Assigned to {assignedSuite.name}</label> : <label>Assign to Signature Suite<select defaultValue="" name="signature_suite_id"><option value="">No Signature Suite</option>{applicableSuites.map((suite) => <option key={suite.id} value={suite.id}>{suite.name}</option>)}</select></label>}</> : null}{settingType === "suite" || settingType === "style" || settingType === "finish" || settingType === "material" ? <label>Description<textarea defaultValue={description} name="description" /></label> : null}</div></fieldset><div className="form-actions"><button className="primary-action" type="submit">{editing ? "Save Changes" : `Create ${settingSingularLabels[settingType]}`}</button><button className="secondary-action secondary-action--light" onClick={onCancel} type="button">Cancel</button></div></form>;
}

function SuiteSubstylesRow({ styles }: { styles: Style[] }) {
  return <tr className="suite-substyles-row"><td colSpan={5}><div className="suite-substyles"><strong>Substyles</strong>{styles.length ? <div className="suite-substyles-list">{styles.map((style) => <span key={style.id}><strong>{style.style_code}</strong> {style.name}</span>)}</div> : <span className="fieldset-note">No Substyles have been assigned.</span>}</div></td></tr>;
}

function AssignSubstyleRow({ assignAction, onCancel, styles, suite }: { assignAction: FormAction; onCancel: () => void; styles: Style[]; suite: Suite }) {
  return <tr className="suite-substyle-editor"><td colSpan={5}><form action={assignAction}><strong>Add Substyle to {suite.name}</strong><input name="signature_suite_id" type="hidden" value={suite.id} />{styles.length ? <label>Style<select name="style_id" required><option value="">Select a Style</option>{styles.map((style) => <option key={style.id} value={style.id}>{style.name} ({style.style_code})</option>)}</select></label> : <span className="fieldset-note">No unassigned active Styles are available.</span>}<div className="form-actions">{styles.length ? <button className="primary-action" type="submit">Add Substyle</button> : null}<button className="secondary-action secondary-action--light" onClick={onCancel} type="button">Cancel</button></div></form></td></tr>;
}

function recordsFor(type: SettingType, data: { brands: Brand[]; categories: Category[]; subcategories: Subcategory[]; productTypes: ProductType[]; finishCategories: FinishCategory[]; finishSubcategories: FinishSubcategory[]; surfaceProcesses: SurfaceProcess[]; finishes: Finish[]; materials: Material[]; styles: Style[]; suites: Suite[] }): RecordItem[] {
  return type === "brand" ? data.brands : type === "category" ? data.categories : type === "subcategory" ? data.subcategories : type === "product_type" ? data.productTypes : type === "finish_category" ? data.finishCategories : type === "finish_subcategory" ? data.finishSubcategories : type === "surface_process" ? data.surfaceProcesses : type === "style" ? data.styles : type === "suite" ? data.suites : type === "material" ? data.materials : data.finishes;
}

function groupSettingRecords(type: SettingType, records: RecordItem[], categories: Category[], subcategories: Subcategory[], suites: Suite[]): RecordGroup[] {
  if (type !== "subcategory" && type !== "product_type" && type !== "style") return [{ id: "all", label: null, context: null, records }];

  const groups = new Map<string, RecordGroup>();
  records.forEach((record) => {
    const suite = type === "style" ? suites.find((item) => item.id === (record as Style).signature_suite_id) : null;
    const subcategory = type === "product_type" ? subcategories.find((item) => item.id === (record as ProductType).product_subcategory_id) : null;
    const categoryId = type === "subcategory" ? (record as Subcategory).product_category_id : subcategory?.product_category_id;
    const category = categories.find((item) => item.id === categoryId);
    const parentId = type === "subcategory" ? category?.id : type === "product_type" ? subcategory?.id : suite?.id;
    const id = parentId ?? "unassigned";
    const existing = groups.get(id);
    if (existing) {
      existing.records.push(record);
      return;
    }
    groups.set(id, {
      id,
      label: type === "subcategory" ? category?.name ?? "Category unavailable" : type === "product_type" ? subcategory?.name ?? "Subcategory unavailable" : suite?.name ?? "Not assigned to a Signature Suite",
      context: type === "product_type" && category ? category.name : null,
      records: [record],
    });
  });

  return Array.from(groups.values())
    .map((group) => ({ ...group, records: [...group.records].sort((left, right) => recordName(type, left).localeCompare(recordName(type, right))) }))
    .sort((left, right) => left.id === "unassigned" ? 1 : right.id === "unassigned" ? -1 : (left.label ?? "").localeCompare(right.label ?? ""));
}

function recordName(settingType: SettingType, record: RecordItem | null) {
  if (!record) return "";
  return settingType === "finish" ? (record as Finish).finish_name : settingType === "material" ? (record as Material).material_name : (record as Brand | Category | Subcategory | ProductType | FinishCategory | FinishSubcategory | SurfaceProcess | Suite | Style).name;
}
