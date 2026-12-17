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
  const products=kind==="products";
  const subject=products?"product":"customer";
  return <section className={styles.panel}>
    <header><h2>Data Import</h2><strong>Validation only</strong></header>
    <div className={styles.tabs} role="group" aria-label="Import type">
      {(["products","customers"] as const).map(type=>
        <button key={type} type="button" aria-pressed={kind===type} disabled={busy} onClick={()=>{
          if(kind!==type){change();setKind(type);}
        }}>{type==="products"?"Products":"Customers"}</button>
      )}
    </div>
    <div className={styles.body}>
      <div className={styles.steps}>
        <section className={styles.step}>
          <h3><span aria-hidden="true">1</span>Prepare {subject} data</h3>
          <p>{products?"Enter SKUs on Products. All six detail sheets fill in the SKU automatically.":"Start with Accounts. Use the same Customer ID for each related location and contact."}</p>
          <a className="secondary-action" href={url}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/></svg>
            Download {subject} template
          </a>
        </section>
        <section className={styles.step}>
          <h3><span aria-hidden="true">2</span>Check workbook</h3>
          <p>Excel (.xlsx) · Up to 3 MB · 1,000 rows per sheet</p>
          <div className={styles.upload}>
            <input key={kind} type="file" aria-label={"Choose "+subject+" workbook"} accept=".xlsx" disabled={busy} onChange={e=>change(e.target.files?.[0])}/>
            <button type="button" className="primary-action" disabled={!file||busy} onClick={()=>check()}>Validate workbook</button>
          </div>
        </section>
      </div>
      <div className={styles.info}>
        <details key={kind}>
          <summary>{products?"Product":"Customer"} workbook instructions</summary>
          <ul>
            <li>Start in row 7. Paste values only and keep IDs as text, including leading zeros.</li>
            {products?<>
              <li>Paste details from column C. Keep the same row order. Electrical &amp; LED is in Product Specs, columns N–Z.</li>
              <li>For another rod, copy Q5:R6 to S5:T6 on Hanging and rename the heading Rod 4.</li>
              <li>On Packing &amp; Boxes, copy U5:Z6 to AA5:AF6 and rename the heading Box 4.</li>
              <li>On Images, include filename extensions. Choose local folders after validation to check matches.</li>
            </>:<>
              <li><b>Accounts</b> — Give each customer a unique workbook ID such as C0001. This is separate from the ERP account number.</li>
              <li><b>Locations</b> — Choose the Customer ID in column B. Give each address a Location ID unique to that customer.</li>
              <li><b>Contacts</b> — Choose the Customer ID and enter a matching Location ID if applicable. Include name, email and phone.</li>
              <li>Mark exactly one main contact and one billing contact per account. One person can serve both roles.</li>
            </>}
          </ul>
        </details>
        <small>Validation does not save records or upload images.</small>
      </div>
      {busy&&<p role="status">Checking workbook…</p>}
      {error&&<p role="alert">{error}</p>}
      {preview&&<>
        <div className={styles.row} role="status">
          <strong>{preview.summary.rows} rows checked</strong>
          {preview.customers?<><span>Accounts {preview.customers.accounts}</span><span>Locations {preview.customers.locations}</span>
            <span>Contacts {preview.customers.contacts}</span><span>Customer groups with issues {preview.customers.affected}</span></>
            :<span>{preview.summary.valid} without row errors</span>}
          <span>{preview.summary.existing} possible duplicates</span><span>{preview.summary.errors} issues</span>
        </div>
        {!!preview.imageFiles?.length&&<ImageFolders images={preview.imageFiles}/>}
        {!!preview.issues.length&&<>
          <div className={styles.row}><h3>Corrections</h3><button type="button" disabled={busy} className="secondary-action" onClick={()=>check(true)}>Recheck and download all errors</button></div>
          <div className={styles.scroll}><table><thead><tr><th>Sheet · row</th><th>Column</th><th>Problem</th><th>Suggested fix</th></tr></thead>
          <tbody>{preview.issues.map((x,i)=><tr key={i}><td>{x.sheet} · {x.row}</td><td>{x.column}</td><td>{x.message}</td><td>{x.fix}</td></tr>)}</tbody></table></div>
        </>}
        <h3>Preview</h3>
        <small>Showing up to 100 rows and 100 issues. Resolve all issues across related sheets before using these results.</small>
        <div className={styles.scroll}><table><thead><tr><th>Sheet · row</th><th>{products?"SKU":"Customer ID"}</th><th>Name</th><th>Details</th><th>Issues</th></tr></thead>
        <tbody>{preview.records.map(x=><tr key={x.sheet+x.row}><td>{x.sheet} · {x.row}</td><td>{x.id}</td><td>{x.name}</td><td>{x.detail}</td><td>{x.errors}</td></tr>)}</tbody></table></div>
      </>}
    </div>
  </section>;
}
