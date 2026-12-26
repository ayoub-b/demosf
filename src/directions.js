// Look either side of each vertex so a rounded corner gives a single instruction.
export class Directions {
  constructor(path) {
    this.path = path;
    this.turns = [];
    this.backwards = 0;
    this.high = 0;
    for (const s of path.cum) {
      if (s < 4 || path.length - s < 10) continue;
      const a = path.at(s - 9), b = path.at(s), c = path.at(s + 9);
      const before = Math.atan2(b.x - a.x, a.z - b.z);
      const diff = Math.atan2(c.x - b.x, b.z - c.z) - before;
      const angle = Math.atan2(Math.sin(diff), Math.cos(diff));
      if (Math.abs(angle) < .68) continue;
      const last = this.turns.at(-1);
      if (last && s - last.s < 13 && last.angle * angle > 0) {
        if (Math.abs(angle) < Math.abs(last.angle)) continue;
        this.turns.pop();
      }
      this.turns.push({ s, angle });
    }
  }
  update(b, q, dt) {
    const p = this.path.at(q.s + 4);
    const dot = Math.sin(b.yaw)*p.dx - Math.cos(b.yaw)*p.dz;
    this.high = Math.max(q.s, this.high);
    if (dot > -.15 || q.d > 16) {
      this.high = q.s;
      this.backwards = 0;
    } else if (dot < -.48 && b.v > 1) this.backwards += dt;
    if (this.backwards > .55 && (this.high - q.s > 1 || q.s < 1)) return { wrong: true };
    const next = this.turns.find(t => t.s >= q.s - 1.5);
    if (next && next.s - q.s < Math.max(34, b.v * 6) && q.d < 14) {
      return { arrow: Math.abs(next.angle) > 2.45 ? '↶' : next.angle > 0 ? '↱' : '↰', distance: Math.max(0, Math.round(next.s - q.s)) };
    }
    return null;
  }
}

// A gate may be on the opposite carriageway. End the guidance with a short,
// unobstructed crossing instead of a detour around the next traffic island.
export function raceLine(path, city, gate, clear) {
  let end = path.length;
  for (let s=25; s<path.length-45; s+=5) {
    const p = path.at(s);
    if (Math.hypot(p.x-gate.x,p.z-gate.z)>20) continue;
    const q = path.project(gate.x,gate.z,s-5,s+30);
    if (q.d<18 && clear(q.x,q.z,gate.x,gate.z)) { end=q.s; break; }
  }
  // Stay to the right of through traffic on wide one-way carriageways.
  const points = [], offsets = [];
  for (let s=0; s<end; s+=4) {
    const p = path.at(s);
    const street = city.nearestStreet(p.x,p.z,e=>e.kind<=1 && e.one && e.w>=8,30);
    const offset = street && street.d < .6 ? Math.min(3, street.edge.w*.5-1.6) : 0;
    offsets.push(offset);
    points.push(p);
  }
  const line=[];
  for (let i=0; i<points.length; i++) {
    const p=points[i];
    let d=offsets[i];
    for(let k=1; k<=4; k++) d=Math.min(d,(offsets[i-k]||0)+k*.7,(offsets[i+k]||0)+k*.7);
    if (d && !clear(p.x,p.z,p.x-p.dz*d,p.z+p.dx*d)) d=0;
    line.push(p.x-p.dz*d,p.z+p.dx*d);
  }
  const last = path.at(end);
  line.push(last.x,last.z);
  if (end < path.length && Math.hypot(last.x-gate.x,last.z-gate.z)>.1) line.push(gate.x,gate.z);
  return line;
}
