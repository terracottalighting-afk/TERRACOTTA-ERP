type RowsResult<T> = { data: T[] | null; error: { message: string } | null };

export async function financialRows<T>(
  load: (start: number, end: number) => PromiseLike<RowsResult<T>>,
): Promise<RowsResult<T>> {
  const rows: T[] = [];
  const batchSize = 500;
  for (let start = 0; ; start += batchSize) {
    const { data, error } = await load(start, start + batchSize - 1);
    if (error) return { data: null, error };
    rows.push(...(data ?? []));
    if (!data || data.length < batchSize) return { data: rows, error: null };
  }
}

export async function relatedFinancialRows<T>(
  ids: string[],
  load: (ids: string[], start: number, end: number) => PromiseLike<RowsResult<T>>,
): Promise<RowsResult<T>> {
  const rows: T[] = [];
  const batchSize = 100;
  for (let start = 0; start < ids.length; start += batchSize) {
    const batch = ids.slice(start, start + batchSize);
    const { data, error } = await financialRows((from, to) => load(batch, from, to));
    if (error) return { data: null, error };
    rows.push(...(data ?? []));
  }
  return { data: rows, error: null };
}
