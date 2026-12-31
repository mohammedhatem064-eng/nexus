import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeMiniApp, miniValues, updateMiniValue } from '../web/miniapps-core.js';
import { createStore } from '../src/store.js';

const definition={name:'Project board',description:'Tasks and notes',widgets:[
  {id:'notes',type:'notes',label:'Notes'},
  {id:'tasks',type:'checklist',label:'Tasks',items:['Plan','Build']},
  {id:'count',type:'counter',label:'Count'}
]};
test('mini app definitions validate and preserve values across edits',()=>{
  const d=normalizeMiniApp(definition);
  assert.deepEqual(miniValues(d),{notes:'',tasks:[false,false],count:0});
  assert.throws(()=>normalizeMiniApp({...d,widgets:[d.widgets[0],d.widgets[0]]}));
  assert.throws(()=>normalizeMiniApp({...d,widgets:[{id:'x',type:'unknown',label:'X'}]}));
  const previous={definition:d,values:{notes:'Draft',tasks:[true,false],count:4}};
  const edited=normalizeMiniApp({...d,widgets:[d.widgets[0],{...d.widgets[1],items:['Build','Plan','Review']},d.widgets[2]]});
  assert.deepEqual(miniValues(edited,previous),{notes:'Draft',tasks:[false,true,false],count:4});
});
test('widget operations validate input and update only the selected value',()=>{
  const d=normalizeMiniApp(definition), app={definition:d,values:miniValues(d)};
  assert.equal(updateMiniValue(app,{widget:'count',delta:1}).count,1);
  assert.deepEqual(updateMiniValue(app,{widget:'tasks',index:1,value:true}).tasks,[false,true]);
  assert.throws(()=>updateMiniValue(app,{widget:'tasks',index:5,value:true}));
  assert.throws(()=>updateMiniValue(app,{widget:'notes',value:'x'.repeat(4001)}));
  assert.equal(app.values.count,0);
});
test('mini apps persist in workspace and reject stale edits',()=>{
  const store=createStore();
  try {
    const result=store.apply({type:'mini-create',definition});
    const app=result.data.advanced.miniApps[0];assert.equal(app.version,1);
    const changed=store.apply({type:'mini-change',id:app.id,version:1,change:{widget:'count',delta:1}}).data.advanced.miniApps[0];
    assert.equal(changed.values.count,1);assert.equal(changed.version,2);
    assert.throws(()=>store.apply({type:'mini-edit',id:app.id,version:1,definition}));
    assert.throws(()=>store.apply({type:'mini-change',id:app.id,version:1,change:{widget:'count',delta:1}}));
    const edited=store.apply({type:'mini-edit',id:app.id,version:2,definition:{...definition,name:'Updated'}}).data.advanced.miniApps[0];
    assert.equal(edited.definition.name,'Updated');assert.equal(edited.values.count,1);
  }finally{store.close();}
});