"use client";

import { useState } from "react";
import Link from "next/link";

type Option = { id: string; name: string };
type Subcategory = Option & { finish_category_id: string };
type Process = Option & { finish_subcategory_id: string };

export function ProductFinishFields({ categories, finishes, initialFinishId, processes, subcategories }: {
  categories: Option[];
  finishes: Option[];
  initialFinishId: string;
  processes: Process[];
  subcategories: Subcategory[];
}) {
  const [mode, setMode] = useState<"predefined" | "custom">("predefined");
  const [finishId, setFinishId] = useState(initialFinishId);
  const [categoryId, setCategoryId] = useState("");
  const [subcategoryId, setSubcategoryId] = useState("");
  const [processId, setProcessId] = useState("");
  const visibleSubcategories = subcategories.filter((subcategory) => subcategory.finish_category_id === categoryId);
  const visibleProcesses = processes.filter((process) => process.finish_subcategory_id === subcategoryId);

  return <>
    <input name="finish_mode" type="hidden" value={mode} />
    <div aria-label="Finish source" className="product-settings-subtabs" role="tablist">
      <button aria-selected={mode === "predefined"} onClick={() => setMode("predefined")} role="tab" type="button">Choose Finish</button>
      <button aria-selected={mode === "custom"} onClick={() => setMode("custom")} role="tab" type="button">Create Custom Finish</button>
    </div>
    {mode === "predefined" ? <div className="form-grid"><label>Main Finish<select name="finish_id" onChange={(event) => setFinishId(event.target.value)} value={finishId}><option value="">Not set</option>{finishes.map((finish) => <option key={finish.id} value={finish.id}>{finish.name}</option>)}</select></label></div> : <div className="form-grid">
      <label>Finish Category<select name="finish_category_id" onChange={(event) => { setCategoryId(event.target.value); setSubcategoryId(""); setProcessId(""); }} required value={categoryId}><option value="">Select category</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
      <label>Finish Subcategory<select disabled={!categoryId} name="finish_subcategory_id" onChange={(event) => { setSubcategoryId(event.target.value); setProcessId(""); }} value={subcategoryId}><option value="">No Subcategory</option>{visibleSubcategories.map((subcategory) => <option key={subcategory.id} value={subcategory.id}>{subcategory.name}</option>)}</select></label>
      <label>Surface Process<select disabled={!subcategoryId} name="finish_surface_process_id" onChange={(event) => setProcessId(event.target.value)} required={Boolean(subcategoryId)} value={processId}><option value="">{subcategoryId ? "Select process" : "Not applicable"}</option>{visibleProcesses.map((process) => <option key={process.id} value={process.id}>{process.name}</option>)}</select></label>
      <label>Finish Name<input maxLength={120} name="custom_finish_name" required /></label>
      <label className="full-width-field">Description (optional)<textarea maxLength={500} name="custom_finish_description" rows={3} /></label>
      {subcategoryId && visibleProcesses.length === 0 ? <p className="fieldset-note full-width-field">This subcategory has no surface processes. Choose No Subcategory or add a process in <Link href="/?module=admin&admin_tab=products">Admin Product Settings</Link>.</p> : null}
    </div>}
  </>;
}
