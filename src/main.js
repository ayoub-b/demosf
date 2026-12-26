import { shopView } from './commerce.js';
import { Spray } from './spray.js';
import { Directions, raceLine } from './directions.js';
import { showers } from './weather.js';
import { RoadDetails } from './road.js';
import { PaceRider } from './ghost.js';
import { MarketRun, clock, courses, medal, plaza } from './run.js';
import { FrameStats, pressure } from './perf.js';
import { Feedback, advanceReaction } from './feedback.js';
import { clearImpact } from './impact.js';
import * as THREE from 'three';
import { skyLight } from './light.js';
import { Walks } from './walks.js';
import { City, Grid, Path } from './city.js';
import { Sky } from './sky.js';
import { buildGround } from './ground.js';
import { buildBuildings } from './buildings.js';
import { exposure } from './air.js';
import { buildLandmarks } from './landmarks.js';
import { buildProps } from './props.js';
import { Life } from './life.js';
import { moods } from './mood.js';
import { changeVehicle as equip, prepareRides } from './vehicles.js';
import { Bike } from './bike.js';
import { Rider } from './rider.js';
import { loadPerson, loadCloth } from './people.js';
import { Audio } from './audio.js';
import { Maps } from './map.js';
import { Finder, toGeo } from './find.js';
import { UI } from './ui.js';
import { PLACES, W } from './words.js';
import { streetHorizon, Flat, Scatter, release, rest, near, grab, batch, early } from './kit.js';
import { waiting, stream, later, bitmap, fill } from './surface.js';
import { Post, Probe } from './post.js';
import { buildSigns } from './signs.js';
import { Play } from './play.js';
import { Stops } from './stops.js';
import { LORE } from './talk.js';
import { STATIONS } from './radio.js';
import { PHONE, THRIFT, falls, fell, mark, landed, left, retry } from './device.js';

const store = { get(k, d) { try { return { ...d, ...JSON.parse(localStorage.getItem(k)) }; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window: nothing is kept */ } } };
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, guess = (navigator.language || 'en').slice(0, 2);
const set = store.get('casa.settings', { lang: W[guess] ? guess : 'en', cam: 'third', vehicle: 'bicycle', quality: 'auto', sound: true, flow: true, rain: false, game: false, clearView: false, hour: 16, radio: 0, look: false, haptics: calm ? 'off' : 'full' }), save = store.get('casa.ride', { reached: [] });
const rides=['bicycle','motorbike','skateboard','carrossa'];
if(!rides.includes(set.vehicle))set.vehicle='bicycle';
if (!W[set.lang]) set.lang = 'en';
const reached = new Set(save.reached), canvas = document.getElementById('view'), audio = new Audio(); audio.on = set.sound; audio.station = set.radio;
let mode = 'title', open = false, route = null, target = null, auto = false, play = null, stops = null, G = null, hour = set.hour, present = [], onStreet = 0;
const keep = () => { store.set('casa.settings', { ...set, hour }); store.set('casa.ride', { reached: [...reached], cats: save.cats, recent: save.recent, wear: save.wear, rideWear:save.rideWear, joys: save.joys, told: save.told, ...(G && mode !== 'title' ? { x: G.bike.x, z: G.bike.z, yaw: G.bike.yaw } : { x: save.x, z: save.z, yaw: save.yaw }) }); };

