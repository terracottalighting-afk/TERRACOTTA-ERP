export const adminTabs = [
  { id: "users", label: "Users and Roles" },
  { id: "brands", label: "Brands" },
  { id: "products", label: "Product Settings" },
  { id: "warehouse", label: "Warehouse Settings" },
  { id: "territory", label: "Territory Settings" },
  { id: "customers", label: "Customer Settings" },
  { id: "orders", label: "Order Settings" },
  { id: "freight", label: "Freight Settings" },
  { id: "purchasing", label: "Purchasing" },
  { id: "ex_factory_qa", label: "Ex-Factory QA" },
  { id: "reports", label: "Report Settings" },
  { id: "data_export", label: "Data Export" },
] as const;

export type AdminTab = (typeof adminTabs)[number]["id"];
