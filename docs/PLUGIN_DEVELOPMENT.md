# Theme and bot development

The current SDK consists of declarative JSON manifests and parsers in web/core.js. Executable third-party extensions are not supported.

## Theme

    {
      "name": "Forest",
      "version": "1.0.0",
      "accent": "#27865b",
      "mode": "dark",
      "description": "Green accents"
    }

Import this file in the theme editor and publish it to the workspace. Install and apply it from the marketplace. Export a published manifest to retain its id when editing a later version.

## Bot

    {
      "name": "Greeter",
      "version": "1.0.0",
      "trigger": "/hello",
      "response": "Welcome to the workspace!",
      "description": "A greeting command"
    }

Import the manifest in the bot editor, publish it and install it from the marketplace. A message beginning with the matching command produces the configured response. Removing the bot stops its responses.

Version values use three numeric components. Publishing an imported manifest with the same id updates the listing.