const scenery = { frames:0, overruns:0, peakMs:0, peakBatches:0 };
const stats = new FrameStats();
// Isolate sustained, moving frames from the title, menus and idle time.
// A moving sample only counts if both ends were in the same scene.
const sceneStats = Object.fromEntries(['day','night','rain'].map(k => [k,new FrameStats()]));
let lastScene = null;
function sampleRide(now, live) {
  stats.sample(now, live);
  const scene = live && Math.abs(G.bike.v)>1.5 ? set.rain ? 'rain' : G.sky.night.value>.5 ? 'night' : 'day' : null;
  if (scene !== lastScene && lastScene) sceneStats[lastScene].last = null;
  if (scene) sceneStats[scene].sample(now,true);
  lastScene = scene;
}
function resetTiming() {
  for (const s of [stats, ...Object.values(sceneStats)]) s.reset();
  lastScene = null;
  for (const k in scenery) scenery[k]=0;
}
function byScene() {
  return Object.fromEntries(Object.entries(sceneStats).map(([k,s])=>[k,s.read()]));
}
const feedback = new Feedback(set);
let run = null;
let selected = courses[0], ghost;
const recordKey = (c, wet = set.rain) => 'casa.' + c.id + (wet ? '.wet' : '');
const bestRun = (c, wet) => store.get(recordKey(c,wet), {});
function cup() {
  const results = courses.map(c => {
    const dry=bestRun(c,false).time, wet=bestRun(c,true).time;
    return { dry, wet, rank:Math.max(medal(c,dry),medal(c,wet)) };
  });
  const score = results.reduce((total,row) => total+row.rank,0);
  return { results, score };
}
const act = {
  brief() {
    if (!set.game) return;
    const { score, results } = cup();
    ui.cup(selected, score, results, c => { selected = c; });
  },
  startRun(id) {
    if (!set.game) return;
    if (id) selected = courses.find(c => c.id === id) || courses[0];
    act.jump(selected.gates[0]);
    changeVehicle(G.bike,'bicycle');
    play.stam = 1;
    stops.boost = 0;
    const b = G.bike;
    Object.assign(b, { tired: false, holdBrake: false, slide: 0, bump: 0, h: 0, vh: 0, brake: 0 });
    gaze.yaw = gaze.up = 0;
    lost = 0;
    for (const q of [...G.life.cars, ...G.life.mopeds]) {
      if (Math.hypot(q.X - b.x, q.Z - b.z) < 32) q.off = true;
    }
    G.life.beat = 0;
    run = new MarketRun(bestRun(selected), selected);
    if (run.best.trace?.length) ghost ||= new PaceRider(G.scene, G.riderData);
    const line = aim(PLACES.find(p => p.id === selected.gates[1]));
    if (line) {
      const q = line.at(9);
      b.yaw = Math.atan2(q.x - b.x, b.z - q.z);
    }
    run.heading = b.yaw;
    slowTick = 0;
    ui.race(run, placeName(target), line?.length);
  },
  quitRun() { stopJobs(); act.close(); },
  feedback,
  release() {
    still = 1;
    sampleRide(0,false);
    down.clear();
    ui.release?.();
    gaze.id = null;
    gaze.hold = 0;
    feedback.stop();
  },
  start(m) { stopJobs(); changeVehicle(G.bike,set.vehicle); audio.start(); audio.mute(!set.sound); mode = m; ui.title(false); canvas.focus(); target = null; auto = false; setRoute(null); if (m !== 'title' && save.x !== undefined && m !== 'tour') putBike(save.x, save.z, save.yaw); else toStart(); if (shared) { if (m === 'ride') { const s = shared.arrival || G.find.spot(shared); if (s) { if (shared.staff) shared.staff.arrival = G.sky.time.value; putBike(s.x, s.z, s.yaw); framePlace(shared); if (shared.fr) ui.toast(placeName(shared)); } } shared = null; } if (m === 'tour') { tourSeen.clear(); tourKm = G.bike.dist; nextTour(); } if (set.radio) ui.onair(set.radio); snap = true; slowTick = 0; },
  menu() { open = true; ui.menu(hour, { reached: reached.size, cats: save.cats.length, racing: !!run, metrics: stats.read(), scenes: byScene() });
    if(!run)prepareRides(G.bike,document.querySelector('.menu'));
  }, map() { act.find(false); },
  find(type) { G.maps.finish(1e9); G.find ||= new Finder(G.city); open = true; ui.find(G.maps, G.find, G.bike, { route, target, reached, recent: save.recent ||= [] }, type); },
  /** To a place found on the map: at once, or by the streets. */
  place(o, ride) {
    const s = G.find.spot(o); if (!s) return; if (o.kind !== 'place') save.recent = [{ kind: o.kind, x: o.x, z: o.z, fr: o.fr, en: o.en, ar: o.ar, ...(o.street !== undefined && { street: o.street }) }, ...(save.recent || []).filter(q => Math.hypot(q.x - o.x, q.z - o.z) > 20)].slice(0, 5);
    if (mode === 'title') { const at = [G.bike.x, G.bike.z]; ui.close(); open = false; act.start('ride'); if (!ride) putBike(s.x, s.z, s.yaw); else if (at[0] !== G.bike.x) snap = true; } else act.close(); stopJobs(); setRoute(null); target = null; const p = o.id ? PLACES.find(q => q.id === o.id) : { x: s.x, z: s.z, en: o.en || o.fr, fr: o.fr, ar: o.ar || o.fr };
    if (ride) aim(p); else { putBike(s.x, s.z, s.yaw); framePlace(p); snap = true; if (!o.id && o.fr) ui.toast(placeName(p)); } keep();
  },
  link(o) { const [a, b] = toGeo(o.x, o.z); return `${location.href.split('#')[0]}#@${a.toFixed(5)},${b.toFixed(5)}`; },
  share(o, done) { const u = act.link(o); if (navigator.share && matchMedia('(pointer:coarse)').matches) navigator.share({ url: u, title: placeName(o) || T().city }).then(() => 0, e => { if (e.name !== 'AbortError') copy(); }); else copy(); function copy() { (navigator.clipboard?.writeText(u) || Promise.reject()).then(() => done(true), () => done(false)); } }, close() { ui.close(); open = false; if (mode === 'title') return; canvas.focus(); keep(); },
  exportPerf() {
    const report = { ...window.ride.perf(), quality:set.quality, touch:PHONE,
      width:G.renderer.domElement.width, height:G.renderer.domElement.height,
      vibrationAPI:typeof navigator.vibrate === 'function', gamepadRumble:!!feedback.pad };
    const blob = new Blob([JSON.stringify(report,null,2)], {type:'application/json'});
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'casablanca-performance.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href),30000);
  },
  pause() { open = true; }, click() { audio.click(); }, garage() { open = true; ui.garage({ ...save, wear:play.gear }, by => !set.game || play.has(by), (k, id) => play.wear(k, id)); }, tour() { act.close(); act.start('tour'); },
  bell() { feedback.pulse('bell'); if (!calm) ui.ring();
    if(G.bike.vehicle==='motorbike')audio.horn(0,0);
    else if(G.bike.vehicle==='carrossa')audio.ting();
    else audio.bell();
    rung = .4; }, stop() { if (G && !open && !run && mode !== 'title') { if (!stops.at) auto = false; stops.go(); } }, lang(l) { ui.lang(l); slowTick = 0; if (G) keep(); },
  set(k, v) {
    if (k === 'rain' && run) return;
    if(k==='vehicle') {
      if(run || !rides.includes(v))return;
      if(stops.at)stops.leave();
      const b=G.bike;
      changeVehicle(b,v);
      for(let i=0;i<5;i++)b.collide();
      b.pose();
      snap=true; still=1; shadowTick=0;
      feedback.stop();
      ui.driveLabels(v);
      if(set.sound)audio.street?.travel?.(b);
    }
    set[k] = v;
    if (k === 'game') {
      if (!v && run) stopJobs();
      if (v) here=null;
      present.length=0;
      party=0;
      play.tip=null;
      play.dress();
      ui.hudMode();
      if (open) act.menu();
    }
    if (k === 'clearView') ui.hudMode();
    if (k === 'haptics') { feedback.stop(); feedback.pulse('bell'); }
    if (k === 'rain') {
      G.sky.rain.value = +v; G.sky.setHour(hour, true);
      G.cam.far = v ? G.sky.scene.fog.far : 9000;
      G.cam.updateProjectionMatrix();
      G.bike.wet = G.drops.visible = v;
      if (!v) { G.spray.live=0; G.spray.mesh.visible=false; }
      G.road.material.roughness = v ? .3 : .74;
      still = 1; shadowTick = 0;
    }
    if (k === 'sound') { if(!v)play.conversations?.reset(); audio.start(); audio.mute(!v); } if (k === 'radio') { audio.start(); audio.tuneTo(v); ui.onair(v); } if (k === 'quality') quality(); if (k === 'cam') { snap = true; still = 1; } keep(); }, hour(h) { still = 1; hour = h; G.sky.setHour(h); lights(); },
  street() {
    if (run && route) {
      // Return to a clear spot behind the current projection, never skip a gate.
      const b = G.bike, q = route.project(b.x, b.z);
      for (let behind=3; behind<=36; behind+=2) {
        const p = route.at(q.s-behind);
        if (G.city.clearance(p.x,p.z,1.4)<1 || G.life.crowded(p)) continue;
        putBike(p.x,p.z,Math.atan2(p.dx,-p.dz));
        if (run.started) {
          run.penalty += 3000;
          run.nextHit = run.elapsed+1200;
          run.track(b,true);
        }
        directions = new Directions(route);
        lost = 0;
        feedback.pulse('brake');
        break;
      }
      act.close();
      return;
    }
    if (run) stopJobs(); const s = G.city.nearestStreet(G.bike.x, G.bike.z, e => e.kind <= 4 && e.w > 3); if (s) { const p = s.edge.path.at(s.s); putBike(s.x, s.z, Math.atan2(p.dx, -p.dz)); } act.close(); },
  home() { stopJobs(); keep(); Object.assign(save, { x: G.bike.x, z: G.bike.z, yaw: G.bike.yaw }); ui.close(); open = false; mode = 'title'; setRoute(null); target = null; ui.title(true); },
  jump(id) { const p = PLACES.find(q => q.id === id); act.close(); stopJobs(); setRoute(null); target = null; putBike(p.x, p.z, Math.atan2(p.look[0] - p.x, -(p.look[1] - p.z))); framePlace(p); snap = true; },
  photo() { ui.close(); open = true; const { renderer, scene, cam } = G, vis = guide.visible; guide.visible = beacon.visible = false; const r = renderer.getPixelRatio(); renderer.setPixelRatio(Math.min(2, Math.sqrt((PHONE ? 2250000 : 5400000) / (innerWidth * innerHeight)), Math.max(r, 1920 / innerWidth))); G.post.fit(); paintAll(); const url = canvas.toDataURL('image/jpeg', .92); renderer.setPixelRatio(r); guide.visible = vis; ui.photo(url); } };
let shared = null; // a point in the address of the page: https://…/#@33.59,-7.62
const ui = new UI(set, act); let snap = true, rung = 0, guide, beacon;
const T = () => W[set.lang];

// ---- jobs: finding the way, delivering, being carried ------------------------
let directions;
function setRoute(r) { route = r; lost = 0; directions = r && run ? new Directions(r) : null; if (!G) return; guide.visible = !!r; if (r) { guide.geometry.dispose(); const f = new Flat(9e9); f.ribbon(r.pts, .75); guide.geometry = f.geos()[0][0]; } }
const open2 = (x, z, X, Z) => { const l = Math.hypot(X - x, Z - z); for (let s = 0; s <= l; s += 1) if (G.city.clearance(x + (X - x) * s / l, z + (Z - z) * s / l, 1.2) < 1) return false; return l > 0; };
function aim(p) {
  if (here && here === p.id) here=null;
  target = p; const b = G.bike; let r = null;
  if (run?.course.id === 'market' && run.stage === 1 && Math.hypot(b.x - 240, b.z + 190) < 12) {
    const points = plaza(b, p, open2);
    if (points) { r = new Path(points); setRoute(r); return r; }
  }
  const harbour = run?.course.id === 'harbour';
  if (Math.hypot(p.x-b.x,p.z-b.z)<220 && open2(b.x,b.z,p.x,p.z)) {
    r = new Path([b.x,b.z,p.x,p.z]);
  } else {
    // At Casa-Port the gate spans both carriageways. Choose the same outbound
    // carriageway for everyone, even when they just brush the edge of the gate.
    const split = harbour && run.stage === 2 && PLACES.find(q => q.id === 'port');
    const start = split && Math.hypot(b.x-split.x,b.z-split.z)<10 ? split : b;
    r = G.city.route(start.x,start.z,p.x,p.z,harbour);
    if (r) {
      const x=r.pts.at(-2), z=r.pts.at(-1), d=Math.hypot(p.x-x,p.z-z);
      if (d>1 && d<80 && open2(x,z,p.x,p.z)) r = new Path([...r.pts,p.x,p.z]);
      if (harbour) {
        const line = raceLine(r,G.city,p,open2);
        if (start!==b && open2(b.x,b.z,line[0],line[1])) line.unshift(b.x,b.z);
        r = new Path(line);
      }
    }
  }
  setRoute(r);
  if (!r) ui.toast(T().noWay);
  return r;
}
function finishRun() {
  const t = T(), { time, split, penalty, best } = run;
  const record = !best.time || time < best.time;
  run.track(G.bike, true);
  if (record) store.set(recordKey(selected), { time, split, trace: run.trace });
  const rank = medal(selected, time), score = cup().score;
  const lines = [[t.cup, score + ' / 9 ★'], [t.split, clock(split)], [t.penalty, '+' + penalty / 1000 + ' s'], [t.bestRun, clock(record ? time : best.time)]];
  stopJobs();
  audio.fanfare();
  ui.card({ over: t.races[selected.id], head: clock(time),
    text: [rank ? t.ranks[3-rank] : '', record ? t.record : t.finished].filter(Boolean).join(' · '),
    lines, go: t.retryRun, on: 'startRun', alt: t.cup, onAlt: 'brief' });
  feedback.pulse('reward');
}
function stopJobs() {
  if (ghost) ghost.body.visible = false;
  if (run) { changeVehicle(G.bike,set.vehicle); run = target = null; setRoute(null); ui.race(null); }
  auto = false; mode = 'ride'; ui.job(null); }
