import { cookies } from "next/headers";
import { staffRecoveryCookie, staffRecoveryState } from "@/lib/staff-password-recovery";
import { StaffSignInCard } from "../../sign-in/sign-in-card";
import { StaffResetPasswordForm } from "./reset-password-form";

export const metadata = { title: "Choose a new ERP password", referrer: "strict-origin" as const };

export default async function ResetStaffPassword() {
  const state = staffRecoveryState((await cookies()).get(staffRecoveryCookie)?.value);
  return (
    <StaffSignInCard title={state?.setup ? "Set your ERP password" : "Choose a new ERP password"}>
      <StaffResetPasswordForm recovery={state} />
    </StaffSignInCard>
  );
}
