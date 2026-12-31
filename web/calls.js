export class CallSession {
  constructor(room, onChange, onError) {
    this.room=room;this.onChange=onChange;this.onError=onError;
    this.peer=crypto.randomUUID();this.connections=new Map();this.remote=new Map();
    this.queue=Promise.resolve();this.closed=false;
  }
  async post(action,fields={}) {
    const res=await fetch('/api/calls/'+action,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({peer:this.peer,...fields})});
    const data=await res.json();if(!res.ok)throw new Error(data.error || 'Call failed.');
    return data;
  }
  async start(video=false) {
    try {
      this.local=await navigator.mediaDevices.getUserMedia({audio:true,video});
      this.camera=this.local.getVideoTracks()[0] || null;
      this.events=new EventSource('/api/call-events?peer='+this.peer);
      await new Promise((resolve,reject)=>{
        this.events.onopen=resolve;
        this.events.onerror=()=>reject(new Error('Unable to connect to call signaling.'));
      });
      this.events.onmessage=e=>{
        this.queue=this.queue.then(()=>this.handle(JSON.parse(e.data))).catch(error=>this.onError(error));
      };
      this.events.onerror=()=>{if(!this.closed){this.onError(new Error('Call connection lost.'));this.close();}};
      const {peers}=await this.post('join',{room:this.room});
      for(const peer of peers) {
        const pc=this.connection(peer,true);
        const videoSender=pc.getTransceivers().find(t=>t.receiver.track.kind==='video')?.sender;
        await videoSender?.replaceTrack(this.screen?.getVideoTracks()[0] || this.camera);
        await pc.setLocalDescription(await pc.createOffer());
        await this.post('signal',{to:peer,payload:{description:pc.localDescription}});
      }
      this.onChange();
    } catch(error) { await this.close();throw error; }
  }
  connection(peer,offer=false) {
    if(this.connections.has(peer))return this.connections.get(peer);
    const pc=new RTCPeerConnection();
    this.connections.set(peer,pc);
    for(const track of this.local.getAudioTracks()) pc.addTrack(track,this.local);
    if(offer) pc.addTransceiver('video',{direction:'sendrecv'});
    pc.onicecandidate=e=>{if(e.candidate)this.post('signal',{to:peer,payload:{candidate:e.candidate}}).catch(this.onError);};
    pc.ontrack=e=>{
      const stream=this.remote.get(peer) || new MediaStream();
      if(!stream.getTracks().includes(e.track))stream.addTrack(e.track);
      this.remote.set(peer,stream);this.onChange();
    };
    pc.pendingCandidates=[];
    return pc;
  }
  async handle(event) {
    if(this.closed)return;
    if(event.type==='left') {
      this.connections.get(event.peer)?.close();this.connections.delete(event.peer);this.remote.delete(event.peer);this.onChange();return;
    }
    if(event.type!=='signal')return;
    const pc=this.connection(event.peer), p=event.payload;
    if(p.description) {
      await pc.setRemoteDescription(p.description);
      if(p.description.type==='offer') {
        const video=pc.getTransceivers().find(t=>t.receiver.track.kind==='video');
        if(video) {video.direction='sendrecv';await video.sender.replaceTrack(this.screen?.getVideoTracks()[0] || this.camera);}
        await pc.setLocalDescription(await pc.createAnswer());
        await this.post('signal',{to:event.peer,payload:{description:pc.localDescription}});
      }
      for(const candidate of pc.pendingCandidates) await pc.addIceCandidate(candidate);
      pc.pendingCandidates=[];
    } else if(p.candidate) {
      if(pc.remoteDescription) await pc.addIceCandidate(p.candidate);
      else pc.pendingCandidates.push(p.candidate);
    }
  }
  mute() {for(const t of this.local.getAudioTracks())t.enabled=!t.enabled;this.onChange();}
  async video() {
    if(!this.camera) {
      const stream=await navigator.mediaDevices.getUserMedia({video:true});
      this.camera=stream.getVideoTracks()[0];
    } else this.camera.enabled=!this.camera.enabled;
    if(!this.screen)await this.replaceVideo(this.camera);
    this.onChange();
  }
  async share() {
    if(this.screen){this.screen.getTracks().forEach(t=>t.stop());this.screen=null;await this.replaceVideo(this.camera);this.onChange();return;}
    this.screen=await navigator.mediaDevices.getDisplayMedia({video:true});
    const track=this.screen.getVideoTracks()[0];
    track.onended=()=>{this.screen=null;this.replaceVideo(this.camera).catch(this.onError);this.onChange();};
    await this.replaceVideo(track);this.onChange();
  }
  async replaceVideo(track) {
    for(const pc of this.connections.values()) {
      const transceiver=pc.getTransceivers().find(t=>t.receiver.track.kind==='video');
      if(transceiver)await transceiver.sender.replaceTrack(track);
    }
  }
  async close() {
    if(this.closed)return;
    this.closed=true;
    this.events?.close();
    for(const pc of this.connections.values())pc.close();
    this.local?.getTracks().forEach(t=>t.stop());this.camera?.stop();this.screen?.getTracks().forEach(t=>t.stop());
    try {await this.post('leave');}catch{}
    this.onChange();
  }
}