const placeName = p => p[set.lang];
/** The nearest place not seen yet; the marina, and the sun going down behind it, is kept for the end. */
function nextTour() { const b = G.bike, left = PLACES.filter(p => !tourSeen.has(p.id)); if (!left.length) { auto = false; stopJobs(); setRoute(null); target = null; const t = T();
    if (!set.game) { ui.note(t.tour,t.tourE,6000); return; }
    audio.fanfare(); ui.card({ over: t.tour, head: t.tourDone, text: t.tourE, lines: [[t.places, PLACES.length], [t.km, ((b.dist - tourKm) / 1000).toFixed(1) + ' km']], go: t.ride, on: 'close', alt: t.garage, onAlt: 'garage' }); return; } const p = left.filter(q => q.id !== 'marina' || left.length === 1).map(q => [Math.hypot(q.x - b.x, q.z - b.z), q]).sort((a, c) => a[0] - c[0])[0][1]; if (p.id === 'marina' && (hour < 17.6 || hour > 18.6)) hour = 17.7; auto = !!aim(p); if (!auto) { tourSeen.add(p.id); pauseTour = .5; } }
let tourKm = 0, party = 0;
const tourSeen = new Set();
function arrive(dt) {
  const b = G.bike;
  for (const p of PLACES) if (Math.hypot(p.x - b.x, p.z - b.z) < (run && target === p ? 10 : 26) && here !== p.id && (!run || target !== p || run.started)) { here = p.id; tourSeen.add(p.id); if (!set.game) {
      if (target === p || mode === 'tour') ui.place(placeName(p), p.t[set.lang]);
    } else if (!reached.has(p.id)) { reached.add(p.id); keep(); if (!run) { audio.chime(); feedback.pulse('reward'); ui.place(placeName(p), p.t[set.lang]); } present.push([p.id, 7]); if (reached.size === PLACES.length) party = 14; } else if (!run && (mode === 'tour' || target === p)) ui.place(placeName(p), p.t[set.lang]); if (mode === 'ride' && target === p) { target = null; setRoute(null); auto = false; } if (mode === 'tour') { pauseTour = 10; } }
  if (set.game && !run && present[0] && (present[0][1] -= dt) <= 0) { const g = play.gift(present.shift()[0]); if (g) { audio.gift(); ui.toast(g, T().gift, 4200); } }
  if (here) { const p = PLACES.find(q => q.id === here); if (Math.hypot(p.x - b.x, p.z - b.z) > 60) here = null; }
  if (mode === 'ride' && target && !target.id && Math.hypot(target.x - b.x, target.z - b.z) < 14) { if (target.fr) ui.toast(placeName(target)); if (set.game) audio.chime(); target = null; setRoute(null); auto = false; }
  if (mode === 'tour') { if (pauseTour > 0) { pauseTour -= dt; if (pauseTour <= 0) nextTour(); } ui.job({ head: target ? placeName(target) : '', sub: T().tourS, link: T().stopTour, off: () => { stopJobs(); setRoute(null); target = null; canvas.focus(); } }); }
  if (set.game && !run && party > 0 && (party -= dt) <= 0) { const t = T(); audio.fanfare(); if (mode === 'tour') ui.toast(t.cityDone, t.finale, 6000); else ui.card({ over: t.cityS, head: t.cityDone, text: t.finale, lines: [[t.cat, `${save.cats.length}/30`], [t.km, (b.dist / 1000).toFixed(1) + ' km']], go: t.rideOn, on: 'close', alt: t.garage, onAlt: 'garage' }); }
  if (mode !== 'tour') ui.job(null);
  if (run?.started && !target) {
    if (run.pass()) { finishRun(); return; }
    audio.chime();
    feedback.pulse('reward');
    aim(PLACES.find(p => p.id === run.course.gates[run.stage]));
  }
  const q = route && target && route.project(b.x, b.z);
  const cue = run && q && directions?.update(b, q, dt);
  if (run && run.displayTick !== Math.floor(run.time / 100)) {
    run.displayTick = Math.floor(run.time / 100);
    const distance = q ? route.length - q.s : Math.hypot(target.x - b.x, target.z - b.z);
    ui.race(run, placeName(target), distance, cue);
  }
  if (q) {
    lost = q.d > 32 ? lost + dt : 0;
    if (lost > 1 || directions?.backwards > 3 && cue?.wrong) aim(target);
  }
}
let laneAt = 0, lane = 1, laneIs = 1, lookAt = 0; const self = { w: 0, k: 1, t: 9, n: 0, next: 0 };
let here = null, pauseTour = 0, lost = 0, jam = 0, onFoot = 0, jamSide = 0, held = 0, heldX = 0, heldZ = 0;
function steerSelf(b, dt = .016) { // follow the line, slowing for corners
  if (!route || pauseTour > 0) return { go: b.v > .4 ? -.5 : 0, turn: 0 }; const q = route.project(b.x, b.z), p = { ...route.at(q.s + 3 + Math.max(0, b.v) * .75) }, f = route.at(q.s + 13, {}); if (route.length - q.s > 14 && q.s > 6) { // on the right-hand side, inside of the parked cars
    if (--laneAt < 0) { laneAt = 12; const e = G.city.nearestStreet(p.x, p.z, e => e.kind <= 5, 30)?.edge; lane = .5; if (e) for (let o = e.kind < 5 ? Math.max(.8, e.w / 2 - .95) : e.w * .2; o > .5; o -= .4) if (G.city.clearance(p.x - p.dz * o, p.z + p.dx * o, 1) > .9) { lane = o; break; } }
    laneIs += (lane - laneIs) * .035; const X = p.x - p.dz * laneIs, Z = p.z + p.dx * laneIs; if (G.city.clearance(X, Z, 1) > .75) { p.x = X; p.z = Z; } }
  if (onFoot > 0) { // hemmed in: off the saddle, and past whatever it is at walking pace
    onFoot -= dt; const g = route.at(Math.min(route.length, q.s + 1.6), {}), X = g.x - b.x, Z = g.z - b.z, l = Math.hypot(X, Z) || 1, k = Math.min(l, 1.5 * dt) / l; b.x += X * k; b.z += Z * k; const w = Math.atan2(X, -Z) - b.yaw; b.yaw += Math.atan2(Math.sin(w), Math.cos(w)) * Math.min(1, dt * 3); b.v = 0; if (onFoot < 6 && G.city.clearance(b.x, b.z, 1) > .8 && !G.life.crowded(b)) onFoot = 0; b.onFoot = onFoot > 0; held = jam = 0; heldX = b.x; heldZ = b.z; return { go: 0, turn: 0 }; }
  if ((held += dt) > 6) { if (Math.hypot(b.x - heldX, b.z - heldZ) < 2.5) { onFoot = 12; b.onFoot = true; } held = 0; heldX = b.x; heldZ = b.z; } jam = b.v < .5 ? jam + dt : Math.max(0, jam - .05); if (jam > 2.4) { if (jam - dt <= 2.4) act.bell(); if (jam > 5.5) jam = 0; else if (jam > 3.2) return { go: -1, reverse: true, turn: jamSide ||= Math.random() < .5 ? -.8 : .8 }; } else jamSide = 0; const want = Math.atan2(p.x - b.x, -(p.z - b.z)), d = Math.atan2(Math.sin(want - b.yaw), Math.cos(want - b.yaw)), far = Math.atan2(f.x - b.x, -(f.z - b.z)) - b.yaw, bend = Math.abs(Math.atan2(Math.sin(far), Math.cos(far))), max = 7.6 - Math.min(5, bend * 5.5); if (route.length - q.s < 5) return { go: b.v > .4 ? -.6 : 0, turn: 0 };
  // looks three seconds ahead: a little to one side, a little slower, or a stop, whichever is safe with the least fuss
  if (--lookAt < 0) { lookAt = 5; let best = 1e9; const reach = Math.max(5, Math.hypot(p.x - b.x, p.z - b.z)); for (const w of [0, .9, -.9, 1.8, -1.8, 2.7, -2.7]) { const X = p.x - p.dz * w, Z = p.z + p.dx * w; if (w && G.city.clearance(X, Z, 1) < .8) continue; const yaw = b.yaw + d + Math.atan2(w, reach); for (const k of [1, .55, 0]) { const t = G.life.ahead(b, yaw, Math.max(b.v * k, max * k)), cost = Math.abs(w) * 1.3 + (1 - k) * 5 + Math.abs(w - self.w) * .8 + (t < 3 ? 5 + (3 - t) * 5 : 0); if (cost < best) { best = cost; self.next = w; self.k = k; self.t = t; } } } self.w = self.next; if (self.k < 1 && self.t > 2 && ++self.n % 9 === 0 && !(rung > 0)) act.bell(); }
  const top = max * self.k, side = Math.atan2(self.w, Math.max(5, Math.hypot(p.x - b.x, p.z - b.z))); return { go: b.v < top - .2 ? .9 : b.v > top + (self.k < 1 ? .3 : 1.2) ? self.k < .3 ? -1 : -.7 : 0, turn: Math.max(-1, Math.min(1, (d + side) * 2.6)) };
}
// Briefly frame the marquee or balcony on a deliberate map jump. A look
// gesture overrides it immediately, and moving off returns eyes to the road.
function framePlace(p) {
  if (!p.elevation || set.game || calm) return;
  gaze.up = p.elevation * (set.cam === 'first' ? .81 : 1);
  gaze.hold = 1.6;
  gaze.arrival = true;
}
function resetReaction(b) {
  clearImpact(b);
  b.impact=null;
  b.supportFoot=0;
  b.hit=b.bump=b.scrape=0;
}
function changeVehicle(b,kind) {
  resetReaction(b);
  equip(b,kind);
}
function putBike(x, z, yaw = 0) {
  gaze.yaw = gaze.up = gaze.hold = 0;
  gaze.arrival = false;
  const b = G.bike;
  if (play) { play.conversations?.reset(); play.bubbles.length = 0; ui.bubbles([], G.cam, 0); }
  rung = 0;
   if (stops?.at) stops.leave(); Object.assign(b, { x, z, yaw, v: 0, steer: 0, lean: 0, throttle:0, rpm:.81, boosting:false, kick:0, kickWeight:0, holdBrake:false, effort: 0, gear: 1, shift: 0, cadence: 0, exposure: 0, breeze: 0, dive: 0, transfer: 0, brake: 0, skid: 0, slide: 0, pedal: false }); for (let i = 0; i < 12; i++) b.collide(); resetReaction(b); b.pose(); snap = true; here = null; }
