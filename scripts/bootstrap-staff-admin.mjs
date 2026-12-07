import { createClient } from "@supabase/supabase-js";

const [id, ...words] = process.argv.slice(2);
const name = words.join(" ").trim();
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id ?? "") || !name || !url || !key) {
  console.error("Usage: node --env-file=.env.local scripts/bootstrap-staff-admin.mjs <confirmed Auth user UUID> <name>");
  process.exitCode = 1;
} else {
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await client.rpc("manage_erp_staff_access", {
    p_operation: "bootstrap", p_auth_user: id, p_name: name,
  });
  if (error) {
    console.error(error.message);
    process.exitCode = 1;
  } else {
    console.log("First System Admin linked. Sign in through /sign-in and enroll an authenticator.");
  }
}
