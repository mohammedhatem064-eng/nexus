# GitHub collaboration

## Clone and run

Install Git and Node.js 22.16 or newer. Clone the repository, then from its root run:

```powershell
npm install
npm test
node src/server.js
```

Open `http://127.0.0.1:3000`. Local database files are created under `data/` and stay out of Git.

For the Flutter client, install Flutter and a platform toolchain, then run `flutter pub get` and `flutter run` from `apps/client`. Build the browser client with `flutter build web --base-href /client/`.

## Contribute with friends

1. Each contributor clones the public repository.
2. Create a focused branch: `git switch -c feat/short-description`.
3. Make changes and run the relevant checks from `README.md` and `docs/RELEASE_STATUS.md`.
4. Push the branch and open a pull request against `main`.
5. Review changes together before merging. Never commit local databases, credentials, `local.properties`, or build output.

Keep changes incremental. Read `docs/ARCHITECTURE.md`, `docs/ADVANCED.md`, and `CONTRIBUTING.md` before changing shared APIs or persistence.

## Current publication scope

This repository contains project source, documentation, and CI workflows. Local runtime data, generated build directories, SDK configuration, and machine-specific files are excluded. See `docs/RELEASE_STATUS.md` for verified checks and known limitations. The evaluation app has no authenticated accounts or private membership enforcement; do not expose a running instance to untrusted users.
