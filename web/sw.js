const CACHE='nexus-shell-1';
const SHELL=['/','/app.js','/core.js','/config.js','/style.css','/calls.js','/music.js','/media-links.js','/nexus-bg.svg',
  '/advanced-core.js','/advanced-ui.js','/miniapps-core.js','/miniapps-ui.js','/creators-ui.js','/gaming-ui.js',
  '/automations-ui.js','/outbox.js','/manifest.webmanifest','/icon-192.png','/icon-512.png'];
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
  event.waitUntil(self.clients.claim());
});
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET' || url.origin!==self.location.origin || !SHELL.includes(url.pathname))return;
  event.respondWith((async()=>{
    try {
      const response=await fetch(event.request);
      if(response.ok){const cache=await caches.open(CACHE);await cache.put(event.request,response.clone());}
      return response;
    } catch {
      const cache=await caches.open(CACHE), saved=await cache.match(event.request,{ignoreSearch:true});
      return saved || Response.error();
    }
  })());
});
