// Approaches on opposite sides share a phase. Leave an all-red interval for clearance.
export const HALF = 16, GREEN = 12, AMBER = 3;
export function light(time, cross) {
  const phase = (time + (cross ? HALF : 0)) % (2 * HALF);
  return phase < GREEN ? 1 : phase < GREEN + AMBER ? 2 : 3;
}

// Test the front bumper against the lane stop line. A vehicle committed on amber
// keeps going if braking would require more than 4 m/s² dry or 3 m/s² wet.
export function signalSpeed(car, time, free, wet = false) {
  const lines = car.edge.signals;
  if (!lines) return free;
  for (const line of lines) {
    if (car.dir !== line.dir) continue;
    const d = line.s - car.s - car.half;
    if (d < -.1 || d > 45) continue;
    const state = light(time, line.cross);
    if (state === 1 || (state === 2 && d < car.v * car.v / (wet ? 6 : 8) + .5)) continue;
    const gap = Math.max(0, d - (wet ? 1.4 : .8));
    free = Math.min(free, Math.sqrt((wet ? 5 : 7) * gap), gap * 1.6);
  }
  return free;
}

// A straight road may contain dozens of short map edges. Only brake for a
// change in heading, allowing room to shed speed before the front axle turns.
export function bendSpeed(distance, cosine, free, wet, bus) {
  if (cosine > .94) return free;
  const corner = (bus ? 3.2 : 4.1) + 4.9 * Math.max(0, cosine);
  const approach = Math.max(0, distance - (bus ? 5 : 2));
  return Math.min(free, Math.sqrt((wet ? .77 : 1) * (corner ** 2 + 5.2 * approach)));
}

// Compare trajectories in metres and seconds. Drivers on a smaller street
// give way at an uncontrolled crossing. A car already entering clears first.
export function crossingSpeed(c, other, free, wet) {
  const det = c.dx*other.dz-c.dz*other.dx;
  if (Math.abs(det)<.55 || other.v<1) return free;
  const x = other.X-c.X, z = other.Z-c.Z;
  const a = (x*other.dz-z*other.dx)/det;
  const b = (x*c.dz-z*c.dx)/det;
  const gap = a-c.half-2.2;
  if (gap<-.75 || gap>32 || b < -other.half-1 || b>35) return free;
  if (controlled(c,a) || controlled(other,b)) return free;
  const t = b/other.v;
  if (t>3.1 || t-(other.half+1)/other.v > (a+c.half+2)/Math.max(2,c.v)) return free;
  if (t+(other.half+2)/other.v+.7 < gap/Math.max(4,c.v)) return free;
  if (b>other.half+2 && (c.edge.kind < other.edge.kind ||
      c.edge.kind===other.edge.kind && (a<b-1 || Math.abs(a-b)<=1 && c.id<other.id))) return free;
  return Math.min(free,Math.sqrt(Math.max(0,gap)*(wet?5:7)),Math.max(0,gap*1.25));
}

// Queue releases propagate backwards as drivers notice the car ahead moving.
export function pullAway(c, want, dt) {
  if (c.v < .2 && want < .2) c.reaction = .17+.028*c.id+(c.model==='bus'?.26:0);
  else if (c.reaction>0) { c.reaction = Math.max(0,c.reaction-dt); return 0; }
  return want;
}

// The stop line is a few metres upstream of the crossing, on this approach.
function controlled(c, distance) {
  return c.edge.signals?.some(line => line.dir===c.dir &&
    line.s >= c.s+distance-14 && line.s <= c.s+distance+2);
}
