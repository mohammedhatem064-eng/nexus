import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { mkdirSync, existsSync, readdirSync } from 'node:fs';
import { dirname, resolve, extname, join } from 'node:path';
import { createStore } from './store.js';
import { createOperations } from './operations.js';
import { createLocalAI } from './local-ai.js';
import { createCallRooms } from './calls.js';
import { importThemeFromUrl } from './theme-import.js';
import { searchWorkspace } from '../web/advanced-core.js';
import { assertSafeBinding, createAuthRateLimiter, isAuthorized, setSecurityHeaders, validateAuth } from './security.js';

const files = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/sw.js', ['sw.js', 'text/javascript; charset=utf-8']],
  ['/outbox.js', ['outbox.js', 'text/javascript; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/advanced-core.js', ['advanced-core.js', 'text/javascript; charset=utf-8']],
  ['/advanced-ui.js', ['advanced-ui.js', 'text/javascript; charset=utf-8']],
  ['/miniapps-core.js', ['miniapps-core.js', 'text/javascript; charset=utf-8']],
  ['/miniapps-ui.js', ['miniapps-ui.js', 'text/javascript; charset=utf-8']],
  ['/creators-ui.js', ['creators-ui.js', 'text/javascript; charset=utf-8']],
  ['/gaming-ui.js', ['gaming-ui.js', 'text/javascript; charset=utf-8']],
  ['/automations-ui.js', ['automations-ui.js', 'text/javascript; charset=utf-8']],
  ['/core.js', ['core.js', 'text/javascript; charset=utf-8']],
  ['/calls.js', ['calls.js', 'text/javascript; charset=utf-8']],
  ['/music.js', ['music.js', 'text/javascript; charset=utf-8']],
  ['/media-links.js', ['media-links.js', 'text/javascript; charset=utf-8']],
  ['/nexus-bg.svg', ['nexus-bg.svg', 'image/svg+xml']],
  ['/manifest.webmanifest', ['manifest.webmanifest', 'application/manifest+json']],
  ['/icon-192.png', ['icon-192.png', 'image/png']],
  ['/icon-512.png', ['icon-512.png', 'image/png']],
  ['/config.js', ['config.js', 'text/javascript; charset=utf-8']],
  ['/style.css', ['style.css', 'text/css; charset=utf-8']],
]);
const root = new URL('../web/', import.meta.url);
const clientRoot=fileURLToPath(new URL('../apps/client/build/web/',import.meta.url));
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json',
  '.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.ico':'image/x-icon','.wasm':'application/wasm',
  '.otf':'font/otf','.ttf':'font/ttf','.bin':'application/octet-stream','.webmanifest':'application/manifest+json'};
