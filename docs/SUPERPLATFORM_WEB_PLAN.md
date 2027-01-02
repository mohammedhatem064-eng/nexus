# NEXUS Superplatform — Web-First Expansion Plan

## Product direction

NEXUS is evolving from a communication workspace into a modular personal and team workspace. The web client is the reference implementation for new experiences. Desktop and mobile clients will be adapted later by Codex; shared APIs and data contracts must remain platform-neutral.

This plan describes original NEXUS implementations of familiar product patterns. It does not copy proprietary source code, branding, private data, or promise exact feature parity with third-party products.

## Product modules

### 1. Communication hub
- Persistent direct messages, group conversations, communities, threads, replies, reactions, saved items, message search, mentions, read states, presence and notification controls.
- Voice/video rooms, screen sharing, meeting links, waiting room, host/co-host controls, hand raise, participant list, captions/transcripts where supported, recording only with clear consent and storage controls.
- Calendar events, meeting scheduling, agendas, attendance and follow-up notes.

### 2. Social and creator workspace
- Profiles, follows/friends, feed, posts, comments, reactions, reposts, stories/moments, media galleries, creator pages and moderation/reporting tools.
- Video library with channels, playlists, watch-later, chapters, subtitles, playback speed and creator analytics.
- Email-style inbox with folders/labels, drafts, attachments, search and rules. Email delivery requires a configured provider; it is not simulated as real email.

### 3. Files and productivity
- Cloud-drive style files, folders, previews, sharing links, version history, access controls and storage quotas.
- Notes, rich documents, collaborative editing, tasks, kanban boards, reminders, forms, polls, whiteboards and lightweight project spaces.
- Unified search across messages, files, people, events and apps, with filters and saved searches.

### 4. NEXUS Developer Studio
- Browser IDE workspace with file explorer, tabs, editor, terminal panel, output/diagnostics, run configuration, snippets, Git integration and project templates.
- Initial language targets: Python and C#. Add C/C++ and JavaScript later through separately configured runtimes.
- Code projects can be attached to a workspace, shared with explicit permissions, versioned and exported.
- Execution must happen in isolated, short-lived sandboxes with CPU, memory, time, filesystem and network limits. Never execute user code inside the main NEXUS server process or with its credentials.
- Python support requires a managed Python runtime. C# support requires the .NET SDK/runtime. A browser editor alone is not a compiler or secure execution environment.

### 5. App Builder / experience composer
- Users choose a starting blueprint (social feed, video hub, mail workspace, community, dashboard, store/catalog or custom app), then configure pages, navigation, components, data collections, permissions, themes and workflows.
- A guided AI-assisted builder translates plain-language requirements into a proposed app specification and editable UI/schema changes.
- Importing a public URL may extract permitted visual hints (colors, spacing, typography); it must not copy a site's source, protected assets, login flows or private content.
- Generate a preview and a versioned project export. Require review and confirmation before publishing or changing a live workspace.
- Use reusable NEXUS components and documented extension APIs rather than copying Facebook, YouTube, Discord or Gmail code.

### 6. Automation and integrations
- Visual trigger/condition/action workflows, schedules, webhooks, bot commands, approval steps, audit history and failure retries.
- Integration catalog with explicit user authorization, scoped permissions, revocation and visible connection status.
- AI assistant for workspace search, summaries, drafting and app-building, with citations to the workspace items it used and permission-aware retrieval.

### 7. Platform foundations
- Real per-user identity, secure sessions, account recovery, MFA/passkeys, roles, community membership and resource-level authorization.
- Privacy settings, blocking, reporting, moderation queues, audit logs, export/delete controls, backups and retention policies.
- Accessibility, responsive layouts, keyboard navigation, localization including complete Arabic RTL, performance budgets and offline-safe drafts.
- Observability, migrations, API versioning, rate limits, abuse prevention and automated tests.

## Delivery sequence

1. **Foundation and security:** replace shared-operator identity with real accounts and authorization before public multi-user deployment; define shared API contracts.
2. **Web shell:** create a modular app launcher, global navigation, command palette, universal search, notifications and responsive workspace shell.
3. **Developer Studio preview:** implement the browser IDE interface and project management first; connect isolated Python/.NET execution only after the sandbox service and threat model are ready.
4. **App Builder:** implement blueprint selection, structured app specification, component editor, live preview and export.
5. **Productivity and social modules:** build files, notes, tasks, calendar, feed and video library incrementally.
6. **Integrations and AI:** add authorized connectors, workflow engine and permission-aware assistant.
7. **Cross-platform handoff:** publish API schemas, event contracts, feature flags and UI behavior notes for Codex to adapt to desktop and mobile.

## Cross-platform handoff rules

- New web-only screens live under the web client and must not silently alter Flutter or desktop code.
- Shared capabilities require documented HTTP routes, request/response schemas, event names, authorization rules and migration notes.
- Keep platform-specific presentation separate from shared domain logic.
- Each feature must include loading, empty, error, permission-denied and offline states.
- Do not claim a feature is complete until tests cover its behavior and its required backend/integration is available.

## Current release blockers to resolve before public deployment

The repository's current release notes describe an evaluation build with shared-operator authentication rather than individual user accounts and private membership enforcement. The app-builder and code-runner must not be exposed as unrestricted public services until identity, authorization, isolation, quotas, abuse controls and audit logging are implemented and tested.


## Implemented first web increment

The current feature branch now includes a first working web slice:
- A Python/C# browser editor with starter files, multiple local projects, file naming, local persistence, and source/specification export.
- A visible runtime safety boundary: the Run control explains that execution is unavailable until isolated Python/.NET sandboxes are deployed. No user code is evaluated by the NEXUS server.
- An App Builder with six starting blueprints, a live structural preview, a natural-language requirements field, locally saved drafts, and JSON specification export.
- New navigation entries for Developer Studio and App Builder.

This is an implemented UI and local-project workflow, not a production IDE or AI code generator yet. There is no compiler, terminal, package manager, remote project sync, app code generation, publishing pipeline, or third-party service integration in this increment. The editor and saved blueprints use browser localStorage on the current browser profile.


## Additional initial web module surfaces

The branch also adds navigable preview surfaces for Social space, Video hub, Unified mail, Tasks, Calendar, Notes and Whiteboard. These are deliberately shallow UI scaffolds with sample feature tiles and a browser-local scratchpad. They do not provide server-backed posts, video hosting, email delivery, shared task synchronization, calendar invitations, collaborative editing or real-time whiteboarding. No desktop or Flutter files are changed by this increment. Runtime and integration validation has intentionally not been performed at the user's request; Codex should inspect, integrate and test these modules before enabling them for production users.
