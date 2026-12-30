# Free historical results and provider-access review

Read-only assessment, 30 December 2026. No outcome writes, subscriptions, keys, notification work or provider activation.

## Football results: a verified free candidate

[Openfootball football.json](https://github.com/openfootball/football.json) publishes its data under [CC0 1.0](https://github.com/openfootball/football.json/blob/master/LICENSE.md). This is community-maintained football results data, not authoritative bookmaker settlement. Availability, correctness, freshness and third-party rights are not guaranteed by the license.

Verified file: `2026-27/en.1.json`, pinned commit `e6744429ee395bc86f247348c6184bb08d4eb361`. SHA-256: `bb91f0ab3e8359df163bb9ec98549bfed85e200dd4c32f3bd606b5890d932dd2`.

The downloaded English Premier League sample contains 380 fixtures, 45 with two full-time scores and 335 without full-time scores. Fixture dates span 2026-08-21 to 2027-05-30. Twenty scored fixtures include a true zero. A missing score remains unknown; never coerce it to zero. These counts describe this pinned file, not verified current league completeness. The local receipt and license are retained in ignored `test-results/free-settlement/`.

This source cannot clear an all-sports backlog: the production queue also contains hockey, baseball, cricket and tennis. A read-only canonical-prefix query found 12,341 PENDING sports rows across 2,496 matchup labels, recorded between August 28 and December 30. The first frozen evidence object has none of the top-level fields `eventId`, `commence_time` or `selectedOutcome`. This narrow field check is not a claim about every possible nested field. Repeated matchup labels span different dates; recording time is not event start time.

Before settling any record, require an unambiguous league/event/date identity, the original selected claim and side, settlement rules (including regulation/overtime/void cases), a final result and recorded provenance. Do not infer those from the matchup text, signal score, current odds or observation timestamp. A full-time score is insufficient for many spread/total/prop claims. Do not backfill historical missing identities or overwrite the original evidence. The existing price evaluator intentionally leaves sports/prediction outcomes unsupported.

## Prediction markets and other sports

[Polymarket terms, effective August 11 2026](https://polymarket.com/tos), include restrictions on commercial API/raw/derived data use by capital-market clients and fintech/data distributors. Public endpoint access alone does not establish MotiveFX's commercial reuse rights. No new settlement integration or bulk data request was enabled. Also, a closed market is not necessarily finalized settlement. Any future use needs exact venue identity, outcome and final/disputed status; no conversion of `closed` into a settled result.

Nflverse is a further research lead, not a cleared source in this pass: release-level licensing and the upstream schedule-data chain need reconciliation before commercial historical settlement. No paid alternative was added.

## Existing The Odds API access

Production and preview keys are already configured as Vercel sensitive environment variables. Their values are write-only and were not extracted, rotated or displayed.

The admin Providers page now has a manual, same-origin, permission-checked diagnostic. It calls only `GET /v4/sports/?all=true` with the existing key in an `x-api-key` header, a five-second deadline, a 256-KiB response bound and a one-minute per-instance cache. No automatic polling or new job is added. It returns only sanitized authorization, HTTP/allowlisted error code, NFL-list membership, checked-at time and quota headers. Missing headers are unknown, true zero stays zero, and exceptions never expose provider body or key.

[Official v4 documentation](https://the-odds-api.com/liveapi/guides/v4/index.html) states this sports-list request does not consume usage quota. It establishes authentication only; it does not prove paid historical access, bookmaker coverage, commercial data rights or successful odds/scores retrieval. Scores and historical endpoints were not called. Historical odds require paid plans and do not automatically provide all historical settlement facts.

Tests cover no-key/no-request, secret handling, concurrent sharing, zero quota, invalid/deactivated keys, quota exhaustion, malformed/oversized responses, network failure, deadlines and auth/origin denial before provider access. Actual runtime result must be recorded separately after deployment; configuration alone is not success.
