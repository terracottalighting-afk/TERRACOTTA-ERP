import "server-only";
import {loadStaffIdentity} from "./staff-access";
import {staffMayUse} from "./erp-workspace-access";
import type {PermissionCode} from "./erp-permission-catalog";
import type {PoAccess} from "./po-visibility";

export async function purchasingAccess():Promise<PoAccess>{
 const identity=await loadStaffIdentity();
 const may=(code:PermissionCode,level:"view"|"write"="view")=>staffMayUse(identity,code,level);
 const write=(code:PermissionCode)=>may(code,"write");
 return {
  cost:await may("purchasing.vendor_po.cost"),landed:await may("purchasing.vendor_po.landed"),
  internal:await may("purchasing.vendor_po.internal"),editInternal:await write("purchasing.vendor_po.internal"),
  prepare:await write("purchasing.vendor_po.edit_draft"),create:await write("purchasing.vendor_po.create"),
  submit:await write("purchasing.vendor_po.submit"),review:await write("purchasing.vendor_po.review"),
  revise:await write("purchasing.vendor_po.revise"),confirm:await write("purchasing.vendor_po.confirm"),
  schedule:await write("purchasing.vendor_po.schedule"),production:await write("purchasing.vendor_po.production"),
  cancel:await write("purchasing.vendor_po.cancel"),download:await write("purchasing.vendor_po.download"),
  email:await write("purchasing.vendor_po.email"),history:await may("purchasing.vendor_po.history"),
  reports:await may("purchasing.inspection_pdf"),qa:await may("purchasing.factory_qa.edit"),qaWrite:await write("purchasing.factory_qa.edit"),
  batches:await may("purchasing.batches"),containers:await may("purchasing.container.edit"),
  receive:await may("warehouse.stock"),
 };
}
