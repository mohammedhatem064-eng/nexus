import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalAI } from '../src/local-ai.js';

test('local AI lists models and sends selected text only on generation',async()=>{
  const calls=[];
  const ai=createLocalAI(async(url,options)=>{
    calls.push({url,options});
    return {ok:true,json:async()=>url.endsWith('/api/tags')?{models:[{name:'test-model'}]}:{response:'Summary'}};
  });
  assert.deepEqual(await ai.models(),['test-model']);assert.equal(calls.length,1);
  const answer=await ai.generate({model:'test-model',task:'summary',text:'Meeting notes',language:'en'});
  assert.equal(answer,'Summary');
  const body=JSON.parse(calls.at(-1).options.body);assert.equal(body.stream,false);assert.ok(body.prompt.includes('Meeting notes'));
  await assert.rejects(()=>ai.generate({model:'missing',task:'summary',text:'x',language:'en'}));
  await assert.rejects(()=>ai.generate({model:'test-model',task:'translate',text:'x'.repeat(12001),language:'ar'}));
});
test('local provider failure is reported',async()=>{
  const ai=createLocalAI(async()=>{throw new Error('offline');});
  await assert.rejects(()=>ai.models(),/unavailable/);
});