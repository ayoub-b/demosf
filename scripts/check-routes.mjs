// Fast geometry checks for the divided boulevard, independent of graphics and traffic.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { City, Path } from '../src/city.js';
import { raceLine } from '../src/directions.js';
import { PLACES } from '../src/words.js';
import { courses } from '../src/run.js';
const city = new City(JSON.parse(await readFile(new URL('../data/city.json',import.meta.url))));
const stops = courses.find(c=>c.id==='harbour').gates.map(id=>PLACES.find(p=>p.id===id));
function clear(x,z,X,Z) {
  const d = Math.hypot(X-x,Z-z);
  for (let t=0; t<d; t+=.5) if (city.clearance(x+t*(X-x)/d,z+t*(Z-z)/d,1.2)<1) return false;
  return true;
}
for (const [i,stop] of stops.slice(1).entries()) {
  const from = stops[i], raw = city.route(from.x,from.z,stop.x,stop.z,true);
  const pts = raceLine(raw,city,stop,clear);
  const path = new Path(pts);
  assert.ok(path.length>450 && path.length<(i ? 640 : 1080), 'Excessive detour to '+stop.id);
  let oncoming=0, exposed=0;
  for (let s=0; s<path.length; s+=.5) {
    const p=path.at(s);
    assert.ok(city.clearance(p.x,p.z,1)>.65, 'Obstacle on route at '+s);
    const q=city.nearestStreet(p.x,p.z,e=>e.kind<=5,40);
    if (!q?.edge.one || q.edge.kind>1) continue;
    const t=q.edge.path.at(q.s);
    if (t.dx*p.dx+t.dz*p.dz<-.8) oncoming+=.5;
    if (q.d<1.3) exposed+=.5;
  }
  assert.equal(oncoming,0, 'Guide runs against traffic');
  assert.ok(exposed < path.length*.06, 'Too much time in motor lane');
  console.log(stop.id, { metres: Math.round(path.length), oncoming, exposed });
}

// Named landmarks should resolve to their arrival point, never inside the model.
const { Finder } = await import('../src/find.js');
const finder = new Finder(city);
finder.data = JSON.parse(await readFile(new URL('../data/places.json',import.meta.url)));
for (const [name,id] of [['Ricks','ricks'],['مقهى ريك','ricks'],['Cinema Rialto','rialto'],['مارشي سنطرال','market']]) {
  const match = finder.search(name,{x:0,z:0})[0];
  assert.equal(match.id,id,name);
  const {x,z,yaw} = finder.spot(match);
  assert.ok(city.clearance(x,z,2)>1 && !city.roof(x,z) && Number.isFinite(yaw),name);
}
assert.ok(city.roof(-30,-1116)>9 && city.roof(513,71)>11);
