# Architecture

## Components

- src/server.js serves browser assets, workspace commands, event streams and call signaling.
- src/store.js stores communities, channels, messages, reactions, attachments, themes and bots in SQLite.
- src/calls.js manages temporary call rooms and signaling streams.
- web/core.js contains shared state operations and manifest parsers.
- src/theme-import.js extracts bounded design tokens from a public website. Its HTTPS client pins a validated public IPv4 result, refuses redirects and private targets, and only reads same-origin stylesheets.
- web/app.js and web/style.css implement the browser workspace.
- web/calls.js manages browser WebRTC sessions.
- apps/client contains the Flutter application and platform projects.
- scripts/build.js generates branded source distributions.

## Workspace flow

The clients fetch GET /api/workspace and submit operations to POST /api/commands. The server increments a revision after each operation. GET /api/events announces revisions. Attachment content is stored separately from workspace snapshots.

## Calls

A call opens an event stream at /api/call-events. The client joins a room through /api/calls/join and exchanges WebRTC descriptions and candidates through /api/calls/signal. Leaving closes the peer connections and the signaling stream. Rooms are held in memory and do not survive a server restart.

## Extensions

Theme manifests change colors and appearance. Bot manifests map a slash command to a text response. Installed bots respond on the server when a matching message is posted.

Theme manifests can include background, panel, bubble and border colors, a corner shape, and a motion preset. Site imports return only these allowlisted tokens; NEXUS never loads remote CSS, scripts, fonts or images into the app.

## Limitations

Workspace operations currently rewrite the content tables and send full snapshots. The database is designed for small local evaluations. There is no authenticated identity, private membership enforcement, external connector service or relay infrastructure. Native media behavior requires verification on each target device.

## Advanced workspace increment

See [Advanced expansion](ADVANCED.md) for the additive SQLite migration, browser panels, configuration history, local summaries and operations. The new browser views are not yet available in Flutter.
## Mini apps

src/miniapps.js persists app definitions and widget values in SQLite. web/miniapps-core.js validates definitions and applies widget changes. web/miniapps-ui.js provides the visual editor and viewer, including the NEXUS OS panel.
## Marketplace records

src/creators.js persists local creator biographies and listing reviews. web/creators-ui.js provides the marketplace dialogs.
## Gaming and automation

src/gaming.js stores local gaming profiles and achievements. src/automations.js stores phrase-triggered reply rules. The message workflow evaluates enabled rules before persisting the conversation. The corresponding browser modules provide the editing forms.
## Local AI

src/local-ai.js connects to the local Ollama service on explicit requests. The browser prepares editable input in web/advanced-ui.js. No model is bundled with NEXUS.
## Offline shell

web/sw.js caches static application assets. web/outbox.js stores pending text messages in browser storage. The server recognizes client message IDs on retries. The desktop launcher uses a stable local origin to retain browser storage.
