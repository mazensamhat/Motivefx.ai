# Research Desk release and next performance change

## Production release

User authorized merging and deploying #196, #197 and #205. All three merged with their checked head SHAs. Final main source: `0264091d74ea63e8edcd9ac629fe8163cf38c967`.

- Vercel project: `motivefx-ai-site` (`prj_gdviMNTJwlXbQ5OC9H3HwbUEhxMZ`), existing Motive Life team.
- Production deployment: `dpl_GCdrXDCKsBva82G9XVUfUF3gHM55`, READY, source matches final main.
- Both `motivefxai.com` and `www.motivefxai.com` resolve to that deployment. Both terminal entry points return HTTP 200 and serve the released `MotiveV2Home-C4RidnVT.js` chunk containing mission-history search.
- Exact release combination: 30 focused evidence, mission, saved-research, outcome-lifecycle and Track Record regressions passed; web TypeScript and production build passed.
- Compiled isolated Evidence Desk checks passed at 320/390/768/1440px across four themes.
- Signed-in production Evidence Desk showed new current-brief/source-context labels and retained both existing saved copies. Actual UI CSV download contained two records and populated `risk`/`invalidated_by` columns.
- No historical mission records were available in the signed-in production view. Historical search, retained provenance and reused-ID behavior were verified with controlled compiled UI fixtures, not production history.
- Track Record route regression and compiled build passed. A separate signed-in Track Record acceptance was not completed; the Chrome window had moved to another task, so further desktop input stopped.

No prices, billing, subscriptions, entitlements, providers, database migrations or notification configuration were changed for this release. Notification and device tests remained stopped.

## Continued backlog: deferred advanced tools

The new, separate performance change defers mounting advanced market tools until the user opens them or follows an advanced-section link. Five secondary endpoint requests are absent before the first opening: since-away, scanner, portfolio intelligence, market close and Track Record. Existing Today briefing requests continue normally.

Mounted tools remain mounted after collapsing, retaining filters and avoiding repeated initial loads. This is an initial-load reduction; it does not claim to suspend all activity after tools have been opened.

Compiled browser checks cover mobile/desktop initial requests, first opening, filter retention without remount fetches, direct scanner/Track Record links, sidebar navigation and returning from Stocks. Existing four-theme Evidence Desk checks also pass. No production deployment of this performance change is included in the authorized three-PR release.

The existing Today fixes in #203 and #204 were also checked against the newly merged main on local-only `codex/today-release-compatibility`: 18 focused regressions passed. They remain unmerged.
