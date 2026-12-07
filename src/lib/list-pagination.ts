export const CUSTOMER_ORDER_PAGE_SIZE_COOKIE = "erp_customer_order_page_size";

export const ROWS_PER_PAGE_OPTIONS = [10, 25, 50] as const;

export function normalizeRowsPerPage(value?: string | number) {
  const size = Number(value);
  return size === 25 || size === 50 ? size : 10;
}

export function requestedPageNumber(value?: string | number) {
  const page = Number(value);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}

export function listPageRange(total: number, requestedPage?: string | number, pageSize = 10) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPageNumber(requestedPage), totalPages);
  const start = (page - 1) * pageSize;
  return { page, start, end: Math.min(start + pageSize, total), total, totalPages };
}
