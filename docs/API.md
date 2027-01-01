# Workspace API

## Authentication and transport

Local loopback runs may omit authentication. Any non-loopback bind requires `NEXUS_AUTH_USER` and `NEXUS_AUTH_PASSWORD`; the password must be at least 16 characters. Every route returns `401` with a `WWW-Authenticate: Basic` challenge until valid HTTP Basic credentials are supplied. After 10 failed attempts from the same network connection peer within five minutes, requests receive `429` until the window expires. Use HTTPS at a reverse proxy for remote access and restrict direct network access to the Node server.

This is one shared operator credential. Flutter client credentials are held in memory for the current app session only. It does not provide individual accounts, membership checks, roles, or audit attribution. Those controls remain required before public multi-user deployment. Do not put the credential in a URL or commit it to source control.

## Read

GET /api/workspace returns a revision and data containing communities, channels, messages, reactions, themes, bots and installedBots.

GET /api/events streams revision numbers as server-sent events.

POST /api/themes/import accepts `{ "url": "https://public.example" }` and returns `{ "theme": ... }` with validated palette, mode, shape and motion tokens. It only imports public HTTPS pages, resolves public IPv4 addresses, reads a bounded page and same-origin CSS, and never executes imported CSS or JavaScript. Requests are rate limited per connection.

## Commands

POST /api/commands accepts a JSON object with type and fields for the operation.

| Type | Fields |
| --- | --- |
| community | name |
| channel | community, name, kind |
| message | channel, community, actor, name, text, optional attachments |
| reply | channel, community, parent, actor, name, text |
| reaction | id, actor |
| pin | id |
| edit | id, text |
| delete | id |
| theme-publish | name, manifest |
| bot-publish | name, manifest |
| bot-install / bot-remove | id |

POST /api/attachments accepts name, mime and base64 content. It returns attachment metadata. Pass its id in the message attachments array. GET /api/attachments/{id} retrieves a linked file.

## Calls

GET /api/call-events?peer={id} streams ready, signal and left events.

POST /api/calls/join accepts peer and room and returns existing peers.

POST /api/calls/signal accepts peer, to and payload. Payload contains a WebRTC description or candidate.

POST /api/calls/leave accepts peer.

## Advanced workspace

GET /api/search accepts q, author, channel, pinned=true, attachments=true, after, before and limit. Dates use ISO 8601. The response contains results ordered newest first, up to 200 entries.

POST /api/commands accepts the following additional types.

| Type | Fields |
| --- | --- |
| moment-create | community, name, text, hours |
| event-create | community, title, description, start, end |
| layout-save | layout with name and panels |
| layout-delete | name |
| config-import | config |
| config-rollback | id |

GET /api/workspace includes data.advanced with active moments, events, layouts, config, configRevision and history. Commands return the new revision and workspace data.

GET /api/operations returns process-local metrics and backup status. POST /api/operations/backup creates and verifies a database copy beside the database. In-memory databases do not support backups.
Upload a file with POST /api/attachments, then use the drive-add command with id and folder. Drive entries appear in data.advanced.drive and can be downloaded through GET /api/attachments/{id}.
## Mini apps

- mini-create accepts definition with name, description and widgets.
- mini-edit accepts id, version and definition.
- mini-change accepts id, version and change with widget plus value for notes, index and boolean value for a checklist, or delta of 1 or -1 for a counter.

Widget definitions contain id, type and label. Checklist definitions also contain an items array. The workspace response includes data.advanced.miniApps with definitions, values and versions.
## Creator records

- creator-profile accepts name and bio.
- market-review accepts name, kind (theme or bot), itemId, rating and body.

Records appear in data.advanced.creators.profiles and data.advanced.creators.reviews.
## Gaming, events and automations

- gaming-profile accepts name, handle and games.
- gaming-achievement accepts name, game, title and description.
- event-rsvp accepts id, name and status with going, maybe or none.
- automation-save accepts an optional id and rule with name, phrase, response and optional channel.
- automation-toggle accepts id and enabled.

Workspace data includes advanced.gaming and advanced.automations.
## Local AI

GET /api/assistant/models lists models reported by the local Ollama service.

POST /api/assistant/generate accepts model, task (summary, translate or assist), text up to 12000 characters and language (en or ar). It returns response. Provider errors are returned as JSON.
## Text outbox

The message command optionally accepts clientMessageId. Retrying an already delivered ID returns the current workspace without adding another message.
