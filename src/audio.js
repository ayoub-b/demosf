// Sampled street sounds and dialogue share the procedural mix, echo and mute control.
import { Soundscape } from './soundscape.js';
import { Radio } from './radio.js';
const PRAYER = [5.4, 12.8, 16.2, 19.1, 20.6];
const R = Math.random, pick = l => l[Math.floor(R() * l.length)];

export class Audio {
  constructor() { this.on = true; this.station = 0; this.near = []; this.events = 0; this.say = null; }
  start() {
    if (this.c) { this.c.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; this.build(new C());
  }
  build(c) {
    this.c = c; const gain = (v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; }; this.gain = gain;
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -12; lim.ratio.value = 5; lim.attack.value = .004; lim.release.value = .18; lim.connect(c.destination); this.out = gain(this.on ? .8 : 0, lim); this.world = gain(1.5, this.out); this.ducker = gain(1, this.out); this.music = gain(0, this.ducker);
    // the echo of a street between two rows of houses
    const n = c.sampleRate * 1.9 | 0, ir = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let q = 0; for (let i = 0; i < n; i++) { const t = i / c.sampleRate; q += ((R() * 2 - 1) - q) * (.55 - .2 * Math.min(1, t)); d[i] = q * Math.exp(-t * 3.6) * (t < .012 ? 0 : 1); } for (const [t, a] of [[.019, .7], [.031, .5], [.047, .42], [.073, .3]]) d[(t + k * .004) * c.sampleRate | 0] += a; } const cv = c.createConvolver(); cv.buffer = ir; cv.connect(gain(.55, this.out)); this.echo = gain(1, cv);
    const b = this.noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1; const br = this.brown = c.createBuffer(1, c.sampleRate * 6, c.sampleRate), e = br.getChannelData(0); let q = 0; for (let i = 0; i < e.length; i++) { q = (q + .02 * (R() * 2 - 1)) / 1.02; e[i] = q * 3.2; } for (let i = 0; i < 4000; i++) { const k = i / 4000; e[i] = e[i] * k + e[e.length - 4000 + i] * (1 - k); }
    const loop = (buf, type, f, Q, pan = 0, rate = 1, to = this.world) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; const l = c.createBiquadFilter(); l.type = type; l.frequency.value = f; l.Q.value = Q; const g = c.createGain(); g.gain.value = 0; const p = c.createStereoPanner(); p.pan.value = pan; s.connect(l).connect(g).connect(p).connect(to); s.start(0, R() * 3); return { l, g: g.gain, p: p.pan, s }; }; this.loop = loop;
    this.windL = loop(b, 'bandpass', 420, .55, -.75, .83); this.windR = loop(b, 'bandpass', 460, .55, .75, .91); this.tyre = loop(b, 'bandpass', 1500, .7); this.rumble = loop(br, 'lowpass', 240, .5); this.seaL = loop(b, 'lowpass', 600, .3, -.6, .7); this.seaR = loop(b, 'lowpass', 600, .3, .6, .77); this.city = loop(br, 'lowpass', 420, .3, 0, .8); this.air = loop(b, 'bandpass', 900, .25, 0, .6); this.tramN = loop(b, 'bandpass', 300, 1.6); this.crowdN = loop(b, 'bandpass', 620, .8, 0, .8); this.fount = loop(b, 'highpass', 2400, .3);
    const hum = c.createOscillator(); hum.type = 'sawtooth'; hum.frequency.value = 96; const hl = c.createBiquadFilter(); hl.type = 'lowpass'; hl.frequency.value = 420; this.humG = gain(0, this.world); hum.connect(hl).connect(this.humG); hum.start(); this.hum = hum.frequency;
    // three engines, lent to whichever cars are closest
    this.eng = [0, 1, 2].map(() => { const o = c.createOscillator(), o2 = c.createOscillator(), l = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(); o.type = 'sawtooth'; o2.type = 'square'; o.frequency.value = 45; o2.frequency.value = 22; l.type = 'lowpass'; l.frequency.value = 260; l.Q.value = 1.2; g.gain.value = 0; const h = gain(.5, l); o.connect(l); o2.connect(h); l.connect(g).connect(p).connect(this.world); o.start(); o2.start(); const w = loop(b, 'bandpass', 800, .6, 0, .9); return { o, o2, l, g: g.gain, p: p.pan, w }; });
    this.street = new Soundscape(this); if (this.on) this.street.load();
    this.radio = new Radio(c, this.music, this.echo); this.tuneTo(this.station, true); this.last = c.currentTime;
  }
  mute(m) { this.on = !m; if (!m) this.street?.load(); if (this.c) this.out.gain.setTargetAtTime(m ? 0 : .8, this.c.currentTime, .1); }
  tuneTo(i, quiet) { this.station = i; if (!this.c) return; this.music.gain.setTargetAtTime([0, .29, .27, .45, .47][i] || 0, this.c.currentTime, .25); this.radio.play(i); if (!quiet) { this.hiss(1800, 0, .22, .10, .5); this.hiss(3200, .12, .16, .07, 2); } }

  /** Turns the radio down while something in the street deserves to be heard. */
  duck(sec, to = .32) { if (!this.c) return; const t = this.c.currentTime, g = this.ducker.gain; if (to > (this.deep || 9) && t < this.until) to = this.deep; this.deep = to; this.until = Math.max(this.until || 0, t + sec); g.cancelScheduledValues(t); g.setTargetAtTime(to, t, .09); g.setTargetAtTime(1, this.until, .55); }

  // building blocks. pan -1 left, 1 right; far 0 near, 1 a street away
  chain(vol, pan = 0, far = 0, at = 0) { const c = this.c, g = c.createGain(), p = c.createStereoPanner(), l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = 16000 * (1 - far) ** 2 + 700; p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(l).connect(p); const dry = this.gain(1 - far * .6, this.world), wet = this.gain(.10 + far * .55, this.echo); p.connect(dry); p.connect(wet); g.gain.value = vol; setTimeout(() => { p.disconnect(); dry.disconnect(); wet.disconnect(); }, (at + 9) * 1000); return g; }
  tone(f, t, len, vol, type = 'sine', to = this.world, bend = 1) { if (!this.c) return; const c = this.c, o = c.createOscillator(), g = c.createGain(), a = c.currentTime + t; o.type = type; o.frequency.setValueAtTime(f, a); if (bend !== 1) o.frequency.exponentialRampToValueAtTime(f * bend, a + len); g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(vol, a + .005); g.gain.exponentialRampToValueAtTime(.0001, a + len); o.connect(g).connect(to); o.start(a); o.stop(a + len + .05); }
  hiss(f, t, len, vol, Q = 1, to = this.world) { if (!this.c) return; const c = this.c, s = c.createBufferSource(); s.buffer = this.noise; const l = c.createBiquadFilter(); l.type = 'bandpass'; l.frequency.value = f; l.Q.value = Q; const g = c.createGain(), a = c.currentTime + t; g.gain.setValueAtTime(vol, a); g.gain.exponentialRampToValueAtTime(.0001, a + len); s.connect(l).connect(g).connect(to); s.start(a, R() * 3, len + .05); }
  /** A voice without words: a buzzing throat through three formants. notes: [time, hertz, length] */
  voice(notes, vol, pan, far, vowels = 'a', rough = .1) {
    if (!this.c) return; const c = this.c, end = Math.max(...notes.map(n => n[0] + n[2])), to = this.chain(vol, pan, far, end), a = c.currentTime + .02, o = c.createOscillator(), env = c.createGain(), vib = c.createOscillator(), vg = c.createGain(); o.type = 'sawtooth'; vib.frequency.value = 5.3; vg.gain.value = notes[0][1] * .012; vib.connect(vg).connect(o.frequency); env.gain.value = 0; o.connect(env);
    const F = { a: [760, 1220, 2600], o: [460, 860, 2500], e: [480, 1850, 2550], i: [300, 2200, 3000], u: [330, 780, 2350] }, bands = [0, 1, 2].map(i => { const l = c.createBiquadFilter(); l.type = 'bandpass'; l.Q.value = [6, 9, 11][i]; const g = this.gain([1, .55, .28][i], to); env.connect(l).connect(g); return l; });
    notes.forEach(([t, f, len], i) => { const v = F[vowels[i % vowels.length]], s = a + t; o.frequency.setTargetAtTime(f, s, i ? .035 : .001); bands.forEach((l, k) => l.frequency.setTargetAtTime(v[k], s, .04)); env.gain.setTargetAtTime(1, s, .03); env.gain.setTargetAtTime(i < notes.length - 1 && notes[i + 1][0] - t - len < .05 ? .75 : 0, s + len * .85, .05); }); o.start(a); vib.start(a); o.stop(a + end + .4); vib.stop(a + end + .4); if (rough) this.hiss(1600, notes[0][0] + .02, .1, vol * rough, 1, to);
  }

  // the bicycle
  bell() { if (this.bellKind === 'horn') { for (const [t, l] of [[0, .16], [.24, .3]]) for (const [f, v] of [[311, .10], [317, .08], [622, .05]]) this.tone(f, t, l, v, 'sawtooth', this.world, .93); return; } if (this.bellKind === 'double') { for (const t of [0, .26]) for (const [f, v] of [[t ? 1568 : 2349, .13], [t ? 3150 : 4720, .05], [t ? 4300 : 6400, .02]]) this.tone(f, t, 1.5, v, 'sine', this.world); return; }
    if (this.street?.buffers.brass) this.street.play('brass', 0, 2.8, .31, -.12, 0);
    else this.ting();
  }
  ting() { for (const t of [0, .11, .24]) for (const [f, v] of [[2093, .11], [2131, .06], [4190, .05], [5630, .03], [7900, .012]]) this.tone(f * (1 + (R() - .5) * .002), t, 1.3 - t, v * (t ? .8 : 1), 'sine', this.world); this.tone(2093, .02, 1.2, .05, 'sine', this.echo); }
  thud(v) { this.hiss(120, 0, .25, Math.min(.9, v * .12), .8); this.tone(74, 0, .2, Math.min(.5, v * .06), 'sine', this.world, .6); for (const f of [1870, 2440, 3310]) this.tone(f, .015, .35, .018); this.hiss(3000, .03, .12, .08, 2); }
  splash(strength, pan, distance) {
    if (!this.c || !this.on) return;
    const k = strength / (1 + distance*.31);
    const out = this.c.createStereoPanner();
    out.pan.value = Math.max(-1,Math.min(1,pan));
    out.connect(this.world);
    this.hiss(550 + R()*210, 0, .14, k*.23, .62, out);
    this.hiss(3100 + R()*1100, .02, .38, k*.12, .48, out);
    this.hiss(5500, .065, .18, k*.041, .74, out);
  }
  seam(strength, iron, rear) {
    if (!this.c || !this.on) return;
    const k = strength * (rear ? .84 : 1);
    if(this.street?.buffers.close) {
      this.street.play('close',iron?19.36:18.76,.6,.36*k,rear?.04:-.04,0,(rear?.89:1.04)+.06*R());
      return;
    }
    this.hiss(260, 0, .068, .18 * k, .84);
    this.tone(rear ? 83 : 108, 0, .082, .14 * k, 'sine', this.world, .68);
    if (iron) {
      this.tone(470, .004, .092, .042 * k, 'sine', this.world, .94);
      this.hiss(2550, .003, .075, .047 * k, 1.8);
    }
  }
  kerb() { this.hiss(210, 0, .09, .34, 1); this.tone(92, 0, .1, .2, 'sine', this.world, .6); this.tone(2730, .01, .12, .012); }
  /** A locked back wheel: rubber singing on the road, falling as it slows. */
  skid(x) { const t = this.c?.currentTime; if (!t || t < (this.skd || 0)) return; this.skd = t + .07; this.hiss(620 + x * 520 + R() * 160, 0, .13, .13 * x + .02, 7); this.hiss(2300, 0, .1, .05 * x, 1.2); }
  scrape(x) { const t = this.c?.currentTime; if (!t || t < (this.scr || 0)) return; this.scr = t + .09; this.hiss(1700 + R() * 1300, 0, .14, .10 * x, 1.6); }
  crash(v, pan, vehicle='bicycle', kind='car', glancing=false) {
    if(!this.c) return;
    const to=this.chain(1,pan,.05), k=Math.min(1,v/9);
    const wood=vehicle==='skateboard'||vehicle==='carrossa';
    const body=kind==='bus'?.78:kind==='moped'?1.25:1;
    const strike=glancing?k*.52:k;
    this.hiss(170*body,0,.3,.9*strike,.7,to);
    this.tone(68*body,0,.26,.5*strike,'sine',to,.6);
    // Keep ringing metal short on a wooden cart or deck. A grazing hit
    // has a longer scrape and far less low-frequency energy.
    for(const f of [523,871,1340,2210,3170])
      this.tone(f*(1+R()*.06),.01+R()*.03,wood?.105:.29,.05*strike,'triangle',to,.97);
    this.hiss(glancing?2450:4200,.025,glancing?.47:.19,(glancing?.23:.12)*k,1.5,to);
    if(k>.48 && !glancing) {
      this.hiss(wood?680:1320,.104,.16,.14*k,1.3,to);
      this.tone(wood?140:265,.105,.14,.065*k,'sine',to,.7);
    }
  }
  breath(x) { this.br = !this.br; this.hiss(this.br ? 1500 : 950, 0, .34, .03 + .05 * x, .9); }
  whoosh(pan) { if (!this.c) return; const to = this.chain(1, pan, 0); this.hiss(700, 0, .22, .35, .7, to); this.hiss(1500, .05, .3, .16, .8, to); }
  kick(pan, far) { if (!this.c) return; const to = this.chain(1, pan, Math.min(.9, far)); this.tone(150, 0, .12, .5, 'sine', to, .55); this.hiss(900, 0, .04, .3, 1, to); if (!this.street.locations?.audible && R() < .22) this.call(pan, Math.min(.9, far + .1)); }
  meow(pan, far) { const f = 520 + R() * 140; this.voice([[0, f * .8, .1], [.1, f * 1.35, .22], [.34, f * .95, .28]], .34, pan, Math.min(.75, far), 'iao', 0); this.duck(1.1, .4); }
  purr() { this.duck(2.6, .25); for (let i = 0; i < 46; i++) this.hiss(230 + (i % 12 < 6 ? 60 : 0), i * .045, .035, .55 * Math.sin((i + 1) / 47 * Math.PI), 2); this.meow(0, 0); }
  fanfare() { const st = .13; [[0, 294], [1, 370], [2, 440], [3, 587], [5, 554], [6, 587], [8, 740], [9, 587], [10, 740], [11, 880], [14, 880]].forEach(([i, f]) => { this.radio?.pluck(f, i * st, .15, this.world); this.radio?.pluck(f / 2, i * st, .09, this.world); }); if (this.radio && this.c) for (let i = 0; i < 18; i++) { const t = this.c.currentTime + i * st; this.radio.hit(i % 3 ? 'tak' : 'dum', t, i % 3 ? .11 : .22, 1, this.world); if (i % 3 === 2) this.radio.hit('clap', t, .11, 1, this.world); } this.youyou(.2, .3, 1.1); this.duck(3.4, .3); }
  /** The high trill women give at a wedding or for good news. */
  youyou(pan, far, at = 0) { const n = []; for (let i = 0; i < 22; i++) n.push([at + i * .062, i % 2 ? 1180 : 990, .06]); this.voice(n, .10, pan, far, 'ui', 0); }
  wedding(pan) { const far = .55; for (let k = 0; k < 3; k++) [0, .28, .56, .72, .88].forEach((t, i) => setTimeout(() => this.on && this.c && this.beep(pan * (1 - k * .5), far, .13, k), (k * 1.5 + t) * 1000)); this.youyou(pan, far, 1.2); }
  beep(pan, far, l, k) { const to = this.chain(.8, pan, far); for (const f of [415 + k * 20, 523 + k * 24]) this.tone(f, 0, l, .06, 'sawtooth', to); }
  chime() { [294, 370, 440, 587, 740].forEach((f, i) => this.radio?.pluck(f, i * .085, .2, this.world)); this.tone(1175, .42, 1.2, .04); this.tone(1480, .5, 1.1, .03); }
  /** Something new for the bike: two warm strings and the bell. */
  gift() { [440, 554, 659].forEach((f, i) => this.radio?.pluck(f, i * .11, .2, this.world)); this.tone(1760, .4, 1.2, .035); this.duck(1.6, .4); }
  /** Tea falling from a height: the note climbs as the glass fills. */
  pour(sec) { if (!this.c) return; this.duck(sec + .4, .3);
    if(this.street?.buffers.close) {
      this.street.play('close',14.96,3.8,.51,.08,0,3.8/(sec+.14));
      return;
    }
    for (let t = 0; t < sec; t += .028) { const k = t / sec; this.tone(620 + 900 * k * k + R() * 420, t, .045, .030 + .02 * R(), 'sine', this.world, 1.25); if (R() < .55) this.hiss(2600 + 1500 * k + R() * 900, t, .04, .085, 1.6); } this.hiss(3800, sec, .5, .02, 1); }
  sip() { this.hiss(1900, 0, .32, .12, 2.4); this.hiss(3100, .05, .26, .08, 3); this.tone(1320, .62, .5, .018, 'triangle'); this.hiss(420, .5, .09, .16, 1.2); }
  /** Oranges halved and pressed on a lever. */
  press() { this.duck(2.2, .4); for (const t of [0, .5, 1]) { this.hiss(700, t, .05, .34, 1); this.hiss(1300, t + .14, .26, .16, 1.4); this.tone(210, t + .1, .2, .05, 'triangle', this.world, .7); this.tone(1150, t + .4, .1, .02, 'triangle'); } }
  crunch() { for (let b = 0; b < 3; b++) for (let i = 0; i < 9; i++) this.hiss(1500 + R() * 2600, .5 + b * .8 + i * .028 + R() * .012, .022, .20 * (1 - i / 11), 1.4); }
  click() { this.tone(1250, 0, .06, .05, 'triangle'); this.hiss(2600, 0, .02, .06, 2); }

  // what passes by
  tram(pan = 0) {
    if(this.street?.buffers.close) return this.street.play('close',6.8,2.1,.4,pan,.16);
    const to = this.chain(1, pan, .15); for (const t of [0, .3, .6]) for (const [f, v] of [[784, .12], [1175, .07], [1976, .035], [3140, .012]]) this.tone(f, t, 1.1, v, 'sine', to); }
  horn(pan = 0, far = 0, kind = Math.floor(R() * 3)) { if (!this.c || this.street.horn(pan, far, kind)) return; const to = this.chain(1, pan, far), [a, b] = [[415, 523], [349, 440], [466, 587]][kind]; const beats = pick([[[0, .22]], [[0, .11], [.17, .28]], [[0, .09], [.14, .09], [.28, .2]]]); for (const [t, l] of beats) { const c = this.c, s = c.currentTime + t, g = c.createGain(), f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = .5; g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(.07, s + .01); g.gain.setValueAtTime(.07, s + l); g.gain.linearRampToValueAtTime(0, s + l + .03); g.connect(f).connect(to); for (const q of [a, b]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = q; o.connect(g); o.start(s); o.stop(s + l + .05); } } }
  flutter() { for (let i = 0; i < 22; i++) this.hiss(700 + R() * 900, i * .045 + R() * .03, .06, .72 * Math.exp(-i * .07), .9, i % 3 ? this.world : this.echo); this.duck(1.4, .3); }
  gull(pan, far) { if (this.street.bird('gulls', pan, far)) return; const to = this.chain(.09, pan, far), n = 2 + R() * 4 | 0; for (let i = 0; i < n; i++) { const t = i * (.24 + R() * .06), f = 1150 + R() * 250; this.tone(f, t, .2, .8, 'sawtooth', to, .62); this.tone(f * 1.5, t, .16, .25, 'triangle', to, .66); } }
  sparrow(pan, far) { if (this.street.bird('birds', pan, far)) return; const to = this.chain(.05, pan, far), n = 2 + R() * 6 | 0; for (let i = 0; i < n; i++) this.tone(3300 + R() * 1500, i * (.09 + R() * .06), .05, .8, 'sine', to, .75 + R() * .6); }
  dove(pan, far) { const to = this.chain(.12, pan, far); [[0, 470, .16], [.24, 520, .34], [.72, 455, .22]].forEach(([t, f, l]) => this.tone(f, t, l, .7, 'sine', to, .96)); }
  cricket(pan, far) { const to = this.chain(.022, pan, far); for (let k = 0; k < 3; k++) for (let i = 0; i < 4; i++) this.tone(4450, k * .42 + i * .035, .025, .9, 'triangle', to); }
  moped(pan, far) { if (!this.c) return; const c = this.c, to = this.chain(.16, 0, far, 5), a = c.currentTime, o = c.createOscillator(), l = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(), am = c.createOscillator(), ag = this.gain(.5, g.gain); o.type = 'sawtooth'; l.type = 'bandpass'; l.frequency.value = 900; l.Q.value = .7; am.type = 'square'; am.frequency.value = 47; am.connect(ag); o.frequency.setValueAtTime(150, a); o.frequency.linearRampToValueAtTime(205, a + 2); o.frequency.linearRampToValueAtTime(150, a + 2.5); o.frequency.linearRampToValueAtTime(135, a + 5); ag.gain.setValueAtTime(0, a); ag.gain.linearRampToValueAtTime(.5, a + 2.2); ag.gain.linearRampToValueAtTime(0, a + 5); g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(.6, a + 2.2); g.gain.linearRampToValueAtTime(0, a + 5); p.pan.setValueAtTime(pan, a); p.pan.linearRampToValueAtTime(-pan, a + 4.4); o.connect(l).connect(g).connect(p).connect(to); o.start(a); am.start(a); o.stop(a + 5.1); am.stop(a + 5.1); }
  /** Someone calls out: a street seller, a greeting, children. */
  call(pan, far) { const k = R(), m = R() < .6, f = (m ? 150 : 250) * (.9 + R() * .25); if (k < .35) this.voice([[0, f, .18], [.2, f * 1.34, .5], [.74, f * 1.26, .16], [.92, f * 1.12, .5]], .26, pan, far, 'aoia'); else if (k < .7) this.voice([[0, f * 1.2, .12], [.16, f * 1.05, .14], [.36, f * 1.3, .13], [.52, f, .22]], .17, pan, far, pick(['aeia', 'iaua', 'eoai'])); else this.voice([[0, f * 1.9, .1], [.14, f * 2.3, .12], [.3, f * 1.8, .1], [.44, f * 2.5, .2]], .10, pan, far, 'iaei'); }
  /** Heard now and then near the great mosque: a far voice, no words, a slow line that climbs and settles. */
  minaret(far) { this.duck(19, .10); const f = 196, n = (t, r, l) => [t, f * r, l]; this.voice([n(0, 1, 1.1), n(1.15, 1.5, 2.6), n(3.8, 1.587, .3), n(4.1, 1.5, .3), n(4.4, 1.335, .5), n(4.95, 1.5, 2.2)], .34, .1, far, 'aaaoaa', 0); setTimeout(() => this.c && this.on && this.voice([n(0, 1.335, .7), n(.75, 1.26, .4), n(1.2, 1.335, .5), n(1.75, 1.26, .4), n(2.2, 1.06, .5), n(2.75, 1, 2.6)], .31, .1, far, 'aoaaaa', 0), 9000); }
  /** What one hears in a street of gardens: a broom, a hose, a sprinkler, a gate. */
  yard(pan, far) { const to = this.chain(.10, pan, far * .8), k = Math.floor(R() * 4);
    if (k === 0) for (let i = 0; i < 4 + R() * 3; i++) { this.hiss(3100, i * .62, .30, .5, .8, to); this.hiss(2300, i * .62 + .06, .2, .3, 1, to); }
    else if (k === 1) for (let i = 0; i < 26; i++) this.hiss(3600 + R() * 1400, i * .11, .22, .17, .7, to);
    else if (k === 2) for (let i = 0; i < 16; i++) this.hiss(5200, i * .17, .05, .30, 2.5, to);
    else { this.hiss(420, 0, 1.5, .30, 2, to); for (const f of [512, 1190, 1733]) this.tone(f, 1.5, .7, .10, 'triangle', to, .97); this.hiss(900, 1.5, .10, .7, 1, to); } }
  bark(pan, far) { const to = this.chain(.14, pan, far); for (let i = 0; i < 2 + R() * 3; i++) { this.tone(420, i * .33, .13, .7, 'sawtooth', to, .55); this.hiss(900, i * .33, .09, .5, 1, to); } }

  /** w: { dt, v, pedal, brake, coast, tram: {d, pan}, cars: [{d, pan, v, close}], ground, crowd, green, night, mosque, fountain, medina } */
  update(w) {
    if(this.c?.state==='running') this.mix(w);
  }
  mix(w) {
    const c = this.c, t = c.currentTime, s = (p, x, k = .12) => p.setTargetAtTime(x, t, k), a = Math.abs(w.v), dt = w.dt, day = 1 - w.night, samples = this.street.buffers;
    const ride=w.rider?.vehicle || 'bicycle';
    const wind = w.rider?.breeze || 0, yaw = w.yaw ?? 0;
    const side = Math.max(-.48, Math.min(.48, (.6*Math.cos(yaw)+.8*Math.sin(yaw))*wind*.13));
    const air = a>0 ? w.rider?.airSpeed ?? a : wind, rush = Math.min(.102,air*air*.00056);
    s(this.windL.g,rush*(1+side)*(.85+.15*Math.sin(t*1.3)));
    s(this.windR.g,rush*(1-side)*(.85+.15*Math.sin(t*1.7+1)));
    s(this.windL.l.frequency,300+air*60);
    s(this.windR.l.frequency,330+air*64);
    const G = { asphalt: [1500, .05, .16, 0], setts: [950, .055, .42, 7.5], paving: [1200, .045, .26, 3.3], dirt: [2600, .085, .30, 0] }[w.ground] || [1500, .05, .16, 0], k = Math.min(1, a / 7); s(this.tyre.l.frequency, G[0] + a * 60); s(this.tyre.g, k * G[1] * (ride==='skateboard'?0:ride==='carrossa'?.18:samples.tread?.4:1)); s(this.rumble.g, k * G[2]);
    if (G[3] && a > .6) { this.knock = (this.knock || 0) + a * dt * G[3] * .5; if (this.knock > 1) { this.knock %= 1; this.hiss(260 + R() * 260, 0, .035, .10 + .10 * R() * k, 1.4); if (R() < .16) this.tone(2600 + R() * 1500, 0, .09, .008); } }
    if (ride==='bicycle' && !samples.hub && !w.pedal && a > 1) { this.tick = (this.tick || 0) + a * dt * 4.6; if (this.tick > 1) { this.tick %= 1; this.hiss(4600, 0, .010, .13, 4); this.hiss(2500, .003, .012, .05, 5); } } else if (w.pedal) { this.crank = (this.crank || 0) + dt * (.6 + a * .16) * 2; if (this.crank > 1) { this.crank %= 1; this.hiss(1900, 0, .03, .014, 3); if (R() < .3) this.tone(610, .02, .07, .006, 'triangle'); } }
    if (ride==='bicycle' && !samples.braking && w.brake > .4 && a > 2.5 && t > (this.sq || 0)) { this.sq = t + .26; this.tone(2480 + R() * 90, 0, .3, .010 * a / 5, 'triangle', this.world, 1.03); this.hiss(3400, 0, .28, .028, 3); }
    const sea = Math.max(0, 1 - w.coast / 420) ** 1.4, sw = x => .5 + .5 * Math.sin(x) ** 3; s(this.seaL.g, this.street.locations?.audible ? 0 : sea * (.10 + .24 * sw(t * .62)), .3); s(this.seaR.g, this.street.locations?.audible ? 0 : sea * (.10 + .24 * sw(t * .55 + 1.1)), .3); s(this.seaL.l.frequency, 380 + 900 * sw(t * .62), .3); s(this.seaR.l.frequency, 380 + 900 * sw(t * .55 + 1.1), .3);
    const calm = this.quiet = (this.quiet ?? w.calm ?? 0) + ((w.calm ?? 0) - (this.quiet ?? w.calm ?? 0)) * Math.min(1, dt / 4), loud = 1 - calm; /* turning off a boulevard closes a door behind you */ s(this.city.g, (this.street.locations?.audible ? .024 : .20) * (1 - sea * .6) * (.55 + .45 * day) * (1 - .72 * calm), .5); s(this.air.g, .010, .5); s(this.crowdN.g, this.street.locations?.audible ? 0 : .030 * w.crowd * (.7 + .5 * R()), .25); s(this.crowdN.l.frequency, 480 + 320 * R(), .2); s(this.fount.g, .09 * Math.max(0, 1 - w.fountain / 55) ** 2, .3);
    this.street.update(w, calm, sea, day);
    const tr = Math.max(0, 1 - w.tram.d / 55) ** 2; s(this.tramN.g, (samples.rail ? .045 : .22) * tr); s(this.tramN.p, w.tram.pan); s(this.humG.gain, (samples.rail ? .009 : .05) * tr); s(this.hum, 70 + (w.tram.v || 0) * 9);
    this.eng.forEach((e, i) => { const q = w.cars[i], g = q ? Math.max(0, 1 - q.d / 48) ** 2 : 0, rpm = q ? 34 + (q.v % 5.5) * 7 + q.v * 1.6 : 34; s(e.g, samples[q?.kind === 'scooter' ? 'scooter' : 'motor'] ? 0 : g * .15); s(e.w.g, g * (samples.close ? .026 : .13) * Math.min(1, (q?.v || 0) / 9)); if (!q) return; const dop = 1 + Math.max(-.08, Math.min(.08, q.close / 340 * 1.6)); s(e.o.frequency, rpm * dop, .08); s(e.o2.frequency, rpm * dop / 2, .08); s(e.l.frequency, 190 + g * 420 + q.v * 14); s(e.p, q.pan); s(e.w.p, q.pan); });
    // little things that happen around the rider
    if ((this.events -= dt) < 0) { this.events = (1.1 + R() * 2.6) * (1 + 1.7 * calm); const pan = R() * 1.8 - .9, far = .25 + R() * .55, l = [];
      const add = (n, f) => { if (n > 0) l.push([n, f]); }; add((1.6 + calm) * day * (1 - sea * .5), () => this.sparrow(pan, far * .8)); add(1.1 * calm * day, () => this.yard(pan, far)); add(day * (.8 * w.green + 1.3 * calm), () => this.dove(pan, far)); add(2.4 * sea * (.3 + .7 * day), () => this.gull(pan, far)); add((this.street.locations?.audible ? .3 : 1.1) * (.35 + .65 * day) * (1 - sea) * loud * loud, () => this.horn(pan, .45 + far * .6)); if (!samples.scooter) add(.8 * (1 - sea * .7) * (.12 + .88 * loud), () => this.moped(Math.sign(pan) * .9, far)); if (!this.street.locations?.audible) add(2.2 * w.crowd + .5 * w.medina * loud, () => this.call(pan, far * (1 - .4 * w.crowd))); add(1.6 * w.night * (.3 + w.green + calm), () => this.cricket(pan, far * .5)); add(.35 * w.night, () => this.bark(pan, .8)); if (w.hour > 16.5 && w.hour < 23.8) add(.12 * (1 - sea) * loud, () => this.wedding(pan));
      let q = R() * l.reduce((n, x) => n + x[0], 0); for (const [n, f] of l) if ((q -= n) < 0) { f(); break; } }
    { // five times a day, from the great mosque and, further off, from every quarter
      const h = w.hour, h0 = this.clock ?? h; this.clock = h; const near = w.mosque < 700; if (h !== h0 && Math.abs(h - h0) < .5 && PRAYER.some(q => h0 < q && h >= q)) this.minaret(near ? .45 + .4 * w.mosque / 700 : .93); else if (!w.flow && near && t > (this.prayer ?? (this.prayer = t + 25 + R() * 30))) { this.prayer = t + 210 + R() * 90; this.minaret(.45 + .4 * w.mosque / 700); } }
    this.radio.feel(a); this.radio.run(t);
  }
}
