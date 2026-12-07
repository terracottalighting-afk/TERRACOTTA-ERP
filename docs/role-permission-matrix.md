# ERP Phase 1 · Role & Permission Matrix

**Draft for staff assignment** · Admin Dashboard → Company & Access → Users and Roles

Each row lists the role’s baseline access. Any unlisted action is denied unless another assigned role or an approved exception grants it. The last column lists actions that require their own permission.

| Role | Default scope | Everyday access | Separately authorized |
|---|---|---|---|
| **System Admin** | Company | Invite or deactivate staff, assign roles, manage security and system settings, view security audit | Business approvals, financial posting, impersonation |
| **Executive / Owner** | Company | View executive dashboards and financial reports | Exports, user administration, transaction changes |
| **Operations Manager** | Assigned departments | View operational dashboards, coordinate order, warehouse, and purchasing exceptions | Operational overrides, inventory adjustments, approval or posting |
| **Accounting / AR** | Company or assigned brands | Manage invoices, record customer payments received, prepare commission statements and AR reports | Reverse payments, post commission payments, issue or void credit memos, write off balances, export financial data |
| **Customer Service** | Assigned department or accounts | Edit customer contacts and locations, draft quotes and orders, view order and shipment status | Change credit terms or holds, override prices, edit closed orders |
| **Sales Manager** | Assigned territories, agencies, or accounts | Manage quotes and orders, view sales reports, maintain customer and agency coverage | Override discounts or credit holds, change commission rates |
| **Warehouse Manager** | Assigned warehouses | Manage stock moves, allocations, picks, packing, and shipment confirmation | Adjust on-hand quantities, release shipping holds, approve exceptions |
| **Warehouse Staff** | Assigned warehouses | View stock, confirm physical picks, pack orders, and enter shipment details | Confirm shipments, adjust stock, release holds |
| **Purchasing Manager** | Assigned departments or vendors | Manage vendor POs, costs, receiving, and factory QA | Approve POs, release failed QA, approve vendor payments |
| **Purchasing / Receiving Staff** | Assigned departments or warehouses | Draft POs, receive against approved POs, record QA results | Approve POs or QA exceptions, override vendor costs |
| **Product Manager** | Assigned brands or product scope | Maintain catalog, specs, pricing, media, and box definitions | Adjust stock, export restricted catalog data |
| **RGA / Returns Staff** | Assigned department or accounts | Create and review returns, document dispositions, draft replacements and credit memos | Approve returns, issue or void credits, post inventory adjustments |
| **Reports Viewer** | Assigned reports and underlying data scope | View permitted reports and records | Export, email, or modify records |

**Go-live rules.** Use named, invited staff accounts and require MFA for every active internal user. Multiple roles can add access, but a deny wins. Scope applies to each grant and to documents and exports. Audit role changes, exceptions, and sensitive actions. Protect the last active System Admin from removal.

**Before assigning staff.** Identify two named System Admins, confirm warehouse and sales scopes, and name the approvers for payment reversals, commission posting, stock adjustments, and purchasing/QA exceptions. Test one allowed and one denied action for each launch role.

Basis: [Phase 1 Admin Security & Settings build spec](../../ERP_PHASE_1_ADMIN_SECURITY_SETTINGS_BUILD_SPEC.md) · [ERP role schema and seed roles](../supabase/migrations/202608080001_foundation.sql) · [Existing AR permissions](../supabase/migrations/202608080008_payments_ar.sql)
