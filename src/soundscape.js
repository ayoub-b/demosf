import { Spatial, relative, wallsAt, reflection, obstructed } from './spatial.js';
import { Locations } from './locations.js';
import { voices } from './voices.js';

const fades = { petrol:.46, market:1.55, alley:1.8, balcony:2.1, braking: .17, showers: 1.6, bus: .5, rail: .52, chain: .24, avenue: 2, terrace: 1.4, surf: 2, motor: .32, scooter: .24, hub: .16, tread: .4 };
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

// Derive jaw aperture and a separate rounded-to-wide lip control from each
// take. A 20 ms window captures fast syllables. Two simple filters separate
// low, middle and fricative energy without allocating an analyser per actor.
export function speechMotion(buffer,start,duration,clock,when) {
  const hz=50, src=buffer.getChannelData(0), rate=buffer.sampleRate;
  const first=Math.round(start*rate), end=Math.min(src.length,first+Math.round(duration*rate));
  const n=Math.ceil(duration*hz), jaw=new Float32Array(n+3), lips=new Float32Array(n+3);
  const a=1-Math.exp(-2*Math.PI*510/rate), b=1-Math.exp(-2*Math.PI*1900/rate);
  let peak=.015, low=0, mid=0;
  for(let i=1;i<=n;i++) {
    const from=first+Math.round((i-1)*rate/hz), to=Math.min(end,first+Math.round(i*rate/hz));
    let power=0, bass=0, hiss=0;
    for(let j=from;j<to;j++) {
      const x=src[j];
      low+=a*(x-low);
      mid+=b*(x-mid);
      power+=x*x;
      bass+=low*low;
      hiss+=(x-mid)*(x-mid);
    }
    const bright=hiss/(power+1e-8);
    lips[i]=clamp(1.42-2.36*bass/(power+1e-8)+bright,-1,1);
    jaw[i]=Math.sqrt(power/Math.max(1,to-from))*(1-Math.min(.83,bright*1.95));
    peak=Math.max(peak,jaw[i]);
  }
  for(let i=1;i<=n;i++) {
    const open=Math.sqrt(clamp((jaw[i]/peak-.042)*1.6,0,1));
    lips[i]*=Math.min(1,open*2);
    jaw[i]=open;
  }
  const sample=(values,lead)=>{
    const age=clock.currentTime-when;
    if(age<0 || age>=duration)return 0;
    const frame=age*hz+.5+lead, i=Math.floor(frame), t=frame-i;
    return ((values[i-1]||0)*(1-t)+values[i]*(2-t)+values[i+1]*(1+t)+(values[i+2]||0)*t)*.25;
  };
  const motion=()=>sample(jaw,0);
  // Lip shaping anticipates the vowel slightly.
  motion.width=()=>sample(lips,.45);
  return motion;
}

// Join the tail to the head after decoding so encoder padding never sits on the seam.
function splice(buffer, seconds) {
  const n = Math.round(buffer.sampleRate * seconds);
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < n; i++) {
      const t = i / n * Math.PI / 2;
      data[i] = data[data.length - n + i] * Math.cos(t) + data[i] * Math.sin(t);
    }
  }
  return buffer.duration - seconds;
}

export { obstructed };

export class Soundscape {
  constructor(audio) {
    this.audio = audio;
    this.c = audio.c;
    this.buffers = {};
    this.ends = {};
    this.beds = {};
    this.traffic = new Map();
    this.nextVoice = 0;
    this.speakers=new Set();
    this.clips=new Map();
    this.spatial=new Spatial(this.c,globalThis.navigator?.hardwareConcurrency<=4 ? 2 : 3);
  }

