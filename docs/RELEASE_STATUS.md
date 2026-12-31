# Release status

## Implemented in the source tree

- Browser workspace messaging, communities, channels, replies, reactions, pins and search.
- SQLite persistence, live workspace revision events, file attachments and media previews.
- Browser WebRTC calling and screen sharing controls, without a relay service.
- Flutter workspace client and platform project templates for Android, iOS, Windows, Linux, macOS and web.
- Browser inbox filters, temporary text moments, events and RSVP, local Drive uploads/downloads, mini apps, local gaming records and phrase-triggered automations.
- Local extractive summaries, optional Ollama-backed assistant/translation flows, portable `nexus.config` validation/import/export/rollback, floating panels and workspace presets.
- Local creator profiles and reviews for existing themes and bots, local operations metrics and SQLite backup verification.
- Theme and declarative command-bot marketplace, music queue, branding tools, source-distribution generator, Docker Compose definition, desktop launcher and CI workflow.
- Shared HTTP Basic authentication for all routes in configured mode, a fail-closed check for unauthenticated non-loopback binds, baseline HTTP security headers and a per-IP failed-authentication limit of 10 attempts per five minutes.
- Scheduled CodeQL analysis, pull request dependency review and Dependabot updates for GitHub Actions and npm metadata.

“Implemented” means the source path exists. It does not imply production service integrations, identity enforcement, device validation or feature parity across clients. See [Advanced expansion](ADVANCED.md) for per-system status.

## Checks run for this update

- Node.js `v24.24.0`: **47 tests passed** using `node --test tests/*.test.js`, including authentication, rate-limit and branded source-distribution checks.
- Flutter `3.47.0` widget tests: **7 passed** using the local Flutter tool snapshot with `--no-pub`.
- Full `flutter analyze`: **no issues found** with Flutter 3.47.0 / Dart 3.13.0. CI now pins this tested Flutter version rather than tracking the changing stable channel.
- Flutter web release-mode build completed with `--base-href /client/`; the Node server returned the app shell, bootstrap script and compiled Dart bundle successfully at `/client/`.
- Android debug APK built locally with Flutter 3.47.0 and JDK 21. `apksigner verify` passed (v2 scheme). This is a debug-signed sideload build, not a store release. It is ignored by Git and remains local; CI is configured to upload APK and web artifacts for 14 days after each successful run.
- The local Android configuration points to a complete official Flutter clone on D and a portable JDK 21. The debug APK rebuilt successfully after these paths were corrected.
- Release signing is fail-closed: an unsigned release build was refused as expected. A release requires an owner-provided keystore and all four `NEXUS_ANDROID_*` signing values. The application ID still uses the Flutter template `com.example.nexus_client` and must be replaced with an owner-approved unique ID before store submission.
- Gradle reports that `flutter_webrtc` still applies the legacy Kotlin Gradle Plugin. The debug build succeeds today, but the plugin needs a compatible release before a future Flutter upgrade.
- Physical microphone, camera, screen-share and multi-device call sessions remain unverified. Docker execution and native iOS, macOS and Linux builds remain unverified.
- Docker Compose validation could not run because Docker is not installed in this environment.
- GitHub Actions on commit `c327b03`: Verify completed successfully and uploaded `nexus-web-build` and `nexus-android-debug-apk`; both artifacts expire after 14 days. Security checks completed successfully; dependency review was skipped because this was a push, not a pull request.

## Not implemented or externally blocked

- Individual authenticated accounts, account recovery, contacts, private conversations, roles and membership enforcement. Remote mode currently has one shared operator credential only.
- Community administration and moderation workflows.
- External communication-service connectors and discovery of third-party Discord bots.
- Federation, cross-server messaging and server discovery.
- General JavaScript/TypeScript plugin SDK, executable plugin runtime, plugin-to-plugin APIs and plugin compatibility test service.
- Payment processing, paid listings, subscriptions and creator revenue management.
- Consent-based meeting transcription and summaries.
- Production native release signing and device testing. Store bundle identifiers still use `com.example` template values and need owner-approved unique IDs and signing accounts before store submission.
- Full Flutter parity for the newer browser tools.
- Call relay infrastructure, complete Arabic translation, production deployment, release rollback and production readiness review.

These items are not represented as finished features. Several require identity, abuse controls, external provider accounts or infrastructure that this local evaluation project does not have.

## Release assessment

**Source collaboration:** ready. The public repository contains the source, docs and CI workflow; local databases, SDK paths and generated artifacts are excluded.

**Production deployment:** not ready. Shared Basic Auth protects configured API access, but the workspace has no individual identity or private membership enforcement. Remote use needs HTTPS and network isolation. Calls also have no relay service.

**Mobile/desktop distribution:** not ready as a release. Only the source project is published; the local APK is a debug build artifact and device/native release validation is incomplete.

## Build constraints observed locally

Full local analysis, web build and Android debug build now pass with the restored official Flutter clone and JDK 21 on D. Windows desktop release builds still require a Visual Studio C++ toolchain. Docker, real media sessions, and native builds on iOS, macOS and Linux require validation on suitable hosts.
