# Cache-expiry merge and client telemetry regression review

## Completed #100

All seven reported checks passed at head `c39c19a0d424d221344893301384478f67714741`: terminal audit/build, mobile typecheck, native reader/Ops, outcome regressions, Vercel preview and preview comment check. Merged as `3c59adfb611e7333d3418d099090ba91f7f5004c`.

The existing automatic web pipeline created production deployment `dpl_7chNpimTnJMwrZo8WChojJQZsrBv` at that merge. It was BUILDING when this receipt was prepared; creation is not proof of production acceptance. No mobile binary, live provider-outage exercise or notification test was triggered manually.

## Refreshed #97

Merged current main into the original telemetry test branch without conflict. Reviewed overlapping #94/#87 assertions without merging or closing those branches. The candidate exercises the actual client-error POST handler with mocked telemetry persistence and envelope construction; it does not send reports to production.

Coverage includes normalized labels/routes, safe stack frames, absence of sensitive fixture values from persisted envelopes, equivalent-error grouping, oversized declared payload rejection before persistence, per-forwarded-client budgets, exact-window reset, real-IP fallback isolation, and rejection of rate-limited requests before their body is parsed. All inputs are synthetic. The tests do not assess cryptographic strength or replace the production persistence implementation.

Validation: all 16 tests pass via `node --test tests/no-added-cost-intelligence.test.mjs tests/client-error-telemetry.test.mjs`; `git diff --check` passes. The existing terminal-build regression step now includes the new file after its existing dependency installation. No new job, runner, provider, dependency or service is introduced.

Only regression coverage, the existing build command and this receipt differ from main. No application behavior, live telemetry/customer data, notification tests, billing, prices or subscription changes. No extra costs. Real durable-storage acceptance, distributed rate limiting and production request behavior were not verified. Existing local rate-limit semantics are tested, not expanded into a distributed guarantee. #97 awaits CI/review and separate merge authorization. Overlapping branches remain preserved; other dependency/product backlog items remain separate.
