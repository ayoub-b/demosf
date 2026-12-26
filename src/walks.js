// Where people may walk: a line along every pavement, joined round the corners and over the crossings (data/walks.json, made by scripts/walks.mjs).
const undo = l => { const o = new Float32Array(l.length); let x = 0, z = 0; for (let i = 0; i < l.length; i += 2) { x += l[i]; z += l[i + 1]; o[i] = x / 10; o[i + 1] = z / 10; } return o; }, CELL = 40;
export class Walks {
  constructor(d) {
    this.pts = undo(d.points); this.spots = undo(d.spots); this.zebra = d.zebra.map(z => z.map(v => v / 10)); const L = d.links, n = L.length / 2, A = this.a = new Int32Array(n), B = this.b = new Int32Array(n), first = this.first = new Int32Array(this.pts.length / 2 + 1); this.over = new Uint8Array(n);
    let a = 0; for (let i = 0; i < n; i++) { a += L[i * 2]; const v = L[i * 2 + 1]; this.over[i] = v & 1; A[i] = a; B[i] = a + (v >> 1); first[A[i] + 1]++; first[B[i] + 1]++; }
    for (let i = 1; i < first.length; i++) first[i] += first[i - 1]; const at = first.slice(), l = this.links = new Int32Array(n * 2); for (let i = 0; i < n; i++) { l[at[A[i]]++] = i; l[at[B[i]]++] = i; }
    this.cells = new Map(); const P = this.pts; for (let i = 0; i < n; i++) { if (this.over[i]) continue; const x = (P[A[i] * 2] + P[B[i] * 2]) / 2, z = (P[A[i] * 2 + 1] + P[B[i] * 2 + 1]) / 2, k = Math.floor(x / CELL) * 4096 + Math.floor(z / CELL); this.cells.has(k) ? this.cells.get(k).push(i) : this.cells.set(k, [i]); }
  }
  // Project a shop exit onto a pavement, never onto a crossing. Use the
  // direction along the front of the shop to choose which end to walk to.
  pavement(x,z,dx,dz,city) {
    const I=Math.floor(x/CELL), J=Math.floor(z/CELL), p=this.pts;
    let best=5, exit=null;
    for(let i=I-1;i<=I+1;i++) for(let j=J-1;j<=J+1;j++) {
      const links=this.cells.get(i*4096+j);
      if(!links) continue;
      for(const link of links) {
        let from=this.a[link], to=this.b[link];
        const u=p[to*2]-p[from*2], v=p[to*2+1]-p[from*2+1], l=Math.hypot(u,v);
        if(l<.05) continue;
        const t=Math.max(0,Math.min(1,((x-p[from*2])*u+(z-p[from*2+1])*v)/(l*l)));
        const X=p[from*2]+t*u, Z=p[from*2+1]+t*v, d=Math.hypot(X-x,Z-z);
        if(d>=best) continue;
        let clear=true;
        for(let k=0;k<=d;k+=.4) {
          const a=k/Math.max(.01,d), A=x+(X-x)*a, B=z+(Z-z)*a;
          if(city.clearance(A,B,.32)<.28 || city.roof(A,B)) {clear=false;break;}
        }
        if(!clear || !city.open(x,z,X,Z,.16,.2)) continue;
        const forward=u*dx+v*dz>=0;
        best=d;
        exit={link,from:forward?from:to,to:forward?to:from,s:(forward?t:1-t)*l,X,Z,d};
      }
    }
    return exit;
  }
  /** Some piece of pavement near a point, longer ones more often; -1 if there is none. */
  pick(x, z, r) { const l = this.cells.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)); if (!l) return -1; let best = -1, w = -1; for (let k = 0; k < 5; k++) { const i = l[Math.floor(r() * l.length)], v = this.length(i) * (.3 + r()); if (v > w) { w = v; best = i; } } return best; }
  length(i) { const P = this.pts, a = this.a[i] * 2, b = this.b[i] * 2; return Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1]); }
  /** Puts somebody on a piece, part of the way along. */
  put(q, i, r) { const f = r() < .5; q.link = i; q.from = f ? this.a[i] : this.b[i]; q.to = f ? this.b[i] : this.a[i]; q.s = r() * this.length(i); q.wait = 0; this.aim(q); }
  aim(q) { const P = this.pts, a = q.from * 2, b = q.to * 2, x = P[b] - P[a], z = P[b + 1] - P[a + 1], l = q.len = Math.hypot(x, z) || .01; q.dx = x / l; q.dz = z / l; }
  /** Which way next: mostly straight on, now and then across the road, back only when nothing else is left. */
  next(q, r) {
    const n = q.to, P = this.pts; let best = q.link, w = -1; for (let k = this.first[n]; k < this.first[n + 1]; k++) { const i = this.links[k]; if (i === q.link) continue; const m = this.a[i] === n ? this.b[i] : this.a[i], x = P[m * 2] - P[n * 2], z = P[m * 2 + 1] - P[n * 2 + 1], l = Math.hypot(x, z) || .01, v = 1.3 + (x * q.dx + z * q.dz) / l * .8 + r() * .9 - (this.over[i] ? q.tired ? 1.9 : .55 : 0); if (v > w) { w = v; best = i; } }
    q.from = n; q.to = this.a[best] === n ? this.b[best] : this.a[best]; q.link = best; q.s = 0; this.aim(q); q.wait = this.over[best] ? .01 : 0; q.tired = false;
  }
}
