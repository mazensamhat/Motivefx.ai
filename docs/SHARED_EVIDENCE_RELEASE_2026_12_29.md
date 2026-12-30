# Shared evidence release and Signal Replay follow-up

## Released #217

- All checks passed at reviewed head `bf5459c00fa3e9206f1640a49f85908f0374cd4f`, including compiled home actions, contrast, and populated responsive layouts. No reruns or bypasses.
- Merge commit `2fd2e3cc7eb160b116c4814923e5033ccae49e89`.
- Vercel production deployment `dpl_4E32SKd5U3fEVuukuiBLyqLeLPvN`, project `motivefx-ai-site`: READY at the exact merge commit with both `motivefxai.com` and `www.motivefxai.com` aliases.
- Signed-in production acceptance was attempted but not completed: Chrome's new tab failed focus setup and remained blank. The tab inventory confirmed the failed opening; no blank-tab workaround, credentials, or permission changes were attempted. Compiled fixture acceptance and CI passed before release. Do not treat live UI acceptance as passed.

## Replay follow-up (not released)

Signal Replay grouped records by symbol alone and compared adjacent observations across markets/model versions or simultaneous timestamps. The follow-up groups normalized symbol plus recorded market identity and compares only the nearest strictly older snapshot from the same nonempty engine version. Missing identity/compatible baselines and invalid scores remain unknown; genuine zero remains zero. Market identity comes from recorded market metadata or recognized evidence IDs, not a guessed ticker market.

Replay cards display market identity; same-named instruments have independent timeline expansion keys. Decimal scores remain consistent with deltas, timelines show original recording timestamps and model versions, and bounded sample coverage is disclosed (300 snapshots, eight per market/symbol, 18 returned instruments, 12 displayed cards). Missing comparisons no longer imply that no prior record exists.

No outcome evaluation, resolution, calibration aggregation, historical reliability formula, authorization/entitlement, provider, query-limit, schema, or write changes. Existing history and outcomes are retained within their instrument timeline. Invalid replay confidence values remain unavailable; existing legacy-confidence exclusions remain in place.

Validation: 147 regressions passed, including replay comparisons, existing confidence history, outcome lifecycle and calibration/replay reporting. Server TypeScript and web TypeScript/production build passed. Four compiled-browser scenarios passed across all four themes at 320/390/768/1440 widths, including independently expanding same-named market timelines, unknown comparisons, decimal scores, model labels, timestamp markup, no page errors and no horizontal overflow. Ignored local evidence is under `test-results/replay-comparison-*`.

Only the Track Record portion of the shared UI file changed; the entire Watch Agent section was compared with the baseline and is unchanged. Notification assertions/tests and delivery/device checks were not resumed. No billing, subscriptions, paid services, or customer records changed. The follow-up awaits its own authorized release and production acceptance.
