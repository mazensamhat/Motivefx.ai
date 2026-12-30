# Mobile plan retirement — December 16, 2026

The current native purchase catalog includes Lite, Pro, Ultra and Ultra+ only. Retired/invalid purchase requests are rejected without selecting a different plan. Historical receipt recognition and restoration remain compatible; customer-facing historical access is labelled Legacy annual.

The native app loads its terminal from the production website, so current offer removal is served to that screen without changing a subscription. The extra native purchase guard still needs a newly distributed binary to reach installed clients. No cloud build or paid service was started.

Old launch previews and a nested obsolete terminal bundle are archived outside public assets. Historical Elite review images are archived outside the mobile upload directory and excluded by the screenshot preparation script.

## Store checks

- Google Play: the current MotiveFX app, `com.motivefx.app`, has no subscription products in its Subscriptions page. No product needed deactivation there.
- App Store Connect: sign-in is required. Elite's Apple product availability and review-submission inclusion have not yet been changed or verified.
- Expo build history: the most recent existing iOS binary is version 1.0.0, build 22. No replacement binary has been submitted. Local native JavaScript exports and type checks do not establish StoreKit/device validation.

Do not cancel or migrate current subscribers to remove a retired offer. Disable new Apple product availability while preserving existing renewal/restoration handling, after signing in and inspecting the actual product state.
