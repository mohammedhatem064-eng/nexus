import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/store.js';

test('automation replies match a phrase and can be disabled',()=>{
  const store=createStore();
  try {
    let r=store.apply({type:'automation-save',rule:{name:'Welcome bot',phrase:'hello',response:'Welcome!',channel:'general'}});
    const rule=r.data.advanced.automations[0];
    r=store.apply({type:'message',channel:'general',community:'home',actor:'test',name:'Maya',text:'Hello everyone'});
    assert.equal(r.data.messages.at(-1).text,'Welcome!');
    assert.equal(r.data.messages.at(-1).replyTo,r.data.messages.at(-2).id);
    store.apply({type:'automation-toggle',id:rule.id,enabled:false});
    r=store.apply({type:'message',channel:'general',community:'home',actor:'test',name:'Maya',text:'Hello again'});
    assert.equal(r.data.messages.at(-1).text,'Hello again');
    assert.throws(()=>store.apply({type:'automation-save',rule:{name:'Bad',phrase:'x',response:'x',channel:'missing'}}));
  }finally{store.close();}
});