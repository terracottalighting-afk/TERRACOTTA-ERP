---
status: resolved
trigger: "Product Dashboard shows All Products total 22, but the All list displays No products found and Showing 0-0 of 0 products."
created: 2026-11-14
updated: 2026-11-14
---

## Symptoms

- expected: The All Products list should display the 22 products counted by the dashboard summary.
- actual: The summary card shows 22, while the table reports no products and a total of 0.
- errors: No visible error message in the UI.
- timeline: Observed during current ERP workflow testing; whether it previously worked is unknown.
- reproduction: Open Product Dashboard, select All Products, then select the All list tab.

## Current Focus

- hypothesis: An invalid Product Type relationship in component enrichment throws after the base product rows load.
- test: Replace product_type:product_type_id(name) with the verified product_type(name) relationship and run regression checks.
- expecting: The list completes enrichment and returns the same 22-product scope as the summary.
- next_action: Complete.
- reasoning_checkpoint:
- tdd_checkpoint:

## Evidence

- timestamp: 2026-11-14T13:55:00-06:00
  observation: The base joined product query returned count 22 and 10 rows for page 1 without error.
- timestamp: 2026-11-14T13:56:00-06:00
  observation: Inventory, product_part, and component inventory queries succeeded, but component product enrichment failed with PGRST200 because no relationship named product_type_id exists.
- timestamp: 2026-11-14T13:57:00-06:00
  observation: A read-only query using product_type(name) succeeded.
- timestamp: 2026-11-14T14:02:00-06:00
  observation: The live Product Dashboard response no longer contained "No products found" or "Showing 0-0 of 0 products."

## Eliminated

## Resolution

- root_cause: The list's component-product query used product_type:product_type_id(name), causing PostgREST PGRST200 after the base rows loaded. The outer catch converted that failure into an empty ProductSearchResult.
- fix: Use the valid product_type(name) relationship across product and part enrichment queries.
- verification: The corrected Supabase relationship query succeeded; the live Product Dashboard returned HTTP 200 without its previous empty-state text; all 112 automated tests passed; and the Next.js production build completed successfully.
- files_changed: src/app/erp-router.tsx, product-list-query.test.mjs
