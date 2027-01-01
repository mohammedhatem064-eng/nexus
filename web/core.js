export const makeId = () => globalThis.crypto.randomUUID();
export function parseBotManifest(value) {
  if(!value || typeof value.name!=='string' || !value.name.trim() || value.name.trim().length>40 ||
    !/^\d+\.\d+\.\d+$/.test(value.version) || !/^\/[a-z][a-z0-9_-]{0,24}$/.test(value.trigger) ||
    typeof value.response!=='string' || !value.response.trim() || value.response.length>2000)
    throw new Error('Enter a name, version, slash command and response.');
  return {id:typeof value.id==='string' && value.id ? value.id.slice(0,80) : makeId(),
    name:value.name.trim(),version:value.version,trigger:value.trigger,response:value.response.trim(),
    description:String(value.description || '').slice(0,240),author:String(value.author || 'Guest').slice(0,40)};
}
export function parseThemeManifest(value) {
  if (!value || typeof value.name !== 'string' || !value.name.trim() || value.name.trim().length > 40 ||
      !/^\d+\.\d+\.\d+$/.test(value.version) || !/^#[0-9a-f]{6}$/i.test(value.accent) ||
      !['dark','light'].includes(value.mode)) throw new Error('Enter a name, version, accent and theme mode.');
  const defaults=value.mode==='dark'
    ? {background:'#11131b',panel:'#191c27',bubble:'#222633',border:'#2c303e'}
    : {background:'#f5f6fb',panel:'#ffffff',bubble:'#e9eaf5',border:'#d8dbe8'};
  const tokens={};
  for(const key of Object.keys(defaults)) {
    const color=value[key] ?? defaults[key];
    if(!/^#[0-9a-f]{6}$/i.test(color)) throw new Error('Theme colors must be six-digit hex colors.');
    tokens[key]=color.toLowerCase();
  }
  const shape=value.shape ?? 'soft', motion=value.motion ?? 'subtle';
  if(!['square','soft','round'].includes(shape) || !['off','subtle','lively'].includes(motion))
    throw new Error('Choose a supported shape and motion style.');
  return { id: typeof value.id === 'string' && value.id ? value.id.slice(0,80) : makeId(),
    name:value.name.trim(), version:value.version, accent:value.accent.toLowerCase(), mode:value.mode,
    ...tokens,shape,motion,
    description:String(value.description || '').trim().slice(0,240), author:String(value.author || 'Guest').trim().slice(0,40) };
}
export function parseBrandConfig(value) {
  if (!value || typeof value.brand !== 'string' || !value.brand.trim() || value.brand.trim().length > 24 ||
      !/^#[0-9a-f]{6}$/i.test(value.accent) || !['dark','light'].includes(value.theme) ||
      !['en','ar'].includes(value.language)) throw new Error('Invalid branding configuration.');
  const defaults=value.theme==='dark'
    ? {background:'#11131b',panel:'#191c27',bubble:'#222633',border:'#2c303e',shape:'soft',motion:'subtle'}
    : {background:'#f5f6fb',panel:'#ffffff',bubble:'#e9eaf5',border:'#d8dbe8',shape:'soft',motion:'subtle'};
  const source=value.themeTokens && typeof value.themeTokens==='object' && !Array.isArray(value.themeTokens)
    ? value.themeTokens : {};
  const themeTokens={...defaults};
  for(const key of ['background','panel','bubble','border']) {
    const color=source[key] ?? defaults[key];
    if(typeof color!=='string' || !/^#[0-9a-f]{6}$/i.test(color)) throw new Error('Invalid theme color.');
    themeTokens[key]=color.toLowerCase();
  }
  themeTokens.shape=source.shape ?? defaults.shape;
  themeTokens.motion=source.motion ?? defaults.motion;
  if(!['square','soft','round'].includes(themeTokens.shape) || !['off','subtle','lively'].includes(themeTokens.motion))
    throw new Error('Invalid theme style.');
  return { brand: value.brand.trim(), accent: value.accent.toLowerCase(), theme: value.theme,
    language: value.language, themeTokens };
}
export function initialState() {
  return {
    version: 1, active: 'general', community: 'home',
    communities: [{ id: 'home', name: 'NEXUS Studio' }],
    theme: 'dark', language: 'en', brand: 'NEXUS', accent: '#8274f5',
    themeTokens:{background:'#11131b',panel:'#191c27',bubble:'#222633',border:'#2c303e',shape:'soft',motion:'subtle'},
    channels: [
      { id: 'announcements', name: 'announcements', kind: 'text' },
      { id: 'general', name: 'general', kind: 'text' },
      { id: 'design', name: 'design-studio', kind: 'text' },
      { id: 'dev', name: 'developers', kind: 'text' },
      { id: 'lounge', name: 'Lounge', kind: 'voice' },
    ],
    messages: [
      { id: 'm1', channel: 'general', author: 'Maya Chen', text: 'Welcome to the NEXUS workspace! This is our space to share ideas, build together, and keep the conversation going.', time: '2026-01-12T09:15:00' },
      { id: 'm2', channel: 'general', author: 'Ethan Brooks', text: 'The new workspace looks great. I’ve added a design studio channel for feedback and inspiration.', time: '2026-01-12T09:18:00' },
      { id: 'm3', channel: 'general', author: 'Amira Hassan', text: 'Love it! I’ll share a few concepts there later today ✨', time: '2026-01-12T09:21:00' },
      { id: 'm4', channel: 'general', author: 'Maya Chen', text: 'Perfect. Feel free to start a thread or react to any message.', time: '2026-01-12T09:24:00' },
    ], reactions: {},
    themes: [
      {id:'dusk',name:'Dusk',version:'1.0.0',accent:'#8274f5',mode:'dark',background:'#11131b',panel:'#191c27',bubble:'#222633',border:'#2c303e',shape:'soft',motion:'subtle',description:'Violet accents for dark workspaces.',author:'NEXUS'},
      {id:'glacier',name:'Glacier',version:'1.0.0',accent:'#2589a8',mode:'light',background:'#f5f8fc',panel:'#ffffff',bubble:'#eaf0f7',border:'#d5deea',shape:'round',motion:'subtle',description:'Cool blue accents for light workspaces.',author:'NEXUS'},
      {id:'orbit',name:'Orbit',version:'1.0.0',accent:'#7588ff',mode:'dark',background:'#101522',panel:'#171e2e',bubble:'#232c41',border:'#35405b',shape:'round',motion:'lively',description:'A deep space look with animated focus rings.',author:'NEXUS'},
      {id:'meadow',name:'Meadow',version:'1.0.0',accent:'#318b68',mode:'light',background:'#edf5ef',panel:'#f8fcf8',bubble:'#e2eee6',border:'#cbdccf',shape:'soft',motion:'subtle',description:'Soft greens and calm surfaces.',author:'NEXUS'},
      {id:'ember',name:'Ember',version:'1.0.0',accent:'#e98252',mode:'dark',background:'#191311',panel:'#241b19',bubble:'#332421',border:'#4d3530',shape:'square',motion:'lively',description:'Warm orange accents with sharper edges.',author:'NEXUS'},
      {id:'blossom',name:'Blossom',version:'1.0.0',accent:'#d95d95',mode:'light',background:'#faf2f7',panel:'#fffaff',bubble:'#f5e6ef',border:'#ead2df',shape:'round',motion:'subtle',description:'Rose colors and extra-rounded panels.',author:'NEXUS'}
    ], bots:[], installedBots:[],
  };
}
export function addChannel(state, name, kind = 'text') {
  name = name.trim().replace(/^#/, '').trim();
  if (!name || name.length > 40 || !['text', 'voice'].includes(kind)) throw new Error('Enter a channel name of 1–40 characters.');
  if (state.channels.some(c => (c.community || 'home') === (state.community || 'home') && c.name.toLowerCase() === name.toLowerCase())) throw new Error('That channel already exists.');
  const channel = { id: makeId(), name, kind, community: state.community || 'home' };
  return { ...state, channels: [...state.channels, channel], active: channel.id };
}
export function addCommunity(state, name) {
  name = name.trim();
  if (!name || name.length > 40) throw new Error('Enter a community name of 1–40 characters.');
  const id = makeId(), channel = { id: makeId(), name: 'general', kind: 'text', community: id };
  return { ...state, communities: [...(state.communities || [{ id: 'home', name: 'NEXUS Studio' }]), { id, name }],
    channels: [...state.channels, channel], community: id, active: channel.id };
}
export function selectCommunity(state, id) {
  if (!(state.communities || []).some(c => c.id === id)) return state;
  const first = state.channels.find(c => (c.community || 'home') === id && c.kind === 'text');
  return first ? { ...state, community: id, active: first.id } : state;
}
export function togglePin(state, id) {
  return { ...state, messages: state.messages.map(m => m.id === id ? { ...m, pinned: !m.pinned } : m) };
}
export function toggleSavedMessage(ids, id) {
  return ids.includes(id) ? ids.filter(value => value !== id) : [...ids, id];
}
export function addReply(state, parentId, text) {
  const parent = state.messages.find(m => m.id === parentId && m.channel === state.active);
  if (!parent) throw new Error('Message not found.');
  const next = addMessage(state, text);
  next.messages[next.messages.length - 1].replyTo = parentId;
  return next;
}
export function addMessage(state, text, attachments = []) {
  text = text.trim();
  if ((!text && !attachments.length) || text.length > 4000) throw new Error('Enter a message or attach a file.');
  if (!state.channels.some(c => c.id === state.active && c.kind === 'text')) throw new Error('Select a text channel.');
  return { ...state, messages: [...state.messages, { id: makeId(), channel: state.active, author: 'You', text, ...(attachments.length ? {attachments} : {}), time: new Date().toISOString() }] };
}
export function toggleReaction(state, id) {
  if (!state.messages.some(m => m.id === id)) return state;
  return { ...state, reactions: { ...state.reactions, [id]: !state.reactions[id] } };
}
