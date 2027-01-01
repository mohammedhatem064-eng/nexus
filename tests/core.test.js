import test from 'node:test';
import assert from 'node:assert/strict';
import { initialState, addChannel, addMessage, toggleReaction, addCommunity, selectCommunity, togglePin, addReply, parseBrandConfig, parseThemeManifest, toggleSavedMessage } from '../web/core.js';
import { createAppServer } from '../src/server.js';

test('saved messages can be added and removed without changing the original list', () => {
  const original = ['m1'];
  const added = toggleSavedMessage(original, 'm2');
  assert.deepEqual(original, ['m1']);
  assert.deepEqual(added, ['m1', 'm2']);
  assert.deepEqual(toggleSavedMessage(added, 'm1'), ['m2']);
});

test('new workspace contains a text channel and sample conversation', () => {
  const s = initialState();
  assert.ok(s.channels.some(c => c.id === s.active && c.kind === 'text'));
  assert.ok(s.messages.some(m => m.channel === s.active));
});
test('channels can be created and selected', () => {
  const s = initialState(), next = addChannel(s, 'Research');
  assert.equal(next.channels.at(-1).name, 'Research');
  assert.equal(next.active, next.channels.at(-1).id);
  assert.equal(s.channels.length + 1, next.channels.length);
  assert.throws(() => addChannel(next, 'research'));
});
test('messages and reactions are stored in workspace state', () => {
  const s = addMessage(initialState(), ' Hello ');
  const m = s.messages.at(-1);
  assert.equal(m.text, 'Hello');
  assert.equal(m.channel, s.active);
  const reacted = toggleReaction(s, m.id);
  assert.equal(reacted.reactions[m.id], true);
  assert.equal(toggleReaction(reacted, m.id).reactions[m.id], false);
  assert.throws(() => addMessage(s, '   '));
});
test('voice rooms do not accept text messages', () => {
  const s = { ...initialState(), active: 'lounge' };
  assert.throws(() => addMessage(s, 'Hello'));
});
test('communities have independent channels', () => {
  const s = addCommunity(initialState(), 'Research');
  assert.equal(s.communities.length, 2);
  assert.equal(s.channels.find(c => c.id === s.active).community, s.community);
  const extra = addChannel(s, 'design-studio');
  assert.equal(selectCommunity(extra, 'home').community, 'home');
});
test('replies and pins refer to existing messages', () => {
  const s = addReply(initialState(), 'm1', 'Thanks');
  assert.equal(s.messages.at(-1).replyTo, 'm1');
  assert.equal(togglePin(s, 'm1').messages[0].pinned, true);
  assert.throws(() => addReply(s, 'missing', 'Hello'));
});
test('branding configuration is normalized', () => {
  const config = parseBrandConfig({ brand:' Atlas ', accent:'#123abc', theme:'light', language:'ar' });
  assert.equal(config.brand, 'Atlas');
  assert.equal(config.themeTokens.background,'#f5f6fb');
  const imported=parseBrandConfig({brand:'Orbit',accent:'#123ABC',theme:'dark',language:'en',themeTokens:{background:'#101522',shape:'round',motion:'lively'}});
  assert.equal(imported.accent,'#123abc');
  assert.equal(imported.themeTokens.background,'#101522');
  assert.equal(imported.themeTokens.shape,'round');
  assert.equal(imported.themeTokens.motion,'lively');
  assert.throws(()=>parseBrandConfig({brand:'Bad',accent:'#123abc',theme:'dark',language:'en',themeTokens:{background:'url(javascript:alert(1))'}}));
  assert.throws(() => parseBrandConfig({ brand:'' }));
});
test('theme manifests keep the editable color, shape and motion tokens',()=>{
  const theme=parseThemeManifest({name:'Orbit',version:'1.0.0',accent:'#123ABC',mode:'dark',background:'#101522',panel:'#171e2e',bubble:'#232c41',border:'#35405b',shape:'round',motion:'lively'});
  assert.deepEqual([theme.accent,theme.background,theme.shape,theme.motion],['#123abc','#101522','round','lively']);
  assert.throws(()=>parseThemeManifest({name:'Bad',version:'1.0.0',accent:'#123abc',mode:'dark',shape:'giant'}));
});
test('local server serves application files', async () => {
  const server = createAppServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const base = 'http://127.0.0.1:' + server.address().port;
    const page = await fetch(base);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /NEXUS Workspace/);
    for (const file of ['/app.js', '/core.js', '/style.css']) {
      assert.equal((await fetch(base + file)).status, 200);
    }
    assert.equal((await fetch(base + '/missing')).status, 404);
  } finally { await new Promise(resolve => server.close(resolve)); }
});