  load() {
    if (this.ready) return this.ready;
    this.pcmBytes = 0;
    const queue = ['chain', 'tread', 'hub', 'motor', 'petrol', 'scooter', 'close', 'voices', 'horns',
      'bus', 'rail', 'stall', 'brass', 'birds', 'gulls', 'valve', 'neighbours', 'shops', 'foley', 'braking','street','friends'];
    // Limit decoded memory independently of the hardware sample rate.
    const decoder = rate => {
      try { return new OfflineAudioContext(1, 1, rate); } catch { return this.c; }
    };
    const street = decoder(32000), speech = decoder(18000), dialogue = decoder(16000), effects = decoder(24000);
    const loadOne = async (name,zone=false) => {
      try {
        const response = await fetch(new URL('../assets/audio/' + name + '.mp3', import.meta.url));
        if (!response.ok) throw Error(response.status);
        const bytes = await response.arrayBuffer();
        const context=name==='vendor' ? dialogue : zone || ['foley','braking','street','close','chain','hub','tread','showers','bus','motor','petrol','scooter'].includes(name) ? effects
          : name==='voices' ? speech : ['neighbours','shops','friends'].includes(name) ? dialogue : street;
        const buffer=await context.decodeAudioData(bytes);
        this.pcmBytes += buffer.numberOfChannels * buffer.length * 4;
        const fade=fades[name.replace(/\d+$/, '')];
        if (fade) this.ends[name]=splice(buffer,fade);
        this.buffers[name] = buffer;
        if (!zone && fade && !['bus','motor','petrol','scooter'].includes(name))
          this.beds[name]=this.loop(name);
      } catch (error) {
        console.warn('Street audio unavailable:', name, error);
      }
    };
    // Keep at most one short conversation per active pair. The browser
    // can cache the compressed file without pinning a full cast in RAM.
    const short=async(path,context,signal)=>{
      try {
        const response=await fetch(new URL('../assets/audio/'+path+'.mp3',import.meta.url),{signal});
        if(response.ok) {
          const compressed=await response.arrayBuffer();
          if(!signal?.aborted)return await context.decodeAudioData(compressed);
        }
      } catch { /* Optional local detail may be unavailable or cancelled. */ }
      return null;
    };
    this.extra=(name,signal)=>short(name,effects,signal);
    this.exchange=(topic,signal)=>short('casa/'+topic,dialogue,signal);
    this.locations=new Locations(this,name=>loadOne(name,true));
    this.loadRain = () => this.rainReady ??= this.ready.then(() => loadOne('showers'));
    const worker = async () => { while (queue.length) await loadOne(queue.shift()); };
    return this.ready = Promise.all([worker(), worker()]);
  }

  // Only a selected vehicle can own an extra loop. Abort a stale fetch if
  // someone changes modes twice while still on a slow mobile connection.
  travel(rider) {
    const key={motorbike:'moto',skateboard:'board',carrossa:'hooves'}[rider?.vehicle];
    const old=this.personal, t=this.c.currentTime;
    if(old?.key===key)return;
    if(old) {
      old.request.abort();
      if(!old.bed && old.bytes) {
        this.pcmBytes-=old.bytes;
        delete this.buffers[old.key];
      }
      if(old.bed) {
        const {bed}=old;
        bed.gain.setTargetAtTime(0,t,.026);
        bed.source.onended=()=>{
          bed.output.disconnect();
          this.pcmBytes-=old.bytes;
        };
        bed.source.stop(t+.13);
        delete this.buffers[old.key];
        delete this.ends[old.key];
      }
      this.personal=null;
    }
    if(!key)return;
    const slot=this.personal={key,request:new AbortController()};
    slot.ready=this.extra(key,slot.request.signal).then(buf=>{
      if(!buf || slot!==this.personal)return;
      slot.bytes=buf.length*buf.numberOfChannels*4;
      this.pcmBytes+=slot.bytes;
      this.buffers[key]=buf;
      if(key!=='hooves') {
        this.ends[key]=splice(buf,key==='board'?.39:.18);
        slot.bed=this.loop(key);
      } else {
        slot.previous=rider.model.group.userData.phase;
      }
    });
  }