function indexClientFiles() {
  const result=new Map();
  function visit(dir,prefix) {
    if(!existsSync(dir))return;
    for(const entry of readdirSync(dir,{withFileTypes:true})) {
      if(entry.name.startsWith('.'))continue;
      const path=join(dir,entry.name), url=prefix+'/'+entry.name;
      if(entry.isDirectory())visit(path,url);
      else if(entry.isFile())result.set(url,{path,type:mime[extname(entry.name)] || 'application/octet-stream'});
    }
  }
  visit(clientRoot,'/client');return result;
}
export function createAppServer({ database = ':memory:', auth = null, themeImporter = importThemeFromUrl } = {}) {
  auth = validateAuth(auth);
  const store = createStore(database), listeners = new Set(), calls=createCallRooms();
  const operations=createOperations(store.db,database), ai=createLocalAI();
  const authLimiter=createAuthRateLimiter();
  const themeImportAttempts=new Map();
  const clientFiles=indexClientFiles();
  const server = createServer(async (req, res) => {
    setSecurityHeaders(res);
    operations.observe(res);
    const authKey = req.socket.remoteAddress || 'unknown';
    if (auth && authLimiter.blocked(authKey)) {
      res.writeHead(429, {
        'Content-Type':'application/json',
        'Cache-Control':'no-store',
        'Retry-After':'300',
      }).end(JSON.stringify({ error:'Too many failed sign-in attempts. Try again in five minutes.' }));
      return;
    }
    if (auth && !isAuthorized(req.headers.authorization, auth)) {
      authLimiter.fail(authKey);
      res.writeHead(401, {
        'Content-Type':'application/json',
        'Cache-Control':'no-store',
        'WWW-Authenticate':'Basic realm="NEXUS", charset="UTF-8"',
      }).end(JSON.stringify({ error:'Authentication required.' }));
      return;
    }
    if (auth) authLimiter.succeed(authKey);
    const aiPath=(req.url || '/').split('?')[0];
    if(aiPath==='/api/assistant/models' && req.method==='GET') {
      try {res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({models:await ai.models()}));}
      catch(error){res.writeHead(503,{'Content-Type':'application/json'}).end(JSON.stringify({error:error.message}));}
      return;
    }
    if(aiPath==='/api/assistant/generate' && req.method==='POST') {
      try {
        let body='';
        for await(const chunk of req){body+=chunk;if(body.length>16000)throw new Error('Request is too large.');}
        const response=await ai.generate(JSON.parse(body));
        res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({response}));
      }catch(error){res.writeHead(400,{'Content-Type':'application/json'}).end(JSON.stringify({error:error.message}));}
      return;
    }
    const path = (req.url || '/').split('?')[0];
    if(path==='/api/themes/import' && req.method==='POST') {
      const now=Date.now(), previous=themeImportAttempts.get(authKey) || 0;
      if(now-previous<5000) {
        res.writeHead(429,{'Content-Type':'application/json','Retry-After':'5','Cache-Control':'no-store'})
          .end(JSON.stringify({error:'Wait a few seconds before importing another site.'}));return;
      }
      themeImportAttempts.set(authKey,now);
      if(themeImportAttempts.size>500) {
        for(const [key,time] of themeImportAttempts)if(now-time>600000)themeImportAttempts.delete(key);
      }
      try {
        let body='';
        for await(const chunk of req){body+=chunk;if(body.length>4096)throw new Error('Theme import request is too large.');}
        const data=JSON.parse(body),theme=await themeImporter(data.url);
        res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify({theme}));
      } catch(error) {
        res.writeHead(400,{'Content-Type':'application/json','Cache-Control':'no-store'})
          .end(JSON.stringify({error:error.message || 'Unable to import this site.'}));
      }
      return;
    }
    if(path==='/api/operations' && req.method==='GET') {
      res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(operations.status()));return;
    }
    if(path==='/api/operations/backup' && req.method==='POST') {
      try {
        const result=await operations.runBackup();
        res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(result));
      } catch(error) {res.writeHead(400,{'Content-Type':'application/json'}).end(JSON.stringify({error:error.message}));}
      return;
    }
    if(path==='/client' && req.method==='GET' && clientFiles.has('/client/index.html')) {
      res.writeHead(302,{Location:'/client/'}).end();return;
    }
    const clientFile=clientFiles.get(path==='/client/'?'/client/index.html':path);
    if(clientFile && ['GET','HEAD'].includes(req.method)) {
      try {const data=await readFile(clientFile.path);res.writeHead(200,{'Content-Type':clientFile.type}).end(req.method==='HEAD'?undefined:data);}
      catch {res.writeHead(500).end('Unable to load client');}
      return;
    }
    if(path==='/api/search' && req.method==='GET') {
      try {
        const q=new URL(req.url,'http://localhost').searchParams;
        const results=searchWorkspace(store.read().data.messages,{
          q:q.get('q'),channel:q.get('channel'),author:q.get('author'),
          pinned:q.get('pinned')==='true',attachments:q.get('attachments')==='true',
          before:q.get('before'),after:q.get('after'),limit:q.get('limit')
        });
        res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({results}));
      } catch(error) {
        res.writeHead(400,{'Content-Type':'application/json'}).end(JSON.stringify({error:error.message}));
      }
      return;
    }
    if(path==='/api/call-events' && req.method==='GET') {
      const peer=new URL(req.url,'http://localhost').searchParams.get('peer');
      if(!peer){res.writeHead(400).end();return;}
      res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache',Connection:'keep-alive'});
      calls.attach(peer,res);res.write('data: {"type":"ready"}\n\n');return;
    }
    if(path.startsWith('/api/calls/') && req.method==='POST') {
      try {
        let body='';for await(const chunk of req){body+=chunk;if(body.length>150000)throw new Error('Call message too large.');}
        const data=JSON.parse(body);
        let result;
        if(path.endsWith('/join')) result=calls.join(data.peer,data.room,data.name,data.avatarUrl);
        else if(path.endsWith('/signal')) result=calls.signal(data.peer,data.to,data.payload);
        else if(path.endsWith('/leave')) { calls.leave(data.peer);result={ok:true}; }
        else throw new Error('Unknown call operation.');
        res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(result));
      } catch(error) {res.writeHead(400,{'Content-Type':'application/json'}).end(JSON.stringify({error:error.message}));}
      return;
    }
    if (path === '/api/attachments' && req.method === 'POST') {
      try {
        let body='';
        for await (const chunk of req) {
          body+=chunk;
          if(body.length>7100000) throw new Error('Choose a file up to 5 MB.');
        }
        const result=store.upload(JSON.parse(body));
        res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(result));
      } catch(error) {
        res.writeHead(400,{'Content-Type':'application/json'}).end(JSON.stringify({error:error.message}));
      }
      return;
    }
    if (path.startsWith('/api/attachments/') && req.method === 'GET') {
      const item=store.attachment(path.slice('/api/attachments/'.length));
      if(!item) { res.writeHead(404).end('Not found');return; }
      const media=['image/png','image/jpeg','image/gif','image/webp','audio/mpeg','audio/wav','audio/ogg','audio/webm','video/mp4','video/webm'];
      const inline=media.includes(item.mime);
      res.writeHead(200,{'Content-Type':inline?item.mime:'application/octet-stream',
        'Content-Disposition':(inline?'inline':'attachment')+"; filename*=UTF-8''"+encodeURIComponent(item.name)});
      res.end(item.content);return;
    }
    if (path === '/api/workspace' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type':'application/json' }).end(JSON.stringify(store.read()));
      return;
    }
    if (path === '/api/events' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type':'text/event-stream', 'Cache-Control':'no-cache', Connection:'keep-alive' });
      res.write('data: ' + store.read().revision + '\n\n');
      listeners.add(res);
      req.on('close',()=>listeners.delete(res));
      return;
    }
    if (path === '/api/commands' && req.method === 'POST') {
      try {
        let body = '';
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 20000) throw new Error('Request is too large.');
        }
        const result = store.apply(JSON.parse(body));
        res.writeHead(200, { 'Content-Type':'application/json' }).end(JSON.stringify(result));
        for (const listener of listeners) listener.write('data: ' + result.revision + '\n\n');
      } catch (error) {
        res.writeHead(400, { 'Content-Type':'application/json' }).end(JSON.stringify({ error:error.message }));
      }
      return;
    }
    const file = files.get(path);
    if (!file || !['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(404).end('Not found');
      return;
    }
    try {
      const data = await readFile(new URL(file[0], root));
      res.writeHead(200, { 'Content-Type': file[1] });
      res.end(req.method === 'HEAD' ? undefined : data);
    } catch { res.writeHead(500).end('Unable to load application'); }
  });
  server.on('listening',()=>operations.schedule());
  server.on('close',()=>{ for (const listener of listeners) listener.end(); calls.close();operations.stop().finally(()=>store.close()); });
  return server;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = Number(process.env.PORT || 3000);
  const database = resolve(process.env.NEXUS_DATABASE || 'data/nexus.sqlite');
  const host = process.env.HOST || '127.0.0.1';
  const auth = process.env.NEXUS_AUTH_USER || process.env.NEXUS_AUTH_PASSWORD
    ? { user:process.env.NEXUS_AUTH_USER, password:process.env.NEXUS_AUTH_PASSWORD }
    : null;
  assertSafeBinding(host, validateAuth(auth));
  mkdirSync(dirname(database), { recursive:true });
  createAppServer({ database, auth }).listen(port, host, () => console.log(`NEXUS: listening on ${host}:${port}`));
}
