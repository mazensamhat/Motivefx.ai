# Portfolio refresh release and returning-brief account isolation

## Released #221

- All checks passed at reviewed head `1698dea29bbcbbf43e866cdc7bf519afc49aad11`, including compiled home actions, contrast, and populated responsive layouts. No reruns or bypasses.
- Merge commit `d076062c6b915ad30977eb94ecda40fee1df0479`.
- Vercel production deployment `dpl_3DTUQd8Q3s6FiUBqd2YmAgyhUXBs`, project `motivefx-ai-site`: READY at the exact merge commit, both `motivefxai.com` and `www.motivefxai.com` aliases assigned.
- Signed-in live acceptance was attempted but could not complete: Chrome's new tab timed out during focus setup and remained blank. The tab inventory confirmed the failed opening. No blank-tab workaround, account switch, sign-out, credential entry, or permission change was attempted. CI and compiled fixture acceptance passed; do not describe live UI acceptance as passed.

## Returning-brief account isolation (not released)

The returning brief keyed its loading effect only to authenticated/not-authenticated and stored last-seen time in a browser-wide key. A different signed-in owner could retain stale display data or inherit another account's newly advanced cutoff. The follow-up scopes display/error/loading state and effect execution to the authenticated user ID. Pending responses are rejected after ownership changes or cleanup, including storage writes.

Successful last-seen timestamps now use `motivefx_last_home_seen_v2:<encoded-user-id>`. Existing account timestamps take priority. The old browser-wide key remains untouched and is read only as a migration fallback when an account has no scoped timestamp; otherwise the existing 24-hour fallback remains. Because the old key has no recorded owner, its historical ownership cannot be verified. Future account successes do not advance that legacy value or another account's timestamp. Retries retain the active owner's original cutoff.

Validation: web TypeScript/production build passed. Four browser integration cases bundle the actual returning-brief component using the existing Vite/React toolchain with controlled auth/API boundaries, across all four themes at 320/390/768/1440 widths. They verify independent A/B cutoffs, stale A responses after switching to B, hidden prior-account content, retry cutoff preservation, success-only per-account advancement, sign-out cancellation, and retained legacy fallback. Ten existing compiled-app recovery/comparison/empty-coverage cases also passed. The existing recovery test now expects a scoped success timestamp while verifying that the legacy timestamp is retained. No page errors or horizontal overflow.

Ignored evidence is under `test-results/returning-brief-account-browser.json`, `test-results/returning-brief-recovery-browser.json`, `test-results/returning-brief-browser.json`, and `test-results/returning-account-build.log`. The isolated harness installs no packages and makes no live requests. Real production account switching/sign-out and failure injection were not exercised.

No auth/session implementation, access/entitlements, backend/API, providers, schemas, database records, paid services, billing or subscriptions changed. No new polling. Notification code/tests, delivery/device checks and configuration remain untouched. The follow-up awaits its own authorized release and live acceptance.