  vehicleSound(w) {
    const b=w.rider,t=this.c.currentTime;
    this.travel(this.audio.on?b:null);
    const slot=this.personal;
    if(!slot)return;
    const speed=w.live===false?0:Math.abs(w.v), {bed,key}=slot;
    if(key==='hooves' && this.buffers.hooves) {
      const {phase,trot}=b.model.group.userData;
      const prev=slot.previous;
      slot.previous=phase;
      if(speed<.08 || !this.audio.on || Math.abs(phase-prev)<.00001)return;
      const crossed=f=>b.v>=0 ? (prev<=phase ? prev<f && phase>=f : prev<f || phase>=f)
        : (prev>=phase ? prev>f && phase<=f : prev>f || phase<=f);
      const offsets=[0,.26*(1-trot),.5,.5+.26*(1-trot)];
      for(let i=0;i<4;i++) {
        if((trot>.82 && i%2) || !crossed(offsets[i]))continue;
        const starts=[.33,.63,.94,1.27,1.86,2.22];
        // No repeated shoe sample on successive contacts.
        slot.beat=((slot.beat||0)+1+Math.floor(Math.random()*(starts.length-1)))%starts.length;
        const at=starts[slot.beat];
        this.play('hooves',at,.245,.37+.12*trot,(i<2?-.15:.15),.05,.95+Math.random()*.09);
      }
    }
    if(!bed)return;
    const bike=key==='moto',gas=b.throttle||0;
    const gain=bike ? .20+.16*gas+.08*Math.min(speed/13,1)
      : Math.min(1,speed*.45)*(w.ground==='asphalt'?.33:.44);
    bed.gain.setTargetAtTime(w.live===false?0:gain,t,.065);
    bed.rate.setTargetAtTime(bike?b.rpm||.8:Math.min(1.62,.49+.133*speed),t,.064);
    bed.cutoff.setTargetAtTime(bike?2400+gas*5500:3100+690*speed,t,.11);
    if(!bike && b.kickCount!==slot.kick) {
      if(b.kickWeight>.3 && speed>.1 && this.buffers.foley)this.play('foley',0,.23,.23,.17,0,.91);
      slot.kick=b.kickCount;
    }
  }

  loop(name, to=this.audio.world) {
    const c = this.c, source = c.createBufferSource(), filter = c.createBiquadFilter();
    const level = c.createGain(), pan = c.createStereoPanner();
    source.buffer = this.buffers[name];
    source.loop = true;
    source.loopEnd = this.ends[name];
    filter.frequency.value = 14000;
    filter.Q.value = -.5;
    level.gain.value = 0;
    source.connect(filter).connect(level).connect(pan).connect(to);
    const offset=Math.random() * (to===this.locations?.presence ? 1 : source.loopEnd);
    const startTime=this.c.currentTime;
    source.start(startTime,offset);
    return { source, startTime, offset, output: pan, gain: level.gain, cutoff: filter.frequency, pan: pan.pan, rate: source.playbackRate };
  }

  // The pending answer and both sources can share one decoded clip.
  // Count it once and release it after the last source finishes.
  retain(clip) {
    const bytes=clip.numberOfChannels*clip.length*4;
    if(!this.clips.has(clip))this.pcmBytes+=bytes;
    this.clips.set(clip,(this.clips.get(clip)||0)+1);
    return ()=>{
      const n=this.clips.get(clip)-1;
      if(n)this.clips.set(clip,n);
      else { this.clips.delete(clip);this.pcmBytes-=bytes; }
    };
  }

  play(name, start, duration, volume, pan, far, rate = 1, spatial = null, clip = null) {
    const source = this.c.createBufferSource();
    source.buffer = clip || this.buffers[name];
    source.playbackRate.value = rate;
    const release=clip && this.retain(clip);
    if (spatial) source.onended = () => {
      release?.();
      if (spatial.person?.mouth===spatial.motion && spatial.person) spatial.person.mouth=null;
      this.speakers.delete(spatial);
      spatial.channel.close();
      spatial.send.disconnect();
      if (this.voice === spatial) this.voice = null;
      if (this.background === spatial) this.background = null;
    };
    const env = this.audio.gain(0, spatial ? spatial.input : this.audio.chain(volume, pan, far));
    source.connect(env);
    const t = this.c.currentTime, end = t + duration / rate;
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(1, t + .008);
    env.gain.setValueAtTime(1, end - .05);
    env.gain.linearRampToValueAtTime(0, end);
    if (spatial?.person) {
      spatial.motion=speechMotion(source.buffer,start,duration,this.c,t);
      spatial.person.mouth=spatial.motion;
    }
    source.start(t, start, duration);
  }

  bird(name, pan, far) {
    if (!this.buffers[name]) return false;
    const gull = name === 'gulls';
    const cuts = gull ? [[.4, 1.94], [2.28, 2.76], [5, 1.4]] : [[.5, 2.5], [3, 1.6], [4.8, 2.6]];
    const [start, length] = cuts[Math.floor(Math.random() * cuts.length)];
    this.play(name, start, length, (gull ? .13 : .095) * (1 - far), pan, far, .9 + .2 * Math.random());
    return true;
  }

  horn(pan, far, kind) {
    if (!this.buffers.horns) return false;
    const [start, length] = [[.03, .61], [1.32, .76], [4.46, 1.41]][kind];
    this.play('horns', start, length, .32 * (1 - .8 * far), pan, far, .92 + Math.random() * .16);
    return true;
  }

