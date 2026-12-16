export type PermissionLevel = "none" | "view" | "write";

export const permissionCatalog = [
  { code: "customers.accounts", group: "Customers", name: "Accounts, contacts, and locations", description: "Browse and maintain account profiles, locations, contacts, and customer documents.", configurable: true },
  { code: "agencies.accounts", group: "Sales Agencies", name: "Agencies, territories, and reps", description: "Manage agency profiles, rep coverage, territories, and attributed orders.", configurable: true },
  { code: "agencies.directory", group: "Sales Agencies", name: "Agency and sales rep directory", description: "View agency and rep names, contacts, and statuses.", configurable: true },
  { code: "orders.sales", group: "Orders", name: "Sales orders and quotes", description: "Create and maintain quotes, orders, and order acknowledgements.", configurable: true },
  { code: "order.edit", group: "Orders", name: "Order inventory reservations", description: "Change allocation holds and assign fulfillment warehouses. Requires Sales orders and quotes Write.", configurable: true },
  { code: "products.catalog", group: "Products", name: "Product catalog and parts", description: "Browse and maintain products, part links, images, and specifications.", configurable: true },
  { code: "products.spec_sheet", group: "Products", name: "Specification sheet download", description: "Retrieve saved specification sheets for products.", configurable: true },
  { code: "rga.returns", group: "RGA", name: "Returns and replacements", description: "Review return authorizations and issue credits or replacement orders.", configurable: true },
  { code: "rga.credit_pdf", group: "RGA", name: "Credit memo PDF", description: "Download issued credit memo PDFs.", configurable: true },
  { code: "purchasing.orders", group: "Purchasing — General", name: "Purchase Order Information", description: "Read operational orders. Write maintains vendor master records.", configurable: true },
  { code: "purchasing.vendor_po.create", group:"Purchasing — General", name:"Create Purchase Orders", description:"Open new drafts. Requires Vendor Purchase Costs.", configurable:true },
  { code: "purchasing.vendor_po.edit_draft", group: "Purchasing — General", name: "Purchase Order Preparation", description: "Maintain products and vendor instructions. Requires Vendor Purchase Costs.", configurable: true },
  { code: "purchasing.vendor_po.schedule", group: "Purchasing — General", name: "Schedule Management", description: "Update eligible dates only. Requires Purchase Order Information.", configurable: true },
  { code: "purchasing.vendor_po.production", group: "Purchasing — General", name: "Production Updates", description: "Record permitted production changes. Requires Purchase Order Information.", configurable: true },
  { code: "purchasing.vendor_po.history", group: "Purchasing — General", name: "Purchase Order History", description: "Read activity. Confidential comments require internal access. Requires Purchase Order Information.", configurable: true },
  { code: "purchasing.vendor_po.cost", group: "Purchasing — Financial Information", name: "Vendor Purchase Costs", description: "Read vendor prices, merchandise and billable totals. Requires Purchase Order Information.", configurable: true },
  { code: "purchasing.vendor_po.landed", group: "Purchasing — Financial Information", name: "Estimated Landed Costs", description: "Read tariff and internal logistics estimates. Requires Vendor Purchase Costs.", configurable: true },
  { code: "purchasing.vendor_po.internal", group: "Purchasing — Financial Information", name: "Internal Commercial Information", description: "Read protected notes and comments. Write maintains internal notes. Requires Vendor Purchase Costs.", configurable: true },
  { code: "purchasing.vendor_po.submit", group: "Purchasing — Approval and Administration", name: "Submit Purchase Orders", description: "Send eligible drafts for internal review. Requires Vendor Purchase Costs.", configurable: true },
  { code: "purchasing.vendor_po.review", group: "Purchasing — Approval and Administration", name: "Purchase Order Approval", description: "Approve or return submitted orders with an explicit approval grant. Requires Vendor Purchase Costs.", configurable: true },
  { code: "purchasing.vendor_po.revise", group: "Purchasing — Approval and Administration", name: "Revise Approved Orders", description: "Reopen an eligible order for reapproval. Requires Vendor Purchase Costs.", configurable: true },
  { code: "purchasing.vendor_po.confirm", group: "Purchasing — Approval and Administration", name: "Vendor Confirmation", description: "Record vendor acceptance of approved terms. Requires Vendor Purchase Costs.", configurable: true },
  { code: "purchasing.vendor_po.cancel", group: "Purchasing — Approval and Administration", name: "Cancel Production Lines", description: "Cancel eligible unfulfilled lines with a reason. Requires Production Updates Write.", configurable: true },
  { code: "purchasing.vendor_po.download", group: "Purchasing — Documents", name: "Download Vendor PO", description: "Generate the current approved commercial document. Requires Vendor Purchase Costs.", configurable: true },
  { code: "purchasing.vendor_po.email", group: "Purchasing — Documents", name: "Prepare Vendor PO Email", description: "Open a draft for manual attachment and sending. Requires Download Vendor PO Write.", configurable: true },
  { code: "purchasing.batches", group: "Production Batches", name: "Production Batches", description: "Read batches. Write creates and maintains eligible batches. Requires Purchase Order Information.", configurable: true },
  { code: "purchasing.factory_qa.edit", group: "Factory QA", name: "Factory Inspections", description: "Read inspection history. Write starts inspections, records findings, evidence and corrective attempts. Requires Purchase Order Information.", configurable: true },
  { code: "purchasing.container.qa_exception.approve", group: "Factory QA", name: "Container QA Exception Approval", description: "Independently decide eligible exceptions. Explicit approval required. Requires Purchase Order Information Write.", configurable: true },
  { code: "purchasing.inspection_pdf", group: "Factory QA", name: "Inspection report PDFs", description: "Read authorized QA reports and download PDFs. Requires Factory Inspections.", configurable: true },
  { code: "purchasing.factory_qa.report.send", group: "Factory QA", name: "Email factory inspection reports", description: "Prepare and send authorized QA reports. Requires Inspection report PDFs.", configurable: true },
  { code: "purchasing.container.edit", group: "Containers and Logistics", name: "Containers and Logistics", description: "Review and manage commercial container workspaces. Requires Estimated Landed Costs and Internal Commercial Information.", configurable: true },
  { code: "purchasing.packing_pdf", group: "Containers and Logistics", name: "Vendor packing list PDF", description: "Download authorized packing lists. Requires Containers and Logistics.", configurable: true },
  { code: "warehouse.stock", group: "Warehouse Receiving", name: "Inventory, receiving, and putaway", description: "Review stock, post receipts, and manage warehouse movements.", configurable: true },
  { code: "shipping.fulfillment", group: "Shipping", name: "Shipment and packing workflows", description: "Prepare packing lists and confirm shipment picks and fulfillment.", configurable: true },
  { code: "shipping.packing_pdf", group: "Shipping", name: "Packing list PDFs", description: "Download packing lists and shipping preparation documents.", configurable: true },
  { code: "finance.invoices", group: "Invoicing and Finance", name: "Invoices, payments, and commissions", description: "Issue invoices and record payments and commission statements.", configurable: true },
  { code: "ar.payment.post", group: "Invoicing and Finance", name: "Post and reverse customer receipts", description: "Write permits posting and reversing receipts. Also requires Invoices, payments, and commissions Write.", configurable: true },
  { code: "finance.invoice_pdf", group: "Invoicing and Finance", name: "Invoice PDF", description: "Download saved invoice PDFs.", configurable: true },
  { code: "finance.commission_pdf", group: "Invoicing and Finance", name: "Commission statement PDF", description: "Download saved agency commission statements.", configurable: true },
  { code: "reports.staff_preview.view", group: "Reports", name: "Staff Reports Preview", description: "Open the read-only staff reports preview.", configurable: true },
  { code: "reports.dashboard", group: "Reports", name: "Reports workspace", description: "Read sales, product, customer, support, inventory, and purchasing reports.", configurable: true },
  { code: "reports.best_sellers_delivery", group: "Reports", name: "Best Sellers PDF and email", description: "View downloads the report PDF. Write also sends the report by email.", configurable: true },
  { code: "export.workbooks", group: "Data Export", name: "Mapping workbooks and XO downloads", description: "Download saved data mapping and XO export files.", configurable: true },
  { code: "export.settings", group: "Data Export", name: "Export tools and mapping settings", description: "Run export workflows and manage reusable mappings.", configurable: true },
  { code: "admin.settings", group: "Admin settings", name: "ERP configuration", description: "Manage brands, territories, warehouse settings, and other ERP configuration.", configurable: false },
  { code: "admin.access", group: "Admin settings", name: "Staff & Access", description: "Invite and manage staff, roles, and permission assignments.", configurable: false },
] as const;

