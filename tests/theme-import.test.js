import test from 'node:test';
import assert from 'node:assert/strict';
import { createAppServer } from '../src/server.js';
import { extractDesignTokens, importThemeFromUrl, isPublicIpv4, parsePublicSiteUrl } from '../src/theme-import.js';

test('site theme imports accept public HTTPS only and block local network targets', () => {
  assert.equal(parsePublicSiteUrl('https://example.com/design#section').href,'https://example.com/design');
  for (const url of [
    'http://example.com', 'https://localhost', 'https://printer.local',
    'https://127.0.0.1', 'https://10.0.0.7', 'https://user:secret@example.com',
    'https://example.com:8443'
  ]) assert.throws(()=>parsePublicSiteUrl(url));
  assert.equal(isPublicIpv4('8.8.8.8'),true);
  for (const address of ['127.0.0.1','10.1.2.3','172.20.1.2','192.168.1.1','169.254.2.3'])
    assert.equal(isPublicIpv4(address),false);
});

test('site CSS is reduced to validated colors, shape and movement tokens', () => {
  const theme=extractDesignTokens([
    ':root{--background:#101522;--panel:#171e2e;--bubble:#232c41;--brand:#7588ff;--line:#35405b;border-radius:24px}',
    'button.primary{background:rgb(117,136,255);border-color:#35405b;animation:glow 1s ease}'
  ],'#7588ff');
  assert.deepEqual(theme,{
    accent:'#7588ff',mode:'dark',background:'#101522',panel:'#171e2e',bubble:'#232c41',border:'#35405b',shape:'round',motion:'lively'
  });
});

test('site importer reads same-origin style sheets and returns a small theme manifest',async()=>{
  const requests=[];
  const theme=await importThemeFromUrl('https://example.com/home',{getText:async(url,options)=>{
    requests.push(url.href);
    if(url.pathname==='/home') return '<title>Example Studio</title><meta name="theme-color" content="#3159cc"><link rel="stylesheet" href="/assets/theme.css"><style>:root{--background:#101522;--panel:#171e2e;border-radius:12px}</style>';
    return ':root{--brand:#3159cc;--bubble:#232c41;--line:#35405b}button{transition:opacity .2s}';
  }});
  assert.deepEqual(requests,['https://example.com/home','https://example.com/assets/theme.css']);
  assert.equal(theme.name,'Example Studio');
  assert.equal(theme.accent,'#3159cc');
  assert.equal(theme.background,'#101522');
  assert.equal(theme.motion,'subtle');
  assert.equal(theme.shape,'soft');
});

test('theme import endpoint returns extracted tokens and respects API error handling',async()=>{
  const server=createAppServer({themeImporter:async url=>{
    if(url!=='https://example.com') throw new Error('Only public HTTPS website URLs can be imported.');
    return {name:'Example',accent:'#3159cc',mode:'dark',shape:'round',motion:'subtle'};
  }});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port;
  try {
    const ok=await fetch(base+'/api/themes/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:'https://example.com'})});
    assert.equal(ok.status,200);assert.equal((await ok.json()).theme.shape,'round');
    const limited=await fetch(base+'/api/themes/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:'https://example.com'})});
    assert.equal(limited.status,429);
  } finally { await new Promise(resolve=>server.close(resolve)); }
  const invalid=createAppServer({themeImporter:async()=>{throw new Error('Only public HTTPS website URLs can be imported.');}});
  await new Promise(resolve=>invalid.listen(0,'127.0.0.1',resolve));
  try {
    const bad=await fetch('http://127.0.0.1:'+invalid.address().port+'/api/themes/import',{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:'http://127.0.0.1'})
    });
    assert.equal(bad.status,400);assert.match((await bad.json()).error,/Only public HTTPS/);
  } finally { await new Promise(resolve=>invalid.close(resolve)); }
});
