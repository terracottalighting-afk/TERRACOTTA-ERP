"use client";
import {useMemo,useRef,useState} from "react";
import {matchImages,type Folder,type ImageList} from "@/lib/data-import/match-images";
import styles from "./data-import.module.css";

export function ImageFolders({images}:{images:ImageList}){
  const picker=useRef<HTMLInputElement>(null);
  const [folders,setFolders]=useState<Folder[]>([]);
  const result=useMemo(()=>matchImages(images,folders),[images,folders]);
  return <section className={styles.folders} aria-label="Image folders">
    <div className={styles.row}>
      <h3>Match {result.matched+result.problems.length} image references</h3>
      <button type="button" className="secondary-action" onClick={()=>picker.current?.click()}>
        {folders.length?"Add another folder":"Choose image folder"}
      </button>
      <input hidden ref={picker} type="file" multiple {...{webkitdirectory:""}} aria-label="Select local image folder"
        onChange={event=>{
          const files=Array.from(event.currentTarget.files??[]);
          event.currentTarget.value="";
          if(!files.length)return;
          const name=files[0].webkitRelativePath.split("/")[0]||"Local files";
          setFolders(prev=>[...prev,{name,files}]);
        }}/>
    </div>
    <p>Choose one or more local folders, one at a time. Subfolders are included. Matching runs in your browser. No images are uploaded or saved.</p>
    {folders.map((folder,i)=><div key={i} className={styles.row}>
      <span>{folder.name} · {folder.files.length} files</span>
      <button type="button" className="secondary-action" aria-label={"Remove "+folder.name} onClick={()=>setFolders(prev=>prev.filter((_,j)=>j!==i))}>Remove</button>
    </div>)}
    {!!folders.length&&<>
      <div role="status" className={styles.row}>
        <strong>{result.matched} matched</strong>
        <span>{result.missing} missing</span><span>{result.ambiguous} ambiguous</span><span>{result.invalid} invalid</span>
      </div>
      {!!result.problems.length&&<details>
        <summary>Review unmatched files ({result.problems.length})</summary>
        <div className={styles.scroll}><table><thead><tr><th>Images row</th><th>Filename</th><th>Problem</th></tr></thead>
          <tbody>{result.problems.map((item,i)=><tr key={i}><td>{item.row}</td><td>{item.name}</td><td>{item.reason}</td></tr>)}</tbody>
        </table></div>
      </details>}
    </>}
  </section>;
}
