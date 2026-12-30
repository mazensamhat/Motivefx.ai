# Recorded-score research pilot

This extends the existing terminal's Track Record & Replay and links back to the current Evidence Desk. It does not create a new site, rerun the model, change weights, place trades, connect a broker or modify historical records.

## Entry points

- Normal terminal: Track Record & Replay → Revisit a recorded score.
- Focused terminal: `/terminal/?replay=history#v2-track-record`. This uses the same component and access gates while skipping live-feed loading, module-usage recording and the AI assistant. Existing account/session checks remain active.
- After comparison, bookmark **Reopen this recorded comparison**. The link contains only public recorded selectors and exact snapshot IDs, not tokens, account IDs, raw evidence or weights. Reopening reads the records again; it is not an immutability guarantee.

## Read boundaries and access

`GET /api/intel/replay` requires the existing signed-in session, advanced analytics feature and selected market entitlement. There is no role, plan, trial or reader bypass added. Last-seen writes are suppressed for this read path; normal authentication behavior is unchanged elsewhere.

Lookup uses exact recorded instrument, explicit UTC inclusive/exclusive bounds and optional stable recorded reference. The existing `(symbol, recordedAt)` index bounds the scan. Requests cover at most 366 days and 100 scanned rows per page; the UI defaults to 50, accepts 1–100 and permits at most 20 manually requested pages. A scope-bound cursor orders by recorded timestamp then ID, including ties. Pages with unidentified market rows may be empty while still having a next cursor. Loaded rows are not presented as an all-history total.

The database transaction is explicitly read-only, with a four-second statement timeout, one-second connection wait and five-second transaction timeout. Responses are private/no-store. Errors do not become zero changes or expose database details. The endpoint selects only snapshot metadata/evidence; its response whitelists factor scores and provenance and omits weights, contributions and unrelated raw data.

Comparison requires the same recorded market, stable reference, provider, exact instrument and nonempty model version, plus strictly increasing timestamps. Missing or incompatible values remain unknown. A measured zero is shown only for compatible stored values. Factor comparisons also require matching factor identity, provider, group/type and explicit non-simulation provenance.

## Verified public historical example

The committed fixture is a whitelisted read-only projection of three public SignalSnapshot records independently checked on 2026-12-30. It omits weights and contributions. It is a functional test fixture, not a rights-cleared upstream market dataset.

Instrument: `WILL THERE BE NO CHANGE IN FED INTEREST RATES AFTER THE OCTOBER 2026 MEETING?`, recorded market `predictions`, model `MOTIVE_SIGNAL_V4_4_SOURCE_QUALITY`.

| Recorded UTC timestamp | Snapshot ID | Stored score | Evidence confidence |
| --- | --- | --- | --- |
| 2026-10-14 23:21:51.408 | cmv8qi9jj000jk106hzd8y0de | 63 | 65 |
| 2026-10-20 23:37:06.910 | cmvhboylp000il708pfg7nq3n | 68 | 65 |
| 2026-10-28 13:37:06.898 | cmvs5s65n0003l208jhimvh37 | 68 | 65 |

October 14→20 gives +5 in stored score; recorded desk signal strength is 71→85 and the other five factors are unchanged. October 20→28 gives true zero. Stance remains Mild Constructive. All six factor records are MODEL, derived true, simulation false. The first snapshot reports factor observation times 0.961 seconds after recording; later observations share their snapshot timestamp. This is displayed explicitly, not converted into strict as-of evidence.

## Limits and pilot readiness

These records do not establish original immutable history, original evidence completeness, upstream source events, causal attribution, calibrated predictive accuracy or strict as-of completeness. The existing writer can refresh evidence on an upsert; this change does not rewrite it or repair missing history retroactively. Scores are read as stored. Factor deltas are descriptive and do not expose a weighted decomposition or claim to reconcile a score mechanically.

EUR/USD or gold is a pilot candidate only after dataset rights, source-event provenance, stable instrument mapping, UTC coverage and version compatibility are verified. No such dataset is fabricated or provisioned here. No live integration or commercial commitment is included.

## Release gate

No schema migration is needed. Do not merge or deploy this to production until scope and test evidence are separately confirmed. Preserve the existing store submissions and notification-work exclusion. Review must include signed-in preview acceptance, October +5/zero/reversed/version-incompatible comparisons, pagination/timeouts, missing/future evidence, access denial, saved-link reload and mobile/desktop layout. Local fixtures and handler tests do not substitute for real signed-in preview acceptance; report any unverified step explicitly.
