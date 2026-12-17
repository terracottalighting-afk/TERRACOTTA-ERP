export const adminAreaGroups = [
  {
    label: "Company & Access",
    areas: [
      { id: "users", label: "Staff & Access" },
      { id: "roles", label: "Roles & Permissions" },
      { id: "brands", label: "Brands" },
      { id: "sign_in_appearance", label: "Sign-in Appearance" },
      { id: "customers", label: "Customer Settings" },
      { id: "territory", label: "Territory Settings" },
    ],
  },
  {
    label: "Operations",
    areas: [
      { id: "products", label: "Product Settings" },
      { id: "orders", label: "Order Settings" },
      { id: "warehouse", label: "Warehouse Settings" },
      { id: "freight", label: "Freight Settings" },
      { id: "purchasing", label: "Purchasing" },
      { id: "ex_factory_qa", label: "Ex-Factory QA" },
    ],
  },
  {
    label: "Reports & Data",
    areas: [
      { id: "reports", label: "Report Settings" },
      { id: "data_export", label: "Data Export" },
      { id: "data_import", label: "Data Import" },
    ],
  },
] as const;

export type AdminArea = (typeof adminAreaGroups)[number]["areas"][number];
