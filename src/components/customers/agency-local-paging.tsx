"use client";

import { useState } from "react";
import { financialPage, FinancialListPagination } from "@/components/financial/financial-list-pagination";
import { RowsPerPage } from "@/components/ui/rows-per-page";

export function useAgencyLocalPaging() {
  const [pageNumber, setPageNumber] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  return {
    page: <T,>(rows: T[]) => financialPage(rows, String(pageNumber), pageSize),
    pageSize,
    setPageNumber,
    setPageSize(size: number) {
      setPageSize(size);
      setPageNumber(1);
    },
  };
}

export function AgencyLocalListPagination({ page, paging, noun }: {
  page: ReturnType<typeof financialPage>;
  paging: ReturnType<typeof useAgencyLocalPaging>;
  noun: string;
}) {
  return <FinancialListPagination {...page} alwaysShowControls noun={noun} onPageChange={paging.setPageNumber} pageSizeControl={
    <RowsPerPage onSizeChange={paging.setPageSize} size={paging.pageSize} />
  } />;
}
