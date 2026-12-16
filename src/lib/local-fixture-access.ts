// A local Next.js server can still be connected to shared ERP records.
export function usesLocalFixtureDatabase() {
  return process.env.NODE_ENV === "development"
    && process.env.NEXT_PUBLIC_SUPABASE_URL === "http://127.0.0.1:54321";
}
