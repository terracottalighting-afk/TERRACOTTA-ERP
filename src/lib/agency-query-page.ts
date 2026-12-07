import { listPageRange } from "@/lib/list-pagination";

type PageResult<T> = { data: T[] | null; error: { message: string } | null };

export async function readAgencyQueryPage<T>(load: (from: number, to: number) => PromiseLike<PageResult<T>>, total: number, requestedPage: string | undefined, pageSize: number) {
  const range = listPageRange(total, requestedPage, pageSize);
  if (!total) return { ...range, rows: [] as T[] };
  const result = await load(range.start, range.end - 1);
  if (result.error) throw new Error(result.error.message);
  return { ...range, rows: result.data ?? [] };
}
