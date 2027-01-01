import { readFile, mkdir, copyFile, writeFile, cp } from 'node:fs/promises';
import { resolve, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseBrandConfig } from '../web/core.js';
import { defaultConfig, validateConfig } from '../web/advanced-core.js';

const [configPath, destination] = process.argv.slice(2);
if (!configPath || !destination) {
  console.error('Usage: node scripts/build.js <config.json> <new-directory>');
  process.exit(1);
}
try {
  const raw=JSON.parse(await readFile(configPath,'utf8'));
  const dna=raw.format==='nexus.config'?validateConfig(raw):null;
  const config=dna?parseBrandConfig({brand:dna.branding.name,language:dna.branding.language,
    theme:dna.theme.mode,accent:dna.theme.accent,themeTokens:dna.theme}):parseBrandConfig(raw);
  const seed=dna || {...defaultConfig(),branding:{name:config.brand,language:config.language},
    theme:{mode:config.theme,accent:config.accent,...config.themeTokens}};
  const root = fileURLToPath(new URL('../', import.meta.url)), target = resolve(destination);
  await mkdir(target);
  const files = ['package.json','README.md','Dockerfile','compose.yaml','.dockerignore','.gitignore','src/server.js','src/security.js','src/store.js','src/calls.js','src/music.js','src/theme-import.js','src/local-ai.js','tests/security.test.js','tests/local-ai.test.js','tests/outbox.test.js','tests/offline-shell.test.js','tests/theme-import.test.js','src/automations.js','web/automations-ui.js','src/gaming.js','web/gaming-ui.js','src/creators.js','web/creators-ui.js','src/miniapps.js','web/miniapps-core.js','web/miniapps-ui.js','src/advanced-store.js','src/operations.js','web/advanced-core.js','web/advanced-ui.js','web/index.html','web/app.js','web/core.js',
    'web/sw.js','web/outbox.js','web/style.css','web/config.js','web/default-dna.js','web/calls.js','web/music.js','web/media-links.js','web/nexus-bg.svg','web/manifest.webmanifest',
    'web/icon-192.png','web/icon-512.png','scripts/create-icons.ps1','desktop/NexusLauncher.cs','desktop/NEXUS.ico','desktop/README.md',
    'scripts/build.js','tests/core.test.js','tests/shared.test.js','tests/calls.test.js','tests/music.test.js','tests/advanced.test.js','tests/miniapps.test.js','tests/creators.test.js','tests/gaming.test.js','tests/automations.test.js','docs/ADVANCED.md',
    'LICENSE','CHANGELOG.md','CONTRIBUTING.md','docs/ARCHITECTURE.md','docs/RELEASE_STATUS.md','docs/API.md',
    'docs/PLUGIN_DEVELOPMENT.md','docs/DEVELOPMENT.md','docs/INSTALLATION.md','docs/SELF_HOSTING.md','docs/LICENSING.md','.github/workflows/verify.yml'];
  files.push('.github/workflows/security.yml','.github/dependabot.yml','tests/source-distribution.test.js');
  for (const file of files) {
    await mkdir(dirname(resolve(target,file)), { recursive: true });
    if(file==='web/default-dna.js') {
      await writeFile(resolve(target,file),'export default '+JSON.stringify(seed,null,2)+';'+String.fromCharCode(10));
    } else if (file === 'web/config.js') {
      await writeFile(resolve(target,file), 'export default ' + JSON.stringify(config,null,2) + ';\n');
    } else await copyFile(resolve(root,file),resolve(target,file));
  }
  const excluded=new Set(['build','.dart_tool','.gradle','.idea','ephemeral','local.properties','Generated.xcconfig',
    'flutter_export_environment.sh','.flutter-plugins-dependencies','.flutter-plugins','.packages']);
  await cp(resolve(root,'apps/client'),resolve(target,'apps/client'),{
    recursive:true,
    filter:source=>!excluded.has(basename(source)) && !basename(source).endsWith('.iml')
  });
  console.log('Distribution created at ' + target);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