const toStart = () => putBike(-1082, -1212, Math.atan2(-104, 228));

// ---- input -----------------------------------------------------------------
const down = new Set();
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return; if (e.code === 'Escape') { if (open) act.close(); else if (mode !== 'title' && G) act.menu(); return; } if (open || mode === 'title' || !G) return; if (/^(Arrow|Space)/.test(e.code)) { if (e.code === 'Space' && e.target.closest?.('button')) return; e.preventDefault(); } down.add(e.code); down.add('k:' + e.key.toLowerCase()); if (e.repeat) return;
  const k = e.key.toLowerCase(); if (e.code === 'Space') act.bell(); else if (k === 'e') act.stop(); else if (k === 'm') act.map(); else if (k === 'f' || e.key === '/') { e.preventDefault(); act.find(true); } else if (k === 'c') act.set('cam', set.cam === 'first' ? 'third' : 'first'); else if (k === 'p') act.photo(); else if (k === 'g' && route && !run) auto = !auto; else if (k === 'r') act.set('radio', (set.radio + 1) % STATIONS.length);
});
addEventListener('keyup', e => { down.delete(e.code); down.delete('k:' + e.key.toLowerCase()); }); addEventListener('blur', () => { act.release(); if (run && !open) act.menu(); });
const gaze = { yaw: 0, up: 0, id: null, x: 0, y: 0, hold: 0 };
// the mouse looks around; a finger on the picture does so only if the rider asked for it in the menu, and never by a mere tap
canvas.addEventListener('pointerdown', e => { if (mode === 'title') return; if (e.pointerType === 'touch') { ui.fingers(); if (!set.look) return; } if (gaze.id === null) { Object.assign(gaze, { id: e.pointerId, x: e.clientX, y: e.clientY, far: e.pointerType !== 'touch' }); canvas.setPointerCapture(e.pointerId); } });
canvas.addEventListener('pointermove', e => { if (gaze.id !== e.pointerId) return; if (!gaze.far) { if (Math.hypot(e.clientX - gaze.x, e.clientY - gaze.y) < 14) return; gaze.far = true; gaze.x = e.clientX; gaze.y = e.clientY; } const k = 2.6 / Math.min(innerWidth, 1000); gaze.yaw = Math.max(-2.3, Math.min(2.3, gaze.yaw - (e.clientX - gaze.x) * k)); gaze.up = Math.max(-.45, Math.min(1.05, gaze.up + (e.clientY - gaze.y) * k)); gaze.x = e.clientX; gaze.y = e.clientY; gaze.hold = 1.6; });
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(t, e => { if (gaze.id === e.pointerId) gaze.id = null; });
/** With thumbs on glass, a bicycle that already points down the street keeps to its line by itself. */
let rails = null, railsAt = 0;
function along() { const b = G.bike; if (b.v < 1.5) return 0; if (--railsAt < 0) { railsAt = 6; const s = G.city.nearestStreet(b.x, b.z, e => e.kind <= 5, 30); rails = s && s.d < s.edge.w / 2 + 1 ? s.edge.path.at(s.s) : null; } if (!rails) return 0; const fx = Math.sin(b.yaw), fz = -Math.cos(b.yaw), c = fx * rails.dx + fz * rails.dz, d = (fx * rails.dz - fz * rails.dx) * Math.sign(c); return Math.abs(c) < .9 ? 0 : Math.max(-.22, Math.min(.22, d * 1.1)); }
let nextUp = 0, padBell = false, padMenu = false, padStop = false;
function connectedPad() {
  const pads = navigator.getGamepads?.();
  if (pads) for (const p of pads) if (p?.connected) return p;
}
function input() {
  const has = (...k) => k.some(q => down.has(q)); let go = +has('ArrowUp', 'KeyW', 'k:w', 'k:z') - +has('ArrowDown', 'KeyS', 'k:s'), turn = +has('ArrowRight', 'KeyD', 'k:d') - +has('ArrowLeft', 'KeyA', 'k:a', 'k:q'), sprint = has('ShiftLeft', 'ShiftRight');
  { const h = ui.held; if (h.go || h.fast) go = 1; if (h.brake) go = -h.brake; if (h.fast) sprint = true; if (h.steering) turn = h.turn; else if (ui.touch && !turn && go > 0) turn = along(); }
  const p = connectedPad(); feedback.pad = p?.vibrationActuator; if (p) { const a = p.axes[0] || 0, r = p.buttons[7]?.value || 0, l = p.buttons[6]?.value || 0; if (Math.abs(a) > .12) turn = a; if (r > .05) go = r; if (l > .05) go = -l; sprint ||= !!p.buttons[0]?.pressed; const gx = p.axes[2] || 0, gy = p.axes[3] || 0; if (Math.hypot(gx, gy) > .15) { gaze.yaw += (gx * 2 - gaze.yaw) * .12; gaze.up += (-gy * .9 - gaze.up) * .12; gaze.hold = .5; } const b = !!p.buttons[2]?.pressed, m = !!p.buttons[9]?.pressed; const x = !!p.buttons[3]?.pressed; if (x && !padStop) act.stop(); padStop = x; if (b && !padBell) act.bell(); if (m && !padMenu) open ? act.close() : act.menu(); padBell = b; padMenu = m; }
  return { go, turn, sprint };
}

