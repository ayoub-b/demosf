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
