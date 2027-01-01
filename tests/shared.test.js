import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStore } from '../src/store.js';
import { createAppServer } from '../src/server.js';

test('built-in assistant responds with workspace commands and channels', () => {
  const store = createStore();
  try {
    const result = store.apply({
      type:'message', channel:'general', community:'home',
      actor:'guest', name:'Guest', text:'/assistant channels'
    });
    assert.equal(result.data.messages.at(-1).author, 'NEXUS Assistant');
    assert.match(result.data.messages.at(-1).text, /#general/);
  } finally { store.close(); }
});

test('workspace changes survive reopening the database', () => {
  const dir=mkdtempSync(join(tmpdir(),'nexus-test-')), path=join(dir,'workspace.sqlite');
  try {
    let store=createStore(path);
    store.apply({type:'message',channel:'general',community:'home',actor:'a',name:'Sam',text:'Persistent hello'});
    store.close();
    store=createStore(path);
    const result=store.read();
    assert.equal(result.revision,1);
    assert.equal(result.data.messages.at(-1).text,'Persistent hello');
    assert.equal(result.data.messages.at(-1).author,'Sam');
    store.close();
  } finally { rmSync(dir,{recursive:true,force:true}); }
});
test('a stopped database can be copied and restored', () => {
  const dir=mkdtempSync(join(tmpdir(),'nexus-restore-'));
  try {
    const original=join(dir,'original.sqlite'), backup=join(dir,'backup.sqlite'), restored=join(dir,'restored.sqlite');
    let store=createStore(original);
    store.apply({type:'message',channel:'general',community:'home',actor:'a',name:'Sam',text:'Backup example'});
    store.close();
    copyFileSync(original,backup);copyFileSync(backup,restored);
    store=createStore(restored);
    assert.equal(store.read().data.messages.at(-1).text,'Backup example');
    store.close();
  } finally {rmSync(dir,{recursive:true,force:true});}
});
test('commands share state between HTTP clients', async () => {
  const server=createAppServer();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port;
  const send=async command=> {
    const res=await fetch(base+'/api/commands',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(command)});
    assert.equal(res.status,200);return res.json();
  };
  try {
    const created=await send({type:'community',name:'Workshop'});
    const {community,channel}=created.selection;
    await send({type:'message',community,channel,actor:'a',name:'Sam',text:'First'});
    const snapshot=await (await fetch(base+'/api/workspace')).json();
    const message=snapshot.data.messages.at(-1);
    assert.equal(message.channel,channel);
    await send({type:'reaction',id:message.id,actor:'b'});
    await send({type:'reply',community,channel,parent:message.id,actor:'b',name:'Lee',text:'Reply'});
    const after=await (await fetch(base+'/api/workspace')).json();
    assert.deepEqual(after.data.reactions[message.id],['b']);
    assert.equal(after.data.messages.at(-1).replyTo,message.id);
    assert.equal(after.revision,4);
  } finally { await new Promise(resolve=>server.close(resolve)); }
});
test('event stream reports workspace revisions', async () => {
  const server=createAppServer();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port, controller=new AbortController();
  try {
    const response=await fetch(base+'/api/events',{signal:controller.signal});
    const reader=response.body.getReader();
    assert.match(new TextDecoder().decode((await reader.read()).value),/data: 0/);
    await fetch(base+'/api/commands',{method:'POST',body:JSON.stringify({type:'pin',id:'m1'})});
    assert.match(new TextDecoder().decode((await reader.read()).value),/data: 1/);
    await reader.cancel();
  } finally { controller.abort();await new Promise(resolve=>server.close(resolve)); }
});
test('attachments can be sent and retrieved with a message', async () => {
  const server=createAppServer();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port;
  try {
    const uploaded=await (await fetch(base+'/api/attachments',{method:'POST',body:JSON.stringify({
      name:'notes.txt',mime:'text/plain',content:Buffer.from('Meeting notes').toString('base64')
    })})).json();
    const sent=await (await fetch(base+'/api/commands',{method:'POST',body:JSON.stringify({
      type:'message',channel:'general',community:'home',actor:'a',name:'Sam',text:'',attachments:[uploaded.id]
    })})).json();
    assert.equal(sent.data.messages.at(-1).attachments[0].name,'notes.txt');
    const file=await fetch(base+'/api/attachments/'+uploaded.id);
    assert.equal(await file.text(),'Meeting notes');
  } finally { await new Promise(resolve=>server.close(resolve)); }
});
test('published theme manifests persist and can be updated', () => {
  const store=createStore();
  try {
    const manifest={id:'test-theme',name:'Forest',version:'1.0.0',accent:'#228855',mode:'dark',background:'#112233',panel:'#223344',bubble:'#334455',border:'#445566',shape:'round',motion:'lively',description:'Green'};
    store.apply({type:'theme-publish',name:'Sam',manifest});
    store.apply({type:'theme-publish',name:'Sam',manifest:{...manifest,version:'1.1.0'}});
    const theme=store.read().data.themes.find(t=>t.id==='test-theme');
    assert.equal(theme.version,'1.1.0');
    assert.equal(theme.author,'Sam');
    assert.equal(theme.background,'#112233');
    assert.equal(theme.shape,'round');
    assert.equal(theme.motion,'lively');
    assert.throws(()=>store.apply({type:'theme-publish',manifest:{name:'Invalid'}}));
  } finally { store.close(); }
});
test('installed command bots respond in the message channel', () => {
  const store=createStore();
  try {
    const manifest={id:'helper',name:'Helper',version:'1.0.0',trigger:'/hello',response:'Welcome!'};
    store.apply({type:'bot-publish',name:'Sam',manifest});
    store.apply({type:'bot-install',id:'helper'});
    const result=store.apply({type:'message',channel:'general',community:'home',actor:'a',name:'Sam',text:'/hello'});
    assert.equal(result.data.messages.at(-1).author,'Helper');
    assert.equal(result.data.messages.at(-1).text,'Welcome!');
    assert.equal(result.data.messages.at(-1).channel,'general');
    const removed=store.apply({type:'bot-remove',id:'helper'});
    assert.deepEqual(removed.data.installedBots,[]);
  } finally { store.close(); }
});
