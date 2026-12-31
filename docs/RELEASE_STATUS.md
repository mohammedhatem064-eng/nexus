# Release status

## Implemented

- [x] Browser workspace with shared communities, text channels and messaging
- [x] Replies, reactions, pins, search, attachments and media previews
- [x] SQLite persistence and live revision events
- [x] Browser inbox, local reply and mention notifications
- [x] Browser voice, video and screen-sharing controls with WebRTC signaling
- [x] Flutter client projects for Android, iOS, Windows, Linux, macOS and web
- [x] Flutter workspace, attachments, calls, inbox, marketplace, studio and notifications
- [x] Saved messages and searchable participant directories with favorites
- [x] Music queues, shared playback controls and a Windows launcher
- [x] Illustrated background and installable web manifest
- [x] Built-in workspace assistant with help, channel and music commands
- [x] Browser theme and command-bot marketplace with JSON editors
- [x] Branding import, export and source distribution generation
- [x] Local Docker Compose configuration and CI workflow
- [x] Apache 2.0 license text
- [x] Local database backup and restore test

## Verification

Twenty-one Node tests passed on Node.js 24. They cover workspace operations, saved messages, persistence, backup and restore, attachments, theme publishing, bots, music queues, HTTP events and call signaling.

Flutter analysis and five widget tests passed. The Flutter web build completed. The Node server served the compiled web client, and the workspace was opened in a browser.

The browser messaging flow, marketplace bot publishing and music panels were exercised manually. Actual synchronized audio playback, real microphone, camera, screen-sharing and multi-device call sessions remain unverified.

## Outstanding

- [ ] Authenticated accounts, recovery and email verification
- [ ] Contacts, private conversations and membership permissions
- [ ] Moderation and administration
- [ ] External communication connectors
- [ ] General executable plugin SDK and marketplace
- [ ] Paid extensions and commercial editions
- [ ] Production cloud deployment
- [ ] Full client feature parity
- [ ] Native release builds and device testing
- [ ] Relay infrastructure for calls across restrictive networks
- [ ] Complete Arabic translation
- [ ] Production readiness verification

## Build limitations

The Windows Flutter build could not find a suitable Visual Studio toolchain. A Windows launcher and browser workspace are available. The Android debug APK built successfully. Physical Android devices and iOS, macOS and Linux builds remain unverified.

Docker execution was not verified. Calls use peer-to-peer connections without a relay service. Browser and Flutter media behavior depends on device support and platform setup.

This is a local evaluation build. It has no authenticated identity or private membership enforcement. Display names are self-selected and all clients share the workspace.

## 0.6.0-dev expansion

The browser has local moments, events, filtered inbox search, extractive summaries, floating panels and presets, portable configuration revisions, runtime metrics and verified backups. This increment is incomplete and is not a production release. See [Advanced expansion](ADVANCED.md) for the feature-by-feature status and remaining checklist.