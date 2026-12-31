import test from 'node:test';
import assert from 'node:assert/strict';
import { createAppServer } from '../src/server.js';
import { assertSafeBinding, isAuthorized, validateAuth } from '../src/security.js';

const auth = { user:'operator', password:'correct-horse-battery-42' };
const authorization = 'Basic ' + Buffer.from(`${auth.user}:${auth.password}`).toString('base64');

test('remote binding requires a configured strong shared password', () => {
  assert.throws(() => assertSafeBinding('0.0.0.0', null), /Refusing remote bind/);
  assert.throws(() => assertSafeBinding('0.0.0.0', { user:'operator', password:'short' }), /at least 16 characters/);
  assert.doesNotThrow(() => assertSafeBinding('0.0.0.0', auth));
  assert.doesNotThrow(() => assertSafeBinding('127.0.0.1', null));
});

test('Basic credentials are parsed strictly and compared safely', () => {
  assert.equal(isAuthorized(authorization, auth), true);
  assert.equal(isAuthorized(undefined, auth), false);
  assert.equal(isAuthorized('Bearer token', auth), false);
  assert.equal(isAuthorized('Basic !!!', auth), false);
  assert.equal(isAuthorized('Basic ' + Buffer.from('operator:wrong-password').toString('base64'), auth), false);
  assert.equal(validateAuth(null), null);
  assert.throws(() => validateAuth({ user:'operator', password:'short' }), /at least 16 characters/);
});

test('configured authentication protects all API routes and adds security headers', async () => {
  const server = createAppServer({ auth });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const page = await fetch(base + '/');
    assert.equal(page.status, 401);
    assert.equal(page.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(page.headers.get('x-frame-options'), 'DENY');
    assert.match(page.headers.get('www-authenticate'), /^Basic realm="NEXUS"/);
    assert.equal((await fetch(base + '/', { headers:{ Authorization:authorization } })).status, 200);

    for (const path of ['/api/workspace', '/api/events', '/api/operations', '/api/assistant/models', '/api/call-events?peer=untrusted']) {
      const response = await fetch(base + path);
      assert.equal(response.status, 401, path);
      assert.match(response.headers.get('www-authenticate'), /^Basic realm="NEXUS"/);
      assert.deepEqual(await response.json(), { error:'Authentication required.' });
    }

    const response = await fetch(base + '/api/workspace', { headers:{ Authorization:authorization } });
    assert.equal(response.status, 200);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
