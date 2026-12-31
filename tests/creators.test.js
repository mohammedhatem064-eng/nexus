import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/store.js';

test('creator profiles and marketplace reviews persist in the workspace',()=>{
  const store=createStore();
  try {
    const item=store.read().data.themes[0];
    store.apply({type:'creator-profile',name:'Maya',bio:'Theme creator'});
    store.apply({type:'market-review',name:'Maya',kind:'theme',itemId:item.id,rating:4,body:'Useful'});
    const data=store.read().data.advanced.creators;
    assert.equal(data.profiles[0].bio,'Theme creator');assert.equal(data.reviews[0].rating,4);
    store.apply({type:'market-review',name:'Maya',kind:'theme',itemId:item.id,rating:5,body:'Updated'});
    assert.equal(store.read().data.advanced.creators.reviews.length,1);
    assert.throws(()=>store.apply({type:'market-review',name:'Maya',kind:'theme',itemId:item.id,rating:7,body:''}));
    assert.throws(()=>store.apply({type:'market-review',name:'Maya',kind:'bot',itemId:'missing',rating:4,body:''}));
  }finally{store.close();}
});