import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createCallRooms } from '../src/calls.js';
import { voiceLevel } from '../web/calls.js';

test('voice activity level distinguishes silence from speaking audio',()=>{
  assert.equal(voiceLevel(new Uint8Array(32).fill(128)),0);
  assert.ok(voiceLevel(new Uint8Array([0,255,0,255,0,255]))>0.8);
  assert.equal(voiceLevel(new Uint8Array()),0);
});

test('call signaling connects peers in the same room', () => {
  class Stream extends EventEmitter {
    constructor(){super();this.events=[];}
    write(event){this.events.push(event);}
    end(){}
  }
  const rooms=createCallRooms(), a=new Stream(), b=new Stream(), c=new Stream();
  rooms.attach('a',a);rooms.attach('b',b);rooms.attach('c',c);
  assert.deepEqual(rooms.join('a','lounge','Alice','https://example.com/alice.png'),{
    peers:[],participants:[]
  });
  assert.deepEqual(rooms.join('b','lounge','Bob','javascript:alert(1)'),{
    peers:['a'],participants:[{peer:'a',name:'Alice',avatarUrl:'https://example.com/alice.png'}]
  });
  assert.match(a.events[0],/"type":"joined"/);
  assert.match(a.events[0],/"name":"Bob"/);
  rooms.join('c','other','Charlie','https://example.com/charlie.png');
  rooms.signal('b','a',{description:{type:'offer'}});
  assert.match(a.events[1],/"type":"signal"/);
  assert.match(a.events[1],/"name":"Bob"/);
  assert.throws(()=>rooms.signal('c','a',{}));
  rooms.leave('b');
  assert.match(a.events[2],/"type":"left"/);
  rooms.close();
});
