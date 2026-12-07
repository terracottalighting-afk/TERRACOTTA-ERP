import { FinancialListPagination } from "@/components/financial/financial-list-pagination";
import { RowsPerPage } from "@/components/ui/rows-per-page";
import { listPageRange } from "@/lib/list-pagination";

export type AgencyPage = ReturnType<typeof listPageRange>;

export function AgencyServerListPagination({ page, pageSize, noun, params, showPageSize = true }: {
  page: AgencyPage;
  pageSize: number;
  noun: string;
  params: Record<string, string>;
  showPageSize?: boolean;
}) {
  const pageHref = (number: number) => {
    const query = new URLSearchParams(params);
    query.set("agency_page_size", String(pageSize));
    if (number > 1) query.set("agency_page", String(number));
    return `/?${query}`;
  };
  return <FinancialListPagination {...page} alwaysShowControls href={pageHref} noun={noun} pageSizeControl={showPageSize ? <AgencyPageSizeForm pageSize={pageSize} params={params} /> : undefined} />;
}

export function AgencyPageSizeForm({ pageSize, params, preferenceCookie }: {
  pageSize: number;
  params: Record<string, string>;
  preferenceCookie?: string;
}) {
  return (
    <form action="/" className="agency-page-size-form" method="get">
      {Object.entries(params).map(([name, value]) => <input key={name} name={name} type="hidden" value={value} />)}
      <RowsPerPage key={pageSize} name="agency_page_size" preferenceCookie={preferenceCookie} size={pageSize} />
    </form>
  );
}
