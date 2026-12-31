import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { createAppServer } from '../src/server.js';

test('offline shell caches every served asset and falls back without caching API data',async()=>{
  const handlers={}, saved=new Map();
  const cache={
    addAll:async paths=>{for(const path of paths)saved.set(path,{cached:path});},
    match:async request=>saved.get(new URL(request.url).pathname),
    put:async()=>{}
  };
  let paths=[];
  const original=cache.addAll;cache.addAll=async list=>{paths=[...list];await original(list);};
  const self={location:{origin:'http://localhost'},addEventListener:(name,fn)=>handlers[name]=fn,
    skipWaiting:async()=>{},clients:{claim:async()=>{}}};
  const caches={open:async()=>cache};
  runInNewContext(readFileSync(new URL('../web/sw.js',import.meta.url),'utf8'),{
    self,caches,URL,Response,fetch:async()=>{throw new Error('offline');}
  });
  let install;handlers.install({waitUntil:p=>install=p});await install;
  assert.ok(paths.includes('/outbox.js'));
  let response;handlers.fetch({request:{method:'GET',url:'http://localhost/app.js'},respondWith:p=>response=p});
  assert.equal((await response).cached,'/app.js');
  let intercepted=false;handlers.fetch({request:{method:'GET',url:'http://localhost/api/workspace'},respondWith:()=>intercepted=true});
  assert.equal(intercepted,false);
  const server=createAppServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));
  try {
    for(const path of paths) {
      const r=await fetch('http://127.0.0.1:'+server.address().port+path);
      assert.equal(r.status,200,path);
    }
  }finally{await new Promise(r=>server.close(r));}
});