// Pulses are deliberately sparse. A kerb or a crash can interrupt road texture.
const cues = {
  drive: [1, 8, .14], touch: [1, 7, .12], sprint: [2, [10, 32, 13], .27],
  iron: [2, 12, .28], ironRear: [2, 9, .22], seam: [1, 10, .19],
  gravel: [1, 8, .14], stone: [1, [7, 24, 6], .17],
  brake: [2, 15, .31], skid: [3, [19, 26, 13], .42],
  kerb: [3, [18, 68, 11], .45], bell: [3, [10, 47, 8], .25],
  reward: [4, [12, 42, 18, 58, 25], .43], hit: [5, [42, 40, 16], .7],
  crash: [6, [66, 54, 25], .98]
};

export class Feedback {
  constructor(settings) {
    this.settings = settings;
    this.until = 0;
    this.nextStone = 0;
  }
  get available() {
    return typeof navigator.vibrate === 'function' || !!this.pad;
  }
  stop() {
    if (this.phone) {
      try { navigator.vibrate(0); } catch { /* permissions can change */ }
    }
    try { this.pad?.reset?.()?.catch(() => {}); } catch { /* disconnected */ }
    this.phone = false;
    this.until = 0;
    this.active = false;
  }
  pulse(name) {
    const mode = this.settings.haptics;
    if (mode === 'off' || document.hidden || !this.available) return;
    const [priority, pattern, strength] = cues[name];
    const now = performance.now();
    if ((mode === 'light' && priority === 1) || (now < this.until && priority <= this.priority)) return;
    const parts = [pattern].flat().map((n, i) => mode === 'light' && !(i % 2) ? Math.ceil(n * .55) : n);
    const length = parts.reduce((s, n) => s + n, 0);
    this.priority = priority;
    this.until = now + Math.max(priority >= 5 ? 420 : name === 'iron' || name === 'seam' ? 63 : 85, length + 40);
    try {
      if (this.pad?.playEffect) {
        const force = strength * (mode === 'light' ? .5 : 1);
        this.pad.playEffect('dual-rumble', { duration: Math.min(220, length + 20), startDelay: 0,
          strongMagnitude: force * force, weakMagnitude: force })?.catch(() => {});
      } else if (navigator.vibrate) this.phone = navigator.vibrate(parts);
    } catch { /* A denied vibration must never interrupt steering. */ }
  }
  ride(b) {
    if (this.settings.haptics === 'off' || !this.available) return;
    if (this.active) {
      if (b.skid && !this.skid) this.pulse('skid');
      else if (b.brake > .45 && this.brake <= .45 && b.v > 1) this.pulse('brake');
      else if (b.sprinting && !this.sprint) this.pulse('sprint');
      else if (b.vehicle==='skateboard' && b.kickCount && b.kickCount!==this.lastPush) this.pulse('drive');
      else if (b.vehicle==='motorbike' && b.throttle>.55 && !(this.gas>.55)) this.pulse('sprint');
      else if (b.vehicle==='carrossa' && b.v>1 && b.dist>(this.nextHoof||0)) {
        this.pulse('drive');
        this.nextHoof=b.dist+(b.v>2.7?2.1:1.19);
      }
      else if (b.pedal && !this.driving && b.v > .6 && b.v < 5) this.pulse('drive');
    }
    this.gas=b.throttle; this.lastPush=b.kickCount;
    this.driving = b.pedal && b.v > .6;
    this.active = true;
    this.skid = b.skid;
    this.brake = b.brake;
    this.sprint = b.sprinting;
    if (b.v < 2 || b.dist < this.nextStone) return;
    if (b.surface === 'setts' || b.surface === 'dirt') {
      this.nextStone = b.dist + Math.max(3, b.v * .5) + Math.random() * 2;
      this.pulse(b.surface === 'setts' ? 'stone' : 'gravel');
    }
  }
}
