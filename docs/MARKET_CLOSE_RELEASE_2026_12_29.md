# Market Close release and Scanner follow-up

## Released #214

- All PR checks passed at head `f6771abd058d261d520015f6ad204403c6d9761a`, including compiled home actions, contrast, and populated responsive layouts. No reruns or bypasses were needed.
- Merge commit: `91e3ada312d851286fb662c49b4bf56338e00e43`.
- Vercel project `motivefx-ai-site`, production deployment `dpl_KWSBvxNzw8UvT5i1tLkMVTKxLeFF`: READY at that exact commit, both `motivefxai.com` and `www.motivefxai.com` aliases assigned.
- Signed-in acceptance could not be completed: Chrome extension access to the existing MotiveFX page failed with a host-permission error. No permission changes, alternate browser workarounds, or customer-record mutations were attempted. Production readiness is verified from deployment records; do not treat live UI acceptance as passed.

## Scanner follow-up (not released)

The Scanner grouped recorded snapshots by symbol alone and calculated movement across different markets/model versions or simultaneous observations. It now separates normalized symbol/market identity and uses the nearest strictly older observation from the same nonempty model version. Missing/invalid comparisons remain unknown, while genuine zero remains zero. Current invalid scores remain excluded.

The existing read limits remain unchanged: latest 900 snapshots, up to 12 retained per symbol/market, 160 returned instruments, 50 displayed filter matches. The screen discloses those limits and that movement is between observations, not a fixed-period return. It shows unavailable movement explicitly and preserves decimal scores alongside deltas. Existing filter behavior remains; rising/falling filters exclude unknown movement.

Validation: 115 focused regression tests and four selected non-delivery dashboard regressions passed; server TypeScript and web TypeScript/production build passed. Five compiled fixture browser scenarios passed across all four themes at 320/390/768/1440 widths plus empty results, checking rising/falling filters, unknown movement, comparison coverage, decimal scores, no page errors, and no horizontal overflow. Local evidence is in ignored `test-results/scanner-*` files. This is fixture acceptance, not a production session.

The existing discovery test's BTC baseline now supplies explicit crypto identity; no notification assertions were changed or run. Notification delivery/device tests and configuration, billing, subscriptions, customer records, and paid services remain untouched. No new backend queries, writes, schemas, or providers. The follow-up requires its own release authorization and production acceptance.
