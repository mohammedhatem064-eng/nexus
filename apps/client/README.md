# NEXUS Flutter client

Run flutter pub get, then flutter run on a supported target.

Settings lets you change the server URL and display name. The Android emulator uses http://10.0.2.2:3000 by default. Desktop clients use http://127.0.0.1:3000.

For web deployment, run flutter build web --base-href /client/ and restart the Node server from the repository root.

The client uses flutter_webrtc for call media. Native builds and device-specific media behavior require platform testing. Screen sharing availability depends on the platform.
