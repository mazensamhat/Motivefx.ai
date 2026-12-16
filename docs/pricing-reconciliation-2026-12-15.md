# MotiveFX pricing reconciliation — 2026-12-15

Read-only review. This change does not modify prices, Stripe, entitlements, subscriptions, existing users, or tracked data.

## Conflicts observed

- The terminal pricing section states annual All-Access is $1,299/year; the legal footer in the same terminal states $799/year.
- The existing Elite offer undercuts Ultra+ despite implying broader access. The product catalog and access rules need reconciliation before presenting replacement tiers.
- The authenticated checkout implementation uses environment-configured Stripe Price IDs. Creating a checkout session can create a customer; it was not invoked during this read-only review.
- Both available Stripe connector links identify the same live account named Motive1CRM. Its ownership by MotiveFX has not been established, so its catalog was not treated as MotiveFX billing evidence. Actual checkout currency, amount, interval and tax treatment remain unverified.

## Proposed test, not published pricing

Free preview; Research US$29/month; Pro US$59/month; custom Teams/API. Validate usage costs and actual customer demand first. Any migration must preserve existing paid users and their entitlements.

## Required before a pricing release

Identify the MotiveFX Stripe account and retrieve the active Price records read-only; reconcile each environment Price ID with amount, currency, interval, plan access and displayed terms. Correct conflicting copy only against that verified source. Do not infer charged prices from marketing text.
