// Build explicit transfer objects before passing order data to client components.
export type PoAccess = {
 cost:boolean; landed:boolean; internal:boolean; editInternal:boolean; prepare:boolean;
 create:boolean; submit:boolean; review:boolean; revise:boolean; confirm:boolean; schedule:boolean;
 production:boolean; cancel:boolean; download:boolean; email:boolean; history:boolean;
 reports:boolean; qa:boolean; qaWrite:boolean; batches:boolean; containers:boolean; receive:boolean;
};
export function visibleOrder<T extends object>(order:T, access:PoAccess, vendorDocument=false){
 const copy={...order};
 const remove=(...keys:string[])=>keys.forEach(k=>Reflect.deleteProperty(copy,k));
 if(!access.cost)remove("unit_cost","line_total","subtotal_amount","freight_amount","total_amount","financialMismatch");
 if(!access.cost||!access.landed||vendorDocument)remove("tariffRatePercent","estimated_landed_cost","estimated_import_tariff");
 if(!access.internal||vendorDocument)remove("notes","review_notes","cancellation_reason","internal_line_notes","legacyNote");
 remove("vendor_address_snapshot_json","archivedNote","legacy_line_note","cost_override_reason","cost_overridden");
 return copy;
}
export function visibleLine<T extends {notes:string|null}>(line:T,access:PoAccess,vendorDocument=false){
 const safe=visibleOrder(line,access,vendorDocument);
 return {...safe,notes:line.notes};
}
