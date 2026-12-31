# Local hosting

Run node src/server.js from the repository root or use docker compose up --build.

PORT selects the listening port. NEXUS_DATABASE selects the SQLite file. The default database is data/nexus.sqlite. Docker Compose uses a named volume.

The server defaults to the loopback interface. This evaluation build lacks authenticated accounts and private membership enforcement. Public hosting requires additional work.

For a consistent local backup, stop the server and copy the database file to a separate location. Restore by stopping the server and replacing the database with the saved copy. Restore testing remains outstanding.
