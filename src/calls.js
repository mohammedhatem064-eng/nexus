export function createCallRooms() {
  const peers=new Map(), streams=new Map(), profiles=new Map();
  const emit=(peer,event)=>streams.get(peer)?.write('data: '+JSON.stringify(event)+'\n\n');
  function profile(name,avatarUrl) {
    const displayName=typeof name==='string'?name.trim().slice(0,40):'';
    let photo='';
    if(typeof avatarUrl==='string' && avatarUrl.length<=2048) {
      try {
        const url=new URL(avatarUrl);
        if(url.protocol==='https:' && !url.username && !url.password) photo=url.href;
      } catch {}
    }
    return {name:displayName || 'Guest',avatarUrl:photo};
  }
  function leave(peer) {
    const room=peers.get(peer);if(!room)return;
    peers.delete(peer);profiles.delete(peer);
    for(const [other,r] of peers) if(r===room) emit(other,{type:'left',peer});
  }
  return {
    attach(peer,res) {
      streams.get(peer)?.end();streams.set(peer,res);
      res.on('close',()=>{if(streams.get(peer)===res){streams.delete(peer);leave(peer);}});
    },
    join(peer,room,name,avatarUrl) {
      if(!streams.has(peer) || !room) throw new Error('Call connection is not ready.');
      leave(peer);
      const others=[...peers].filter(([,r])=>r===room).map(([id])=>id);
      const details=profile(name,avatarUrl);
      peers.set(peer,room);profiles.set(peer,details);
      for(const other of others) emit(other,{type:'joined',peer,...details});
      return {peers:others,participants:others.map(id=>({peer:id,...profiles.get(id)}))};
    },
    signal(peer,to,payload) {
      if(!peers.has(peer) || peers.get(peer)!==peers.get(to)) throw new Error('Call peer not found.');
      emit(to,{type:'signal',peer,payload,...(profiles.get(peer)||{})});return {ok:true};
    },
    leave,
    close() { for(const res of streams.values())res.end();streams.clear();peers.clear(); }
  };
}
