import { voices } from './voices.js';

const fades = { braking: .17, showers: 1.6, bus: .5, rail: .52, chain: .24, avenue: 2, terrace: 1.4, surf: 2, motor: .32, scooter: .24, hub: .16, tread: .4 };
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

// Sample the existing metre-scale roof map, skipping both endpoints at doorways.
export function obstructed(city, rider, dx, dz) {
  if (!city || !rider) return false;
  const n = Math.ceil(Math.hypot(dx, dz) / 1.5);
  for (let i = 1; i < n; i++) {
    if (city.roof(rider.x + dx * i / n, rider.z + dz * i / n) > 1.6) return true;
  }
  return false;
}

export class Soundscape {
  constructor(audio) {
    this.audio = audio;
    this.c = audio.c;
    this.buffers = {};
    this.ends = {};
    this.beds = {};
    this.traffic = new Map();
    this.nextVoice = 0;
  }

  load() {
    if (this.ready) return this.ready;
    this.pcmBytes = 0;
    const queue = ['chain', 'tread', 'hub', 'avenue', 'motor', 'voices', 'scooter', 'horns',
      'bus', 'rail', 'terrace', 'surf', 'brass', 'birds', 'gulls', 'valve', 'neighbours', 'shops', 'foley', 'braking'];
    // Keep stereo ambience at its native rate. Speech doesn't need a 48/96 kHz device buffer.
    const decoder = rate => {
      try { return new OfflineAudioContext(1, 1, rate); } catch { return this.c; }
    };
    const street = decoder(32000), speech = decoder(18000), dialogue = decoder(16000), effects = decoder(24000);
    const loadOne = async name => {
      try {
        const response = await fetch(new URL('../assets/audio/' + name + '.mp3', import.meta.url));
        if (!response.ok) throw Error(response.status);
        const bytes = await response.arrayBuffer();
        const buffer = await (name==='foley' || name==='braking' ? effects : name === 'voices' ? speech : (name === 'neighbours' || name === 'shops') ? dialogue : street).decodeAudioData(bytes);
        this.pcmBytes += buffer.numberOfChannels * buffer.length * 4;
        if (fades[name]) this.ends[name] = splice(buffer, fades[name]);
        this.buffers[name] = buffer;
        if (fades[name] && !['bus', 'motor', 'scooter'].includes(name)) this.beds[name] = this.loop(name);
      } catch (error) {
        console.warn('Street audio unavailable:', name, error);
      }
    };
    this.loadRain = () => this.rainReady ??= this.ready.then(() => loadOne('showers'));
    const worker = async () => { while (queue.length) await loadOne(queue.shift()); };
    return this.ready = Promise.all([worker(), worker()]);
  }

  loop(name) {
    const c = this.c, source = c.createBufferSource(), filter = c.createBiquadFilter();
    const level = c.createGain(), pan = c.createStereoPanner();
    source.buffer = this.buffers[name];
    source.loop = true;
    source.loopEnd = this.ends[name];
    filter.frequency.value = 14000;
    filter.Q.value = -.5;
    level.gain.value = 0;
    source.connect(filter).connect(level).connect(pan).connect(this.audio.world);
    source.start(0, Math.random() * source.loopEnd);
    return { source, output: pan, gain: level.gain, cutoff: filter.frequency, pan: pan.pan, rate: source.playbackRate };
  }

