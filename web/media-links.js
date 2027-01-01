const YOUTUBE_HOSTS = new Set([
  'youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com',
  'youtu.be', 'youtube-nocookie.com', 'www.youtube-nocookie.com'
]);
const SPOTIFY_HOSTS = new Set(['open.spotify.com', 'www.open.spotify.com']);

export function parseMediaLink(value) {
  let url;
  try { url = new URL(value); } catch { return null; }
  if (!['http:', 'https:'].includes(url.protocol)) return null;
  const host = url.hostname.toLowerCase().replace(/\.$/, '');

  if (YOUTUBE_HOSTS.has(host)) {
    let videoId = '';
    const segments = url.pathname.split('/').filter(Boolean);
    if (host === 'youtu.be') videoId = segments[0] || '';
    else if (segments[0] === 'watch') videoId = url.searchParams.get('v') || '';
    else if (['shorts', 'live', 'embed'].includes(segments[0])) videoId = segments[1] || '';
    const playlistId = url.searchParams.get('list') || '';
    if (/^[\w-]{11}$/.test(videoId)) {
      const embed = new URL(`https://www.youtube-nocookie.com/embed/${videoId}`);
      if (/^[\w-]{10,100}$/.test(playlistId)) embed.searchParams.set('list', playlistId);
      embed.searchParams.set('playsinline', '1');
      embed.searchParams.set('rel', '0');
      return { provider: 'YouTube', title: 'YouTube player', src: embed.href, ratio: 'video' };
    }
    if (segments[0] === 'playlist' && /^[\w-]{10,100}$/.test(playlistId)) {
      const embed = new URL('https://www.youtube-nocookie.com/embed/videoseries');
      embed.searchParams.set('list', playlistId);
      embed.searchParams.set('playsinline', '1');
      return { provider: 'YouTube', title: 'YouTube playlist player', src: embed.href, ratio: 'video' };
    }
    return null;
  }

  if (SPOTIFY_HOSTS.has(host)) {
    const segments = url.pathname.split('/').filter(Boolean);
    if (segments[0] === 'embed') segments.shift();
    if (/^intl-[a-z]{2}(?:-[a-z]{2})?$/i.test(segments[0] || '')) segments.shift();
    const [type, id] = segments;
    if (!['track', 'album', 'playlist', 'artist', 'show', 'episode'].includes(type) || !/^[a-z\d]{22}$/i.test(id || '')) return null;
    const embed = new URL(`https://open.spotify.com/embed/${type}/${id}`);
    return {
      provider: 'Spotify',
      title: `Spotify ${type} player`,
      src: embed.href,
      ratio: ['track', 'episode'].includes(type) ? 'compact' : 'wide'
    };
  }
  if (host === 'spotify.link' && url.pathname.length > 1) {
    return { provider: 'Spotify', title: 'Open Spotify player', src: url.href, ratio: 'external', external: true };
  }
  return null;
}

export function findMediaLink(text) {
  const links = String(text || '').match(/https?:\/\/[^\s<>"'`]+/gi) || [];
  for (const link of links) {
    const media = parseMediaLink(link.replace(/[\])},.!?;:]+$/, ''));
    if (media) return media;
  }
  return null;
}
