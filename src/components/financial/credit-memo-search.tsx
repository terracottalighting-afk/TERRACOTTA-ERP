import Link from "next/link";

export function CreditMemoSearch({ query, scope, clearHref }: {
  query: string;
  scope: Record<string, string>;
  clearHref: string;
}) {
  return (
    <form className="credit-memo-search" action="/" method="get">
      {Object.entries(scope).map(([name, value]) => (
        <input key={name} name={name} type="hidden" value={value} />
      ))}
      <label className="sr-only" htmlFor="credit-memo-search">Credit memo number</label>
      <input key={query} id="credit-memo-search" name="credit_memo_q" type="search" defaultValue={query} placeholder="Search credit memo number" />
      <button className="secondary-action" type="submit">Search</button>
      {query ? <Link className="table-link" href={clearHref}>Clear search</Link> : null}
    </form>
  );
}
