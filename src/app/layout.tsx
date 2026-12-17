import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { loadStaffIdentity } from "@/lib/staff-access";
import { ErpAccountMenu } from "./erp-account-menu";
import { ErpHeaderAccount, ErpHeaderProvider } from "./erp-header";
import "./globals.css";

export const metadata: Metadata = {
  title: "Lighting ERP",
  description: "Terracotta Designs and Kanova shared ERP"
};

async function ErpAccountLink() {
  const identity = await loadStaffIdentity();
  if (identity.state !== "active") return <Link href="/sign-in">Sign In</Link>;
  if (!identity.staff.last_login_at || identity.needsMfa) return null;

  const name = identity.staff.display_name.trim() || identity.staff.email;
  return <ErpAccountMenu name={name} />;
}

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        {/^https:\/\/jjufdnivwnsiedkdogqe\.supabase\.co\/?$/i.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "") && (
          <aside className="erp-testing-notice" aria-label="Testing environment">
            <strong>Employee testing</strong> · Shared test database · Changes are saved for everyone. Payments and invoices are test records only. Keep downloads internal. External sends are disabled.
          </aside>
        )}
        <ErpHeaderProvider account={<Suspense><ErpAccountLink /></Suspense>}>
          <ErpHeaderAccount fallback />
          {children}
        </ErpHeaderProvider>
      </body>
    </html>
  );
}
