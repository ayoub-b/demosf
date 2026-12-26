// Take the same two gates in order. The clock starts on the first pedal stroke.
export const courses = [
  { id: 'market', gates: ['clock','globe','market'], goals: [128,155,205] },
  { id: 'harbour', gates: ['marina','port','clock'], goals: [210,250,325] },
  { id: 'gardens', gates: ['square','coeur','twins'], goals: [245,300,390] }
];
export const medal = (course, ms) => ms ? course.goals.filter(t => ms <= t * 1000).length : 0;
export function clock(ms) {
  const ticks = Math.floor(ms / 100);
  return Math.floor(ticks / 600) + ':' + String(Math.floor(ticks / 10) % 60).padStart(2, '0') + '.' + ticks % 10;
}
export class MarketRun {
  constructor(best, course = courses[0]) {
    this.course = course;
    this.best = best;
    this.stage = 1;
    this.elapsed = this.penalty = 0;
    this.nextHit = 0;
    this.trace = [];
    this.cursor = 0;
  }
  // Local personal best. Sample twice per second, bounded to 20 minutes.
  track(b, final = false) {
    if (!this.started || this.trace.length >= 7200 || this.time === this.trace.at(-3)) return;
    if (!final && this.time < (this.trace.at(-3) ?? -500) + 500) return;
    this.trace.push(this.time, Math.round(b.x * 10), Math.round(b.z * 10));
  }
  ghost() {
    const path = this.best.trace;
    if (!Array.isArray(path) || path.length < 6 || this.time > path.at(-3)) return;
    while (this.cursor + 6 < path.length && this.time > path[this.cursor + 3]) this.cursor += 3;
    const i = this.cursor;
    const gap = path[i+3] - path[i], jump = gap >= 3000;
    // A three-second penalty isn't riding time. Hold on the last known
    // sample, then fade out and cut to the new spot rather than riding backwards.
    const mix = jump ? 0 : Math.max(0, (this.time - path[i]) / Math.max(1, gap));
    const fade = jump ? Math.min(1,(path[i+3]-this.time)/280) :
      i>0 && path[i]-path[i-3]>=3000 ? Math.min(1,(this.time-path[i])/280) : 1;
    const dx = path[i+4] - path[i+1], dz = path[i+5] - path[i+2];
    // A stationary sample has no new heading. Preserve the last heading across stops.
    if (!jump && (dx || dz)) this.heading = Math.atan2(dx, -dz);
    return { fade, yaw: this.heading ?? 0, speed: jump ? 0 : Math.hypot(dx, dz) * 100 / Math.max(1, path[i+3] - path[i]),
      x: (path[i+1] + mix * (path[i+4] - path[i+1])) / 10,
      z: (path[i+2] + mix * (path[i+5] - path[i+2])) / 10 };
  }
  get time() { return Math.round(this.elapsed) + this.penalty; }
  // Bill the same simulation time that advanced the bike, including idle time after launch.
  update(pedalling, dt) {
    if (pedalling) this.started = true;
    if (this.started) this.elapsed += dt * 1000;
  }
  hit() {
    if (!this.started || this.elapsed < this.nextHit) return;
    this.nextHit = this.elapsed + 1200;
    this.penalty += 3000;
  }
  pass() {
    if (this.stage === 1) this.split = this.time;
    return ++this.stage === this.course.gates.length;
  }
}

// Cross the pedestrian plaza that isn't connected to the street graph.
// These bends leave about two metres to either side until the final gate.
export function plaza(bike, gate, clear) {
  const points = [bike.x, bike.z, 198, -126, 202, -75, 185, -21, 177, -17, 167, 29, gate.x, gate.z];
  for (let i = 2; i < points.length; i += 2) {
    if (!clear(points[i-2], points[i-1], points[i], points[i+1])) return null;
  }
  return points;
}
