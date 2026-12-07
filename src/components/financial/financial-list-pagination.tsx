import Link from "next/link";
import { numberFormatter } from "@/lib/formatters";
import { listPageRange } from "@/lib/list-pagination";

export function financialPage<T>(rows: T[], requestedPage?: string, pageSize = 10) {
  const range = listPageRange(rows.length, requestedPage, pageSize);
  return { ...range, rows: rows.slice(range.start, range.end) };
}

type PageNavigation = { href: (page: number) => string; onPageChange?: never } | { href?: never; onPageChange: (page: number) => void };

export function FinancialListPagination({ page, start, end, total, totalPages, noun, href, onPageChange, alwaysShowControls = false, pageSizeControl, summaryNote, emptySummary }: {
  page: number;
  start: number;
  end: number;
  total: number;
  totalPages: number;
  noun: string;
  alwaysShowControls?: boolean;
  pageSizeControl?: React.ReactNode;
  summaryNote?: string;
  emptySummary?: string;
} & PageNavigation) {
  const numbers = [...new Set([1, page - 2, page - 1, page, page + 1, page + 2, totalPages])]
    .filter((number) => number >= 1 && number <= totalPages).sort((a, b) => a - b);
  const singularNoun = noun.endsWith("ies") ? `${noun.slice(0, -3)}y` : noun.slice(0, -1);
  const control = (target: number, label: string, disabled = false, accessibleLabel?: string) => (
    href && !disabled
      ? <Link aria-label={accessibleLabel} className="pagination-link" href={href(target)}>{label}</Link>
      : <button aria-label={accessibleLabel} className="pagination-link" disabled={disabled} onClick={onPageChange ? () => onPageChange(target) : undefined} type="button">{label}</button>
  );
  return (
    <div className="pagination-footer financial-list-pagination">
      <span role="status">
        {!total && emptySummary ? emptySummary : <>Showing {total ? `${numberFormatter.format(start + 1)}–${numberFormatter.format(end)}` : "0"} of {numberFormatter.format(total)} {total === 1 ? singularNoun : noun}</>}
        {summaryNote ? <> · {summaryNote}</> : null}
      </span>
      {pageSizeControl}
      {alwaysShowControls || totalPages > 1 ? (
        <nav aria-label={`${noun} pages`} className="pagination-nav">
          {control(page - 1, "Previous", page <= 1)}
          {numbers.map((number, index) => (
            <span className="pagination-page-wrap" key={number}>
              {index > 0 && number > numbers[index - 1] + 1 ? <span className="pagination-ellipsis" aria-hidden="true">…</span> : null}
              {number === page ? <span aria-current="page" className="pagination-current">{number}</span> : control(number, String(number), false, `Page ${number}`)}
            </span>
          ))}
          {control(page + 1, "Next", page >= totalPages)}
        </nav>
      ) : null}
    </div>
  );
}
