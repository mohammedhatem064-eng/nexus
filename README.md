# NEXUS

NEXUS is a modular communication platform with a shared Node.js workspace, a browser client and Flutter projects for Android, iOS, Windows, Linux and macOS.

## Start the workspace

Install Node.js 22.16 or newer. From this directory run

    node src/server.js

Open http://127.0.0.1:3000. The database is stored at data/nexus.sqlite. Use PORT and NEXUS_DATABASE to select a different port or database file.

The default listener is local-only. Binding to a network interface requires `NEXUS_AUTH_USER` and `NEXUS_AUTH_PASSWORD` (at least 16 characters); all routes then require HTTP Basic authentication. Put the server behind an HTTPS reverse proxy before allowing remote access. This is one shared operator credential, not per-person accounts or community permissions. Do not expose the container port directly to the public internet.

This source repository does not include generated web or native build artifacts. Build the Flutter web client using the instructions below before opening `/client/`.

## Flutter client

Install Flutter and the toolchain for your target platform. From apps/client run

    flutter pub get
    flutter run

The Android emulator defaults to http://10.0.2.2:3000. Other native clients default to http://127.0.0.1:3000. The server URL can be changed in Settings. A physical device needs a reachable server address.

The Verify workflow uploads the generated web client and an Android debug APK as 14-day GitHub Actions artifacts after a successful run. The APK is for sideload testing and does not have a store signing key.

To build the Flutter web client for the same workspace server run

    flutter build web --base-href /client/

Restart the Node server after the build. Open http://127.0.0.1:3000/client/.

## Current features

- Shared communities, text channels, messages, replies, reactions, pins and search.
- File attachments up to 5 MB in the browser and Flutter clients, with supported browser media previews.
- SQLite persistence and live workspace updates.
- Browser voice and video calls, camera and microphone controls, and screen sharing through WebRTC.
- Flutter messaging and call screens using the same signaling service.
- A workspace inbox, theme marketplace and declarative command bots in both clients.
- Mobile advanced tools for moments, events, Drive uploads, mini apps, gaming, automation, assistant summaries, and portable NEXUS DNA configuration.
- Saved messages and a searchable participant directory with favorites.
- A local music bot with an audio queue, playback controls and /music commands.
- A shared music queue for audio attachments, with synchronized listening in the browser and Flutter clients.
- Spotify and YouTube links show an official in-chat player in the web client and a one-tap open button in Flutter. Playback starts after a user taps the platform player or button.
- A built-in workspace assistant responds to /assistant help, /assistant channels and /assistant music.
- An illustrated workspace background and installable web manifest.
- Browser saves and favorites persist in that browser. Flutter saves and favorites last for the current session.
- Theme and bot editors with JSON import and export.
- Pick interface colors from named swatches in settings and theme editors, without entering hex codes.
- Theme Studio includes original presets and can import color, corner and motion cues from a public website URL.
- Paste a public HTTPS URL into Theme Studio to pick up its palette and style hints. Review and edit the result before publishing; NEXUS imports only validated color, corner and motion values.
- Calls use a responsive participant stage with round camera-off portraits, visible microphone state and animated speaker rings.
- Branding preferences and a source distribution generator. The Flutter client also includes a developer studio and notification view.
- English and partial Arabic interface support.

## Verification

    npm test

For Flutter run

    cd apps/client
    flutter test
    flutter analyze

See docs/RELEASE_STATUS.md for verified results and outstanding requirements.

## Branded source distribution

Export the branding configuration from My NEXUS Build, then run

    node scripts/build.js path/to/nexus-config.json path/to/new-directory

The destination must be new and its parent must exist. The generated copy includes the Flutter project.

## Local container

With Docker Compose installed, set a username and a password of at least 16 characters in your shell, then run:

    $env:NEXUS_AUTH_USER = 'operator'
    $env:NEXUS_AUTH_PASSWORD = 'use-a-long-random-secret-here'
    docker compose up --build

Open http://127.0.0.1:3000 and enter those credentials at the browser prompt. The named volume retains the database. Container execution remains unverified in this environment. Remote access also requires HTTPS termination and network isolation for the container port.

## Project status

This is an evaluation build. Remote API access now requires one shared Basic Auth credential, but it has no per-person accounts or private membership enforcement. Display names are self-selected and all clients share the workspace. Calls use peer-to-peer connectivity without a relay service. The public repository is for source collaboration; deploy only in a controlled environment.

The browser-only workspace from the first milestone is preserved as a downloadable JSON backup in Settings when upgrading. It is not automatically merged into the shared database.

## Advanced development increment

See [Advanced expansion](docs/ADVANCED.md) for the browser features, limitations, configuration and release checklist. This development increment is not production-ready. See [GitHub collaboration guide](docs/GITHUB_COLLABORATION.md) for setup and contribution steps.