  takes(person) {
    if (!this.buffers.voices) return [];
    if (person?.f == null) return voices;
    return voices.filter(([id]) => (id[0] === 'f') === person.f);
  }

  speak(ar, person, pan, far) {
    const now = this.c.currentTime;
    if (now < this.nextVoice || !this.audio.on) return;
    const matches = this.takes(person).filter(v => v[1] === ar);
    if (!matches.length) return;
    const fresh = matches.filter(v => v[0] !== this.lastVoice);
    const same = matches.filter(v => v[0] === person?.voice);
    const pool = same.length ? same : fresh.length ? fresh : matches;
    const [id, , start, duration] = pool[Math.floor(Math.random() * pool.length)];
    this.lastVoice = id;
    if (person) person.voice = id;
    this.utter('voices', start, duration, person, pan, far);
  }

  utter(name, start, duration, person, pan, far, behind = false, clip = null) {
    const ambient = name === 'local' || name === 'neighbours' || name === 'shops' || name==='stall' || name==='friends';
    if (!behind) this.nextVoice = this.c.currentTime + duration + (ambient ? .12 : .25);
    if (!ambient) this.audio.duck(duration + .35);
    const input=this.c.createBiquadFilter(),level=this.c.createGain();
    const placed=Number.isFinite((person?.X??person?.x)+(person?.Z??person?.z));
    const channel=this.spatial.channel(pan*3,-Math.sqrt(Math.max(0,1-pan*pan))*3,
      person?.sits ? -.35 : .08, placed && !behind);
    const stereo=channel.node;
    input.frequency.value = 14000;
    level.gain.value = (behind ? .19 : .58) * (1 - far);

    input.connect(level).connect(stereo).connect(this.audio.world);
    const send = this.audio.gain(.2, this.audio.echo);
    stereo.connect(send);
    const voice = { input, level, stereo, channel, send, person, ambient, behind, until:this.c.currentTime+duration, distance:far*24, calling:name==='stall' && !start };
    this.speakers.add(voice);
    if(behind) this.background=voice;
    else this.voice=voice;
    this.play(name, start, duration, 1, pan, far, 1, voice, clip);
  }

  contact(event,city,rider,yaw) {
    if(!this.buffers.foley || !this.audio.on || !rider) return;
    const dx=event.x-rider.x,dz=event.z-rider.z,d=Math.hypot(dx,dz);
    const cup=event.id>=8, now=this.c.currentTime;
    if(d>=11 || now<(cup?this.nextCup:this.nextStep) || obstructed(city,rider,dx,dz)) return;
    if(cup) this.nextCup=now+.65;
    else this.nextStep=now+.105;
    const pan=(dx*Math.cos(yaw)+dz*Math.sin(yaw))/Math.max(1.3,d);
    const gain=(cup?.27:.46)*(1-d/11)/(1+d*.33);
    const rate=clamp(1/(event.size||1)+.06*Math.sin(event.id*4.8),.84,1.14);
    this.play('foley',cup?3.36+(event.id-8)*.56:event.id*.42,cup?.56:.42,gain,pan,d/15,rate);
  }

  // Keep the café at its world position even when a different café becomes
  // nearest. The recording can fade behind a corner as the rider moves.
  cafe(w,yaw) {
    const {rider,cafe,city}=w, now=this.c.currentTime;
    if(!rider || !this.buffers.street || !this.audio.on) return;
    let scene=this.counter;
    const d=cafe?.d??Infinity;
    if(!scene && d<11 && Number.isFinite(cafe.x+cafe.z)) {
      if(!this.nextCafe) this.nextCafe=now+.65;
      if(now<this.nextCafe)return;
      const index=((this.cue??-1)+1+Math.floor(Math.random()*3))%4;
      this.cue=index;
      const [start,duration,volume]=[[8.95,2.95,.51],[11.9,1.1,.38],[13,1.6,.41],[14.6,3.4,.31]][index];
      const input=this.c.createBiquadFilter(),level=this.c.createGain();
      level.gain.value=0;
      const [right,back]=relative(cafe.x,cafe.z,yaw);
      const channel=this.spatial.channel(right,back,-.53,false);
      input.connect(level).connect(channel.node).connect(this.audio.world);
      const send=this.audio.gain(.2,this.audio.echo);
      channel.node.connect(send);
      scene=this.counter={input,level,channel,send,volume,x:rider.x+cafe.x,z:rider.z+cafe.z,until:now+duration};
      this.play('street',start,duration,1,0,0,1,scene);
      this.nextCafe=now+duration+3+Math.random()*7;
    }
    if(!scene)return;
    if(now>=scene.until) {this.counter=null;return}
    const x=scene.x-rider.x,z=scene.z-rider.z,dist=Math.hypot(x,z);
    const blocked=dist<15 && obstructed(city,rider,x,z);
    scene.level.gain.setTargetAtTime(scene.volume*clamp(1-dist/15,0,1)*(blocked?.14:1),now,.09);
    scene.input.frequency.setTargetAtTime(blocked?730:14000/(1+dist*.12),now,.09);
    scene.channel.steer(x,z,yaw);
  }

