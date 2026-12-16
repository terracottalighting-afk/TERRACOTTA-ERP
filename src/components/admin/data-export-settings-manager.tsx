"use client";

import { useState } from "react";
import { createDataMappingAction, saveExportMappingDraftAction, uploadDataMappingAction } from "@/app/export-mapping-draft-action";
import { seedFromLegacy, seedFromXo, type DataMapping } from "@/lib/data-mapping";
import type { ProductExportProfile, ProductExportSample } from "@/lib/product-data-export";
import type { ReportMappingSource } from "@/lib/report-settings";
import type { ExportMappingDraft } from "@/lib/export-mapping-draft";
import type { XoMapping } from "@/lib/xo-logic-mapping";
import { GenericExportMappingEditor } from "./generic-export-mapping-editor";

type Action = (formData: FormData) => void | Promise<void>;

export function DataExportSettingsManager({ error, profiles, definitions, selectedProfileId, uploadXoMappingAction, xoDraft, xoMapping, canWrite, canDownload }: {
  createAction: Action; error?: string; profiles: ProductExportProfile[]; definitions: DataMapping[]; samples: ProductExportSample[];
  saveAction: Action; selectedProfileId?: string; sources: ReportMappingSource[]; uploadXoMappingAction: Action;
  xoDraft: ExportMappingDraft | null; xoMapping: XoMapping | null; canWrite: boolean; canDownload: boolean;
}) {
  const [adding, setAdding] = useState(false);
  const legacyOnly = profiles.filter((profile) => !definitions.some((mapping) => mapping.id === profile.id));
  const items: DataMapping[] = [
    ...definitions,
    ...legacyOnly.map((profile) => profile.name.trim().toLowerCase() === "xo logic" && xoMapping ? seedFromXo(profile.id, xoMapping, xoDraft) : seedFromLegacy(profile)),
  ];
  const mapping = items.find((item) => item.id === selectedProfileId) ?? items[0];
  const isXo = Boolean(mapping && mapping.dataset === "product" && profiles.some((profile) => profile.id === mapping.id && profile.name.trim().toLowerCase() === "xo logic"));

  return <section className="data-export-settings">
    <div className="section-title"><h3>Data Export</h3>{canWrite && <button className="small-action" onClick={() => setAdding((current) => !current)} type="button">Add Data Mapping</button>}</div>
    {error ? <p className="form-error" role="alert">{decodeURIComponent(error)}</p> : null}
    {canWrite && adding ? <form action={createDataMappingAction} className="data-export-create">
      <label>Data to Export<select name="dataset" required><option value="product">Product</option><option value="customer">Customer</option><option value="inventory">Inventory</option></select></label>
      <label>Platform Name (optional)<input maxLength={80} name="platform" placeholder="e.g. LightsAmerica" /></label>
      <label>Export Data File Name<input maxLength={120} name="file_name" placeholder="e.g. LightsAmerica Products.xlsx" required /></label>
      <button className="primary-action" type="submit">Create Mapping</button>
      <button className="secondary-action secondary-action--light" onClick={() => setAdding(false)} type="button">Cancel</button>
    </form> : null}
    {items.length ? <nav aria-label="Data mappings" className="tab-strip tab-strip--nested">{items.map((item) => <a aria-current={mapping?.id === item.id ? "page" : undefined} href={`/?module=admin&admin_tab=data_export&data_export_profile=${encodeURIComponent(item.id)}`} key={item.id}>{item.platform || item.fileName} · {item.dataset}</a>)}</nav> : <p className="fieldset-note data-export-empty">No data mappings have been added.</p>}
    {mapping ? <>
      <div className="data-export-mapping-meta"><strong>{mapping.platform || "General"} / {mapping.dataset}</strong><span>{mapping.fileName}</span><span>Version {mapping.version || "Not saved"}</span></div>
      {isXo && xoMapping ? <section className="xo-export-settings">
        <div className="section-title"><h3>Current XO Product Sheet</h3></div>
        <div className="fieldset-note"><div className="xo-mapping-saved"><div><strong>{xoMapping.fileName ?? "Saved XO mapping"}</strong><span>{xoMapping.columns.length} fields | Uploaded {xoMapping.uploadedAt.slice(0, 10)}</span></div>{canDownload && <a className="text-action" href="/api/product-data-export/xo/mapping">Download current XO mapping</a>}</div>
          {canDownload && <a className="primary-action" href="/api/product-data-export/xo">Download XO Product Sheet</a>}
        </div>
        {canWrite && <details className="xo-mapping-fields"><summary>Replace current XO workbook</summary><form action={uploadXoMappingAction} className="attachment-upload-form"><label>XO Mapping Workbook<input accept=".xlsx" name="xo_mapping_file" required type="file" /></label><button className="small-action" type="submit">Upload XO Workbook</button></form></details>}
      </section> : null}
      <section className="data-export-mapping-setup">
        <div className="section-title"><h3>Mapping Setup</h3></div>
        <p className="fieldset-note">Build fields in the editor or upload a completed mapping workbook. This mapping is not yet used for data-sheet generation.</p>
        <div className="data-export-mapping-tools">
          {canWrite && <form action={uploadDataMappingAction} className="attachment-upload-form"><input name="mapping_id" type="hidden" value={mapping.id} /><label>Mapping Workbook<input accept=".xlsx" name="mapping_file" required type="file" /></label><button className="small-action" type="submit">Upload Mapping</button></form>}
          {canDownload && <a className="secondary-action secondary-action--light" href={`/api/data-mappings/${encodeURIComponent(mapping.id)}/workbook`}>Download Mapping Template</a>}
        </div>
        {canWrite ? <GenericExportMappingEditor key={`${mapping.id}:${mapping.version}`} mapping={mapping} saveAction={saveExportMappingDraftAction} />
          : <ul>{mapping.columns.map((column, index) => <li key={index}>{column.header}</li>)}</ul>}
      </section>
    </> : null}
  </section>;
}
