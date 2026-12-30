# Scanner release and Portfolio Intelligence follow-up

## Released #215

- All checks passed at reviewed head `8372968290d8f5fa704c218bdbbf43cd7272b594`, including compiled home actions, contrast, and responsive layouts. No reruns or bypasses.
- Merge commit `3609523cc1607ddef7236533531740e3cf60a91e`.
- Vercel production deployment `dpl_77GsL4srN7gGvyHfqDPL87GCJezE`, project `motivefx-ai-site`: READY at the exact merge commit with both `motivefxai.com` and `www.motivefxai.com` aliases.
- Signed-in Chrome acceptance through `/terminal/#v2-discover` after production readiness: 32 comparable and 42 unavailable instruments disclosed; 900/12/160/50 sampling/display limits visible. Unknown movements said `Change unavailable`, distinct from genuine `+0`. Rising and falling filters each returned an explicit no-match result in this sample; restoring Any movement returned 50 rows, including 24 with unknown movement. These are current sampled observations, not evidence of a universally quiet market.
- Earlier blocked UI acceptance completed in this same live session: #214 Market Close showed 26 comparable/unchanged and 19 unavailable instruments, bounded 36-hour coverage, and qualified empty direction lists. #213 returning brief showed an explicit no-established-updates result and coverage even with zero sampled comparisons. These observations supersede the earlier browser-access limitations for those screens, without claiming independent source verification.

## Portfolio follow-up (not released)

Portfolio signal enrichment previously looked up snapshots by symbol alone. The follow-up matches normalized symbol plus saved market, leaving a holding's signal unknown when only another market has observations. Movement uses the nearest strictly older snapshot with the same nonempty model version and valid scores. Simultaneous records, incompatible versions, absent/invalid baselines stay unknown; genuine zero remains zero.

The UI discloses comparable/unavailable holdings and existing bounded snapshot coverage, explains that changes are between observations rather than a fixed-period return, and preserves decimal scores. Existing holdings, counts, attention ranking, historical DNA-driver aggregation, and read query limits remain otherwise unchanged. Historical DNA-driver provenance is outside this focused fix.

Validation: 118 focused regressions, four selected non-delivery dashboard regressions, server TypeScript, web TypeScript/production build, and five compiled fixture browser cases passed across all four themes at 320/390/768/1440 widths plus empty attention. Tests cover market collisions, missing matching observations, model compatibility, simultaneous records, invalid scores, and zero. Local evidence is under ignored `test-results/portfolio-comparison-*` files. Follow-up production acceptance awaits a separately authorized release.

The existing portfolio fixture now explicitly identifies BTC observations as crypto. No notification tests/assertions or delivery/device checks resumed. No notification configuration, paid providers, billing, subscriptions, customer holdings, schema, or write paths changed. No new backend queries.