  // The recorded pass already contains a Doppler shift. Line up its loudest
  // point with closest approach, then follow the real source through the turn.
  approach(q,owner,blocked,yaw,tram=false) {
    if(!this.audio.on || !this.buffers.close || !owner) return;
    const c=this.c, now=c.currentTime, d=tram?q.front:q.d;
    const speed=tram?q.frontSpeed:q.v;
    const scooter=q.kind==='scooter', range=tram?13:6.5;
    let pass=owner.pass;
    if(pass && now>=pass.end) pass=owner.pass=null;
    if(!pass) {
      if(blocked || speed<3.6 || d>24 || now<(owner.again||0) ||
          now<(this.nextPass||0)) return;
      const v2=q.vx*q.vx+q.vz*q.vz;
      if(!(v2>16)) return;
      const time=-(q.x*q.vx+q.z*q.vz)/v2;
      if(time<.08 || time>(tram?2:1.05)) return;
      const miss=Math.hypot(q.x+time*q.vx,q.z+time*q.vz);
      if(miss>range) return;
      const bus=q.kind==='bus';
      const alt=this.buffers.street && (bus || scooter && !this.lastMoped);
      if(scooter) this.lastMoped=!!alt;
      const [start,span,peak]=tram ? [8.9,6.06,2.1] : alt && bus ? [0,5.05,1.95]
        : alt ? [5.05,3.9,1.36] : scooter ? [22.06,3.24,1.27]
        : ['taxi','van','grand','bus'].includes(q.kind) ? [0,3.2,1.12] : [3.2,3.6,1.21];
      const rate=clamp(.81+.018*Math.sqrt(v2),.89,1.17);
      const skip=Math.max(0,peak-time*rate);
      const source=c.createBufferSource(), tone=c.createBiquadFilter();
      const [right,back]=relative(q.x,q.z,yaw);
      const channel=this.spatial.channel(right,back,bus || tram ? -.66 : -1.05,true);
      const pan=channel.node;
      const amp=this.audio.gain(0,this.audio.world);
      const send=this.audio.gain(.17,this.audio.echo);
      amp.connect(send);
      source.buffer=alt ? this.buffers.street : this.buffers.close;
      source.playbackRate.value=rate;

      source.connect(tone).connect(pan).connect(amp);
      // A short, darker reflection reaches the opposite side of the street.
      // Keep the delayed signal much quieter than the passing vehicle.
      const echo=c.createDelay(.12), bounce=c.createStereoPanner();
      const cut=c.createBiquadFilter(), returnLevel=this.audio.gain(0,this.audio.world);
      cut.frequency.value=3100;
      const reflected=reflection(this.facades,q.x,q.z,yaw);
      echo.delayTime.value=reflected?.delay??.048;
      returnLevel.gain.value=reflected?.gain??.025;
      bounce.pan.value=reflected?.pan??-q.pan;
      amp.connect(echo).connect(cut).connect(bounce).connect(returnLevel);
      source.onended=()=>{channel.close();amp.disconnect();send.disconnect();returnLevel.disconnect()};
      source.start(now,start+skip,span-skip);
      pass=owner.pass={tone,channel,amp,bounce,reflected,end:now+(span-skip)/rate,train:q.train};
      owner.again=now+(tram?9:5);
      this.nextPass=now+.74;
    }
    const distance=tram?q.d:d;
    const volume=blocked || speed<1 || (tram && q.train!==pass.train) ? 0
      : (tram ? .85 : scooter ? .70 : .81)*clamp(1-distance/(range*3),0,1);
    pass.amp.gain.setTargetAtTime(volume,now,.057);
    pass.tone.frequency.setTargetAtTime(16500/(1+distance*.054),now,.07);
    const x=tram ? q.ax : q.x, z=tram ? q.az : q.z;
    pass.channel.steer(x,z,yaw);
    const image=pass.reflected && reflection(this.facades,x,z,yaw);
    pass.bounce.pan.setTargetAtTime(image?.pan??-q.pan,now,.07);
  }

