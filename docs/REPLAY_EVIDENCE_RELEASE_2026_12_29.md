# Replay evidence release and returning-brief recovery

## Released #219

- All checks passed at reviewed head `aa2bdac3d643e7b0cfce2fffc5913485b322b698`, including compiled trust layer, home actions, contrast, and populated responsive layouts. No reruns or bypasses.
- Merge commit `c993dcfe270dba4e327d14af5327c0940f5cd316`.
- Vercel production deployment `dpl_6kaeiJ87Pq8rpYHKvcMYxzfAPTq4`, project `motivefx-ai-site`: READY at the exact merge commit with both `motivefxai.com` and `www.motivefxai.com` aliases.
- Signed-in Chrome acceptance through `/terminal/#v2-track-record`: BTC's timeline showed `Snapshot recorded` separately from supplied `Source observed` timestamps, along with recorded provider/group labels, original model versions, and retained pending outcomes. Expansion/collapse worked. Source timestamps happened to match recording times in this sample; differing/unknown source-time cases remain fixture-tested. Independent upstream source accuracy was not verified or claimed. No customer data or settings were changed.

## Returning-brief recovery follow-up (not released)

The returning brief previously swallowed loading failures and disappeared. It now shows an explicit unavailable result, explains that failure is not evidence of no changes, and offers Retry brief. Loading has its own status. The original last-visit cutoff is retained across retries; failed requests do not advance stored last-seen time. A successful brief still advances it as before. Cancelled requests cannot update data or storage after effect cleanup. Signed-out users receive no brief request or error panel.

No automatic polling or extra background queries: retries are user initiated. No backend, API, provider, schema, account, billing, subscription, or notification delivery changes. Existing successful comparison and empty-coverage behavior is preserved.

Validation: web TypeScript/production build passed. Ten isolated compiled-browser scenarios passed: repeated failure/pending/retry/success at 320/390/768/1440 across all four themes, signed-out no-request behavior, and five existing returning-brief comparison/empty-coverage cases. Recovery checks verify stable request cutoffs, no storage advancement on failures, success-only advancement, error/loading states, no page errors, and no horizontal overflow. Ignored evidence is under `test-results/returning-brief-recovery-browser.json`, `test-results/returning-brief-browser.json`, and `test-results/returning-recovery-build.log`.

No production failures were manufactured. Follow-up live acceptance awaits a separately authorized release; controlled failure/retry testing remains local. Notification tests, delivery/device checks, configuration, paid services and customer records remain untouched.
