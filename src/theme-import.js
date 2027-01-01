import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { request as httpsRequest } from 'node:https';

const MAX_HTML = 512 * 1024;
const MAX_CSS = 256 * 1024;

export function parsePublicSiteUrl(value) {
  if (typeof value !== 'string' || value.length > 2048) throw new Error('Enter a public HTTPS website URL.');
  let url;
  try { url = new URL(value); } catch { throw new Error('Enter a valid public HTTPS website URL.'); }
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (url.protocol !== 'https:' || !host || isIP(host) || url.username || url.password ||
      (url.port && url.port !== '443') || host === 'localhost' || host.endsWith('.localhost') ||
      host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error('Only public HTTPS website URLs can be imported.');
  }
  url.hash = '';
  return url;
}

export function isPublicIpv4(address) {
  const parts = address.split('.').map(Number);
  if (parts.length !== 4 || parts.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  const [a,b,c] = parts;
  return !(a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 168 || (b === 0 && c === 0) || (b === 0 && c === 2))) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
    (a === 203 && b === 0 && c === 113));
}

async function resolvePublicIpv4(host) {
  const records = await lookup(host, { all: true, verbatim: true });
  if (!records.length || records.some(record => record.family === 4 && !isPublicIpv4(record.address))) {
    throw new Error('The website host did not resolve to a public address.');
  }
  const addresses = records.filter(record => record.family === 4 && isPublicIpv4(record.address));
  if (!addresses.length) throw new Error('The website host has no public IPv4 address.');
  return addresses;
}

async function readPublicText(url, { maxBytes, contentType }) {
  const addresses = await resolvePublicIpv4(url.hostname);
  return new Promise((resolve, reject) => {
    const req = httpsRequest({
      protocol: 'https:', hostname: url.hostname, port: 443,
      path: url.pathname + url.search, method: 'GET', servername: url.hostname,
      headers: { accept: contentType, 'accept-encoding': 'identity', 'user-agent': 'NEXUS Theme Studio/1.0' },
      lookup: (_host, options, callback) => options?.all
        ? callback(null, addresses.map(({address}) => ({address, family:4})))
        : callback(null, addresses[0].address, 4),
    }, response => {
      if (response.statusCode !== 200) {
        response.resume(); reject(new Error('The website did not return a public page.')); return;
      }
      if (!String(response.headers['content-type'] || '').toLowerCase().includes(contentType.split(';')[0])) {
        response.resume(); reject(new Error('The website returned an unsupported file type.')); return;
      }
      const chunks=[]; let bytes=0;
      response.on('data', chunk => {
        bytes+=chunk.length;
        if (bytes>maxBytes) { req.destroy(new Error('The website page is too large to import.')); return; }
        chunks.push(chunk);
      });
      response.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      response.on('error', reject);
    });
    req.setTimeout(6000, () => req.destroy(new Error('The website took too long to respond.')));
    req.on('error', reject); req.end();
  });
}

