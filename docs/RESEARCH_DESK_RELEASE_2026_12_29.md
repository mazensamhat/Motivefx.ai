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

## Advanced-tools release (#206)

User subsequently authorized merging and deploying #206. Checked head `34da736908df7972d26b1d085f5f4b7b6a1ac623` passed all GitHub checks and merged as `2bdcbdec76464b9a2230b4aa4529666341e787ab`.

Production deployment `dpl_Gas9myTNAUtTahLydLsTr5VF1VMT` is READY at that main commit with both public domains assigned. A fresh signed-in Chrome visit to `/terminal/` confirmed zero scanner/Track Record/portfolio panels mounted before opening advanced tools. The actual Discover / Scanner sidebar action opened the tools and showed the scanner; all three panels then mounted. No research, holdings, agent settings or billing state was edited during acceptance.

## Next review: saved-research search

The separate saved-research change adds local text search over symbols, sources, summaries, limitations and invalidation conditions, plus market filtering. Selections remain across filters, their count is explicit, and Clear selection resets the comparison. Existing exports retain their scope: selected records across all filters, or all retained records if none are selected.

Validation: web TypeScript/production build; four-theme compiled saved-research scenarios at 320/390/768/1440px with actual CSV/JSON downloads; four-theme existing Evidence Desk scenarios; and 22 evidence/mission/saved-research regressions pass. The broader run exposed an old mission storage fixture whose fixed expiry had passed. That fixture now creates its active mission at the current test clock, while a dedicated expired-mission removal regression preserves coverage of the intended expired behavior. Production mission expiry logic is unchanged.

Saved-research search is not part of the #206 production deployment. It needs review and deployment before live acceptance; its current acceptance uses isolated fixture records.
