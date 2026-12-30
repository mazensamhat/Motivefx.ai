# Genome release and returning brief follow-up

## Production release #212

- Reviewed head: `0ee19a1f03ec9135717be65756351848a96fe2f1`.
- Merged main: `9b6c1b5670b6f4abfd6f7611bc5589bf1909d9ea`.
- Vercel deployment: `dpl_9LB2gfqLWpkUSe5Ek4FcFdTfQSw6`, READY, both motivefxai.com and www.motivefxai.com aliases on this commit.
- All required checks passed before merge. The contrast job initially timed out installing Chromium before its test executed; rerunning only that job succeeded, including the contrast test. No checks were bypassed or runner settings changed.
- Signed-in Chrome acceptance through `/terminal/#v2-pro-intelligence`, Open Pro tools: Market Genome displayed four supplied observations, named Polymarket/Crypto market feed/DraftKings sources, original 2026-12-29T19:05:37–38Z observation timestamps, supplied traits, and explicit missing-trait/independent-verification limitations. BTC was labeled derived proxy context.
- Missing-symbol and absent-trait cases were fixture tested, not manufactured in customer data. Independent source truth and measured cross-asset relationships were not verified or claimed.

## Returning brief follow-up (not deployed)

Repeated unchanged snapshots previously counted as notable updates. The follow-up compares strictly older observations within the same market, normalized symbol, and nonempty engine version. Missing/invalid/incompatible comparisons remain unknown; unchanged scores and views are omitted. Real model-view changes remain visible even with zero score movement.

The existing bounded query remains unchanged: latest 500 snapshots within the window, up to 12 retained per symbol/market. The UI discloses this sampling and available, unchanged, and unavailable comparison counts, including empty results. This is sampled coverage, not a claim that nothing changed everywhere. No additional provider requests, database writes, or schema changes.

Validation: 109 focused regression tests, four selected non-delivery dashboard tests, server TypeScript, and web TypeScript/production build passed. Five fixture browser scenarios passed across 320/390/768/1440 widths and all four themes, including an empty comparison state. Local reports are under ignored `test-results/`.

The shared dashboard comparison fixture now supplies explicit crypto identity for its BTC baseline; existing inbox assertions and read paths are unchanged. No notification delivery/device tests, permissions, configuration, billing, subscriptions, or paid services were changed or resumed. The follow-up is locally tested; signed-in production acceptance awaits an authorized release.
