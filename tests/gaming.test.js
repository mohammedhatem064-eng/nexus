import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/store.js';

test('gaming profiles and self-reported achievements persist locally',()=>{
  const store=createStore();
  try {
    assert.throws(()=>store.apply({type:'gaming-achievement',name:'Maya',game:'Chess',title:'First win'}));
    store.apply({type:'gaming-profile',name:'Maya',handle:'MayaG',games:['Chess','Chess','Puzzle']});
    const result=store.apply({type:'gaming-achievement',name:'Maya',game:'Chess',title:'First win',description:'Won a match'});
    assert.deepEqual(result.data.advanced.gaming.profiles[0].games,['Chess','Puzzle']);
    assert.equal(result.data.advanced.gaming.achievements[0].title,'First win');
    assert.throws(()=>store.apply({type:'gaming-profile',name:'Maya',handle:'',games:[]}));
  }finally{store.close();}
});