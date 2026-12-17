import {validateProductImageFile} from "../product-image-upload";

export type Folder={name:string;files:File[]};
export type ImageList={row:number;names:string[]}[];
export function matchImages(images:ImageList,folders:Folder[]){
  const index=new Map<string,File|null>();
  for(const folder of folders)for(const file of folder.files){
    const key=file.name.toLowerCase();
    index.set(key,index.has(key)?null:file);
  }
  let matched=0,missing=0,ambiguous=0,invalid=0;
  const problems:{row:number;name:string;reason:string}[]=[];
  for(const {row,names} of images)for(const name of names){
    const file=index.get(name.toLowerCase());
    let reason="";
    if(file===undefined){missing++;reason="Missing";}
    else if(file===null){ambiguous++;reason="Multiple files with this name";}
    else{
      reason=validateProductImageFile(file)??"";
      if(reason)invalid++;
      else matched++;
    }
    if(reason)problems.push({row,name,reason});
  }
  return {matched,missing,ambiguous,invalid,problems};
}
