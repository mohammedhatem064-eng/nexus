import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { defaultConfig, validateConfig, makeMoment, makeEvent, normalizeLayout, searchWorkspace, summarizeWorkspace } from '../web/advanced-core.js';
import { createStore } from '../src/store.js';
import { createAdvancedStore } from '../src/advanced-store.js';
import { DatabaseSync } from 'node:sqlite';

test('portable configuration validates and migrates legacy branding',()=>{
  const c=defaultConfig();assert.deepEqual(validateConfig(c),c);
  const migrated=validateConfig({brand:'Studio',language:'ar',theme:'light',accent:'#123abc'});
  assert.equal(migrated.branding.name,'Studio');assert.equal(migrated.schemaVersion,2);
  assert.throws(()=>validateConfig({...c,schemaVersion:99}));
  assert.throws(()=>validateConfig({...c,modules:['missing']}));
  assert.throws(()=>validateConfig({...c,theme:{mode:'dark',accent:'red'}}));
});
test('moments expire and event dates are checked',()=>{
  const m=makeMoment({text:'Hello',hours:1},1000,'m');
  assert.equal(m.expiresAt,3601000);assert.throws(()=>makeMoment({text:'',hours:1},0,'m'));
  assert.throws(()=>makeMoment({text:'Hello',hours:100},0,'m'));
  assert.throws(()=>makeEvent({title:'Meet',start:'2026-01-02',end:'2026-01-01'},0,'e'));
  assert.equal(makeEvent({title:'Meet',start:'2026-01-01',end:'2026-01-02'},0,'e').id,'e');
});
test('advanced state persists, expires and rolls back configuration',()=>{
  const db=new DatabaseSync(':memory:');
  db.exec('CREATE TABLE meta (id INTEGER PRIMARY KEY, revision INTEGER); INSERT INTO meta VALUES (1,0); CREATE TABLE attachments (id TEXT PRIMARY KEY, name TEXT, mime TEXT, content BLOB)');
  const a=createAdvancedStore(db), communities=[{id:'home'}], baseline=a.read().config.branding.name;
  a.apply({type:'moment-create',text:'Moment',hours:1},communities,1000);
  assert.equal(a.read(1001).moments.length,1);assert.equal(a.read(3601000).moments.length,0);
  a.apply({type:'event-create',title:'Meeting',start:'2026-01-01',end:'2026-01-02'},communities,1000);
  a.apply({type:'layout-save',layout:{name:'Desk',panels:[{type:'chat',x:10,y:20,width:400,height:300}]}},communities,1000);
  assert.equal(a.read(1001).layouts[0].panels[0].width,400);
  const c=defaultConfig();c.branding.name='Studio';
  a.apply({type:'config-import',config:c},communities,1000);
  assert.equal(a.read().config.branding.name,'Studio');
  a.apply({type:'config-rollback',id:'baseline'},communities,1001);
  assert.equal(a.read().config.branding.name,baseline);
  assert.equal(a.read().history.length,3);
  assert.throws(()=>a.apply({type:'config-import',config:{}},communities));
  assert.throws(()=>a.apply({type:'moment-create',community:'unknown',text:'x'},communities));
  assert.equal(db.prepare('SELECT revision FROM meta').get().revision,5);
  a.apply({type:'layout-delete',name:'Desk'},communities);assert.equal(a.read().layouts.length,0);
  db.close();
});
test('layout bounds and search filters',()=>{
  assert.throws(()=>normalizeLayout({name:'Desk',panels:[{type:'unknown'}]}));
  assert.equal(normalizeLayout({name:'Desk',panels:[{type:'chat',width:1}]}).panels[0].width,240);
  const msgs=[{id:'1',text:'Hello world',author:'Maya',channel:'a',time:'2026-01-01',pinned:true,attachments:[{}]},
    {id:'2',text:'Hello',author:'Sam',channel:'b',time:'2026-01-02'}];
  assert.deepEqual(searchWorkspace(msgs,{q:'hello',pinned:true,attachments:true}).map(m=>m.id),['1']);
  assert.deepEqual(searchWorkspace(msgs,{channel:'b',author:'sam'}).map(m=>m.id),['2']);
  assert.throws(()=>searchWorkspace(msgs,{before:'invalid'}));
});
test('advanced operations survive reopening the workspace',()=>{
  const dir=mkdtempSync(join(process.env.TEMP || '.', 'nexus-advanced-'));
  try {
    const path=join(dir,'workspace.sqlite');let store=createStore(path);
    const initial=store.read().revision;
    store.apply({type:'moment-create',community:'home',name:'Maya',text:'Hello',hours:24});
    assert.equal(store.read().revision,initial+1);store.close();
    store=createStore(path);assert.equal(store.read().data.advanced.moments[0].text,'Hello');store.close();
  } finally {rmSync(dir,{recursive:true,force:true});}
});
test('local summaries retain source references and ignore empty messages',()=>{
  const messages=[{id:'a',author:'Maya',text:'Project launch is Friday.'},
    {id:'b',author:'Sam',text:'Project launch needs notes.'},{id:'c',author:'Sam',text:''}];
  const summary=summarizeWorkspace(messages,2);
  assert.deepEqual(summary.map(x=>x.id),['a','b']);
  assert.equal(summary[0].excerpt,'Project launch is Friday.');
});
test('live SQLite backup is readable and verified',async()=>{
  const {createOperations}=await import('../src/operations.js');
  const dir=mkdtempSync(join(process.env.TEMP || '.', 'nexus-backup-'));
  const store=createStore(join(dir,'workspace.sqlite'));
  try {
    store.apply({type:'moment-create',community:'home',name:'Maya',text:'Backup test',hours:1});
    const ops=createOperations(store.db,join(dir,'workspace.sqlite'));
    const result=await ops.runBackup();
    assert.equal(result.verified,true);
    const copy=new DatabaseSync(result.file,{readOnly:true});
    assert.equal(copy.prepare('SELECT revision FROM meta').get().revision,store.read().revision);
    copy.close();await ops.stop();
  } finally {store.close();rmSync(dir,{recursive:true,force:true});}
});
test('search and operations endpoints return workspace results',async()=>{
  const {createAppServer}=await import('../src/server.js');
  const server=createAppServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+server.address().port;
  try {
    const search=await (await fetch(base+'/api/search?q=workspace')).json();
    assert.ok(Array.isArray(search.results));
    const status=await (await fetch(base+'/api/operations')).json();
    assert.equal(status.backupsAvailable,false);assert.ok(status.requests>=1);
    const backup=await fetch(base+'/api/operations/backup',{method:'POST'});
    assert.equal(backup.status,400);
  } finally {await new Promise(r=>server.close(r));}
});
test('Drive stores uploaded files separately from conversations',()=>{
  const store=createStore();
  try {
    const file=store.upload({name:'notes.txt',mime:'text/plain',content:Buffer.from('Meeting notes').toString('base64')});
    assert.equal(store.attachment(file.id),undefined);
    store.apply({type:'drive-add',id:file.id,folder:'Meetings'});
    const drive=store.read().data.advanced.drive;
    assert.equal(drive[0].folder,'Meetings');assert.equal(drive[0].name,'notes.txt');
    assert.equal(Buffer.from(store.attachment(file.id).content).toString(),'Meeting notes');
    assert.throws(()=>store.apply({type:'drive-add',id:file.id,folder:'Other'}));
  } finally {store.close();}
});
test('event attendance can be updated and cleared',()=>{
  const store=createStore();
  try {
    const start=new Date(Date.now()+3600000).toISOString(),end=new Date(Date.now()+7200000).toISOString();
    const event=store.apply({type:'event-create',community:'home',title:'Planning',start,end}).data.advanced.events[0];
    const r=store.apply({type:'event-rsvp',id:event.id,name:'Maya',status:'going'});
    assert.equal(r.data.advanced.events[0].attendees[0].status,'going');
    const clear=store.apply({type:'event-rsvp',id:event.id,name:'Maya',status:'none'});
    assert.equal(clear.data.advanced.events[0].attendees.length,0);
    assert.throws(()=>store.apply({type:'event-rsvp',id:event.id,name:'Maya',status:'invalid'}));
  }finally{store.close();}
});