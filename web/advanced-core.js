export const PANEL_TYPES = ['chat','inbox','music','people','moments','events','miniapps'];
export const MODULES = ['chat','inbox','music','people','moments','events','workspaceOS'];

export function defaultConfig() {
  return {
    format:'nexus.config', schemaVersion:2,
    application:{id:'nexus.workspace', version:'0.6.0-dev'},
    compatibility:{min:'0.5.0',max:'0.6.0'},
    branding:{name:'NEXUS', language:'en'},
    theme:{mode:'dark',accent:'#8274f5',background:'#11131b',panel:'#191c27',bubble:'#222633',border:'#2c303e',shape:'soft',motion:'subtle'},
    modules:[...MODULES], plugins:[],
    api:{endpoints:{workspace:'/api/workspace'}},
    integrations:[], flags:{workspaceOS:true}
  };
}

function text(value, label, max) {
  if(typeof value!=='string' || !value.trim() || value.trim().length>max)
    throw new Error(label+' must contain 1–'+max+' characters.');
  return value.trim();
}
function list(value, label, max=100) {
  if(!Array.isArray(value) || value.length>max) throw new Error(label+' must be a list.');
  return value;
}
export function validateConfig(input) {
  if(!input || typeof input!=='object' || Array.isArray(input)) throw new Error('Expected a configuration object.');
  let v=input;
  if(v.schemaVersion===1 || (!v.format && typeof v.brand==='string')) {
    const d=defaultConfig();
    v={...d,branding:{name:v.brand,language:v.language || 'en'},
      theme:{mode:v.theme || 'dark',accent:v.accent || '#8274f5'}};
  }
  if(v.format!=='nexus.config' || v.schemaVersion!==2) throw new Error('Unsupported configuration version.');
  const name=text(v.branding?.name,'Brand name',24);
  const language=v.branding?.language;
  if(!['en','ar'].includes(language)) throw new Error('Unsupported language.');
  const mode=v.theme?.mode, accent=v.theme?.accent;
  if(!['dark','light'].includes(mode) || !/^#[0-9a-f]{6}$/i.test(accent)) throw new Error('Invalid theme.');
  const themeDefaults=mode==='dark'
    ? {background:'#11131b',panel:'#191c27',bubble:'#222633',border:'#2c303e'}
    : {background:'#f5f6fb',panel:'#ffffff',bubble:'#e9eaf5',border:'#d8dbe8'};
  const theme={mode,accent:accent.toLowerCase(),shape:v.theme.shape || 'soft',motion:v.theme.motion || 'subtle'};
  if(!['square','soft','round'].includes(theme.shape) || !['off','subtle','lively'].includes(theme.motion))
    throw new Error('Invalid theme style.');
  for(const key of Object.keys(themeDefaults)) {
    const color=v.theme[key] ?? themeDefaults[key];
    if(!/^#[0-9a-f]{6}$/i.test(color)) throw new Error('Invalid theme color.');
    theme[key]=color.toLowerCase();
  }
  const modules=[...new Set(list(v.modules,'Modules',32))];
  if(modules.some(x=>!MODULES.includes(x))) throw new Error('Unknown module.');
  if(!modules.includes('chat')) throw new Error('Chat is required.');
  const plugins=list(v.plugins,'Plugins').map(p=>({
    id:text(p?.id,'Plugin ID',80), version:text(p?.version,'Plugin version',32)
  }));
  const integrations=list(v.integrations,'Integrations').map(i=>({
    id:text(i?.id,'Integration ID',80), label:text(i?.label,'Integration label',80)
  }));
  const endpoints={};
  if(!v.api?.endpoints || typeof v.api.endpoints!=='object' || Array.isArray(v.api.endpoints))
    throw new Error('Invalid API endpoints.');
  for(const [key,value] of Object.entries(v.api.endpoints)) {
    if(!/^[a-z][a-z0-9_-]{0,39}$/i.test(key)) throw new Error('Invalid endpoint name.');
    endpoints[key]=text(value,'Endpoint',300);
  }
  const flags={};
  if(!v.flags || typeof v.flags!=='object' || Array.isArray(v.flags)) throw new Error('Invalid flags.');
  for(const [key,value] of Object.entries(v.flags)) {
    if(!/^[a-z][a-z0-9_-]{0,39}$/i.test(key) || typeof value!=='boolean') throw new Error('Invalid feature flag.');
    flags[key]=value;
  }
  const compatibility=v.compatibility || {min:'0.5.0',max:'0.6.0'};
  const versionParts=value=>{
    if(typeof value!=='string' || !/^\d+\.\d+\.\d+$/.test(value))throw new Error('Invalid compatibility version.');
    return value.split('.').map(Number);
  };
  const min=versionParts(compatibility.min), max=versionParts(compatibility.max);
  const compare=(a,b)=>a[0]-b[0] || a[1]-b[1] || a[2]-b[2];
  if(compare(min,max)>0)throw new Error('Invalid compatibility range.');
  return {format:'nexus.config',schemaVersion:2,
    application:{id:text(v.application?.id,'Application ID',80),version:text(v.application?.version,'Application version',32)},
    compatibility:{min:compatibility.min,max:compatibility.max},branding:{name,language},theme,modules,plugins,api:{endpoints},integrations,flags};
}
export function makeMoment(command, now=Date.now(), id=globalThis.crypto.randomUUID()) {
  const hours=Number(command.hours ?? 24);
  if(!Number.isFinite(hours) || hours<1 || hours>72) throw new Error('Duration must be 1–72 hours.');
  return {id,community:text(command.community || 'home','Community',80),
    author:text(command.name || 'Guest','Name',40),text:text(command.text,'Moment',1000),
    createdAt:now,expiresAt:now+Math.round(hours*3600000)};
}
export function makeEvent(command, now=Date.now(), id=globalThis.crypto.randomUUID()) {
  const start=Date.parse(command.start), end=Date.parse(command.end);
  if(!Number.isFinite(start) || !Number.isFinite(end) || end<=start) throw new Error('End must be after start.');
  return {id,community:text(command.community || 'home','Community',80),title:text(command.title,'Event title',100),
    description:String(command.description || '').trim().slice(0,1000),start,end,createdAt:now};
}
export function normalizeLayout(value) {
  if(!value || typeof value!=='object') throw new Error('Invalid layout.');
  const name=text(value.name,'Preset name',60);
  const panels=list(value.panels,'Panels',12).map(p=>{
    if(!PANEL_TYPES.includes(p.type)) throw new Error('Unknown panel type.');
    const clamp=(n,min,max)=>Math.min(max,Math.max(min,Number.isFinite(Number(n))?Number(n):min));
    return {type:p.type,x:clamp(p.x,0,3000),y:clamp(p.y,0,2000),width:clamp(p.width,240,1200),height:clamp(p.height,180,900)};
  });
  return {name,panels};
}
export function searchWorkspace(messages, options={}) {
  const terms=String(options.q || '').toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
  const limit=Math.min(200,Math.max(1,Number(options.limit) || 50));
  const before=options.before ? Date.parse(options.before) : Infinity;
  const after=options.after ? Date.parse(options.after) : -Infinity;
  if(Number.isNaN(before) || Number.isNaN(after)) throw new Error('Invalid search date.');
  return messages.filter(m=>{
    const hay=(m.text+' '+m.author).toLocaleLowerCase(), time=Date.parse(m.time);
    return terms.every(t=>hay.includes(t)) &&
      (!options.channel || m.channel===options.channel) &&
      (!options.author || m.author.toLocaleLowerCase().includes(String(options.author).toLocaleLowerCase())) &&
      (!options.pinned || !!m.pinned) &&
      (!options.attachments || !!m.attachments?.length) &&
      time>=after && time<=before;
  }).sort((a,b)=>Date.parse(b.time)-Date.parse(a.time)).slice(0,limit);
}
export function summarizeWorkspace(messages, limit=5) {
  const stop=new Set(['the','and','that','this','with','from','have','for','are','was','you','your','من','في','على','إلى','هذا','هذه','مع','عن','أن']);
  const candidates=messages.filter(m=>typeof m.text==='string' && m.text.trim()).map(m=>{
    const excerpt=m.text.trim().split(/(?<=[.!?؟])\s+|\n+/)[0].slice(0,350);
    const words=[...new Set(excerpt.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || [])].filter(w=>!stop.has(w));
    return {id:m.id,author:m.author,excerpt,words};
  });
  const frequency=new Map();
  for(const c of candidates)for(const w of c.words)frequency.set(w,(frequency.get(w)||0)+1);
  const ranked=candidates.map((c,i)=>({...c,index:i,score:c.words.reduce((n,w)=>n+(frequency.get(w)||0),0)/Math.sqrt(c.words.length||1)}))
    .sort((a,b)=>b.score-a.score || b.index-a.index);
  return ranked.slice(0,Math.max(1,Math.min(10,limit))).sort((a,b)=>a.index-b.index)
    .map(({id,author,excerpt})=>({id,author,excerpt}));
}
