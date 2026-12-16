import Link from "next/link";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";
import { DATA_MAPPING_PREFIX, parseDataMapping, seedFromLegacy, seedFromXo, type DataMapping } from "@/lib/data-mapping";
import { parseProductExportProfile, type ProductExportProfile } from "@/lib/product-data-export";
import { PRODUCT_EXPORT_SETTING_PREFIX } from "@/lib/product-data-export-workspace";
import { parseExportMappingDraft, XO_PRODUCT_DRAFT_KEY } from "@/lib/export-mapping-draft";
import { parseSavedXoMapping, XO_MAPPING_SETTING_KEY } from "@/lib/xo-logic-mapping";

type Brand = { id: string; name: string };
type Dataset = "product" | "customer" | "inventory";
const datasets: Dataset[] = ["product", "customer", "inventory"];

function ProductExportOptions({ brands, enabled }: { brands: Brand[]; enabled: boolean }) {
  return <form action="/api/product-data-export/xo" className="data-export-options" method="get">
    <fieldset disabled={!enabled}>
      <legend>Product filters</legend>
      <div className="data-export-option-grid">
        <label>Brand<select defaultValue="" name="brand_id"><option value="">All brands</option>{brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}</select></label>
        <label>Product status<select defaultValue="active" name="status"><option value="all">All statuses</option><option value="active">Active</option><option value="pending">Pending</option><option value="inactive">Inactive</option><option value="discontinued">Discontinued</option><option value="deleted">Deleted</option></select></label>
        <label>Sellable<select defaultValue="all" name="sellable"><option value="all">Any</option><option value="yes">Yes</option><option value="no">No</option></select></label>
        <label>Ecommerce only<select defaultValue="all" name="ecommerce_only"><option value="all">Any</option><option value="yes">Yes</option><option value="no">No</option></select></label>
      </div>
      {enabled ? <button className="primary-action" type="submit">Download product sheet</button> : null}
    </fieldset>
  </form>;
}

