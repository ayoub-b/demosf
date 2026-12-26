// Whole-session histogram, 0.1 ms bins. Slowest frames are also tracked exactly.
export class FrameStats {
  constructor() {
    this.bins = new Uint32Array(20001);
    this.reset();
  }
  reset() {
    this.bins.fill(0);
    this.outliers = [];
    this.n = this.hitches = this.total = this.worst = 0;
    this.last = null;
  }
  sample(now, live) {
    if (live && this.last !== null && now > this.last) {
      const ms = now - this.last;
      if (ms > 2000) this.outliers.push(ms);
      else this.bins[Math.round(ms * 10)]++;
      this.n++;
      this.total += ms;
      this.worst = Math.max(this.worst, ms);
      if (ms > 50) this.hitches++;
    }
    this.last = live ? now : null;
  }
  read() {
    const tail = this.outliers.slice().sort((a, b) => a - b);
    const at = p => {
      let left = Math.ceil(this.n * p);
      for (let i = 0; i < this.bins.length; i++) {
        left -= this.bins[i];
        if (left <= 0) return i / 10;
      }
      return +tail[left - 1].toFixed(1);
    };
    return { frames: this.n, seconds: +(this.total / 1000).toFixed(2), fps: +(1000 * this.n / (this.total || 1)).toFixed(2),
      p50: at(.5), p95: at(.95), p99: at(.99), worst: this.worst, over50: this.hitches };
  }
}

// Require several late frames before trading detail for smoother motion.
export function pressure(times, pace) {
  times.sort((a, b) => a - b);
  const mid = times[times.length >> 1], tail = times[Math.ceil(times.length * .95) - 1];
  return { mid, heavy: mid > pace || tail > pace * 1.8, spare: mid < pace * .86 && tail < pace * 1.6 };
}
