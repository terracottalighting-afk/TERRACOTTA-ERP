type CreditMemoListRow = {
  credit_memo_number: string;
  amount_applied: number | null;
  amount_remaining: number | null;
};

export function searchCreditMemos<T extends Pick<CreditMemoListRow, "credit_memo_number">>(rows: T[], query: string) {
  const search = query.trim().toLowerCase();
  return search ? rows.filter((row) => row.credit_memo_number.toLowerCase().includes(search)) : rows;
}

export const creditMemoApplicationLabels = {
  applied: "Applied",
  "partially-applied": "Partially Applied",
  outstanding: "Ready to be Applied",
};

export function creditMemoApplicationState(memo: CreditMemoListRow): keyof typeof creditMemoApplicationLabels {
  if (Number(memo.amount_remaining ?? 0) <= 0) return "applied";
  return Number(memo.amount_applied ?? 0) > 0 ? "partially-applied" : "outstanding";
}
