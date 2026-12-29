# Controlled Android push acceptance — 2026-12-29

This records controlled acceptance, not general notification activation or a new store release.

## Production prerequisite completed

With explicit owner approval, applied the three existing notification/verification migrations and FK correction to the existing MotiveFX database. Recorded the canonical committed SQL SHA256s in Prisma migration history. All six new tables have RLS enabled with no client policies; notification user FKs cascade on update/delete. The existing account count stayed at 13 and all new tables initially contained zero rows. Existing subscriptions, access grants and portfolios were not modified by the migrations.

Production deployment `dpl_LXzAdGCAnfGMVJfMTKhU56L3pyvo` is ready at the existing source commit `abd2708aa32c97824c8cf71e62c02ac8a938221e`. Storage and Android registration are enabled. `MOTIVE_NOTIFICATION_SEND_ENABLED` remains false. No notification scheduler, email verification, native purchase flag, paid provider or billing change was enabled.

## Observed device evidence

The isolated Google Play Android emulator runs the Firebase-configured release test APK for `com.motivefx.app`, version 1.0.1/code 2. The owner manually approved Android notification permission. The app displayed its saved-registration acknowledgment, and the database contained exactly one active consenting test device for the owner account.

A controlled message used the existing application policy and Expo transport with generic, clearly labelled test content and destination `/terminal/`. Expo accepted the ticket and returned an `ok` provider receipt. Android subsequently posted the notification; the notification shade displayed the expected generic text. Tapping it opened Today with the existing signed-in session and holdings intact.

No notification record was present at the initial screen-off inspection; posting/display were verified after waking the emulator. The emulator had no configured lock screen, so this does not establish display on an active keyguard. Actual lock-screen acceptance is pending the owner's security-setting handoff. Physical-device, iOS, and formal terminated-task acceptance remain separate. Provider receipts do not establish display or read status.

The controlled transport call did not exercise the production outbox dispatcher. Automatic sending remains off; the transactional/deduplication/revocation tests are separate evidence, not a live scheduled Watch Agent delivery claim.

## Follow-up transport candidate

The transport requests high priority for visible Android alerts and supplies a TTL bounded by both the event deadline and the existing maximum event age. Expired, malformed and sub-second remaining windows fail before provider I/O. This addresses sleep-time delivery delays and prevents provider queues retaining a research alert beyond its useful lifetime. It changes neither consent nor message frequency. This candidate is not included in the configuration-only deployment above.

References: [Expo payload priority and TTL](https://docs.expo.dev/push-notifications/sending-notifications/), [existing migration and transactional acceptance](TRANSACTIONAL_POSTGRES_ACCEPTANCE.md).