  update(w, calm, sea, day) {
    const now = this.c.currentTime, speed = Math.abs(w.v), moving = Math.min(1, speed / 6);
    const set = (p, value, time = .09) => p.setTargetAtTime(value, now, time);
    const { tread, hub, rail, chain } = this.beds;
    this.locations?.update(w,calm,sea,day);
    this.vehicleSound(w);
    const alternate=!!w.rider?.vehicle && w.rider.vehicle!=='bicycle';
    const { city, rider, yaw = rider?.yaw ?? 0 } = w;
    this.cafe(w,yaw);
    if(w.step) this.contact(w.step,city,rider,yaw);
    if(w.cup) this.contact(w.cup,city,rider,yaw);
    const rim=this.beds.braking;
    if(rim) {
      const pressure=alternate?0:clamp(w.brake||0,0,1);
      const load=Math.sqrt(pressure)*Math.min(1,speed/3.5);
      set(rim.gain,load*(rider?.wet?.19:.115),.052);
      set(rim.rate,.63+Math.min(.75,speed*.066),.1);
      set(rim.cutoff,1800+load*6700);
      if(pressure>.34 && !this.squeezed && this.buffers.foley && this.audio.on) {
        this.play('foley',5.6,.28,.21,.08,0,.98);
        this.squeezed=true;
      }
      if(pressure<.12) this.squeezed=false;
    }
    if (rider?.wet && this.audio.on) this.loadRain?.();
    const rain = this.beds.showers;
    if (rain) {
      set(rain.gain, rider?.wet ? .56 + .13 * moving : 0, .35);
      set(rain.cutoff, 8200 + 5000 * moving, .25);
    }
    // The convolver is shared by the street effects and vehicle reflections.
    if (city && rider && now >= (this.probeAt || 0)) {
      this.probeAt = now + .32;
      this.facades=wallsAt(city,rider);
      const walls=this.facades.length;
      set(this.audio.echo.gain, .30 + walls * .135, .45);
    }
    for(const voice of this.speakers) {
      if(!voice || now>=voice.until) continue;
      // A one-shot with only a pan and distance has no position to track.
      const speaker = voice?.person, sx = speaker?.X ?? speaker?.x, sz = speaker?.Z ?? speaker?.z;
      if (rider && Number.isFinite(sx) && Number.isFinite(sz)) {
        const x = sx - rider.x, z = sz - rider.z;
        const d = Math.hypot(x, z);
        const blocked = d < 44 && obstructed(city, rider, x, z);
        voice.distance=d;
        voice.blocked=blocked;
        const rear=clamp((z*Math.cos(yaw)-x*Math.sin(yaw))/Math.max(1,d),0,1);
        const level=voice.ambient ? (voice.calling ? .62 : .51)*Math.max(0,1-d/22)/(1+d*.10)
          : .58*Math.max(0,1-d/35)/(1+d*.052);
        set(voice.level.gain, level * (voice.channel.hrtf ? 1.16 : 1) * (voice.behind ? .52 : 1) * (blocked ? .28 : 1));
        voice.channel.steer(x,z,yaw);
        set(voice.input.frequency, blocked ? 860 : 14700 / (1 + d * .105 + rear*1.35));
        set(voice.send.gain, .19 + Math.min(.49, d * .034));
      }
    }
    if (rail && w.tram) {
      const tr = Math.max(0, 1 - w.tram.d / 65), speed = Math.min(1, (w.tram.v || 0) / 10);
      const blocked=tr>0 && Number.isFinite(w.tram.ax) && obstructed(city,rider,w.tram.ax,w.tram.az);
      this.approach(w.tram,rail,blocked,yaw,true);
      set(rail.gain,(blocked?.09:rail.pass?.25:.46)*tr*tr*speed);
      set(rail.cutoff,blocked?680:13500);
      set(rail.rate, .6 + .6 * speed);
      set(rail.pan, w.tram.pan);
    }
    if (chain) {
      const shifting=rider?.shift>0;
      if(shifting && !this.shifting && this.buffers.close && this.audio.on) {
        this.play('close',19.96+((rider.gear||1)-1)*.7,.7,.33,.13,0,.96+.08*Math.random());
      }
      this.shifting=shifting;
      set(chain.gain, w.pedal && !shifting ? moving * (.13 + .12 * (rider?.pressure || 0)) : 0, .052);
      set(chain.rate, .58 + (rider?.cadence ?? speed) * .072);
    }
    if (tread) {
      set(tread.gain, alternate?0:moving * (w.ground === 'asphalt' ? .17 : .1));
      set(tread.rate, .58 + .066 * speed);
    }
    if (hub) {
      set(hub.gain, alternate || w.pedal || speed < .7 ? 0 : .15 * Math.sqrt(moving), .045);
      set(hub.rate, clamp(speed / 5.8, .26, 1.85));
    }

    // Life reuses each vehicle's ear object. Hold onto its source as distances swap.
    const near = w.cars.slice(0, 5);
    for (const [car, loop] of this.traffic) {
      if (near.includes(car)) continue;
      set(loop.gain, 0, .04);
      loop.source.stop(now + .25);
      loop.pass?.amp.gain.setTargetAtTime(0,now,.04);
      this.traffic.delete(car);
    }
    for (const car of near) {
      const name = car.kind === 'scooter' ? 'scooter' : car.kind === 'bus' && this.buffers.bus ? 'bus'
        : this.buffers.petrol && !['taxi','van','bus'].includes(car.kind) ? 'petrol' : 'motor';
      if (!this.buffers[name]) continue;
      if (!this.traffic.has(car)) {
        const engine = this.loop(name);
        engine.source.onended = () => engine.send.disconnect();
        engine.send = this.audio.gain(.15, this.audio.echo);
        engine.output.connect(engine.send);
        this.traffic.set(car, engine);
      }
      const loop = this.traffic.get(car), bus = car.kind === 'bus';
      const proximity = (1 - car.d / 48) ** 2 / (1 + car.d / 13);
      const load = Math.min(1, car.v / 11);
      const acceleration = (car.v - (loop.lastSpeed ?? car.v)) / Math.max(.02, w.dt || .05);
      loop.lastSpeed = car.v;
      const throttle = clamp(acceleration / (bus ? 1.4 : 2.6), 0, 1);
      const shift = car.kind === 'scooter' ? 0 : car.v > 10 ? .14 : car.v > 5.6 ? .08 : 0;
      // A loaded engine rises into the next ratio, eases through the shift,
      // and settles back to a quieter idle as the throttle closes.
      const dt=Math.min(.15,w.dt||.05);
      loop.power=(loop.power||0)+(throttle-(loop.power||0))*(1-Math.exp(-dt*9));
      const target=.72+.60*load+.18*loop.power-shift+(bus ? -.048 : 0);
      loop.rpm=(loop.rpm??target)+(target-(loop.rpm??target))*(1-Math.exp(-dt*12));
      const pitch=loop.rpm;
      if (bus && car.v > 3) loop.rolling = true;
      if (bus && loop.rolling && car.v < .35) {
        loop.rolling = false;
        if (this.buffers.valve && car.d < 26 && !loop.blocked && now >= (this.valveAt || 0)) {
          this.valveAt = now + 2;
          this.play('valve', 0, 2.44, .24, car.pan, car.d / 32, .94 + Math.random() * .12);
        }
      }
      if (now >= (loop.probeAt || 0)) {
        loop.blocked = obstructed(city, rider, car.x, car.z);
        loop.probeAt = now + .14;
        set(loop.send.gain, loop.blocked ? .65 : .16);
      }
      this.approach(car,loop,loop.blocked,yaw);
      const rear=clamp(((car.z||0)*Math.cos(yaw)-(car.x||0)*Math.sin(yaw))/Math.max(1,car.d),0,1);
      set(loop.rate, pitch * (1 + clamp(car.close / 343, -.08, .08)));
      set(loop.pan, car.pan, .055);
      set(loop.cutoff, loop.blocked ? 630 : (850 + 9100 * proximity)/(1+rear*1.45));
      set(loop.gain, (loop.blocked ? .23 : 1) * proximity * (bus ? .67 : loop.pass ? .31 : .48) * (.38 + .47 * load + .31 * loop.power));
    }
  }
}