function attribute(tag, name) {
  const escaped=name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const match=tag.match(new RegExp(`\\b${escaped}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,'i'));
  return (match?.[1] ?? match?.[2] ?? match?.[3] ?? '').replace(/&amp;/gi,'&').trim();
}

function toHex(value) {
  const text=value.trim();
  const hex=text.match(/^#([\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i);
  if (hex) {
    const digits=hex[1].slice(0,6);
    return '#'+(digits.length===3?[...digits].map(x=>x+x).join(''):digits).toLowerCase();
  }
  const rgb=text.match(/^rgba?\(([^)]+)\)$/i);
  if (rgb) {
    const channels=rgb[1].replace(/\s*\/\s*[^,]+$/,'').split(/[\s,]+/).slice(0,3);
    if (channels.length!==3) return null;
    const values=channels.map(channel=>channel.endsWith('%')
      ? Math.round(parseFloat(channel)*2.55) : Math.round(Number(channel)));
    if (values.some(n=>!Number.isFinite(n)||n<0||n>255)) return null;
    return '#'+values.map(n=>n.toString(16).padStart(2,'0')).join('');
  }
  return null;
}

function colorsIn(value) {
  const matches=value.match(/#[\da-f]{3,8}\b|rgba?\([^)]+\)/gi) || [];
  return matches.map(toHex).filter(Boolean);
}

function luminance(hex) {
  const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
  const linear=rgb.map(x=>x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4);
  return linear[0]*0.2126+linear[1]*0.7152+linear[2]*0.0722;
}

export function extractDesignTokens(sources, metaColor='') {
  const accent=[], backgrounds=[], panels=[], bubbles=[], borders=[], all=[];
  let radii=[], hasTransition=false, hasAnimation=false;
  for (const css of sources) {
    for (const match of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const selector=match[1].toLowerCase(), body=match[2];
      for (const declaration of body.split(';')) {
        const index=declaration.indexOf(':'); if (index<1) continue;
        const property=declaration.slice(0,index).trim().toLowerCase();
        const value=declaration.slice(index+1).trim();
        if (property==='border-radius') {
          const radius=value.match(/^(\d+(?:\.\d+)?)\s*(px|rem)?/i);
          if (radius) radii.push(radius[2]?.toLowerCase()==='rem'?Number(radius[1])*16:Number(radius[1]));
        }
        if (property==='transition' && !/none\b/i.test(value)) hasTransition=true;
        if (property==='animation' && !/none\b/i.test(value)) hasAnimation=true;
        const found=colorsIn(value); all.push(...found);
        for (const color of found) {
          if (/accent|primary|brand|interactive|link|button|action/i.test(property+' '+selector)) accent.push(color);
          if (/^(?:--[^:]*?(?:bg|background|surface)|background(?:-color)?)$/.test(property) &&
              /(?:^|[ ,])(?:html|body|:root|#root|\.app|\.shell)\b/i.test(selector)) backgrounds.push(color);
          if (/surface|panel|sidebar|card|composer|menu/i.test(property+' '+selector) && /background|surface|panel/i.test(property)) panels.push(color);
          if (/bubble|compose|message/i.test(property+' '+selector) && /background|bubble/i.test(property)) bubbles.push(color);
          if (/border|--line\b/.test(property)) borders.push(color);
        }
      }
    }
  }
  const unique=list=>[...new Set(list)];
  const meta=toHex(metaColor);
  const background=unique(backgrounds)[0] || (all.length?unique(all).sort((a,b)=>luminance(a)-luminance(b))[Math.floor(unique(all).length/2)]:null);
  if (!meta && !background && !all.length) throw new Error('No usable colors were found on that site.');
  const mode=background && luminance(background)<0.35?'dark':'light';
  const nonNeutral=unique(all).filter(color=>{
    const channels=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
    return Math.max(...channels)-Math.min(...channels)>34 && luminance(color)>0.06 && luminance(color)<0.9;
  });
  const accentColor=meta || unique(accent).find(color=>nonNeutral.includes(color)) || nonNeutral[0] || '#8274f5';
  const radius=radii.filter(Number.isFinite).sort((a,b)=>a-b);
  const middle=radius.length?radius[Math.floor(radius.length/2)]:14;
  return {
    accent:accentColor,
    mode,
    background:background || (mode==='dark'?'#11131b':'#f5f6fb'),
    panel:unique(panels)[0] || (mode==='dark'?'#191c27':'#ffffff'),
    bubble:unique(bubbles)[0] || unique(panels)[1] || (mode==='dark'?'#222633':'#e9eaf5'),
    border:unique(borders)[0] || (mode==='dark'?'#2c303e':'#d8dbe8'),
    shape:middle>=22?'round':middle<=9?'square':'soft',
    motion:hasAnimation?'lively':hasTransition?'subtle':'off',
  };
}

export async function importThemeFromUrl(value, { getText=readPublicText }={}) {
  const url=parsePublicSiteUrl(value);
  const html=await getText(url,{maxBytes:MAX_HTML,contentType:'text/html'});
  const styles=[];
  for (const match of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi)) styles.push(match[1]);
  for (const match of html.matchAll(/\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) styles.push(`:root{${match[1]??match[2]}}`);
  const themeColorTag=[...html.matchAll(/<meta\b[^>]*>/gi)].find(([tag])=>attribute(tag,'name').toLowerCase()==='theme-color');
  const metaColor=themeColorTag?attribute(themeColorTag[0],'content'):'';
  const linked=[];
  for (const match of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag=match[0];
    if (!/\bstylesheet\b/i.test(attribute(tag,'rel'))) continue;
    const href=attribute(tag,'href'); if (!href || linked.length>=4) continue;
    try {
      const stylesheet=new URL(href,url);
      if (stylesheet.origin!==url.origin || stylesheet.protocol!=='https:') continue;
      linked.push(stylesheet);
    } catch {}
  }
  for (const stylesheet of linked) {
    try { styles.push(await getText(stylesheet,{maxBytes:MAX_CSS,contentType:'text/css'})); } catch {}
  }
  const title=html.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i)?.[1]
    ?.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
  const tokens=extractDesignTokens(styles,metaColor);
  return {name:(title || url.hostname).slice(0,40),version:'1.0.0',description:`Color and motion cues imported from ${url.hostname}`,
    author:'Site import',...tokens};
}
