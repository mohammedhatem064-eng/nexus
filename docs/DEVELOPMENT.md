# Development

Run node src/server.js from the repository root. Browser assets are served directly from web.

Run npm test to execute the Node test suites. Flutter sources are in apps/client. Use flutter pub get, flutter analyze and flutter test from that directory.

The Flutter web build can be served by the Node server at /client/ when built with --base-href /client/. Restart the server after rebuilding.

Native builds require the platform toolchain. iOS and macOS builds require a macOS host. Windows and Linux builds require their respective desktop toolchains.
