import test from 'node:test';
import assert from 'node:assert/strict';
import { createOutbox } from '../web/outbox.js';
import { createStore } from '../src/store.js';

test('outbox persists, deduplicates and retains rejected messages',()=>{
  const values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
  const first=createOutbox(storage), item={clientMessageId:'11111111-1111-4111-8111-111111111111',text:'Hello'};
  first.enqueue(item);first.enqueue(item);
  const reopened=createOutbox(storage);assert.equal(reopened.read().length,1);
  reopened.fail(item.clientMessageId,'Channel unavailable');assert.equal(reopened.read()[0].error,'Channel unavailable');
  reopened.retry(item.clientMessageId);assert.equal(reopened.read()[0].error,'');
  reopened.remove(item.clientMessageId);assert.equal(first.read().length,0);
});
test('retrying a delivered text message does not duplicate it or automation replies',()=>{
  const store=createStore();
  try {
    store.apply({type:'automation-save',rule:{name:'Welcome',phrase:'hello',response:'Welcome'}});
    const message={type:'message',channel:'general',community:'home',actor:'test',name:'Maya',text:'Hello',
      clientMessageId:'11111111-1111-4111-8111-111111111111'};
    const first=store.apply(message),second=store.apply(message);
    assert.equal(first.revision,second.revision);
    assert.equal(second.data.messages.filter(m=>m.id===message.clientMessageId).length,1);
    assert.equal(second.data.messages.filter(m=>m.text==='Welcome' && m.replyTo===message.clientMessageId).length,1);
    assert.throws(()=>store.apply({...message,clientMessageId:'invalid'}));
  }finally{store.close();}
});