// Approaches on opposite sides share a phase. Leave an all-red interval for clearance.
export const HALF = 16, GREEN = 12, AMBER = 3;
export function light(time, cross) {
  const phase = (time + (cross ? HALF : 0)) % (2 * HALF);
  return phase < GREEN ? 1 : phase < GREEN + AMBER ? 2 : 3;
}

// Test the front bumper against the lane stop line. A vehicle committed on amber
// keeps going if braking would require more than 4 m/s².
export function signalSpeed(car, time, free) {
  const lines = car.edge.signals;
  if (!lines) return free;
  for (const line of lines) {
    if (car.dir !== line.dir) continue;
    const d = line.s - car.s - car.half;
    if (d < -.1 || d > 45) continue;
    const state = light(time, line.cross);
    if (state === 1 || (state === 2 && d < car.v * car.v / 8 + .5)) continue;
    const gap = Math.max(0, d - .8);
    free = Math.min(free, Math.sqrt(7 * gap), gap * 1.6);
  }
  return free;
}
