import { obstructed } from './spatial.js';

// Stereo location recordings are the largest decoded assets. Keep a playing
// track and one neighbour. A third location waits for the old tail to end.
const clamp = x => Math.max(0, Math.min(1, x));
const counts={avenue:5,market:5,alley:5,terrace:3,balcony:5,surf:2};
const group=key=>key?.replace(/\d+$/, '');

// Shuffle a complete set before starting over. Exclude the last take at
// the boundary. All choices stay local to the audio engine.
export function refill(name,previous,random=Math.random) {
  const items=Array.from({length:counts[name]},(_,i)=>i ? name+(i+1) : name);
  for(let i=items.length-1;i>0;i--) {
    const k=Math.floor(random()*(i+1));
    [items[i],items[k]]=[items[k],items[i]];
  }
  if(items.at(-1)===previous) [items[0],items[items.length-1]]=[items.at(-1),items[0]];
  return items;
}

export function location(w, calm, sea, day, previous) {
  const b=w.rider;
  const market=b ? Math.hypot(b.x-753,b.z+12) : Infinity;
  const margin=name=>name===previous ? 6 : 0;
  if((w.hour??14)>6 && (w.hour??14)<20 && market<32+margin('market')) return 'market';
  if(w.cafe && w.cafe.d<12+margin('terrace')) return 'terrace';
  if(sea>(previous==='surf'?.49:.56)) return 'surf';
  if(day<(previous==='balcony'?.53:.43)) return 'balcony';
  if(w.medina || calm>(previous==='alley'?.62:.77)) return 'alley';
  return 'avenue';
}

