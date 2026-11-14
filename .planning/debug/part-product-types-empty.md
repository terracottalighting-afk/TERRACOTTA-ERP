---
status: resolved
trigger: "Add Part page shows no configured Product Types in the Product Type dropdown."
created: 2026-11-14
updated: 2026-11-14
---

## Symptoms

- expected: The Add Part Product Type dropdown lists the active Product Types configured under the Part subcategory in Admin.
- actual: The dropdown contains only the placeholder option.
- errors: No visible error message.
- timeline: Observed during product-creation workflow testing after replacing Part Roles with Product Types.
- reproduction: Open a product, choose Parts, choose Add Part, and open the Product Type dropdown.

## Current Focus

- hypothesis: Part discovery recognizes only Fixture Part or Parts, not the configured singular Part name/code.
- test: Compare the live Part taxonomy with every Part-subcategory predicate used by the UI and server validation.
- expecting: Live taxonomy uses name Part and code PART, which the current predicates omit.
- next_action: Complete.
- reasoning_checkpoint:
- tdd_checkpoint:

## Evidence

- timestamp: 2026-11-14T14:50:00-06:00
  observation: Supabase contains one active subcategory named Part with code PART and eleven active Product Types.
- timestamp: 2026-11-14T14:51:00-06:00
  observation: The Add Part loader, product-parts search, order-entry loader, and create-part validation accept Fixture Part or Parts but omit Part/PART.
- timestamp: 2026-11-14T14:54:00-06:00
  observation: The live Add Part page returned HTTP 200 and rendered Body Frame, Canopy, and Shade Product Type options without an application error.

## Eliminated

## Resolution

- root_cause: The application taxonomy predicates did not recognize the singular Part subcategory name and code used by Admin.
- fix: Recognize singular Part/PART alongside the legacy Fixture Part and Parts names in all Part-subcategory loaders and create-part validation.
- verification: Live Supabase returned the Part subcategory and eleven active Product Types; the live page rendered those types; all 114 automated tests passed; and the production build succeeded.
- files_changed: src/components/products/product-edit-forms.tsx, src/app/erp-router.tsx, part-product-types.test.mjs
