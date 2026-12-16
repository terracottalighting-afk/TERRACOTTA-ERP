import { redirect } from "next/navigation";
import { loadStaffIdentity, staffSignInDestination } from "@/lib/staff-access";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { StaffSignInCard } from "../../sign-in/sign-in-card";
import { StaffMfaForm, StaffMfaSignOut } from "./mfa-form";

export const dynamic = "force-dynamic";

export default async function StaffSecurity() {
  const identity = await loadStaffIdentity();
  if (identity.state !== "active" || !identity.needsMfa) redirect(staffSignInDestination(identity));
  if (!identity.staff.last_login_at) redirect("/staff/password");
  const auth = await createSupabaseServerClient();
  const { data, error } = await auth.auth.mfa.listFactors();
  const verifiedFactorId = data?.totp[0]?.id;
  return (
    <StaffSignInCard
      title="Verify your sign-in"
      guidance={error ? undefined : verifiedFactorId ? "Enter the code from your authenticator app." : "An existing authenticator is required for staff testing."}
    >
      {error || !verifiedFactorId ? (
        <div className="staff-mfa-content">
          <p className="form-error" role="alert">Authenticator settings could not be loaded. Refresh to try again.</p>
          <StaffMfaSignOut />
        </div>
      ) : <StaffMfaForm verifiedFactorId={verifiedFactorId} />}
    </StaffSignInCard>
  );
}