// ---- picture -----------------------------------------------------------------
// Seven steps from phone to workstation: [detail level, sharpness]. Auto starts in the middle and moves one step at a time.
// A phone on Auto gets a sharper picture that reaches further instead of the workstation's shadows and samples: those take memory it may not have.
const STEPS = PHONE ? [[0, .75], [0, 1], [1, 1], [1, 1.25], [1, 1.5], [1, 1.75], [2, 1.75]] : [[0, .75], [0, 1], [1, 1], [1, 1.25], [2, 1.15], [2, 1.5], [3, 1.75]];
let ratio = 1, level = 2, stepAt = 5, times = [], calmFor = 0, patience = 5, tried = false, ignore = 2, loadMore = null, shadowTick = 0;
const auto0 = () => THRIFT ? 2 - THRIFT : PHONE ? 2 : 4;
function quality() { const q = set.quality; stepAt = q === 'low' ? 1 : q === 'high' ? 6 : auto0(); useStep(); }
function useStep() { [level, ratio] = STEPS[stepAt]; apply(); }
function apply() {
  G.drops.density(level); const { renderer, sky, post, scatters, life } = G; renderer.setPixelRatio(pixelRatio(ratio)); const px = [1024, 1024, 2048, 4096][level]; if (px !== G.px) { G.px = px; sky.shadowSize(px, level > 2 ? 120 : level ? 85 : 60); renderer.shadowMap.needsUpdate = true; } post.samples([0, 2, 4, 4][level]); post.full = level > 1; { const O = post.mOut, on = level > 1 && !calm; const key = (on ? 2 : 0) + (level ? 1 : 0); if (O.key !== key) { O.key = key; O.defines = { ...(on ? { BLUR: '' } : {}), ...(level ? { SHARP: '' } : {}) }; O.needsUpdate = true; } } post.glow = level > 0; for (const [o, need] of G.casts) o.castShadow = level >= need;
  const k = level === 1 && ratio > 1.4 ? .8 : [.4, .6, 1, 1.25][level]; life.near = (PHONE ? 28 : 33) * k; life.fine = k; if (k !== Scatter.reach) { Scatter.reach = k; tidy[0] = 1e9; // Initial warm-up is off the clock. In play, keep the old meshes until
    // the regular rolling update reaches them, even on a stationary camera.
    if (!window.ride) {
      const f = G.cam.position, yaw = gazeAt();
      for (const s of scatters) s.update(f.x, f.z, true, yaw, G.half);
    } } fit(); times.length = 0; ignore = Math.max(ignore, .6);
}
/** Check median and 95th percentile over each forty-frame window. A step up that turns out too heavy is taken back and not tried again for a while;
    a step down that gains nothing means the device itself holds the pace (a battery saver, a 30 Hz screen), so the better picture returns. */
let beat = 16.7; /* the screen's own pace, measured while nothing is drawn */ const tidy = [1e9, 0]; let slow = 0, down1 = null, pace = PHONE ? 34 : 21.5;
function pixelRatio(max) {
  const budget = (PHONE ? 1500000 : 3600000) * (set.quality === 'high' ? 1.5 : set.quality === 'low' ? .7 : 1);
  return Math.min(devicePixelRatio || 1, max, Math.sqrt(budget / (innerWidth * innerHeight)));
}
const seen = i => STEPS[i][0] * 10 + pixelRatio(STEPS[i][1]), other = d => { let i = stepAt + d; while (i >= 0 && i < STEPS.length && seen(i) === seen(stepAt)) i += d; return i >= 0 && i < STEPS.length - PHONE && (d < 0 || seen(i) > seen(stepAt)) ? i : -1; };
function adapt(ms) {
  if (set.quality !== 'auto' || document.hidden) return;
  if (ms >= 240 && stepAt > 0) {
    if (++slow >= 3) {
      stepAt = slow = calmFor = 0;
      down1 = null;
      useStep();
    }
    return;
  }
  slow = ms > 120 ? slow + 1 : 0;
  if ((ignore -= Math.min(ms, 200) / 1000) > 0) return;
  times.push(ms);
  if (times.length < 40 && slow < 6) return;
  const { mid: m, heavy, spare } = pressure(times, pace);
  calmFor = spare ? calmFor + times.reduce((a, b) => a + b, 0) / 1000 : 0;
  times.length = slow = 0;
  if (down1) { const o = down1; down1 = null; if (beat > 26 && o.m < beat * 1.25 && m > o.m * .9 && m < o.m * 1.15 && o.m > pace) { pace = o.m * 1.2; stepAt = o.at; calmFor = 0; useStep(); return; } }
  if (heavy) { calmFor = 0; let i = other(-1); if (i < 0) return; if (tried) patience = Math.min(120, patience * 3); else down1 = { at: stepAt, m }; tried = false; stepAt = i; if (m > 42 && (i = other(-1)) >= 0) stepAt = i; if (m > 120 && (i = other(-1)) >= 0) stepAt = i; useStep(); }
  else { if (calmFor > 6 && tried) tried = false; const i = other(1); if (calmFor > patience && i >= 0) { stepAt = i; tried = true; calmFor = 0; useStep(); } }
}
let visibility = null, trimming = false; const gd = new THREE.Vector3(), gazeAt = () => { G.cam.getWorldDirection(gd); return Math.atan2(gd.x, -gd.z); };
function fit() { const { renderer, cam } = G; renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; lens(0); still = 1; } // a new size wipes the picture: draw at once
/** The lens: wide through the rider's own eyes, 35 mm over the shoulder. */
function lens(z) { const { cam } = G, tall = cam.aspect < 1, own = mode === 'title' || set.cam === 'first' || stops?.seated; cam.fov = (own ? tall ? 82 : 66 : tall ? 62 : 42) + z; cam.updateProjectionMatrix(); G.half = Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect); G.lens = own + '' + z; }
/** The sun's shadows are redrawn every other frame, every third on small machines. */
const paintAll = () => { const { renderer, scene, cam, post, sky } = G; if (--shadowTick < 0) { shadowTick = level ? 1 : 2; renderer.shadowMap.needsUpdate = true; } { const o = post.mOut.uniforms, own = set.cam === 'first' || stops?.seated; o.uShut.value = snap ? 0 : .5; o.uMe.value.set(G.bike.x, own ? 1 : .95, G.bike.z); } post.render(scene, cam, sky); };
const lights = () => { G.props.light(); G.marks.update(); };

const eye = new THREE.Vector3(), look = new THREE.Vector3(), cp = new THREE.Vector3(), cl = new THREE.Vector3(); let swing = 0, pull = 0, camYaw = 0, orbit = 0, idle = 0, up = 0, zoom = 0;
function camera(dt, now) {
  const { cam, bike: b } = G;
  const cart=b.vehicle==='carrossa',board=b.vehicle==='skateboard',moto=b.vehicle==='motorbike';
  if (mode === 'title') { if (!calm) orbit += dt * .05; const a = .55 + Math.sin(orbit) * .5, s = Math.sin(a), c = Math.cos(a), off = cam.aspect < 1 ? 0 : 150; eye.set(-1186 + s * 520, 120, -1450 + c * 520); look.set(-1186 - c * off, cam.aspect < 1 ? -70 : 74, -1450 + s * off); cam.position.copy(eye); cam.lookAt(look); snap = true; b.group.visible = false; b.lamp.intensity = 0; return; }
  if (gaze.arrival && (gaze.id !== null || Math.abs(b.v) > .3)) {
    gaze.arrival = false;
    gaze.hold = 0;
  }
  if (gaze.id === null) { if (gaze.hold > 0) gaze.hold -= dt * (Math.abs(b.v) > 1 ? 1 : .25); else { const k = Math.exp(-dt * 3); gaze.yaw *= k; gaze.up *= k; } } { const z = calm ? 0 : (b.sprinting ? 6 : moto ? Math.min(7,b.v*.38) : 0) - b.brake * 1.6; if (Math.abs(z - zoom) > .02) zoom += (z - zoom) * (1 - Math.exp(-dt * 3)); lens(zoom); } b.group.visible = true; if (stops.seated) { b.first = false; stops.view(cam, look, gaze); snap = true; return; } const first = set.cam === 'first'; b.first = first; const rest = Math.abs(b.v) < .4 && mode !== 'tour' ? Math.min(1, idle += dt * .5) : (idle = 0), shake = calm ? 0 : Math.min(1, Math.abs(b.v) / 9), bob = Math.sin(b.crank * 2) * .008 * shake * (b.effort || 0) + Math.sin(b.dist * 5.1) * .003 * shake;
  if (first) { let d = b.yaw - camYaw; d = Math.atan2(Math.sin(d), Math.cos(d)); camYaw = snap ? b.yaw : camYaw + d * (1 - Math.exp(-dt * 14)); const s = Math.sin(camYaw), c = Math.cos(camYaw), port = cam.aspect < 1 ? .16 : 0;
    const dive = calm ? 0 : b.dive || 0;
    const sway = calm ? 0 : Math.sin(b.crank) * (b.effort || 0) * (b.sprinting ? .034 : .017);
    const distance=cart?.24:board?.09:moto?.33+port:.36+port;
    const gait=cart?b.model.group.userData.phase||0:0;
    const rise=cart?1.77:board?1.68:moto?1.49:1.6;
    const bounce=calm?0:cart?.022*shake*Math.sin(gait*4*Math.PI):board?b.kickWeight*.035*Math.sin(b.kick*6.28):0;
    cam.position.set(b.x - s * (distance - dive * .075) + c * sway,
      rise + bounce + bob + b.h * 1.4 - dive * .052, b.z + c * (distance + (b.model?0:.02) - dive * .075) + s * sway); const t = b.steer * .5, g = camYaw + t + gaze.yaw; up += ((rest > .6 ? .10 : 0) - up) * (1 - Math.exp(-dt * 1.6)); const e = (cart?-.207:board?-.24:-.178) + up + gaze.up - (calm ? 0 : .024 * dive + .037 * b.bump - .24 * (b.pitch || 0)), ce = Math.cos(e) * 10; look.set(cam.position.x + Math.sin(g) * ce, cam.position.y + Math.sin(e) * 10, cam.position.z - Math.cos(g) * ce); cam.up.set(0, 1, 0); cam.lookAt(look); cam.rotateZ(-b.lean * (calm ? .1 : .42)); }
  else { // over the right shoulder. The camera has weight: it swings out in bends, falls back when the rider pulls away and leans a little with the bike
    let d = b.yaw - camYaw; d = Math.atan2(Math.sin(d), Math.cos(d)); swing += (d * 10 - swing * 5.2) * Math.min(dt, .05); camYaw = snap ? b.yaw : camYaw + swing * Math.min(dt, .05); if (snap) { swing = 0; pull = b.v; } pull += (b.v - pull) * (1 - Math.exp(-dt * 1.7));
    const a = camYaw + gaze.yaw, s = Math.sin(a), c = Math.cos(a), tall = cam.aspect < 1, side = tall ? .25 : .62; let r = 0; const R = Math.max(2.9, Math.min(4.9, (tall ? 4.1 : 4.45) + (b.v - pull) * .22 + Math.abs(b.v) * .05)) + (tall ? .5 : 0) + (cart?1.82:board?.36:0); while (r < R && G.city.clearance(b.x - s * (r + .5) + c * side, b.z + c * (r + .5) + s * side, .35) > .28) r += .3; r = Math.min(r, R);
    cp.set(b.x - s * r + c * side, (cart?2.36:1.78) + (R - r) * .30 + gaze.up * -1.2 + bob * .5 + b.h * .35 + (calm ? 0 : .075 * b.bump), b.z + c * r + s * side); if (snap) eye.copy(cp); else eye.lerp(cp, 1 - Math.exp(-dt * (gaze.id === null ? 11 : 18)));
    cl.set(b.x + s * 5 + c * side * .55, 1.0 + gaze.up * 5, b.z - c * 5 + s * side * .55); if (snap) look.copy(cl); else look.lerp(cl, 1 - Math.exp(-dt * 13)); cam.position.copy(eye); cam.up.set(0, 1, 0); cam.lookAt(look); if (!calm) cam.rotateZ(-b.lean * .16);
  }
  // Local offsets are re-applied to the clean view each frame, never
  // added to the camera springs. Keep the horizon steady on reduced motion.
  const h=b.impact;
  if(h && !calm) {
    if(first) {
      cam.translateX(h.sway*.085);
      cam.translateY(-h.brace*(board?.105:.066));
      cam.translateZ(h.pitch*.058);
    } else {
      cam.translateY(-h.brace*.105);
    }
    cam.rotateX(h.nod*(first?.07:.025));
    cam.rotateZ(-h.roll*(first?.082:.045));
  }
  snap = false;
}

