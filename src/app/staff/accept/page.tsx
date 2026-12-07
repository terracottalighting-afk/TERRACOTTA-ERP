import Link from "next/link";

// Preserve the form's Origin header while keeping the invitation token out of Referer.
export const metadata = { referrer: "strict-origin" as const, title: "Accept ERP invitation" };

export default async function AcceptStaffInvite({ searchParams }: { searchParams: Promise<{ token_hash?: string }> }) {
  const { token_hash: tokenHash } = await searchParams;
  return <main className="dashboard-panel staff-auth-card">
    <h1>Accept ERP invitation</h1>
    {tokenHash && /^[a-z0-9_-]{32,200}$/i.test(tokenHash) ? (
      <form action="/staff/session" method="post">
        <input name="intent" type="hidden" value="accept" />
        <input name="token_hash" type="hidden" value={tokenHash} />
        <button className="primary-action" type="submit">Accept invitation</button>
      </form>
    ) : <p>Use the link in your invitation email or contact your administrator. <Link className="text-action" href="/sign-in">Sign in</Link></p>}
  </main>;
}
