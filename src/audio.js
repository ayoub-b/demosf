// All sound is made on the spot; there are no recordings.
export class Audio {
  constructor() { this.on = true; }
  start() {
    if (this.c) { this.c.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const c = this.c = new C(); this.out = c.createGain(); this.out.gain.value = this.on ? .7 : 0; this.out.connect(c.destination);
    const b = this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = b.getChannelData(0); let q = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; q = (q + .02 * w) / 1.02; d[i] = w * .35 + q * 2; }
    const loop = (type, f, Q) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; const l = c.createBiquadFilter(); l.type = type; l.frequency.value = f; l.Q.value = Q; const g = c.createGain(); g.gain.value = 0; s.connect(l).connect(g).connect(this.out); s.start(0, Math.random() * 2); return { l, g: g.gain }; };
    this.wind = loop('bandpass', 500, .6); this.sea = loop('lowpass', 520, .3); this.city = loop('lowpass', 170, .4); this.tyre = loop('bandpass', 1900, .8); this.tramN = loop('bandpass', 320, 2);
  }
  mute(m) { this.on = !m; if (this.c) this.out.gain.setTargetAtTime(m ? 0 : .7, this.c.currentTime, .1); }
  tone(f, t, len, vol, type = 'sine') { if (!this.c) return; const c = this.c, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f; const a = c.currentTime + t; g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(vol, a + .006); g.gain.exponentialRampToValueAtTime(.0001, a + len); o.connect(g).connect(this.out); o.start(a); o.stop(a + len + .05); }
  hiss(f, t, len, vol, Q = 1) { if (!this.c) return; const c = this.c, s = c.createBufferSource(); s.buffer = this.noise; const l = c.createBiquadFilter(); l.type = 'bandpass'; l.frequency.value = f; l.Q.value = Q; const g = c.createGain(), a = c.currentTime + t; g.gain.setValueAtTime(vol, a); g.gain.exponentialRampToValueAtTime(.0001, a + len); s.connect(l).connect(g).connect(this.out); s.start(a, Math.random() * 2, len + .05); }
  bell() { for (const t of [0, .13]) for (const [f, v] of [[2093, .14], [2637, .08], [4210, .05], [5600, .025]]) this.tone(f, t, 1.1, v); }
  tram() { for (const t of [0, .28]) for (const [f, v] of [[880, .1], [1320, .06], [2470, .02]]) this.tone(f, t, .9, v); }
  horn() { this.tone(415, 0, .22, .05, 'square'); this.tone(523, 0, .22, .04, 'square'); }
  thud(v) { this.hiss(140, 0, .22, Math.min(.8, v * .09)); this.tone(2400, .02, .3, .02); }
  flutter() { for (let i = 0; i < 9; i++) this.hiss(900 + Math.random() * 500, i * .06, .07, .12); }
  chime() { [523, 659, 784, 1047].forEach((f, i) => { this.tone(f, i * .09, 1.2, .1, 'triangle'); this.tone(f * 2, i * .09, .7, .03); }); }
  fail() { [392, 330].forEach((f, i) => this.tone(f, i * .18, .7, .1, 'triangle')); }
  update(dt, v, pedal, coast, tram) { if (!this.c) return; const t = this.c.currentTime, s = (p, x) => p.setTargetAtTime(x, t, .15), a = Math.abs(v); s(this.wind.g, Math.min(.26, a * a * .0017)); s(this.wind.l.frequency, 320 + a * 55); s(this.tyre.g, Math.min(.045, a * .005)); s(this.sea.g, .5 * Math.max(0, 1 - coast / 380) * (.7 + .3 * Math.sin(t * .7))); s(this.city.g, .32); s(this.tramN.g, .25 * Math.max(0, 1 - tram / 45)); if (!pedal && a > 1) { this.tick = (this.tick || 0) + a * dt * 5; if (this.tick > 1) { this.tick = 0; this.hiss(4300, 0, .012, .16, 3); } } }
}
