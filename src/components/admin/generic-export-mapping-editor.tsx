"use client";

import { useState } from "react";
import type { DraftColumn } from "@/lib/export-mapping-draft";
import { mappingSources, validateDataMapping, type DataMapping } from "@/lib/data-mapping";

type Action = (formData: FormData) => void | Promise<void>;
type Method = DraftColumn["method"];
function validComposition(expression: string, sourceCodes: Set<string>): boolean {
  const tokens = [...expression.matchAll(/\{([^{}]+)\}/g)];
  return Boolean(expression.trim() && tokens.length && tokens.every((match) => sourceCodes.has(match[1])) && !/[{}]/.test(expression.replace(/\{[^{}]+\}/g, "")));
}

function mappingValue(column: DraftColumn): string {
  if (column.method === "field") return column.sourceCode || "None";
  if (column.method === "fixed") return column.fixedValue || "Empty fixed value";
  if (column.method === "compose") return column.expression || "None";
  return "Manual review";
}

export function GenericExportMappingEditor({ mapping, saveAction }: { mapping: DataMapping; saveAction: Action }) {
  const [columns, setColumns] = useState<DraftColumn[]>(() => mapping.columns);
  const [selectedId, setSelectedId] = useState("");
  const [pendingMethod, setPendingMethod] = useState<Method>("field");
  const [pendingSourceCode, setPendingSourceCode] = useState("");
  const [pendingFixedValue, setPendingFixedValue] = useState("");
  const [pendingExpression, setPendingExpression] = useState("");
  const [search, setSearch] = useState("");
  const [mappingMessage, setMappingMessage] = useState("");
  const [newlyMappedIds, setNewlyMappedIds] = useState<Set<string>>(() => new Set());
  const [errors, setErrors] = useState<string[]>([]);
  const selected = columns.find((column) => column.id === selectedId);
  const sources = mappingSources(mapping.dataset);
  const sourceCodes = new Set(sources.map((source) => source.code));
  const filtered = sources.filter((source) => `${source.label} ${source.code}`.toLowerCase().includes(search.toLowerCase())).slice(0, 12);
  const payload: DataMapping = { ...mapping, columns: columns.map((column, index) => ({ ...column, order: index + 1 })) };

  const selectColumn = (column: DraftColumn) => {
    setSelectedId(column.id);
    setPendingMethod(column.method);
    setPendingSourceCode("");
    setPendingFixedValue(column.fixedValue);
    setPendingExpression(column.expression);
    setSearch("");
    setMappingMessage("");
  };
  const addMapping = () => {
    if (!selected) return;
    if (pendingMethod === "field" && !pendingSourceCode) return;
    if (pendingMethod === "compose" && !validComposition(pendingExpression, sourceCodes)) {
      setMappingMessage("Combine needs at least one valid {ERP.field} token.");
      return;
    }
    const change: Partial<DraftColumn> = { method: pendingMethod };
    if (pendingMethod === "field") change.sourceCode = pendingSourceCode;
    if (pendingMethod === "fixed") change.fixedValue = pendingFixedValue;
    if (pendingMethod === "compose") change.expression = pendingExpression;
    setColumns((current) => current.map((column) => column.id === selected.id ? { ...column, ...change } : column));
    setNewlyMappedIds((current) => new Set(current).add(selected.id));
    setMappingMessage(`Mapping added to ${selected.header || "this output field"}. Save Mapping to keep this change.`);
    setPendingSourceCode("");
  };

  return <details className="generic-export-editor">
    <summary>Mapping Editor {mapping.version ? `(version ${mapping.version})` : "(new mapping)"}</summary>
    <p className="fieldset-note">Changes here do not alter the current XO product sheet download.</p>
    <form action={saveAction} onSubmit={(event) => { const next = validateDataMapping(payload); setErrors(next); if (next.length) event.preventDefault(); }}>
      <input name="draft_json" type="hidden" value={JSON.stringify(payload)} />
      <div className="generic-export-layout">
        <div className="generic-export-fields">
          <div className="section-title"><h4>Output fields ({columns.length})</h4><button className="small-action" onClick={() => { const column: DraftColumn = { id: crypto.randomUUID(), order: columns.length + 1, header: "", method: "manual", sourceCode: "", fixedValue: "", expression: "" }; setColumns((current) => [...current, column]); selectColumn(column); }} type="button">Add Field</button></div>
          <div className="generic-export-list">{columns.map((column, index) => <button aria-current={selectedId === column.id ? "true" : undefined} className="generic-export-field" data-new-mapping={newlyMappedIds.has(column.id) ? "true" : undefined} key={column.id} onClick={() => selectColumn(column)} type="button"><span>{index + 1}. {column.header || "New field"}</span><small>{newlyMappedIds.has(column.id) ? <strong className="generic-export-new-label">New mapping</strong> : null}{mappingValue(column)}</small></button>)}</div>
        </div>
        <div className="generic-export-detail">{selected ? <>
          <label>Output field name<input maxLength={100} onChange={(event) => setColumns((current) => current.map((column) => column.id === selected.id ? { ...column, header: event.target.value } : column))} value={selected.header} /></label>
          <div className="generic-export-method" role="group" aria-label="Mapping method">{(["field", "fixed", "compose", "manual"] as const).map((method) => <button aria-pressed={pendingMethod === method} key={method} onClick={() => { setPendingMethod(method); setMappingMessage(""); }} type="button">{method === "compose" ? "Combine" : method === "manual" ? "Manual" : method === "field" ? "ERP source" : "Fixed"}</button>)}</div>
          {pendingMethod === "field" ? <><label>Search ERP sources<input onChange={(event) => { setSearch(event.target.value); setPendingSourceCode(""); setMappingMessage(""); }} placeholder="Search name or code" value={search} /></label><div className="generic-export-suggestions">{filtered.map((source) => <button aria-pressed={pendingSourceCode === source.code} key={source.code} onClick={() => { setPendingSourceCode(source.code); setSearch(source.code); setMappingMessage(""); }} type="button">{source.label}<small>{source.kind === "calculated" ? "Calculated · " : ""}{source.code}</small></button>)}</div><p>Selected ERP source: {pendingSourceCode || "None"}</p></> : null}
          {pendingMethod === "fixed" ? <label>Fixed value<input maxLength={500} onChange={(event) => { setPendingFixedValue(event.target.value); setMappingMessage(""); }} value={pendingFixedValue} /></label> : null}
          {pendingMethod === "compose" ? <><label>Text composition<textarea onChange={(event) => { setPendingExpression(event.target.value); setMappingMessage(""); }} placeholder={mapping.dataset === "product" ? '{box1.width}" W x {box1.depth}" D x {box1.height}" H' : `{${sources[0]?.code ?? "source.code"}}`} value={pendingExpression} /></label><p className="fieldset-note">Use {"{source.code}"} tokens. Search below and insert a source at the end.</p><label>Search ERP sources<input onChange={(event) => setSearch(event.target.value)} value={search} /></label><div className="generic-export-suggestions">{filtered.map((source) => <button key={source.code} onClick={() => setPendingExpression((current) => `${current}{${source.code}}`)} type="button">{source.label}</button>)}</div></> : null}
          {pendingMethod === "manual" ? <p className="fieldset-note">This column will be flagged for manual completion before any generic export is activated.</p> : null}
          <button className="small-action" disabled={pendingMethod === "field" && !pendingSourceCode} onClick={addMapping} type="button">Add Mapping</button>
          <p>Current mapping: <span className={newlyMappedIds.has(selected.id) ? "generic-export-new-value" : undefined}>{mappingValue(selected)}</span>{newlyMappedIds.has(selected.id) ? <strong className="generic-export-new-label">New mapping</strong> : null}</p>
          {mappingMessage ? <p role="status">{mappingMessage}</p> : null}
          <div className="generic-export-row-actions"><button disabled={columns[0]?.id === selected.id} onClick={() => setColumns((current) => { const copy = [...current]; const index = copy.findIndex((item) => item.id === selected.id); [copy[index - 1], copy[index]] = [copy[index], copy[index - 1]]; return copy; })} type="button">Move up</button><button disabled={columns.at(-1)?.id === selected.id} onClick={() => setColumns((current) => { const copy = [...current]; const index = copy.findIndex((item) => item.id === selected.id); [copy[index + 1], copy[index]] = [copy[index], copy[index + 1]]; return copy; })} type="button">Move down</button><button onClick={() => { setColumns((current) => current.filter((item) => item.id !== selected.id)); setSelectedId(""); }} type="button">Remove</button></div>
        </> : <p>Select an output field to edit its mapping.</p>}</div>
      </div>
      {errors.length ? <div className="form-error" role="alert">{errors[0]}</div> : null}
      <button className="primary-action" type="submit">Save Mapping</button>
    </form>
  </details>;
}
