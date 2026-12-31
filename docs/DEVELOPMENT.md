# Development

Run node src/server.js from the repository root. Browser assets are served directly from web.

Run npm test to execute the Node test suites. Flutter sources are in apps/client. Use flutter pub get, flutter analyze and flutter test from that directory.

The Flutter web build can be served by the Node server at /client/ when built with --base-href /client/. Restart the server after rebuilding.

Native builds require the platform toolchain. iOS and macOS builds require a macOS host. Windows and Linux builds require their respective desktop toolchains.

Android release builds require an owner-managed signing keystore and package ID. Set `NEXUS_ANDROID_KEYSTORE_PATH`, `NEXUS_ANDROID_KEYSTORE_PASSWORD`, `NEXUS_ANDROID_KEY_ALIAS`, `NEXUS_ANDROID_KEY_PASSWORD` and an owner-controlled `NEXUS_ANDROID_APPLICATION_ID` in the build environment, then run `flutter build apk --release`. Gradle refuses release tasks if signing values are missing or the template `com.example` package ID is still active. Keep the keystore and passwords out of Git; use protected repository secrets for hosted signing.
