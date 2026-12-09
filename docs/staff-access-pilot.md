# Staff access pilot

1. Apply `202612060002_staff_access_workflow.sql` and `202612060003_staff_access_server_grants.sql` in the pilot Supabase project. Set the existing Supabase keys and set `ERP_BASE_URL` to the application's trusted HTTPS origin (localhost is supported in development).
2. In Supabase Auth, disable public sign-ups and configure invitation email delivery. Allowlist the exact `/staff/accept` URL and use this link in the **Invite user** template: `{{ .RedirectTo }}?token_hash={{ .TokenHash }}`. This allows the recipient to accept the invitation explicitly before setting a password.
3. Provision a confirmed Auth account for the named first administrator. From the app directory, run `node --env-file=.env.local scripts/bootstrap-staff-admin.mjs <Auth UUID> "<full name>"`. Bootstrap stops once an active linked System Admin exists. The administrator signs in at `/sign-in` and verifies MFA.
4. In a new browser session, open the ERP and sign in. After password setup and any required MFA, **ERP Dashboard** opens. System Admins can open legacy workspaces, including **Admin**, from the dashboard. Staff with permission to use **Staff Reports Preview** can open it from the **Reports** card.
5. In **Admin → Company & Access → Users and Roles**, send an invitation. The recipient accepts, sets a password, and enrolls MFA. Before assigning a role, verify that the Reports card is disabled and the direct preview URL is denied. Assign **Reports Viewer**, reload the ERP Dashboard in that employee’s session, and check that the Reports card opens the preview. Check that the Admin card stays disabled and its direct URL is denied. Then deactivate the employee with a reason and verify that the same session loses access on its next request.

Invitation, role changes, and deactivation are recorded in the ERP audit log. Staff roles are assigned as separate grants. This pilot does not activate the rest of the proposed department permissions or record scopes.

## Staff password recovery

1. Keep public sign-ups disabled and use the existing Supabase Auth SMTP settings. In **Authentication → URL Configuration**, add `http://localhost:3000/staff/reset-password` for local testing and `https://terracotta-erp.vercel.app/staff/reset-password` for the hosted test. For a new ERP domain, add its exact `/staff/reset-password` URL before changing the deployment's origin. Keep the existing invitation redirects and **Invite user** template.
2. Set `ERP_BASE_URL` to `http://localhost:3000` in the local `.env.local`. In Vercel, set `ERP_BASE_URL=https://terracotta-erp.vercel.app` for the existing hosted test on `main`. When `ERP_BASE_URL` is unset, the recovery feature can use Vercel’s `VERCEL_PROJECT_PRODUCTION_URL` if system environment variables are enabled. For a test project with a different URL, use that project’s own origin.
3. In **Authentication → Email Templates → Reset password**, set the subject to `Reset your ERP password` and the body to the HTML below. Keep the `#` in the link. It keeps the recovery token in the browser fragment, away from HTTP request URLs. Disable email link tracking if your SMTP provider rewrites the link. Supabase Auth enforces the recovery email cooldown and project email limits under **Authentication → Rate Limits**.

   ```html
   <h2>Reset your ERP password</h2>
   <p>Follow this link to choose a new ERP password.</p>
   <p><a href="{{ .RedirectTo }}#token_hash={{ .TokenHash }}">Reset ERP password</a></p>
   <p>If you didn’t request a reset, you can ignore this email.</p>
   ```

4. With an active linked test account that has already signed in, request a link from **Forgot password?**. Open it from the test inbox in a new browser session, select **Continue to reset password**, then choose a new password. If the account has an authenticator, confirm it before saving. Verify that the ERP then asks you to sign in and complete existing MFA before opening the dashboard. Retry the used link, test an expired link, and compare the confirmation shown for an unknown email. Confirm an inactive account cannot receive or complete a reset.
5. As an MFA-verified System Admin, open **Users and Roles → Manage access** for the test account and use **Send password reset email**. Verify mail delivery, the admin session remains active, and `staff_password_reset_email` audit entries record the request and outcome. Verify the action is denied without System Admin access or without MFA. Retest the invitation and first-password workflow independently.
