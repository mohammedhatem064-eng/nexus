import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createCallRooms } from '../src/calls.js';

test('call signaling connects peers in the same room', () => {
  class Stream extends EventEmitter {
    constructor(){super();this.events=[];}
    write(event){this.events.push(event);}
    end(){}
  }
  const rooms=createCallRooms(), a=new Stream(), b=new Stream(), c=new Stream();
  rooms.attach('a',a);rooms.attach('b',b);rooms.attach('c',c);
  assert.deepEqual(rooms.join('a','lounge'),{peers:[]});
  assert.deepEqual(rooms.join('b','lounge'),{peers:['a']});
  rooms.join('c','other');
  rooms.signal('b','a',{description:{type:'offer'}});
  assert.match(a.events[0],/"type":"signal"/);
  assert.throws(()=>rooms.signal('c','a',{}));
  rooms.leave('b');
  assert.match(a.events[1],/"type":"left"/);
  rooms.close();
});
