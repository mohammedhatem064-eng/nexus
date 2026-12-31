export function createCallRooms() {
  const peers=new Map(), streams=new Map();
  const emit=(peer,event)=>streams.get(peer)?.write('data: '+JSON.stringify(event)+'\n\n');
  function leave(peer) {
    const room=peers.get(peer);if(!room)return;
    peers.delete(peer);
    for(const [other,r] of peers) if(r===room) emit(other,{type:'left',peer});
  }
  return {
    attach(peer,res) {
      streams.get(peer)?.end();streams.set(peer,res);
      res.on('close',()=>{if(streams.get(peer)===res){streams.delete(peer);leave(peer);}});
    },
    join(peer,room) {
      if(!streams.has(peer) || !room) throw new Error('Call connection is not ready.');
      leave(peer);
      const others=[...peers].filter(([,r])=>r===room).map(([id])=>id);
      peers.set(peer,room);return {peers:others};
    },
    signal(peer,to,payload) {
      if(!peers.has(peer) || peers.get(peer)!==peers.get(to)) throw new Error('Call peer not found.');
      emit(to,{type:'signal',peer,payload});return {ok:true};
    },
    leave,
    close() { for(const res of streams.values())res.end();streams.clear();peers.clear(); }
  };
}
