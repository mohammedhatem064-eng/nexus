# GitHub collaboration

## Clone and run

Install Git and Node.js 22.16 or newer, then clone the public repository. From its root run:

```powershell
node src/server.js
```

Open `http://127.0.0.1:3000`. The app uses Node's built-in test runner, so run checks with:

```powershell
node --test tests/*.test.js
```

Local database files are created under `data/` and stay out of Git. To serve the Flutter browser app at `/client/`, install Flutter, run `flutter pub get` and `flutter build web --base-href /client/` from `apps/client`, then restart the Node server.

For a Flutter client, install Flutter and the platform toolchain, then run `flutter pub get` and `flutter run` from `apps/client`.

## Contribute with friends

1. Each contributor clones the public repository.
2. Create a focused branch: `git switch -c feat/short-description`.
3. Make changes and run the relevant checks from `README.md` and `docs/RELEASE_STATUS.md`.
4. Push the branch and open a pull request against `main`.
5. Review changes together before merging. Never commit local databases, credentials, `local.properties`, SDK files or generated build output.

Keep changes incremental. Read `docs/ARCHITECTURE.md`, `docs/ADVANCED.md` and `CONTRIBUTING.md` before changing shared APIs or persistence.

## Publication scope

This repository contains project source, documentation and CI workflows. Local runtime data, generated build directories, SDK configuration and machine-specific files are excluded. See `docs/RELEASE_STATUS.md` for verified checks and known limitations. Remote API access can use one shared Basic Auth credential, but the evaluation app has no individual accounts or private membership enforcement; it is not ready to expose as a public service.