let still = 0, hearTick = 0, under = 'asphalt'; let last = 0, slowTick = 0, name = null, coast = 999;
function frame(now) {
  requestAnimationFrame(frame); const raw = Math.min(1, (now - last) / 1000); last = now; const dt = Math.min(.05, raw); sampleRide(now, !document.hidden && !open && mode !== 'title'); if (document.hidden) return;
  if (raw > .05 && !open && mode !== 'title') {
    const half = Math.min(.05, raw / 2);
    step(half, now - half * 1000, true);
    step(half, now);
  } else step(dt, now); if (open && mode !== 'title') { if (still) { still = 0; ignore = 1; paintAll(); } return; } adapt(raw * 1000); paintAll(); if (loadMore && !loadMore()) loadMore = null;
}
function step(dt, now, catchUp = false) {
  const { bike: b, sky, life, cam } = G, live = mode !== 'title' && !open; rung = Math.max(0, rung - dt);
  if (open && mode !== 'title') {
    const menu = !!connectedPad()?.buttons[9]?.pressed;
    if (menu && !padMenu) act.close();
    padMenu = menu;
  }
  if (live) { if (onFoot > 0 && !auto) { onFoot = 0; b.onFoot = false; } let i = input();
    if (open) return;
    if (run && !run.started && i.go <= 0) i.go = 0;
    stops.look(dt, mode === 'ride' && !auto && !run); if (stops.at) { stops.update(dt, i); i = { go: 0, turn: 0 }; b.v = 0; } else { stops.update(dt, i); if (auto) { if (i.go || i.turn) { if (mode !== 'tour') auto = false; else if (i.go < 0) i = { go: -1, turn: 0 }; else i = steerSelf(b, dt); } else i = steerSelf(b, dt); } } b.first=set.cam==='first' && !stops.seated;
    advanceReaction(b,dt);
    b.update(dt, i); G.road.update(b, audio, auto ? null : feedback, calm); if (!open && !auto) feedback.ride(b); if (run && !open) { run.update(i.go > 0, dt); run.track(b); } if (set.flow) hour = (hour + dt / (hour > 17 && hour < 19 ? 150 : hour > 20 || hour < 5.5 ? 28 : 75)) % 24; } // slow while the light is golden, quick through the night
  b.starting = !!run && !run.started;
  if (!open || mode === 'title') life.sees(gazeAt(), G.half || 1), life.update(dt, mode === 'title' ? { x: -900, z: -1000, yaw: 0, v: 0 } : b, coast, rung > 0, cam.position);
  if (live && (b.wet || G.spray.live)) G.spray.update(dt,b,life.cars,gazeAt(),audio);
  if (live) { play.update(dt, true); if (!open) arrive(dt); if (life.horn) audio.horn(life.horn.pan, .1); if (life.ding) { audio.tram(life.heard?.tram.frontPan); life.ding = false; } if (life.flutter) { audio.flutter(); life.flutter = false; } } if ((hearTick -= dt) <= 0 && audio.c) { const yaw = gazeAt(), H = life.hear(b, yaw); audio.update({ rider: b, live, city: G.city, yaw, step: live && H.step, cup: live && H.cup, cafe: H.cafe, crowdPan: H.crowdPan, dt: .05 - hearTick, v: live ? b.v : 0, pedal: b.pedal && live, brake: live ? b.brake : 0, coast: mode === 'title' ? 200 : coast, calm: H.calm || 0, hour, flow: set.flow, tram: H.tram, cars: H.cars, ground: under, crowd: H.crowd, green: Math.hypot(b.x + 395, b.z - 640) < 330 ? 1 : .25, medina: b.x > -260 && b.x < 340 && b.z > -950 && b.z < -230 ? 1 : 0, night: sky.night.value, mosque: Math.hypot(b.x + 1186, b.z + 1440), fountain: Math.hypot(b.x - G.marks.fountain[0], b.z - G.marks.fountain[1]) }); hearTick = .05; }
  if (catchUp) {
    slowTick -= dt;
    sky.time.value += dt;
    return;
  }
  if (open && mode !== 'title' && !still) return;
  if ((slowTick -= dt) <= 0) { slowTick = .15; if (mode !== 'title') trimming = true; if (Math.abs(hour - sky.hour) > .004) { sky.setHour(hour); lights(); } G.hours(life.hour = hour); if (mode !== 'title') { const s = G.city.nearestStreet(b.x, b.z, e => G.city.names[e.name].some(Boolean), 60); { const q = G.city.nearestStreet(b.x, b.z, e => e.kind <= 6, 30); const u0 = under; under = !q || q.d > q.edge.w / 2 + (q.edge.side || 0) + .4 ? (Math.hypot(b.x + 1150, b.z + 1300) < 260 || Math.hypot(b.x - 95, b.z - 385) < 90 ? 'paving' : 'dirt') : q.d > q.edge.w / 2 || q.edge.kind === 6 ? 'paving' : q.edge.kind === 5 || q.edge.w < 4.6 ? 'setts' : 'asphalt'; if (live && under !== u0 && (under === 'paving' || u0 === 'paving') && Math.abs(b.v) > 2.5 && mode !== 'title') { b.bump = Math.max(b.bump, .3); b.vh = Math.min(5.5, 1.8 + Math.abs(b.v) * .4); audio.kerb(); feedback.pulse('kerb'); } b.surface = under; b.rough = { asphalt: .12, paving: .4, setts: 1, dirt: .8 }[under] * (calm ? .3 : 1); } { const n0 = name; name = s && s.d < s.edge.w / 2 + 14 ? G.city.names[s.edge.name] : null; const f = name?.[0], told = save.told ||= []; onStreet = n0 && f === n0[0] ? onStreet + .15 : 0; if (!ui.clear && !run && Math.abs(b.v) < 3 && onStreet > 2.5 && LORE[f] && !told.includes(f) && ui.quiet && !here && live) { told.push(f); ui.note(set.lang === 'ar' && name[1] || f, LORE[f][set.lang], 10000); } } G.props.wires(b.x, b.z, G.half); coast = 999; G.coast.near(b.x, b.z, 400, p => { coast = Math.min(coast, Math.hypot(p[0] - b.x, p[1] - b.z)); }); b.exposure = exposure(G.city,b.x,b.z,coast); if (!ui.clear) ui.tick(Math.abs(b.v) * 3.6, name); const c = document.getElementById('mini'); if (c && !open && !ui.clear) G.maps.mini(c, b, route, target, reached, !set.game || run ? null : play.cat || play.tip, run?.ghost()); } }
  camera(dt, now); if (!open && mode !== 'title' && level > 1) G.probe.update(b.x, b.z, sky.hour); if (mode !== 'title') b.lamp.intensity = (b.vehicle==='skateboard'||b.vehicle==='carrossa') ? 0 : Math.max(b.wet ? .4 : 0,sky.night.value) * 60; const f = mode === 'title' ? { x: cam.position.x, z: cam.position.z } : b; { const y = gazeAt(); const L = G.scatters, begin = performance.now();
    // A single deadline covers façade construction, culling and instance uploads.
    // Always advance at least one group to avoid starving a slow device.
    // Reserve room for the last indivisible group of adjacent detail levels.
    const deadline=begin+(level<2?1.55:2);
    streetHorizon(G.city,f.x,f.z,level<2 && cam.position.y<5 && mode!=='title');
    const distance = Math.hypot(f.x-tidy[0], f.z-tidy[1]);
    if (distance>15) {
      tidy[0]=f.x; tidy[1]=f.z;
      visibility={batch:0,item:0};
      if (distance>60) trimming = true;
    }
    if (visibility) visibility = near(tidy[0],tidy[1],begin+.48,visibility);
    if (trimming && performance.now()<begin+1.12)
      trimming = G.trim(b.x,b.z,false,begin+1.12,y);
    let n=0, i=nextUp;
    do {
      const upcoming=L[(i+1)%L.length];
      if ((n===7 && (upcoming.paired||upcoming.nextDetail)) || (n===6 && upcoming.nextDetail?.nextDetail)) break;
      i=(i+1)%L.length;
      if (!L[i].follows && L[i].update(f.x,f.z,false,y,G.half)) {
        n++;
        if (L[i].paired?.update(f.x,f.z,false,y,G.half)) n++;
        // Adjacent detail ranges must advance together so the seam cannot
        // skip a storey or leave both versions in the same frame.
        for(let l=L[i].nextDetail;l;l=l.nextDetail) {
          if(l.update(f.x,f.z,false,y,G.half)) n++;
        }
        if (performance.now()>=deadline) break;
      }
      if (!(i%16) && n && performance.now()>=deadline) break;
    } while (n<8 && i!==nextUp);
    nextUp=i;
    if (live && Math.abs(b.v)>1.5) {
      const ms=performance.now()-begin;
      scenery.frames++;
      if (ms>2) scenery.overruns++;
      scenery.peakMs=Math.max(scenery.peakMs,ms);
      scenery.peakBatches=Math.max(scenery.peakBatches,n);
    }
  } sky.update(dt, cam, mode === 'title' ? { x: -1100, z: -1300 } : b);
  if (ghost && run && !open) ghost.update(run.ghost(), b, dt, cam);
  beacon.visible = !!target && mode !== 'title'; if (target) { beacon.position.set(target.x, 0, target.z);
    G.gate.visible = !!run;
    if (run) G.gate.material.color.setHex(run.stage === 1 ? 0x28daff : 0xffc64a);
     beacon.rotation.y = now * .0012; }
}

