# Returning recovery release and Portfolio refresh follow-up

## Released #220

- All checks passed at reviewed head `1139a58e6d8f383f140d8a965f1f372e6697ab61`, including compiled home actions, contrast, and populated responsive layouts. No reruns or bypasses.
- Merge commit `a4ff68784d51217142a21e60f0324225cd24cd2e`.
- Vercel production deployment `dpl_2nEGi9TtkkttwJdDKeD8i5SJVMi5`, project `motivefx-ai-site`: READY at that exact commit with both `motivefxai.com` and `www.motivefxai.com` aliases.
- Signed-in Chrome acceptance through `/terminal/#v2-since-away`: the new loading status resolved into a successful brief with one recorded change, six comparable instruments (five unchanged), and three unavailable comparisons in the sampled window. Existing coverage disclosures remained visible. No production failure was manufactured; retry/cutoff preservation is verified with controlled local fixtures, not a live outage.

## Portfolio refresh follow-up (not released)

Overlapping Portfolio Intelligence requests could let older responses overwrite newer context. Request versions now allow only the current response to update data, error, or loading state; cleanup invalidates outstanding responses. Saved display data is scoped to the authenticated owner and cleared when ownership changes. This does not change account access or entitlements.

Failed refreshes retain the last successful view, explicitly warn that it may be out of date, and offer Retry portfolio. The last successful snapshot time remains visible, including a refreshing label during a new request. An initial failure shows an unavailable result rather than implying an empty portfolio.

Validation: web TypeScript/production build and ten isolated compiled-browser scenarios passed. Four theme/viewport cases at 320/390/768/1440 simulate out-of-order successful responses, stale failures arriving after newer success, failed refresh retention, and successful retry. An initial-failure case verifies the non-empty-result warning; five existing portfolio comparison/empty-coverage cases also passed. No page errors or horizontal overflow. Ignored local evidence is in `test-results/portfolio-refresh-browser.json`, `test-results/portfolio-comparison-browser.json`, and `test-results/portfolio-refresh-build.log`. Dynamic in-page account switching and production failure/race injection were not exercised.

No new providers, polling, backend queries/types, schemas, writes, billing, subscriptions, or paid services. Existing refresh requests and portfolio-change events remain the entry points. Notification code/tests, delivery/device checks and configuration remain untouched. The follow-up awaits separate release authorization and live acceptance.
