export function emptyMusic() {
  return { queue: [], playing: false, offset: 0, startedAt: null };
}

export function updateMusic(previous, command, findAudio, now = Date.now()) {
  const state = { ...previous, queue: [...previous.queue] };
  const elapsed = () => state.offset + (state.playing && state.startedAt != null
    ? Math.max(0, now - state.startedAt) / 1000 : 0);
  switch (command.type) {
    case 'music-add': {
      const track = findAudio(command.id);
      if (!track) throw new Error('Shared audio not found.');
      if (state.queue.length >= 100) throw new Error('The music queue is full.');
      state.queue.push(track);
      break;
    }
    case 'music-play':
      if (state.queue.length && !state.playing) {
        state.playing = true; state.startedAt = now;
      }
      break;
    case 'music-pause':
      state.offset = elapsed(); state.playing = false; state.startedAt = null;
      break;
    case 'music-next':
      if (command.startedAt != null && command.startedAt !== state.startedAt) break;
      state.queue.shift(); state.offset = 0;
      state.playing = state.playing && state.queue.length > 0;
      state.startedAt = state.playing ? now : null;
      break;
    case 'music-remove': {
      const index = Number(command.index);
      if (!Number.isInteger(index) || index < 0 || index >= state.queue.length) break;
      state.queue.splice(index, 1);
      if (index === 0) {
        state.offset = 0;
        state.playing = state.playing && state.queue.length > 0;
        state.startedAt = state.playing ? now : null;
      }
      break;
    }
    default: throw new Error('Unknown music operation.');
  }
  return state;
}