/** Draws one triangle of everything, seen or not, by day and in shadow, so that all shaders and shapes are on the card before the ride. */
async function b0(wait) {
  const { scene, cam, renderer, bike, probe, sky, post } = G, back = [], own = new Set([guide, G.spray.mesh]); bike.group.traverse(o => own.add(o)); own.add(G.life.ball);
  // the card may do this on the side. A few effects at a time: all at once is more than a phone can hold
  { const kinds = new Map(); scene.traverse(o => { if (!o.material) return; const m = [].concat(o.material).map(m => m.uuid).join() + (o.isInstancedMesh ? 'i' + !!o.instanceColor : o.isBatchedMesh ? 'b' : '') + !!o.receiveShadow; if (!kinds.has(m)) kinds.set(m, o); }); const all = [...kinds.values()], step = PHONE || THRIFT ? 3 : 12;
    for (let i = 0; i < all.length; i += step) { renderer.setRenderTarget(post.main); const some = all.slice(i, i + step), done = renderer.compileAsync({ traverse: f => some.forEach(f), traverseVisible() {} }, cam, scene); renderer.setRenderTarget(null); await done; await wait(.97 + .01 * Math.min(1, i / all.length)); } }
  scene.traverse(o => { if (!o.isMesh && !o.isPoints && !o.isLineSegments) return; const g = o.geometry; back.push([o, o.visible, o.frustumCulled, o.count, g, g.drawRange.count]); if (!own.has(o) && !g.attributes.aWalk) release(g); }); for (const [, , , , g] of back) g.setDrawRange(0, 3); const v = bike.group.visible; bike.group.visible = true;
  const N = 8; for (let k = 0; k < N; k++) { back.forEach(([o, , , n], i) => { o.visible = i % N === k; o.frustumCulled = false; if (o.isInstancedMesh && !n) o.count = 1; }); shadowTick = 0; mode = 'ride'; paintAll(); mode = 'title'; await wait(.98 + k * .001); }
  for (const [o] of back) o.visible = true; mode = 'ride'; paintAll(); mode = 'title'; if (level > 1) for (let i = 0; i < 6; i++) { probe.rest = 0; probe.update(bike.x, bike.z, sky.hour); }
  for (const [o, vis, cull, n, g, q] of back) { o.visible = vis; o.frustumCulled = cull; if (o.isInstancedMesh) o.count = n; g.setDrawRange(0, q); } bike.group.visible = v;
}
let broken = 0; // the graphics card gave up on us
async function boot() {
  if (falls > 2) { ui.fail(T().tooMuch + ' (' + fell + ')', T().again, retry); return; } addEventListener('pagehide', () => broken || left()); mark('0%');
  const folk = Promise.all(['rider', 'karim', 'khadija'].map(loadPerson)); folk.catch(() => 0); const cloth = loadCloth('rider').catch(() => null); const lit = skyLight().catch(() => 0); const ways = grab('data/walks.json').then(r => r.json()); ways.catch(() => 0); const res = await grab('data/city.json'); const reader = res.body.getReader(), parts = []; let got = 0; for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; ui.progress(.04 + .4 * Math.min(1, got / 4094863)); }
  const wait = f => { ui.progress(f); mark(Math.round(f * 1000) / 10 + '%'); return new Promise(r => setTimeout(r, 20)); }; await wait(.45); const city = new City(JSON.parse(await new Blob(parts).text())); city.walks = new Walks(await ways); await wait(.55);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: false, powerPreference: 'high-performance' }); renderer.toneMapping = THREE.AgXToneMapping; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.enabled = THRIFT < 2; renderer.shadowMap.autoUpdate = false; const anew = () => { if (!broken) return; broken = 2; if (G) keep(); location.reload(); }; canvas.addEventListener('webglcontextlost', () => { broken = 1; setTimeout(anew, 4000); }); canvas.addEventListener('webglcontextrestored', anew);
  await lit; const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(66, 1, .1, 9000), sky = new Sky(scene, renderer);
  for (const m of PLACES) { const s = city.nearestStreet(m.x, m.z, e => e.kind <= 5 || e.kind === 6); if (s && (city.clearance(m.x, m.z, 1) < 1 || city.inSea(m.x, m.z))) { m.x = s.x; m.z = s.z; } }
  await Promise.all(['700 40px Alexandria', '52px Lalezar'].map(f => document.fonts.load(f, 'Aé مخ'))).catch(() => {});
  batch.done = early(renderer); moods(city); buildGround(scene, city, sky.time, sky.night, sky.rain); await wait(.68); const detail = await buildBuildings(scene, city, sky, k => ui.progress(.68 + .12 * k)); await wait(.8); const marks = buildLandmarks(scene, city, sky.time, sky.night); await wait(.88);
  // keep trees off the monuments and off the spots where people arrive
  const props = await buildProps(scene, city, sky.time, sky.night, [[-1100, -1250, 24], [...marks.globe, 11], [...marks.fountain, 15], [-424, 594, 14], [262, -214, 7], ...PLACES.map(p => [p.x, p.z, 4])], detail.cafes); await wait(.95);
  const signs = buildSigns(scene, city, detail.blind, sky.night); const coastG = new Grid(120); for (const p of city.ground.sea) for (const r of p) for (let i = 0; i < r.length; i += 2) coastG.addSegment(r[i], r[i + 1], r[i], r[i + 1], [r[i], r[i + 1]]);
  const [me, ...cast] = await folk, bike = new Bike(scene, city); bike.rider = new Rider(me, bike, await cloth);
  await rest(); detail.hours(hour); const life = new Life(scene, city, sky.time, sky.night, marks, cast, detail.cafes, props.guards, props.carts); life.hour = hour; await rest();
  const road = new RoadDetails(scene, city);
  city.roofs = null; G = { spray: new Spray(scene, calm), drops: showers(scene, sky, calm), road, riderData: me, renderer, scene, cam, sky, city, signs, trim: detail.trim, hours: detail.hours, marks, props, scatters: [...road.scatters, ...detail, ...props.scatters, ...signs.scatters], bike, life, maps: new Maps(city), coast: coastG, post: new Post(renderer, PHONE), probe: new Probe(renderer, scene, sky.pm) };
  // on small machines only the big shapes throw shadows: not every capital and window grille, nor cars far down the street
  G.casts = []; scene.traverse(o => { if (!o.isMesh || !o.castShadow) return; const g = o.geometry, n = (g.index || g.attributes.position)?.count / 3, all = n * (o.isInstancedMesh ? o.count : 1); if (o.isInstancedMesh && o.count > 3 && n > 200 && all > 20000) G.casts.push([o, all > 60000 && o.count > 100 ? 2 : 1]); }); for (const k in G.life.fleet) G.life.fleet[k].forEach((m, i) => { if (i) G.casts.push([m, i]); });
  sky.lite = (set.quality === 'low' || set.quality === 'auto' && auto0() < 4);
  sky.rain.value = +set.rain; bike.wet = G.drops.visible = set.rain;
  road.material.roughness = set.rain ? .3 : .74;
  sky.setHour(hour, true);
  if (set.rain) { cam.far = scene.fog.far; cam.updateProjectionMatrix(); }
  play = new Play({ G, save, set, ui, cup, audio, feedback, impact: () => run?.hit(), reached, T, keep, coast: () => coast }); play.setup(); stops = play.stops = new Stops({ G, save, set, ui, audio, T, play, gaze, keep, calm, cafes: detail.cafes });
  if (sky.lite) { G.probe.rt.setSize(128,128); G.probe.one.setSize(128,128); }
  sky.onEnvironment = env => {
    const probe = G.probe;
    if (level<2 || !probe.env || probe.rain !== set.rain) {
      for (const m of probe.users) m.envMap = env;
      probe.side = -1;
      probe.at = null;
      probe.rain = set.rain;
    }
  };
  G.probe.use(sky.env.texture, ...G.life.shiny, ...props.shiny, ...bike.shiny);
  { const g = new THREE.Mesh(new THREE.PlaneGeometry(16000, 16000, 80, 80).rotateX(-Math.PI / 2).translate((city.bounds[0] + city.bounds[2]) / 2, 0, (city.bounds[1] + city.bounds[3]) / 2), new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 40 })); g.position.y = -.05; g.renderOrder = 90; scene.add(g); } // the ground is painted without depth; this gives it one
  guide = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: sky.time }, vertexShader: 'attribute vec2 aS;varying vec2 v;varying float d;void main(){v=aS;vec4 m=modelViewMatrix*vec4(position,1.);d=-m.z;gl_Position=projectionMatrix*m;}', fragmentShader: 'varying vec2 v;varying float d;uniform float uT;void main(){float k=abs(v.y*2.-1.),c=fract((v.x+k*.75)/2.6-uT*.55);float a=smoothstep(.42,.5,c)*(1.-smoothstep(.92,1.,c))*(1.-smoothstep(.86,1.,k));gl_FragColor=vec4(.07,.33,.80,(.25+.65*a)*(1.-smoothstep(90.,170.,d)));\n#include <colorspace_fragment>\n}' })); guide.position.y = .045; guide.frustumCulled = false; guide.renderOrder = 80; guide.visible = false; scene.add(guide);
  beacon = new THREE.Group(); const red = new THREE.MeshBasicMaterial({ color: '#d5241f' }), col = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 60, 24, 1, true).translate(0, 30, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'varying float y;void main(){y=position.y/60.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float y;void main(){gl_FragColor=vec4(.84,.12,.10,.5*pow(1.-y,2.2));}' })), pin = new THREE.Mesh(new THREE.ConeGeometry(.7, 1.3, 4).rotateX(Math.PI), red), halo = new THREE.Mesh(new THREE.RingGeometry(1.7, 2.2, 40).rotateX(-Math.PI / 2), red); pin.position.y = 4.4; halo.position.y = .06; beacon.add(col, pin, halo); beacon.traverse(o => { o.renderOrder = 21; }); beacon.visible = false; scene.add(beacon);
  // Match the exact scoring radius. The bright annulus is visible through the turn.
  G.gate = new THREE.Mesh(new THREE.RingGeometry(9.42, 10, 72).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: .8, depthWrite: false }));
  G.gate.position.y = .065;
  G.gate.visible = false;
  beacon.add(G.gate);
  quality(); lights(); addEventListener('resize', () => { G.renderer.setPixelRatio(pixelRatio(ratio)); fit(); }); addEventListener('pagehide', keep); document.addEventListener('visibilitychange', () => { if (document.hidden) { stats.last = null; act.release(); if (G && mode !== 'title') keep(); audio.c?.suspend(); } else audio.c?.resume(); });
  await Promise.all(waiting); await wait(.97);
  // every shader is made now, for the target it will be used on, so that nothing has to be compiled on the road
  toStart(); renderer.setSize(96, 54, false); step(.016, 0); await b0(wait); await wait(.99); fit(); step(.001, 0); shadowTick = 0; paintAll(); ui.job(null);
  loadMore = stream(THRIFT > 1 ? 0 : level > 1 ? 2 : 1); (async () => { for (const n of ['nadia', 'youssef', 'salma', 'hassan', 'imane', 'driss'].slice(0, [6, 4, 2][THRIFT])) G.life.join(await loadPerson(n)); if (level > 1) { const b = await bitmap('people/rider-big.webp', false); fill(me.map, b); } })().catch(() => 0); { const draw = () => { if (!G.maps.finish(5)) setTimeout(draw, 40); }; setTimeout(draw, 300); }
  if (!document.hidden) { const t = []; for (let i = 0; i < 14; i++) t.push(await Promise.race([new Promise(requestAnimationFrame), new Promise(f => setTimeout(f, 120, 0))])); const d = t.slice(1).map((x, i) => x - t[i]).filter(x => x > 2 && x < 110).sort((a, b) => a - b); if (d.length > 6) beat = d[d.length >> 1]; }
  mark('100%'); { let more = 20; const t = setInterval(() => { if (!document.hidden && --more < 0) { clearInterval(t); landed(); } }, 1000); } // twenty seconds in, it holds
  {
    const h = location.hash.match(/^#(@.+)/);
    const id = new URLSearchParams(location.search).get('place');
    if (h || id) {
      G.find = new Finder(city);
      shared = h ? G.find.point(h[1]) : shopView(city,id) || PLACES.find(p => p.id === id);
      if (shared?.off) shared = null;
    }
  }
  ui.progress(1); ui.ready();
  const startupMs = Math.round(performance.now());
  window.ride = {
    perf: () => ({ ...stats.read(), scenes: byScene(), scenery:{...scenery}, startupMs, stepAt, level, ratio: renderer.getPixelRatio(), pcmBytes: audio.street?.pcmBytes || 0 }),
    resetPerf: resetTiming, G, act, step, set, play, stops, gaze, state: () => ({ mode, open, target, route, auto, run, reached: reached.size, name, hour, coast }), aim: id => { aim(PLACES.find(p => p.id === id)); auto = true; }, draw: paintAll, info: () => G.post.calls, level: n => { level = n; ratio = 1; set.quality = 'fixed'; apply(); }, busy: () => { if (loadMore && !loadMore()) loadMore = null; return !!loadMore; } }; last = performance.now(); requestAnimationFrame(frame);
}
boot().catch(e => { console.error(e); ui.fail(T().loadFail, T().again); });
