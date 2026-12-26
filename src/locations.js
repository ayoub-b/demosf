// Stereo location recordings are the largest decoded assets. Keep a playing
// track and one neighbour. A third location waits for the old tail to end.
const clamp = x => Math.max(0, Math.min(1, x));
const names = ['avenue', 'terrace', 'market', 'alley', 'balcony', 'surf'];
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
    if(!names.includes(name) || this.active.has(name) || this.loading ||
        this.active.size>=2 || this.street.c.currentTime<this.retry.get(name)) return;
    this.loading=name;
    try {
      await this.decode(name);
      const bed=this.street.beds[name];
      if(bed) {
        this.active.set(name,bed);
        this.retry.delete(name);
      } else this.retry.set(name,this.street.c.currentTime+30);
    } finally { this.loading=null; }
  }
  release(name,bed) {
    const s=this.street;
    const buffer=s.buffers[name];
    if(bed) {
      bed.source.stop();
      bed.output.disconnect();
    }
    this.active.delete(name);
    delete s.buffers[name];
    delete s.beds[name];
    delete s.ends[name];
    s.pcmBytes-=buffer.length*buffer.numberOfChannels*4;
  }
  update(w,calm,sea,day) {
    const s=this.street, t=s.c.currentTime;
    const focus=this.focus(t);
    const target=location(w,calm,sea,day,this.target);
    this.target=target;
    if(this.active.has(target)) this.audible=target;
    if(!this.active.has(this.audible)) this.audible=this.active.keys().next().value;
    for(let [name,bed] of this.active) {
      if(name!==this.audible) {
        if(!bed) {
          if(!this.active.has(target)) this.release(name,null);
          continue;
        }
        if(bed.fading==null) {
          bed.fading=t;
          bed.gain.setTargetAtTime(0,t,.27);
        }
        if(t-bed.fading>1.65) {
          if(!this.active.has(target)) this.release(name,bed);
          else {
            // Cache PCM for a return to this street, without running a silent graph.
            bed.source.stop();
            bed.output.disconnect();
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
      switch(name) {
        case 'market':
          gain=.36;
          pan=(w.crowdPan||0)*.24;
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
      bed.gain.setTargetAtTime(gain*speech*(w.rider?.wet?.68:1),t,.33);
      bed.pan.setTargetAtTime(pan,t,.16);
      bed.cutoff.setTargetAtTime(hz,t,.32);
    }
    if(!this.active.has(target) && this.active.size<2 && !this.loading &&
       s.audio.on && !(t<this.retry.get(target))) this.pending=this.prepare(target);
  }
}
