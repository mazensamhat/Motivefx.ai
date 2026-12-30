# App-review merge and portfolio regression consolidation

## Completed #91

All reported checks passed at reviewed head `6019ccd6a09c499e4fc08ed79a86d963a4c05b52`: terminal audit/build, mobile typecheck, native reader/Ops, outcome regressions, Vercel preview and preview comment check. Merged as `760ddcf7156ca39c0f3793f4b58369cda6549091`.

Existing automatic deployment `dpl_HJHKbUP7myjwLuspfXfEKpJDRdhg` is READY at that exact commit, with both `motivefxai.com` and `www.motivefxai.com` aliases. No mobile binary or store submission was created.

## Refreshed existing #99

Merged current main into the original regression branch without conflicts. Reviewed overlapping #95 and #96 without merging or closing them. Retained #99's observable database writes and unchanged stored-row assertions, and incorporated #96's populated named-book state and preference preservation. The combined tests cover malformed JSON and valid JSON with invalid top-level shape, create, switching to another book, and switching to the active book. Each action starts from independent fixtures; the complete preferences and stored row must remain identical with no persistence calls.

Added unavailable-preference checks for the same actions, including strict-read verification. A successful create followed by switch verifies that the mocks observe real writes, preserve the previous ledger, restore the selected holdings and retain unrelated preferences. This is simulated persistence using the actual portfolio module, not a real database or signed-in production mutation.

Validation: `node --test tests/portfolio-storage-safety.test.mjs tests/portfolio-session-regression.test.mjs` passed all 50 tests. `git diff --check` passed. Existing portfolio-session CI already includes this test file; no workflow/settings changes are needed.

No application code, live holdings, native files, notification tests, billing, prices, providers or subscriptions changed. No added costs. This test-only PR awaits fresh CI/review and separate merge authorization. Older overlapping PRs remain preserved for review; do not blindly merge their competing versions of this file.

The remaining cache-expiry regression candidate and major dependency compatibility reviews remain separate backlog work. Native notification/device tests remain excluded as requested.
