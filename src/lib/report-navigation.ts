export const REPORT_WORKSPACES = {
  invoices: { category: "business-analysis", tab: "financial", label: "Open Financial Workspace" },
  purchasing: { category: "purchasing", tab: "open-pos", label: "Open Purchasing Workspace" },
  rga: { category: "customer-support", tab: "rga", label: "Open RGA Workspace" },
} as const;

export type ReportWorkspace = keyof typeof REPORT_WORKSPACES;

export function reportHref(category: string, tab?: string) {
  const params = new URLSearchParams({ module: "reports", report_category: category });
  if (tab) params.set("report_tab", tab);
  return `/?${params}`;
}

export function reportWorkspaceHref(workspace: ReportWorkspace) {
  return `/?module=${workspace}&from_reports=1`;
}

export function reportWorkspaceReturn(module: string, fromReports?: string) {
  if (fromReports !== "1" || !Object.hasOwn(REPORT_WORKSPACES, module)) return undefined;
  const { category, tab } = REPORT_WORKSPACES[module as ReportWorkspace];
  return reportHref(category, tab);
}
