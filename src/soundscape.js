import { voices } from './voices.js';

const fades = { avenue: 2, terrace: 1.4, surf: 2, motor: .32, scooter: .24, hub: .16, tread: .4 };
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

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
    return this.ready ??= Promise.all([...Object.keys(fades), 'horns', 'voices', 'brass', 'birds', 'gulls'].map(async name => {
      try {
        const response = await fetch(new URL('../assets/audio/' + name + '.mp3', import.meta.url));
        if (!response.ok) throw Error(response.status);
        const buffer = await this.c.decodeAudioData(await response.arrayBuffer());
        if (fades[name]) this.ends[name] = splice(buffer, fades[name]);
        this.buffers[name] = buffer;
        if (fades[name] && name !== 'motor' && name !== 'scooter') this.beds[name] = this.loop(name);
      } catch (error) {
        console.warn('Street audio unavailable:', name, error);
      }
    }));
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
    return { source, gain: level.gain, cutoff: filter.frequency, pan: pan.pan, rate: source.playbackRate };
  }

  play(name, start, duration, volume, pan, far, rate = 1) {
    const source = this.c.createBufferSource();
    source.buffer = this.buffers[name];
    source.playbackRate.value = rate;
    const env = this.audio.gain(0, this.audio.chain(volume, pan, far));
    source.connect(env);
    const t = this.c.currentTime, end = t + duration / rate;
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(1, t + .008);
    env.gain.setValueAtTime(1, end - .05);
    env.gain.linearRampToValueAtTime(0, end);
    source.start(0, start, duration);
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
    const pool = fresh.length ? fresh : matches;
    const [id, , start, duration] = pool[Math.floor(Math.random() * pool.length)];
    this.lastVoice = id;
    this.nextVoice = now + duration + .25;
    this.audio.duck(duration + .35);
    this.play('voices', start, duration, .58 * (1 - far), pan, far);
  }

  update(w, calm, sea, day) {
    const now = this.c.currentTime, speed = Math.abs(w.v), moving = Math.min(1, speed / 6);
    const set = (p, value, time = .09) => p.setTargetAtTime(value, now, time);
    const { avenue, terrace, surf, tread, hub } = this.beds;
    if (avenue) {
      set(avenue.gain, .24 * (1 - .8 * calm) * (1 - .68 * sea) * (.36 + .64 * day) * (w.medina ? .55 : 1), .8);
      set(avenue.cutoff, 1400 + 7600 * (1 - calm), .6);
    }
    if (terrace) {
      set(terrace.gain, .46 * w.crowd * (.6 + .4 * day), .46);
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
      const name = car.kind === 'scooter' ? 'scooter' : 'motor';
      if (!this.buffers[name]) continue;
      if (!this.traffic.has(car)) this.traffic.set(car, this.loop(name));
      const loop = this.traffic.get(car), bus = car.kind === 'bus';
      const proximity = (1 - car.d / 48) ** 2 / (1 + car.d / 13);
      const load = Math.min(1, car.v / 11);
      const pitch = (bus ? .56 : .73) + .55 * load;
      set(loop.rate, pitch * (1 + clamp(car.close / 343, -.08, .08)));
      set(loop.pan, car.pan, .055);
      set(loop.cutoff, 850 + 9100 * proximity);
      set(loop.gain, proximity * (bus ? .76 : .61) * (.56 + .44 * load));
    }
  }
}
