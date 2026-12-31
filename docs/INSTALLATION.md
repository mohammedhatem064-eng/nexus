# Installation

Install Node.js 22.13 or newer and run node src/server.js from the project root. Open http://127.0.0.1:3000.

For native clients, install Flutter and the target platform toolchain. Run flutter pub get and flutter run from apps/client. Set the workspace server URL in Settings when the default does not match the host.

For the Flutter web client, run flutter build web --base-href /client/ from apps/client and restart the Node server.
