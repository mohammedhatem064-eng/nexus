import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
const root = dirname(dirname(fileURLToPath(import.meta.url)));

test('branded source distributions contain server security code and security workflows', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'nexus-source-distribution-'));
  const config = join(directory, 'brand.json');
  const destination = join(directory, 'dist');
  try {
    await writeFile(config, JSON.stringify({ brand:'NEXUS QA', accent:'#8274f5', theme:'dark', language:'en' }));
    const result = await run(process.execPath, [join(root, 'scripts/build.js'), config, destination], { cwd:root });
    assert.match(result.stdout, /Distribution created at/);
    for (const relative of [
      'src/server.js',
      'src/security.js',
      'src/theme-import.js',
      'tests/theme-import.test.js',
      'tests/security.test.js',
      'tests/source-distribution.test.js',
      'web/media-links.js',
      '.github/workflows/security.yml',
      '.github/dependabot.yml',
      'apps/client/pubspec.yaml',
    ]) {
      await access(join(destination, relative));
    }
    const server = await readFile(join(destination, 'src/server.js'), 'utf8');
    assert.match(server, /from '\.\/security\.js'/);
    const androidBuild = await readFile(join(destination, 'apps/client/android/app/build.gradle.kts'), 'utf8');
    assert.match(androidBuild, /Refusing an unsigned or debug-signed release/);
    assert.match(androidBuild, /NEXUS_ANDROID_APPLICATION_ID/);
    const manifest = JSON.parse(await readFile(join(destination, 'apps/client/web/manifest.json'), 'utf8'));
    assert.equal(manifest.name, 'NEXUS Workspace');
    assert.equal(manifest.short_name, 'NEXUS');
  } finally {
    await rm(directory, { recursive:true, force:true });
  }
});