export type PermissionCode = (typeof permissionCatalog)[number]["code"];
export type PermissionGrants = Partial<Record<PermissionCode, PermissionLevel>>;

const levelRank: Record<PermissionLevel, number> = { none: 0, view: 1, write: 2 };
export const permissionLevelLabels = { none: "No access", view: "View", write: "View + Write" } as const;

const permissionPrerequisites: Partial<Record<PermissionCode, PermissionCode>> = {
  "order.edit": "orders.sales",
  "ar.payment.post": "finance.invoices",
};

const rules: Partial<Record<PermissionCode, {mode:"action"|"view"|"both";dep:string;level:"view"|"write"}>> = {
  "purchasing.orders": {mode:"both",dep:"",level:"view"},
  "purchasing.vendor_po.create": {mode:"action",dep:"purchasing.vendor_po.cost",level:"view"},
  "purchasing.vendor_po.edit_draft": {mode:"action",dep:"purchasing.vendor_po.cost",level:"view"},
  "purchasing.vendor_po.schedule": {mode:"action",dep:"purchasing.orders",level:"view"},
  "purchasing.vendor_po.production": {mode:"action",dep:"purchasing.orders",level:"view"},
  "purchasing.vendor_po.history": {mode:"view",dep:"purchasing.orders",level:"view"},
  "purchasing.vendor_po.cost": {mode:"view",dep:"purchasing.orders",level:"view"},
  "purchasing.vendor_po.landed": {mode:"view",dep:"purchasing.vendor_po.cost",level:"view"},
  "purchasing.vendor_po.internal": {mode:"both",dep:"purchasing.vendor_po.cost",level:"view"},
  "purchasing.vendor_po.submit": {mode:"action",dep:"purchasing.vendor_po.cost",level:"view"},
  "purchasing.vendor_po.review": {mode:"action",dep:"purchasing.vendor_po.cost",level:"view"},
  "purchasing.vendor_po.revise": {mode:"action",dep:"purchasing.vendor_po.cost",level:"view"},
  "purchasing.vendor_po.confirm": {mode:"action",dep:"purchasing.vendor_po.cost",level:"view"},
  "purchasing.vendor_po.cancel": {mode:"action",dep:"purchasing.vendor_po.production",level:"write"},
  "purchasing.vendor_po.download": {mode:"action",dep:"purchasing.vendor_po.cost",level:"view"},
  "purchasing.vendor_po.email": {mode:"action",dep:"purchasing.vendor_po.download",level:"write"},
  "purchasing.batches": {mode:"both",dep:"purchasing.orders",level:"view"},
  "purchasing.factory_qa.edit": {mode:"both",dep:"purchasing.orders",level:"view"},
  "purchasing.container.qa_exception.approve": {mode:"action",dep:"purchasing.orders",level:"write"},
  "purchasing.inspection_pdf": {mode:"view",dep:"purchasing.factory_qa.edit",level:"view"},
  "purchasing.factory_qa.report.send": {mode:"action",dep:"purchasing.inspection_pdf",level:"view"},
  "purchasing.container.edit": {mode:"both",dep:"purchasing.vendor_po.landed",level:"view"},
  "purchasing.packing_pdf": {mode:"view",dep:"purchasing.container.edit",level:"view"},
};
export const permissionMode=(code:PermissionCode)=>rules[code]?.mode??"both";
export function normalizeLevel(code:PermissionCode, level:PermissionLevel):PermissionLevel {
  if (level==="none") return level;
  if (permissionMode(code)==="view") return "view";
  return permissionMode(code)==="action" && level==="view" ? "none" : level;
}
function requirement(code:PermissionCode,level:"view"|"write"){
  const rule=rules[code];
  return rule?.dep ? {code:rule.dep as PermissionCode,level:rule.level} : {code:permissionPrerequisites[code],level};
}
export function permissionDependencyErrors(grants:PermissionGrants){
  const errors: Partial<Record<PermissionCode,string>>={};
  for(const {code} of permissionCatalog){
    const level=grants[code]??"none";
    if(level==="none")continue;
    const need=requirement(code,level);
    if(normalizeLevel(code,level)!==level)errors[code]="Select a supported access level.";
    else if(code==="purchasing.container.edit"&&!permits(grants,"purchasing.vendor_po.internal","view"))errors[code]="Requires Internal Commercial Information.";
    else if(need.code&&!permits(grants,need.code,need.level)){
      const name=permissionCatalog.find(item=>item.code===need.code)?.name;
      errors[code]=`${permissionLevelLabels[level]} requires ${permissionMode(need.code)==="action"?"Allowed":permissionLevelLabels[need.level]} for ${name}.`;
    }
  }
  return errors;
}

export function mergePermissionGrants(roles: readonly PermissionGrants[]): PermissionGrants {
  const result: PermissionGrants = {};
  for (const { code } of permissionCatalog) {
    for (const role of roles) {
      const level = role[code] ?? "none";
      if (levelRank[level] > levelRank[result[code] ?? "none"]) result[code] = level;
    }
  }
  return result;
}

export function permits(grants: PermissionGrants, code: PermissionCode, level: "view" | "write"): boolean {
  if (levelRank[normalizeLevel(code, grants[code] ?? "none")] < levelRank[level]) return false;
  const need = requirement(code,level);
  if(code==="purchasing.container.edit"&&!permits(grants,"purchasing.vendor_po.internal","view"))return false;
  return !need.code || permits(grants, need.code, need.level);
}
