"use client";
import {ImageFolders} from './image-folders';
import {useState} from "react";
import type {Kind} from "@/lib/data-import/read";
import type {Preview} from "@/lib/data-import/validate";
import styles from "./data-import.module.css";

export function DataImport(){
  const [kind,setKind]=useState<Kind>("products");
  const [file,setFile]=useState<File>();
  const [preview,setPreview]=useState<Preview>();
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const url="/api/data-import?kind="+kind;
  function change(f?:File){
    setFile(f);setPreview(undefined);setError("");
  }
  async function check(report=false){
    if(!file||busy)return;
    setError("");
    if(!/\.xlsx$/i.test(file.name)||file.size>3145728)return setError("Choose an .xlsx file up to 3 MB.");
    setBusy(true);
    if(!report)setPreview(undefined);
    try{
      const res=await fetch(url+(report?"&report=1":""),{method:"POST",body:file,headers:{"x-erp-preview":"1"}});
      if(!res.ok){
        const body=await res.json().catch(()=>null);
        setError(body?.error??"Check your admin session and try again.");
      }else if(report){
        const a=document.createElement("a");
        a.href=URL.createObjectURL(await res.blob());
        a.download="ERP_"+kind+"_corrections.xlsx";
        a.click();
        setTimeout(()=>URL.revokeObjectURL(a.href),30000);
      }else setPreview(await res.json());
    }catch{setError("Could not complete the request. Please retry.");}
    finally{setBusy(false);}
  }
  return <section className={styles.panel}>
    <header><h2>Data Import</h2><strong>Validation only</strong></header>
    <div className={styles.body}>
      <p>Check new records against current ERP settings. No records are created or updated.</p>
      <div className={styles.row}>
        <label>Import type<select disabled={busy} value={kind} onChange={e=>{change();setKind(e.target.value as Kind);}}>
          <option value="products">Products</option><option value="customers">Customers</option>
        </select></label>
        <a className="secondary-action" href={url}>Download {kind==="products"?"product":"customer"} template</a>
      </div>
      <p>{kind==="products"?"Enter SKUs once on Products. Detail sheets fill column B automatically. Paste details starting in C and keep the original row order. Enter Electrical & LED on Product Specs in columns N–Z. On Hanging, enter all rod sizes on one row per SKU. Copy Q5:R6 to S5:T6 and rename the heading Rod 4 for another pair. On Packing & Boxes, enter packing details, units and all boxes on one row per SKU. Copy a six-column group and number it Box 4, Box 5 and so on for more boxes. Use one Images row per SKU with filenames including extensions. Validate to select local folders.":"Link Accounts, Locations and Contacts with the same Customer ID."} Paste values only, starting in row 7. Use up to 1,000 rows per sheet.</p>
      <div className={styles.row}>
        <label>Excel workbook (.xlsx, up to 3 MB)<input key={kind} type="file" accept=".xlsx" disabled={busy} onChange={e=>change(e.target.files?.[0])}/></label>
        <button type="button" className="primary-action" disabled={!file||busy} onClick={()=>check()}>Validate workbook</button>
      </div>
      {busy&&<p role="status">Checking workbook…</p>}
      {error&&<p role="alert">{error}</p>}
      {preview&&<>
        <div className={styles.row} role="status">
          <strong>{preview.summary.rows} rows checked</strong><span>{preview.summary.valid} without row errors</span>
          <span>{preview.summary.existing} possible existing matches</span><span>{preview.summary.errors} issues</span>
        </div>
        {!!preview.imageFiles?.length&&<ImageFolders images={preview.imageFiles}/>}
        {!!preview.issues.length&&<>
          <div className={styles.row}><h3>Corrections</h3><button type="button" disabled={busy} className="secondary-action" onClick={()=>check(true)}>Recheck and download all errors</button></div>
          <div className={styles.scroll}><table><thead><tr><th>Sheet · row</th><th>Column</th><th>Problem</th><th>Suggested fix</th></tr></thead>
          <tbody>{preview.issues.map((x,i)=><tr key={i}><td>{x.sheet} · {x.row}</td><td>{x.column}</td><td>{x.message}</td><td>{x.fix}</td></tr>)}</tbody></table></div>
        </>}
        <h3>Preview</h3>
        <small>Showing up to 100 rows and 100 issues. Resolve all issues across related sheets before using these results.</small>
        <div className={styles.scroll}><table><thead><tr><th>Sheet · row</th><th>SKU / ID</th><th>Name</th><th>Details</th><th>Issues</th></tr></thead>
        <tbody>{preview.records.map(x=><tr key={x.sheet+x.row}><td>{x.sheet} · {x.row}</td><td>{x.id}</td><td>{x.name}</td><td>{x.detail}</td><td>{x.errors}</td></tr>)}</tbody></table></div>
      </>}
    </div>
  </section>;
}
