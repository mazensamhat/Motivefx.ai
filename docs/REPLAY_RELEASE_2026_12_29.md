# Replay release and evidence provenance follow-up

## Released #218

- All checks passed at reviewed head `8c685513c9027283d4a39982a722866f2c3e381b`, including compiled trust layer, home actions, contrast, and populated responsive layouts. No reruns or bypasses.
- Merge commit `27510fc114eb5d6329959557a3f0a82ade72b85e`.
- Vercel production deployment `dpl_9ZyRohRMMVGyD5pFZzGiKYd9Evqi`, project `motivefx-ai-site`: READY at the exact merge commit with both `motivefxai.com` and `www.motivefxai.com` aliases.
- Signed-in Chrome acceptance through `/terminal/#v2-track-record`: replay showed market identity, 300/eight/18/12 coverage limits, compatible zero changes distinct from unknown comparisons, and the BTC timeline's original recording times, model versions and retained pending outcomes. Timeline expansion and collapse worked. The existing historical-reliability and forecast-probability limitations remained visible. Independent source correctness and future outcomes were not verified.
- #217's previously blocked live acceptance also completed in this session: Shared evidence groups displayed its recorded-context/correlation disclaimer, bounded coverage, and an honest empty state for the current saved holdings. Nonempty shared groups remain fixture-tested; customer holdings were not changed to manufacture examples.

## Evidence provenance follow-up (not released)

Replay's evidence summary previously preferred an empty primary JSON array over available fallback evidence. It now uses supplied fallback evidence when the primary list is empty or malformed, with the same summary for the card and historical timeline. A valid nonempty primary list remains preferred. The existing five-item evidence bound is unchanged.

Missing or invalid provider/group metadata stays null rather than becoming generic source labels or object strings. Missing/invalid source observation times stay unknown; supplied valid times are preserved without substituting the snapshot recording time. The timeline labels snapshot recording separately from source observation and displays explicit unavailable metadata. Out-of-range/nonfinite evidence confidence remains unknown; valid zero is retained.

Validation: 150 regressions passed, including existing replay/legacy-confidence, outcome lifecycle, calibration reporting and prior product regressions. Server TypeScript and web TypeScript/production build passed. Eight compiled-browser scenarios (four source-metadata cases plus four replay regression cases) passed across all four themes at 320/390/768/1440 widths, including distinct snapshot/source timestamp markup, unknown metadata, independent market timelines, no page errors and no horizontal overflow. Ignored local evidence is under `test-results/replay-evidence-*` and `test-results/replay-comparison-browser.json`.

No outcome evaluator, calibration aggregation, historical reliability, access/entitlement, provider, query, schema or write changes. Watch Agent code was compared as UTF-8 against main and is unchanged. Notification assertions/tests, delivery/device checks, configuration, billing, subscriptions and paid services remain untouched. The follow-up requires its own release authorization and live acceptance.