export class Locations {
  constructor(street,decode) {
    this.street=street;
    this.decode=decode;
    this.presence=street.c.createBiquadFilter();
    this.presence.type='peaking';
    this.presence.frequency.value=2100;
    this.presence.Q.value=.7;
    this.presence.connect(street.audio.world);
    this.lastFocus=0;
    this.active=new Map();
    this.order=new Map();
    this.last=new Map();
    this.visits=0;
    this.retry=new Map();
  }
  // The stereo location shares a single presence filter before the master.
  // Leave the engine, syllables and close Foley untouched.
  focus(t) {
    const s=this.street, v=s.voice;
    const distance=v?.distance ?? 0;
    const near=v && t<v.until && !v.blocked ? clamp((10-distance)/5) : 0;
    if(this.lastFocus!==near) {
      this.presence.gain.setTargetAtTime(-3.4*near,t,near>this.lastFocus ? .065 : .30);
      this.lastFocus=near;
    }
    return near;
  }
  async prepare(name) {
    if(!counts[group(name)] || this.active.has(name) || this.loading ||
        this.active.size>=2 || this.street.c.currentTime<this.retry.get(name)) return;
    this.loading=name;
    try {
      await this.decode(name);
      if(this.street.buffers[name]) {
        // The vendor stem is optional and follows just this field recording.
        if(name==='market3') await this.decode('vendor');
        this.active.set(name,null);
        this.retry.delete(name);
      } else this.retry.set(name,this.street.c.currentTime+30);
    } finally { this.loading=null; }
  }
  stop(bed) {
    bed.source.stop();
    bed.output.disconnect();
    if(bed.stall) {
      bed.stall.source.stop();
      bed.stall.channel.close();
    }
  }
  release(name,bed) {
    const s=this.street;
    if(bed) this.stop(bed);
    this.active.delete(name);
    delete s.beds[name];
    for(const key of name==='market3' ? [name,'vendor'] : [name]) {
      const buffer=s.buffers[key];
      if(!buffer) continue;
      delete s.buffers[key];
      delete s.ends[key];
      s.pcmBytes-=buffer.length*buffer.numberOfChannels*4;
    }
  }
  // An isolated count from the same field take stays at the west stall.
  // Both sources use the same start offset and wrap together on a slow link.
  countAtStall(bed,w,t,level) {
    const s=this.street, c=s.c, rider=w.rider;
    const x=741-rider.x, z=-21.3-rider.z, d=Math.hypot(x,z);
    if(!bed.stall) {
      const direct=c.createGain(), source=c.createBufferSource();
      direct.gain.value=0;
      const channel=s.spatial.channel(x,z,0,false);
      source.buffer=s.buffers.vendor;
      source.loop=true;
      source.loopEnd=bed.source.loopEnd;
      source.connect(direct).connect(channel.node).connect(this.presence);
      source.start(bed.startTime,bed.offset);
      bed.stall={source,channel,direct};
    }
    const stall=bed.stall;
    if(t>=(stall.probeAt||0)) {
      stall.probeAt=t+.18;
      stall.blocked=d<33 && obstructed(w.city,rider,x,z);
    }
    const gain=level*clamp((33-d)/22)/(1+d*.052);
    stall.direct.gain.setTargetAtTime(gain*(stall.blocked?.17:1),t,.095);
    stall.channel.steer(x,z,w.yaw??rider.yaw??0);
  }
  choose(name,t) {
    let order=this.order.get(name);
    if(!order?.length) {
      order=refill(name,this.last.get(name));
      this.order.set(name,order);
    }
    // A missing file must never silence the rest of a neighbourhood.
    return order.findLast(key=>!(t<this.retry.get(key))) ?? this.last.get(name) ?? name;
  }
  update(w,calm,sea,day) {
    const s=this.street, t=s.c.currentTime;
    const focus=this.focus(t);
    const zone=location(w,calm,sea,day,this.target);
    if(zone!==this.target) {
      this.target=zone;
      // Preserve the cached recording on a quick U-turn.
      this.queued=zone===this.audible ? this.current : [...this.active.keys()].find(key=>group(key)===zone) || this.choose(zone,t);
    }
    if(t<this.retry.get(this.queued)) this.queued=this.choose(zone,t);
    const rotating=zone===this.audible;
    if(rotating && this.current===this.queued && t>=this.rotateAt-5) {
      this.queued=this.choose(zone,t);
    }
    const target=this.queued;
    if(target!==this.current && this.active.has(target) && (!rotating || t>=this.rotateAt)) {
      this.current=target;
      this.audible=zone;
      this.visits++;
      this.last.set(zone,target);
      if(!this.order.has(zone)) this.order.set(zone,refill(zone,target));
      const order=this.order.get(zone);
      if(order?.includes(target)) order.splice(order.indexOf(target),1);
      // The loop is a safety net when a transfer stalls.
      this.rotateAt=t+s.ends[target]-2.5-Math.random()*1.25;
    }
    for(let [name,bed] of this.active) {
      if(name!==this.current) {
        if(name===target) continue;
        if(!bed) {
          if(!this.active.has(target)) this.release(name,null);
          continue;
        }
        if(bed.fading==null) {
          bed.fading=t;
          bed.gain.setTargetAtTime(0,t,.27);
          bed.stall?.direct.gain.setTargetAtTime(0,t,.21);
        }
        if(t-bed.fading>1.65) {
          if(!this.active.has(target)) this.release(name,bed);
          else {
            // Cache PCM for a return to this street, without running a silent graph.
            this.stop(bed);
            delete s.beds[name];
            this.active.set(name,null);
          }
        }
        continue;
      }
      if(!bed) {
        bed=s.beds[name]=s.loop(name,this.presence);
        this.active.set(name,bed);
      }
      bed.fading=null;
      let gain=.31,pan=0,hz=14000;
      switch(this.audible) {
        case 'market':
          gain=.36;
          if(w.rider) {
            gain*=1-.45*clamp((Math.hypot(w.rider.x-753,w.rider.z+12)-19)/15);
            pan=(w.crowdPan||0)*.24;
          }
          break;
        case 'terrace':
          gain=.29+.13*clamp(1-(w.cafe?.d??18)/16);
          pan=(w.cafe?.pan||0)*.32;
          break;
        case 'surf': gain=.42*sea; break;
        case 'alley': gain=.23+.08*(w.crowd||0); break;
        case 'balcony': gain=.235*(1-.5*calm); hz=9400; break;
        case 'avenue':
          gain=.31*(1-.62*calm)*(.57+.43*day)*(1-.58*sea);
          hz=12500-7300*calm;
          break;
      }
      // Make space for a face-to-face exchange, leave the distant chatter.
      const speech=1-.27*focus;
      const level=gain*speech*(w.rider?.wet?.68:1);
      bed.gain.setTargetAtTime(level,t,.33);
      if(name==='market3' && w.rider && s.buffers.vendor) this.countAtStall(bed,w,t,level);
      bed.pan.setTargetAtTime(pan,t,.16);
      bed.cutoff.setTargetAtTime(hz,t,.32);
    }
    if(target && !this.active.has(target) && this.active.size<2 && !this.loading &&
       s.audio.on && !(t<this.retry.get(target))) this.pending=this.prepare(target);
  }
}