export async function DataExportDashboard({ brands, dataset, mappingId }: {
  brands: Brand[];
  dataset?: string;
  mappingId?: string;
}) {
  const db = createSupabaseUntypedAdminClient();
  const [definitionsResult, profilesResult, xoResult, draftResult] = await Promise.all([
    db.from("system_setting").select("setting_value").like("setting_key", `${DATA_MAPPING_PREFIX}%`),
    db.from("system_setting").select("setting_value").like("setting_key", `${PRODUCT_EXPORT_SETTING_PREFIX}%`),
    db.from("system_setting").select("setting_value").eq("setting_key", XO_MAPPING_SETTING_KEY).maybeSingle(),
    db.from("system_setting").select("setting_value").eq("setting_key", XO_PRODUCT_DRAFT_KEY).maybeSingle(),
  ]);
  const error = [definitionsResult, profilesResult, xoResult, draftResult].find((result) => result.error)?.error;
  if (error) return <section className="data-export-dashboard"><p className="form-error" role="alert">Could not load data mappings: {error.message}</p></section>;

  const definitions = (definitionsResult.data ?? []).map((row) => parseDataMapping(row.setting_value)).filter((item): item is DataMapping => Boolean(item));
  const profiles = (profilesResult.data ?? []).map((row) => parseProductExportProfile(row.setting_value)).filter((item): item is ProductExportProfile => Boolean(item));
  const xoMapping = parseSavedXoMapping(xoResult.data?.setting_value);
  const xoDraft = parseExportMappingDraft(draftResult.data?.setting_value);
  const legacy = profiles.filter((profile) => !definitions.some((item) => item.id === profile.id)).map((profile) =>
    profile.name.trim().toLowerCase() === "xo logic" && xoMapping
      ? seedFromXo(profile.id, xoMapping, xoDraft)
      : seedFromLegacy(profile),
  );
  const mappings = [...definitions, ...legacy].sort((a, b) => `${a.platform} ${a.dataset}`.localeCompare(`${b.platform} ${b.dataset}`));
  const selectedDataset = datasets.includes(dataset as Dataset) ? dataset as Dataset : undefined;
  const visible = selectedDataset ? mappings.filter((item) => item.dataset === selectedDataset) : mappings;
  const xoProfileIds = new Set(profiles.filter((profile) => profile.name.trim().toLowerCase() === "xo logic").map((profile) => profile.id));
  const xoReady = Boolean(xoMapping && !xoMapping.columns.some((column) => column.status === "Review"));
  const selected = visible.find((item) => item.id === mappingId)
    ?? visible.find((item) => item.dataset === "product" && xoProfileIds.has(item.id) && xoReady)
    ?? visible[0];
  const isXo = Boolean(selected && selected.dataset === "product" && xoProfileIds.has(selected.id));
  const settingsUrl = selected ? `/?module=admin&admin_tab=data_export&data_export_profile=${encodeURIComponent(selected.id)}` : "/?module=admin&admin_tab=data_export";

  return <div className="data-export-dashboard">
    <div className="module-dashboard-toolbar data-export-toolbar">
      <nav aria-label="Export data type" className="tab-strip data-export-filter">
        <Link prefetch={false} aria-current={!selectedDataset ? "page" : undefined} href="/?module=data-export">All <span>{mappings.length}</span></Link>
        {datasets.map((item) => <a aria-current={selectedDataset === item ? "page" : undefined} href={`/?module=data-export&export_data=${item}`} key={item}>{item[0].toUpperCase() + item.slice(1)} <span>{mappings.filter((mapping) => mapping.dataset === item).length}</span></a>)}
      </nav>
      <Link prefetch={false} className="secondary-action secondary-action--light" href="/?module=admin&admin_tab=data_export">Manage mappings</Link>
    </div>
    {visible.length ? <div className="data-export-layout">
      <section aria-label="Saved export mappings" className="data-export-list">
        <div className="data-export-list-head"><strong>Saved mappings</strong><span>{visible.length}</span></div>
        {visible.map((item) => {
          const ready = item.dataset === "product" && xoProfileIds.has(item.id) && xoReady;
          const href = `/?module=data-export${selectedDataset ? `&export_data=${selectedDataset}` : ""}&export_mapping=${encodeURIComponent(item.id)}`;
          return <a aria-current={selected?.id === item.id ? "page" : undefined} className="data-export-list-item" href={href} key={item.id}>
            <span><strong>{item.platform || "General"}</strong><small>{item.dataset} · {item.fileName}</small></span>
            <span className={ready ? "data-export-status data-export-status--ready" : "data-export-status"}>{ready ? "Ready" : xoProfileIds.has(item.id) ? "Review" : "Not connected"}</span>
          </a>;
        })}
      </section>
      {selected ? <section className="data-export-detail">
        <div className="data-export-detail-head"><div><span className="eyebrow">{selected.dataset} export</span><h3>{selected.platform || "General"}</h3></div><a className="text-action" href={settingsUrl}>Edit mapping</a></div>
        <dl className="data-export-facts"><div><dt>Output file</dt><dd>{selected.fileName}</dd></div><div><dt>Mapped fields</dt><dd>{selected.columns.length}</dd></div><div><dt>Version</dt><dd>{selected.version || "Draft"}</dd></div></dl>
        {selected.dataset === "product" ? <ProductExportOptions brands={brands} enabled={isXo && xoReady} /> : null}
        {isXo && xoReady ? null : <div className="data-export-unavailable">
          <strong>{isXo ? "XO workbook needs review" : selected.columns.length ? "Mapping saved" : "Mapping has no fields"}</strong>
          <p>{isXo ? "Resolve review fields in the XO workbook before exporting." : "Data-sheet generation for this mapping is not connected yet. You can continue configuring it in Admin."}</p>
        </div>}
      </section> : null}
    </div> : <div className="data-export-empty-state"><strong>{selectedDataset ? `No ${selectedDataset} mappings yet` : "No data mappings yet"}</strong><p>Create a mapping in Admin to make it appear here.</p><Link prefetch={false} className="primary-action" href="/?module=admin&admin_tab=data_export">Add data mapping</Link></div>}
  </div>;
}