  play(name, start, duration, volume, pan, far, rate = 1, spatial = null) {
    const source = this.c.createBufferSource();
    source.buffer = this.buffers[name];
    source.playbackRate.value = rate;
    if (spatial) source.onended = () => {
      if (spatial.person?.mouth===spatial.motion && spatial.person) spatial.person.mouth=null;
      spatial.stereo.disconnect();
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

  utter(name, start, duration, person, pan, far, behind = false) {
    const ambient = name === 'neighbours' || name === 'shops';
    if (!behind) this.nextVoice = this.c.currentTime + duration + (ambient ? .12 : .25);
    if (!ambient) this.audio.duck(duration + .35);
    const input = this.c.createBiquadFilter(), level = this.c.createGain(), stereo = this.c.createStereoPanner();
    input.frequency.value = 14000;
    level.gain.value = (behind ? .19 : .58) * (1 - far);
    stereo.pan.value = clamp(pan, -1, 1);
    input.connect(level).connect(stereo).connect(this.audio.world);
    const send = this.audio.gain(.2, this.audio.echo);
    stereo.connect(send);
    const voice = { input, level, stereo, send, person, ambient, behind };
    if(behind) this.background=voice;
    else this.voice=voice;
    this.play(name, start, duration, 1, pan, far, 1, voice);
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

  update(w, calm, sea, day) {
    const now = this.c.currentTime, speed = Math.abs(w.v), moving = Math.min(1, speed / 6);
    const set = (p, value, time = .09) => p.setTargetAtTime(value, now, time);
    const { avenue, terrace, surf, tread, hub, rail, chain } = this.beds;
    const { city, rider, yaw = rider?.yaw ?? 0 } = w;
    if(w.step) this.contact(w.step,city,rider,yaw);
    if(w.cup) this.contact(w.cup,city,rider,yaw);
    const rim=this.beds.braking;
    if(rim) {
      const pressure=clamp(w.brake||0,0,1);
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
      let walls = 0;
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        if (obstructed(city, rider, Math.sin(a) * 19, Math.cos(a) * 19)) walls++;
      }
      set(this.audio.echo.gain, .24 + walls * .16, .45);
    }
    for(let i=0;i<2;i++) {
      const voice=i ? this.background : this.voice;
      if(!voice) continue;
      // A one-shot with only a pan and distance has no position to track.
      const speaker = voice?.person, sx = speaker?.X ?? speaker?.x, sz = speaker?.Z ?? speaker?.z;
      if (rider && Number.isFinite(sx) && Number.isFinite(sz)) {
        const x = sx - rider.x, z = sz - rider.z;
        const d = Math.hypot(x, z);
        const blocked = d < 44 && obstructed(city, rider, x, z);
        const level = voice.ambient ? .51 * Math.max(0, 1-d/24) / (1+d*.055) : .62 * Math.max(0,1-d/38);
        set(voice.level.gain, level * (voice.behind ? .52 : 1) * (blocked ? .28 : 1));
        set(voice.stereo.pan, (x * Math.cos(yaw) + z * Math.sin(yaw)) / Math.max(3, d));
        set(voice.input.frequency, blocked ? 900 : 14500 / (1 + d * .09));
        set(voice.send.gain, .14 + Math.min(.38, d * .02));
      }
    }
    if (rail && w.tram) {
      const tr = Math.max(0, 1 - w.tram.d / 65), speed = Math.min(1, (w.tram.v || 0) / 10);
      set(rail.gain, .54 * tr * tr * speed);
      set(rail.rate, .6 + .6 * speed);
      set(rail.pan, w.tram.pan);
    }
    if (chain) {
      set(chain.gain, w.pedal ? moving * (.069 + .085 * (rider?.pressure || 0)) : 0, .072);
      set(chain.rate, .58 + (rider?.cadence ?? speed) * .072);
    }
    if (avenue) {
      set(avenue.gain, .24 * (1 - .8 * calm) * (1 - .68 * sea) * (.36 + .64 * day) * (w.medina ? .55 : 1), .8);
      set(avenue.cutoff, 1400 + 7600 * (1 - calm), .6);
    }
    if (terrace) {
      set(terrace.gain, .46 * w.crowd * (.6 + .4 * day), .46);
      set(terrace.pan, (w.crowdPan || 0) * .68, .25);
      set(terrace.cutoff, 1800 + 5200 * w.crowd, .4);
    }
    if (surf) set(surf.gain, .36 * sea, .6);
    if (tread) {
      set(tread.gain, moving * (w.ground === 'asphalt' ? .17 : .1));
      set(tread.rate, .58 + .066 * speed);
    }
    if (hub) {
      set(hub.gain, w.pedal || speed < .7 ? 0 : .105 * Math.sqrt(moving), .045);
      set(hub.rate, clamp(speed / 5.8, .26, 1.85));
    }

    // Life reuses each vehicle's ear object. Hold onto its source as distances swap.
    const near = w.cars.slice(0, 5);
    for (const [car, loop] of this.traffic) {
      if (near.includes(car)) continue;
      set(loop.gain, 0, .04);
      loop.source.stop(now + .25);
      this.traffic.delete(car);
    }
    for (const car of near) {
      const name = car.kind === 'scooter' ? 'scooter' : car.kind === 'bus' && this.buffers.bus ? 'bus' : 'motor';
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
      const pitch = .73 + .59 * load + .14 * throttle - shift;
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
      set(loop.rate, pitch * (1 + clamp(car.close / 343, -.08, .08)));
      set(loop.pan, car.pan, .055);
      set(loop.cutoff, loop.blocked ? 630 : 850 + 9100 * proximity);
      set(loop.gain, (loop.blocked ? .23 : 1) * proximity * (bus ? .76 : .61) * (.44 + .48 * load + .23 * throttle));
    }
  }
}
