import test from 'node:test';
import assert from 'node:assert/strict';
import { MusicPlayer } from '../web/music.js';
import { createStore } from '../src/store.js';
import { emptyMusic, updateMusic } from '../src/music.js';
import { findMediaLink, parseMediaLink } from '../web/media-links.js';

class FakeAudio {
  paused = true;
  addEventListener() {}
  play() { this.paused = false; return Promise.resolve(); }
  pause() { this.paused = true; }
  removeAttribute() { this.src = ''; }
  load() {}
}

test('music queue selects, advances, loops and removes tracks', () => {
  const previous = globalThis.Audio;
  globalThis.Audio = FakeAudio;
  try {
    const player = new MusicPlayer();
    player.add('first', 'First');
    player.add('second', 'Second');
    assert.equal(player.index, 0);
    player.toggle();
    assert.equal(player.audio.paused, false);
    player.next();
    assert.equal(player.index, 1);
    player.loop = true;
    player.next();
    assert.equal(player.index, 0);
    player.remove(0);
    assert.equal(player.audio.src, 'second');
    player.remove(0);
    assert.equal(player.index, -1);
    assert.equal(player.queue.length, 0);
  } finally { globalThis.Audio = previous; }
});

test('shared playback tracks elapsed time and ignores stale track completion', () => {
  const find = id => ({ id, name: id });
  let state = updateMusic(emptyMusic(), {type:'music-add', id:'a'}, find, 1000);
  state = updateMusic(state, {type:'music-add', id:'b'}, find, 1000);
  state = updateMusic(state, {type:'music-play'}, find, 2000);
  const paused = updateMusic(state, {type:'music-pause'}, find, 5500);
  assert.equal(paused.offset, 3.5);
  assert.equal(paused.playing, false);
  state = updateMusic(state, {type:'music-next', startedAt:2000}, find, 6000);
  assert.equal(state.queue[0].id, 'b');
  assert.equal(updateMusic(state, {type:'music-next', startedAt:2000}, find, 6001).queue[0].id, 'b');
});

test('shared queue persists with workspace data', () => {
  const store = createStore();
  try {
    const audio = store.upload({name:'sample.wav', mime:'audio/wav', content:Buffer.from('sample').toString('base64')});
    store.apply({type:'message', channel:'general', community:'home', name:'Guest', text:'Audio', attachments:[audio.id]});
    store.apply({type:'music-add', id:audio.id});
    assert.equal(store.read().data.music.queue[0].name, 'sample.wav');
    assert.equal(store.apply({type:'music-play'}).data.music.playing, true);
    assert.throws(() => store.apply({type:'music-add', id:'missing'}));
  } finally { store.close(); }
});

test('YouTube music and video links become official privacy-enhanced embeds', () => {
  const short = parseMediaLink('https://youtu.be/dQw4w9WgXcQ?t=10');
  assert.equal(short.provider, 'YouTube');
  assert.match(short.src, /^https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ/);
  const music = parseMediaLink('https://music.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(music.ratio, 'video');
  const playlist = parseMediaLink('https://www.youtube.com/playlist?list=PL1234567890');
  assert.match(playlist.src, /embed\/videoseries\?list=PL1234567890/);
});

test('Spotify track links and links inside message text are embedded safely', () => {
  const track = parseMediaLink('https://open.spotify.com/intl-en/track/1234567890123456789012?si=abc');
  assert.equal(track.provider, 'Spotify');
  assert.equal(track.src, 'https://open.spotify.com/embed/track/1234567890123456789012');
  const media = findMediaLink('اسمع دي https://open.spotify.com/track/1234567890123456789012).');
  assert.equal(media?.provider, 'Spotify');
  assert.equal(media?.src, track.src);
  assert.equal(media?.ratio, 'compact');
  assert.equal(parseMediaLink('https://spotify.link/abc123').external, true);
});

test('untrusted and malformed URLs never become embedded media', () => {
  assert.equal(parseMediaLink('https://youtube.com.attacker.example/watch?v=dQw4w9WgXcQ'), null);
  assert.equal(parseMediaLink('javascript:alert(1)'), null);
  assert.equal(parseMediaLink('https://www.youtube.com/watch?v=short'), null);
  assert.equal(parseMediaLink('https://open.spotify.com/track/not-a-spotify-id'), null);
  assert.equal(findMediaLink('ordinary message with no media'), null);
});
