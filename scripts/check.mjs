// Opens the game in a headless browser and tries it: node scripts/check.mjs [folder for screenshots] [ref names...]
import { createServer } from 'node:http'; import { readFile } from 'node:fs/promises'; import { createRequire } from 'node:module'; import { extname, join, normalize } from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright'), root = fileURLToPath(new URL('..', import.meta.url)), out = process.argv[2], only = process.argv.slice(3), types = { '.mp3': 'audio/mpeg', '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
const srv = createServer(async (q, r) => { try { const p = normalize(decodeURIComponent(q.url.split('?')[0])); const b = await readFile(join(root, p.endsWith('/') ? p + 'index.html' : p)); r.writeHead(200, { 'content-type': types[extname(p)] || (p.endsWith('/') ? 'text/html' : 'application/octet-stream') }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(0); const url = `http://localhost:${srv.address().port}/`;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: process.env.NATIVE_GPU ? ['--enable-pinch'] : ['--enable-pinch', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); let bad = 0; const ok = (n, v, x = '') => { console.log(v ? 'ok  ' : 'FAIL', n, x); if (!v) bad++; };
const page = async (o = {}, real, suffix = '') => { const c = await browser.newContext({ viewport: { width: 1120, height: 640 }, locale: 'en-GB', ...o }), p = await c.newPage(); let broke; const dead = new Promise((_, no) => { broke = no; }); dead.catch(() => {}); p.on('pageerror', e => { ok('no page error', false, e.message); broke(e); }); p.on('console', m => { if (m.type() === 'error' || /THREE\.(WebGLProgram|WebGLShader)/.test(m.text())) ok('no console error', false, m.text().slice(0, 600)); }); if (!real) await p.addInitScript(() => { window.requestAnimationFrame = f => { window.__raf = f; return 1; }; }); await p.goto(url+suffix); await Promise.race([dead, p.waitForFunction(() => window.ride || /:/.test(document.getElementById('loadText').textContent), null, { timeout: +(process.env.BOOT_MS || 240000), polling: 200 })]); return p; };
const fast = async (o = {}) => { const p = await page({ viewport: { width: 640, height: 360 }, ...o }); await p.evaluate(() => ride.level(0)); return p; }; // the logic does not need the full picture
const shot = async (p, n) => { await p.waitForFunction(() => !ride.busy(), null, { timeout: 40000, polling: 50 }); await p.evaluate(() => { ride.G.maps.finish(1e9); ride.level(2); ride.G.renderer.setPixelRatio(1); for (let i = 0; i < 7; i++) ride.step(.003, 500); ride.draw(); }); if (out) await p.screenshot({ path: `${out}/${n}.png`, timeout: 120000 }); };
const jobs = {
  async cast() {
    const p=await browser.newPage({viewport:{width:1440,height:1414}});
    await p.route('**/src/main.js',r=>r.fulfill({contentType:'text/javascript',body:''}));
    p.on('console',m=>{ if (m.type()==='error') ok('no character shader errors',false,m.text().slice(-800)) });
    await p.goto(url);
    const r=await p.evaluate(async()=>{
      const T=await import('three'), {Crowd,loadPerson}=await import('./src/people.js');
      document.body.replaceChildren();
      const names=['karim','khadija','nadia','youssef','salma','driss','imane','hassan'];
      const people=await Promise.all(names.map(loadPerson));
      const scene=new T.Scene(), camera=new T.OrthographicCamera(-.166,.166,.187,-.187,.01,8);
      camera.position.z=3;
      const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
      renderer.setSize(1440,1414);
      document.body.append(renderer.domElement);
      renderer.setClearColor(0xe4dbce);
      scene.add(new T.HemisphereLight(0xfffaff,0xffddbe,1.66));
      const key=new T.DirectionalLight(0xfff2dc,2.1);
      key.position.set(1,2,2); scene.add(key);
      const palette=['#30776b','#ae6b63','#db9637','#365687','#406857','#733727','#dcc49f','#696352'];
      let bytes=0, draws=0;
      renderer.setScissorTest(true);
      for(let i=0;i<8;i++){
        const a=people[i], cast=new Crowd(a,1);
        const j=a.bones.indexOf('head'), k=(a.bones.length*(a.frames+3)+j)*12;
        const {men,women}=await import('./src/faces.js');
        bytes+=a.wear.tex.image.data.byteLength;
        for(let row=0;row<7;row++){
          const face=row===0?0:[0,18,0,6,12,12,6,18][i]+row;
          const anim=face%2 && a.variant ? a.variant.anim : a.anim;
          const h=a.joints[j].reduce((v,x,i)=>v+x*anim[k+4+i],anim[k+7]);
          const build=face?([1,2,4,6].includes(i)?women:men)[face-1][6]:1;
          const mat=new T.Matrix4().makeRotationY(Math.PI+((i+row)%3-1)*.21);
          mat.scale(new T.Vector3(build,1,(1+build)/2));
          mat.setPosition(0,-h+.018,0);
          cast.begin();
          cast.add(0,mat,.2,1,new T.Color(palette[(i+row*3)%8]),3,false,{who:i,size:1,face},.4);
          cast.end();scene.add(cast.meshes[0]);
          renderer.setScissor(i*180,(6-row)*202,180,202);
          renderer.setViewport(i*180,(6-row)*202,180,202);
          renderer.render(scene,camera);
          draws+=renderer.info.render.calls;
          scene.remove(cast.meshes[0]);
        }
      }
      return {mapped:people.filter(p=>p.atlas&&p.extras).length,clothBytes:bytes,draws};
    });
    ok('56 fitted portraits and compact cloth textures',r.mapped===8 && r.clothBytes<4000000 && r.draws===56,JSON.stringify(r));
    if(out)await p.screenshot({path:out+'/cast.png',timeout:120000});
    await p.close();
  },
  async district() {
    const p=await page({viewport:{width:740,height:375},isMobile:true,hasTouch:true},false,'?place=shops');
    await p.evaluate(()=>ride.level(0)); await p.click('[data-mode=ride]');
    const report=await p.evaluate(async()=>{
      const {city}=ride.G, shops=city.shops.filter(q=>q.staff);
      const {followExit}=await import('./src/errands.js');
      let connected=0, walked=0, waited=0,minClearance=10,rail=false,invalid=[];
      for(const shop of shops) {
        const {span,sign,exit}=shop.staff;
        if(!exit) {invalid.push(shop.seed);continue;}
        connected++;
        if(!exit.points) continue;
        const q={...exit,leg:0,ph:0,size:1,pace:1.28,yaw:0,
          X:shop.x+shop.dx*span*sign+shop.dz*2.48,
          Z:shop.z+shop.dz*span*sign-shop.dx*2.48};
        let blocked=0;
        const scene={city,over:[],gap:()=>++blocked>12};
        for(let i=0;q.points && i<3000;i++){
          const moving=followExit(q,scene,{},.04,0,1);
          if(q.committed&&blocked<=12) throw Error('Crossing entered early');
          if(!moving&&blocked===12) waited++;
          minClearance=Math.min(minClearance,city.clearance(q.X,q.Z,.5));
          rail ||= city.railed(q.X,q.Z,1.25);
        }
        if(!q.points && Math.hypot(q.X-exit.X,q.Z-exit.Z)<.01 && Number.isFinite(q.dx+q.dz)) walked++;
        else invalid.push(shop.seed);
      }
      const residents=[...ride.G.life.cell.values()].flat();
      const portraits=new Set(residents.map(q=>q.face?(q.f?'f':'m')+q.face:'base'+q.who));
      const overlaps=residents.filter(q=>q.pair && q.pair[1].f===q.f && (q.face || q.who===q.pair[1].who) && q.face===q.pair[1].face).length;
      return {shops:shops.length,connected,walked,waited,minClearance,rail,invalid,portraits:portraits.size,overlaps};
    });
    ok('all staffed shops have an exit',report.shops===220 && report.connected===report.shops,JSON.stringify(report));
    ok('56 faces and distinct conversation partners',report.portraits===56 && !report.overlaps);
    ok('surveyed paths clear walls, avoid rails and wait at kerbs',
      report.walked===94 && report.waited===3 && report.minClearance>.26 && !report.rail && !report.invalid.length);
    const r=await p.evaluate(()=>{
      const {G,act,step}=ride; act.set('cam','first');act.set('flow',false);act.hour(16);
      const vals=[];
      for(let i=0;i<510;i++){
        const t=performance.now();
        step(.02,i*20);
        if(i>=90)vals.push(performance.now()-t);
      }
      vals.sort((a,b)=>a-b);
      const crowd=G.life.cast.flatMap(c=>c.meshes);
      const count=()=>crowd.reduce((a,m)=>a+m.count,0);
      const tris=()=>crowd.reduce((a,m)=>a+m.count*m.geometry.index.count/3,0);
      return {median:vals[210],p95:vals[399],p99:vals[415],people:count(),tris:tris(),draws:crowd.filter(m=>m.visible).length,
        total:performance.getEntriesByType('resource').filter(q=>q.name.includes('/people/')).reduce((n,r)=>n+r.decodedBodySize,0),perf:ride.perf().scenery};
    });
    console.log('mobile',JSON.stringify(r));
    if(process.env.PROFILE){
      const counts=await p.evaluate(async()=>{
        const {streetHorizon}=await import('./src/kit.js');
        const {bike,city,scatters,half}=ride.G;
        const {x,z,yaw}=bike;
        const count=enabled=>{
          streetHorizon(city,x,z,enabled);
          let tris=0;
          for(const s of scatters){
            s.update(x,z,true,yaw,half);
            const m=s.mesh,g=m.geometry;
            if(m.visible) tris+=m.count*(g.index||g.attributes.position).count/3;
          }
          return Math.round(tris);
        };
        return {all:count(false),culled:count(true)};
      });
      ok('same camera mobile street geometry',counts.culled>0 && counts.culled<=counts.all,JSON.stringify(counts));
    }
    if (process.env.PROFILE) {
      console.log(await p.evaluate(()=>{
        const {G,act,step,draw}=ride,r=G.renderer, f=r.renderBufferDirect, data={};
        r.renderBufferDirect=function(camera,scene,geometry,material,object,group){
          let last=r.info.render.triangles;
          f.call(this,camera,scene,geometry,material,object,group);
          let i=G.scatters.findIndex(s=>s.mesh===object);
          let k=[object.renderOrder,object.isBatchedMesh?'b'+object.userData.reach:i>=0?'s'+i:object.isInstancedMesh?'i':'m',material.type,geometry.attributes.position.count,object.count??''].join(' ');
          data[k]=(data[k]||0)+r.info.render.triangles-last;
        }
        ride.aim('market');
        for(let i=0;i<130;i++)step(.025,i*25);
        draw();
        r.renderBufferDirect=f;
        return JSON.stringify(Object.entries(data).sort((a,b)=>b[1]-a[1]).slice(0,30));
      }));
    }
    if (process.env.MOVING_STREET) {
      // Reproducible touch viewport and route. Wait for rasterization on sample
      // frames, so this measures more than JavaScript command submission.
      const moving=await p.evaluate(()=>{
        const {G,act,step,draw}=ride, gl=G.renderer.getContext(), pixel=new Uint8Array(4);
        const samples=[], sim=[], start=G.bike.dist;
        ride.aim('market');
        ride.resetPerf();
        for(let i=0;i<450;i++){
          const t=performance.now();
          step(.025,i*25);
          if(i>=50)sim.push(performance.now()-t);
          if(i%50===49){
            draw();
            gl.readPixels(2,2,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
            samples.push([Math.round(performance.now()-t),ride.info().calls,ride.info().triangles]);
          }
        }
        sim.sort((a,b)=>a-b);
        return {distance:G.bike.dist-start,samples,median:sim[200],p95:sim[380],scenery:ride.perf().scenery,
          renderer:gl.getParameter(gl.RENDERER),lost:gl.isContextLost()};
      });
      ok('moving shop district with rendered samples',!moving.lost && moving.distance>10 && moving.scenery.frames>50,JSON.stringify(moving));
    }
    await p.close();
  },
  async systems() {
    const p = await browser.newPage();
    await p.goto(url + 'src/feedback.js');
    const r = await p.evaluate(async () => {
      const { Feedback } = await import('./feedback.js');
      const { FrameStats, pressure } = await import('./perf.js');
      const { MarketRun } = await import('./run.js');
      const { light, signalSpeed, bendSpeed } = await import('./traffic.js');
      const opt = { haptics: 'full' }, f = new Feedback(opt), pulses = [], pad = [];
      const phone = value => Object.defineProperty(navigator, 'vibrate', { configurable: true, value });
      phone(pattern => (pulses.push(pattern), true));
      f.pulse('bell'); f.pulse('touch'); f.pulse('crash'); f.stop();
      opt.haptics = 'light';
      f.pulse('gravel'); f.pulse('bell'); f.stop();
      opt.haptics = 'off'; f.pulse('crash');
      opt.haptics = 'full';
      phone(undefined);
      f.pulse('bell');
      const unavailable = !f.available;
      f.pad = { playEffect: (name, data) => pad.push([name, data.weakMagnitude]), reset: () => pad.push('reset') };
      f.pulse('brake'); f.stop();
      const stats = new FrameStats();
      stats.sample(0, true);
      for (let i = 1; i <= 100; i++) stats.sample(i * 16, true);
      stats.sample(1616, false); stats.sample(9000, true); stats.sample(9100, true);
      const m = stats.read(), stable = pressure(Array(40).fill(16), 21.5);
      const hitch = pressure([...Array(37).fill(16), 64, 77, 120], 21.5);
      const car = { dir: 1, s: 7.5, v: 0, half: 2, edge: { signals: [{ dir: 1, s: 10, cross: false }] } };
      const green = signalSpeed(car, 0, 8), red = signalSpeed(car, 20, 8);
      car.s = 0;
      const dryLimit=signalSpeed(car,20,10), wetLimit=signalSpeed(car,20,10,true);
      car.s=7.5;
      const stoppedWet=signalSpeed(car,20,10,true);
      car.dir = -1;
      const opposite = signalSpeed(car, 20, 8);
      const run = new MarketRun({});
      run.update(false, 1);
      run.update(true, .5); run.track({ x: 10, z: 5 });
      run.update(false, .5); run.track({ x: 15, z: 0 });
      const replay = new MarketRun(run);
      replay.update(true, .75);
      const ghost = replay.ghost();
      run.update(false, .5); run.track({ x: 15, z: 0 });
      replay.update(false, .5);
      const stopped = replay.ghost();
      const cut = new MarketRun({ trace:[0,0,0,500,40,0,3500,0,0,4000,20,0] });
      cut.update(true,2.1);
      const hold = cut.ghost();
      cut.update(false,1.3);
      const out = cut.ghost();
      cut.update(false,.2);
      const back = cut.ghost();
      const { Directions } = await import('./directions.js');
      const { Path } = await import('./city.js');
      const nav = new Directions(new Path([0,0,0,-80,60,-80,60,-160]));
      const point = (s,yaw,dt=.1) => nav.update({v:8,yaw},{s,d:0},dt);
      const right = point(49,0), left = point(110,Math.PI/2);
      point(49,0); const away = point(47,Math.PI,.1), wrong = point(40,Math.PI,.6);
      const recovery = point(40,0);
      const turns = [bendSpeed(0,1,13),bendSpeed(0,0,13),bendSpeed(8,0,13),bendSpeed(8,0,13,true),bendSpeed(0,0,13,false,true)];
      return { turns, dryLimit,wetLimit,stoppedWet,hold, out, back, right, left, away, wrong, recovery, pulses, unavailable, pad, m, stable, hitch, red, green, opposite,
        stopped, bothRed: light(15.5, true) === 3 && light(15.5, false) === 3, ghost };
    });
    ok('haptic priority, cancellation, light and off', JSON.stringify(r.pulses) === '[[10,47,8],[66,54,25],0,[6,47,5],0]', JSON.stringify(r.pulses));
    ok('missing vibration and gamepad fallback', r.unavailable && r.pad[0][0] === 'dual-rumble' && r.pad[1] === 'reset');
    ok('penalty replay stays put and fades across reset', r.hold.x===4 && !r.hold.speed &&
      r.out.x===4 && r.out.fade < .5 && r.back.x<1 && r.back.fade<.5);
    ok('approach, turn, wrong way and recovery', r.right?.arrow === '↱' && r.right.distance===31 && r.left?.arrow==='↰' &&
      !r.away?.wrong && r.wrong?.wrong && !r.recovery?.wrong);
    ok('pause excluded from frame stats', r.m.frames === 101 && r.m.p95 === 16 && r.m.over50 === 1);
    ok('quality accounts for tail latency', r.stable.spare && r.hitch.heavy && !r.hitch.spare);
    const [straight, turn, approach, rain, bus] = r.turns;
    ok('drivers slow progressively into bends', straight===13 && bus<turn && turn<rain && rain<approach && approach<straight);
    ok('wet traffic brakes earlier at red', r.stoppedWet===0 && r.wetLimit<r.dryLimit && r.wetLimit>0);
    ok('signals stop only their lane and allow clearance', r.red === 0 && r.green === 8 && r.opposite === 8 && r.bothRed);
    ok('stopped replay keeps its heading', r.stopped.yaw === r.ghost.yaw && r.stopped.speed === 0);
    ok('personal best marker interpolates the saved line', r.ghost.x === 12.5 && r.ghost.z === 2.5);
    await p.close();
  },
  async streetVisit() {
    const p = await page({ viewport:{width:390,height:780}, isMobile:true, hasTouch:true }, false, '?place=rialto');
    await p.evaluate(() => ride.level(0));
    await p.click('[data-mode=ride]');
    const v = await p.evaluate(async () => {
      const {play, G, gaze, act, step} = ride;
      const street = play.h.audio.street;
      await street.ready;
      act.hour(16);
      for (let i=0;i<60;i++) step(.02,i*20);
      const x = G.bike.x, z = G.bike.z, up = gaze.up;
      play.chat = 0;
      play.conversations.next = 0;
      street.nextVoice = 0;
      step(.02,1300);
      const scene = play.conversations.scene?.topic;
      const first = street.voice?.person;
      const pan = street.voice?.stereo.pan?.value ?? street.voice?.stereo.positionX.value;
      const next = play.conversations.next;
      // Use the real audio clock for the response, independent of render speed.
      const deadline=performance.now()+12000;
      while(street.c.currentTime<next && performance.now()<deadline) {
        await new Promise(resolve=>setTimeout(resolve,40));
      }
      step(.02,3200);
      const swapped = first && first !== street.voice?.person && street.voice?.person?.cinema;
      G.bike.v = 2;
      for(let i=0;i<35;i++) step(.02,3300+i*20);
      return { x,z,up,scene,swapped,pan,exit:gaze.up };
    });
    ok('phone link arrives facing the cinema and levels on departure', Math.hypot(v.x-506.5,v.z-57.3)<1 && v.up>.4 && v.exit<.15,JSON.stringify(v));
    ok('the cinema reply changes speakers on the audio clock',v.scene==='cinema' && v.swapped);
    await p.close();
  },
  async shops() {
    const p = await page({viewport:{width:896,height:512}},false,'?place=shops');
    await p.evaluate(()=>ride.level(0));
    await p.click('[data-mode=ride]');
    const coverage = await p.evaluate(async()=>{
      ride.act.set('flow',false); ride.act.set('clearView',true);
      ride.act.set('cam','first'); ride.act.hour(16);
      const {shopView} = await import('./src/commerce.js');
      const {city,bike}=ride.G, shops=city.shops;
      const cafe=shopView(city,'shops')?.arrival, bakery=shopView(city,'bakery')?.arrival;
      const links=!!(bakery && cafe && Math.hypot(bike.x-cafe.x,bike.z-cafe.z)<.1);
      return {links,shops:shops.length, named:shops.filter(s=>s.index>=24).map(s=>s.name),
        counters:shops.filter(s=>s.display).length,active:shops.filter(s=>s.staff).length,paths:shops.filter(s=>s.staff?.exit).length};
    });
    ok('street shops on the corridor', coverage.links && coverage.shops>100 && coverage.counters>60 && coverage.named.length>=3 && coverage.active===220 && coverage.paths===coverage.active,JSON.stringify(coverage));
    const order=await p.evaluate(async()=>{
      const {play,step,G}=ride, street=play.h.audio.street;
      await street.ready;
      play.chat=12;
      for(let i=0;i<130;i++) step(.05,i*50);
      play.chat=0;
      play.conversations.next=street.nextVoice=0;
      step(.02,6520);
      const first=street.voice?.person;
      const topic=play.conversations.scene?.topic, jaw=first?.mouth;
      // Decoding and software rendering contend for CPU in CI. Wait on the
      // audio clock itself, not a wall-clock estimate of the first take.
      const reply=play.conversations.next, deadline=performance.now()+12000;
      while(street.c.currentTime<reply && performance.now()<deadline) {
        await new Promise(resolve=>setTimeout(resolve,40));
      }
      step(.02,6560);
      return {topic,speech:typeof jaw==='function' && typeof street.voice?.person?.mouth==='function' && jaw!==street.voice.person.mouth,customer:!!first?.visit,answered:!!first?.shop && first.shop.staff.seller===street.voice?.person,
        elapsed:street.c.currentTime-reply,turn:play.conversations.scene?.turn,context:street.c.state,
        counterRange:G.scatters.find(s=>s.floorRange)?.floorRange};
    });
    ok('café arrival, order, reply and counter on Low',order.customer && order.answered && order.speech && order.counterRange>81,JSON.stringify(order));
    for (const kind of [1,5,4]) {
      const shop = await p.evaluate(kind=>{
        const {bike,city,life} = ride.G;
        const options=city.shops.filter(s=>s.display && s.type===kind && s.staff);
        options.sort((a,b)=>Math.hypot(a.x-450,a.z)-Math.hypot(b.x-450,b.z));
        let target;
        for (const s of options) {
          const x=s.x+s.dz*7.6-s.dx*3, z=s.z-s.dx*7.6-s.dz*3;
          if (city.roof(x,z) || city.clearance(x,z,2)<1.5) continue;
          let clear=true;
          for(let i=1;i<9;i++) if(city.roof(x+(s.x-x)*i/10,z+(s.z-z)*i/10)) clear=false;
          if (!clear) continue;
          ride.act.jump('globe');
          Object.assign(bike,{x,z,yaw:Math.atan2(s.x-x,z-s.z)});
          ride.gaze.up=.18; ride.gaze.hold=10;
          ride.G.sky.time.value=(108-s.seed%36+6)/s.staff.pace;
          for(let i=0;i<60;i++) ride.step(.02,i*20);
          target={name:s.name,x:s.x,z:s.z,view:[x,z,bike.yaw],seller:s.staff.seller.here,buyer:life.pairs.some(q=>q.store===s)}; break;
        }
        return target;
      },kind);
      ok('counter visible from street',shop?.seller && shop?.buyer, JSON.stringify(shop));
      if (out) await shot(p,'counter-'+kind);
      if (kind===1) {
        const bag=await p.evaluate(()=>{
          const {life,sky}=ride.G;
          const customer=life.pairs.find(q=>q.store?.type===1);
          if (!customer) return false;
          sky.time.value+=15.5/customer.store.staff.pace;
          for(let i=0;i<8;i++) ride.step(.02,i*20);
          return customer[0].carry && life.bags.visible &&
            life.bags.instanceMatrix.array.slice(0,life.bags.count*16).every(Number.isFinite);
        });
        ok('a purchase follows a moving wrist',bag);
        const exits=await p.evaluate(()=>{
          for(let i=0;i<220;i++) ride.step(.05,i*50);
          const people=ride.G.life.departures;
          return {count:people.length,bags:people.filter(q=>q.carry).length,
            valid:people.every(q=>Number.isFinite(q.X+q.Z+q.s))};
        });
        ok('shoppers rejoin the pedestrian network',exits.count>0 && exits.bags>0 && exits.valid,JSON.stringify(exits));
      }
    }
    const closed=await p.evaluate(()=>{
      ride.act.hour(2);
      for(let i=0;i<60;i++) ride.step(.02,i*20);
      return {hidden:ride.G.scatters.filter(s=>s.hidden).length,orders:ride.G.life.pairs.filter(q=>q.store).length};
    });
    ok('night shutters and empty counters',closed.hidden>=6 && !closed.orders,JSON.stringify(closed));
    const corner=await p.evaluate(async()=>{
      const {play,act,G}=ride, s=play.h.audio.street;
      const {Conversations}=await import('./src/conversations.js');
      act.hour(14);
      act.jump('market');
      play.chat=10;
      for(let i=0;i<80;i++) ride.step(.025,i*25);
      const heard=G.life.hear(G.bike);
      play.chat=0;
      const chat=new Conversations();
      s.nextVoice=0;
      chat.advance(play);
      return {topic:chat.scene?.topic,zone:s.locations.target,pairs:G.life.pairs.length,
        tram:heard.tram.d,front:heard.tram.front,bytes:s.pcmBytes, subjects:G.life.pairs.map(a=>[a.distance,a[0].stall,a[0].X,a[0].Z,a[0].here,a[1].here,a.until])};
    });
    ok('the fish stall is audible at the market entrance',corner.topic==='sardines' &&
      corner.zone==='market' && corner.bytes<45*1048576, JSON.stringify(corner));
    await p.close();
  },
  async frontages() {
    const p = await fast({viewport:{width:960,height:600}});
    await p.evaluate(() => { ride.act.start('ride'); ride.act.set('clearView',true); ride.act.set('flow',false); });
    for (const [id,hour] of [['rialto',15],['ricks',16],['market',14],['rialto',20.5]]) {
      const stats = await p.evaluate(([id,hour]) => {
        ride.act.hour(hour);
        ride.act.jump(id);
        const {bike,city,life} = ride.G;
        for (let i=0;i<40;i++) ride.step(.02,i*20);
        const pairs = life.pairs.map(pair => pair.map(q => [q.X,q.Z,q.here,q.f]));
        return { x:bike.x, z:bike.z, clearance:city.clearance(bike.x,bike.z,3), pairs };
      },[id,hour]);
      ok(id+' has room for the rider',stats.clearance>.6,JSON.stringify(stats).slice(0,320));
      await shot(p,id+'-'+hour);
    }
    await p.close();
  },
  async challenge() {
    const p = await fast();
    await p.evaluate(() => {
      Object.defineProperty(navigator, 'vibrate', { value: x => (window.pulses.push(x), true) });
      window.pulses = [];
      ride.act.start('ride');
      ride.act.menu();
    });
    const wall = await p.evaluate(() => {
      const life = Object.create(Object.getPrototypeOf(ride.G.life));
      const p={ x:0,z:0,yaw:0,v:0 }, person={ X:0,Z:-8 };
      Object.assign(life,{city:{roof:(x,z)=>z< -2 && z> -6 ? 7 : 0},cell:new Map(),people:[person],r:()=>0,news:[]});
      life.ring(p); life.react(person,p,.02,8,true);
      if (life.news.length || life.someone(p)) return false;
      life.city.roof=()=>0;
      life.ring(p); life.react(person,p,.02,8,true);
      if(life.news.length!==1 || life.someone(p)!==person)return false;
      const walker={X:0,Z:-4,dx:0,dz:-1,yaw:0,link:2};
      life.people.push(walker);
      life.waved=0;
      life.ring(p);
      if(life.noticed!==walker)return false;
      for(let i=0;i<20;i++) life.react(walker,p,.025,4,i===0);
      if(Math.abs(walker.look)<.45 || walker.wave || !walker.makeRoom)return false;
      for(let i=0;i<100;i++) life.react(walker,p,.025,4,false);
      return life.news.length===2 && !walker.notice && Math.abs(walker.look)<.02;
    });
    ok('bell respects walls, selects one walker, turns the head and releases attention',wall);
    const free = await p.evaluate(() => {
      const noCup = !document.querySelector('[data-a=brief]') && !document.querySelector('.menu').textContent.includes('★');
      const toggle = name => document.querySelector('[data-sw='+name+']').click();
      toggle('clearView');
      const clear = getComputedStyle(document.getElementById('where')).display==='none';
      toggle('clearView');
      const original=JSON.stringify(ride.play.h.save.wear);
      ride.play.wear('frame','lagoon');
      const independent = JSON.stringify(ride.play.h.save.wear)===original;
      toggle('game');
      return { noCup, clear, independent, enabled:ride.set.game && !!document.querySelector('[data-a=brief]') };
    });
    ok('free ride first, clear view, optional game and separate garage', Object.values(free).every(Boolean), JSON.stringify(free));
    await p.click('[data-a=brief]');
    if(out) await p.screenshot({path:out+'/cup.png'});
    ok('all race controls visible on short screens', await p.evaluate(() =>
      [...document.querySelectorAll('.courses button,.cup .go')].every(b=>{
        const rect=b.getBoundingClientRect();
        return rect.top >= 0 && rect.bottom <= innerHeight;
      })));
    await p.click('[data-a=startRun]');
    const r = await p.evaluate(() => {
      const { state, act, G, step, play } = ride;
      const b = G.bike, run = state().run, result = { length: state().route?.length };
      for (let i = 0; i < 35; i++) step(1/30, i);
      const key = (code, key, type = 'keydown') => dispatchEvent(new KeyboardEvent(type, { code, key }));
      key('ArrowDown','ArrowDown');
      step(.05, 0);
      result.wait = !run.started && b.v === 0;
      key('ArrowDown','ArrowDown','keyup');
      key('KeyG','g');
      result.manual = !state().auto;
      key('ArrowUp','ArrowUp');
      for (let i = 0; i < 30; i++) step(1/30, i);
      result.speed = b.v;
      result.effort = b.effort;
      key('ArrowUp','ArrowUp','keyup');
      key('ArrowDown','ArrowDown');
      result.dive = 0;
      for (let i = 0; i < 60; i++) { step(1/30, i); result.dive = Math.max(result.dive,b.dive); }
      result.settled = b.dive < .01 && b.effort < .01;
      result.stop = [b.v, b.plant];
      act.menu();
      const elapsed = run.elapsed;
      step(.05, 0);
      result.pause = elapsed === run.elapsed;
      act.close();
      act.bell();
      result.vibration = window.pulses;
      play.knock(4); play.knock(5);
      result.penalty = run.penalty;
      const gate = () => {
        Object.assign(b, { x: state().target.x, z: state().target.z, v: 0 });
        step(.02,0);
      };
      gate();
      result.split = [state().target?.id, state().route?.length];
      gate();
      result.record = JSON.parse(localStorage.getItem('casa.market'));
      result.finish = !state().run && state().open;
      return result;
    });
    ok('clock tower start, manual riding, two routed gates', r.wait && r.length > 150 && r.length < 300 && r.manual && r.split[0] === 'market' && r.split[1] > 450, JSON.stringify(r));
    ok('weight transfers under braking and settles at rest', r.effort>.9 && r.dive>.5 && r.dive<=1 && r.settled);
    ok('braking stops and plants a foot', r.speed > 2 && r.stop[0] === 0 && r.stop[1] > .95);
    ok('vibration events, pause and impact debounce', r.vibration.some(Array.isArray) && r.pause && r.penalty === 3000);
    ok('finish records penalised best', r.record?.time >= 3000 && r.record.trace.at(-3) === r.record.time && r.finish);
    await p.click('[data-a=startRun]');
    ok('retry resets the clock and retains the best', await p.evaluate(() => {
      const { run } = ride.state();
      return run.time === 0 && run.best.time >= 3000;
    }));
    ok('pace rider is articulated and visible in the street', await p.evaluate(() => {
      const { run, route } = ride.state(), a = route.at(7), b = route.at(11);
      run.best.trace = [0,a.x*10,a.z*10,500,b.x*10,b.z*10];
      ride.step(.02,0);
      const ghost = ride.G.scene.getObjectByName('Personal best');
      return ghost?.visible && Math.hypot(ghost.position.x - a.x, ghost.position.z - a.z) < .02;
    }));
    const refresh = await p.evaluate(() => {
      const list = ride.G.scatters, calls = [];
      const originals = list.map(s => s.update);
      list.forEach((s,i) => { s.update = function(...args) {
        const changed = originals[i].apply(this,args);
        if (changed) calls[calls.length-1]++;
        return changed;
      }; });
      calls.push(0);
      ride.level(1);
      const atChange = calls.shift();
      for (let i=0; i<list.length && list.some(s=>s.reach!==.6); i++) {
        calls.push(0);
        ride.step(.005, 100+i*5);
      }
      list.forEach((s,i) => s.update = originals[i]);
      const all = list.every(s => s.reach === .6);
      ride.level(0);
      return { batches:list.length, atChange, peak:Math.max(...calls), frames:calls.length, all };
    });
    ok('scenery updates spread across frames', refresh.atChange===0 && refresh.peak<=8 && refresh.all, JSON.stringify(refresh));
    const contacts = await p.evaluate(() => {
      const road = ride.G.road, mark = [...road.cells.cells.values()].flat().find(q => q.iron);
      const b = { v: 5, yaw: Math.atan2(mark.dx, -mark.dz), vh: 0 };
      const sound = [], buzz = [];
      for (let n = -20; n <= 20; n++) {
        b.x = mark.x + n * mark.dx * .1;
        b.z = mark.z + n * mark.dz * .1;
        road.update(b, { seam: (k, iron, rear) => sound.push([iron,rear]) }, { pulse: c => buzz.push([c,n,b.pitch]) }, false);
      }
      return { count:road.count, sound, buzz, impulse:b.vh };
    });
    ok('both tyres contact the same stamped cover', contacts.count > 100 && contacts.sound.length === 2 &&
      !contacts.sound[0][1] && contacts.sound[1][1] && contacts.buzz[0][0] === 'iron' && contacts.buzz[1][0] === 'ironRear' &&
      contacts.buzz[1][1] - contacts.buzz[0][1] === 10 && contacts.buzz[1][2] < 0 && contacts.buzz[0][2] > 0 && contacts.impulse > 0, JSON.stringify(contacts));
    if (out) await shot(p, 'market-run');
    const locked = await p.evaluate(() => {
      ride.act.set('rain',true);
      return !ride.G.bike.wet;
    });
    ok('weather is locked once the event begins', locked);
    await p.evaluate(() => ride.act.quitRun());
    const brake = await p.evaluate(() => {
      const b = ride.G.bike;
      const stop = wet => {
        ride.act.set('rain', wet);
        const test = { ...b, dist: 0, v: 10, surface: 'asphalt', collide: () => 0, pose() {} };
        for (let i=0; test.v>0 && i<300; i++) b.update.call(test, 1/120, { go:-1, turn:0 });
        return test.dist;
      };
      return { dry:stop(false), wet:stop(true), visible:ride.G.drops.visible, far:ride.G.cam.far };
    });
    ok('showers lengthen stopping distance', brake.visible && brake.far === 590 && brake.wet > brake.dry*1.25, JSON.stringify(brake));
    const wetRace = await p.evaluate(() => {
      ride.act.startRun('market');
      const separate = !ride.state().run.best.time;
      const b = ride.G.bike;
      dispatchEvent(new KeyboardEvent('keydown', { code:'ArrowUp', key:'ArrowUp' }));
      for(let i=0;i<80;i++) ride.step(.04,i*40);
      dispatchEvent(new KeyboardEvent('keyup', { code:'ArrowUp', key:'ArrowUp' }));
      return separate && b.v>2 && b.wet && !!JSON.parse(localStorage.getItem('casa.market')).time;
    });
    ok('wet event has its own ghost and preserves dry record',wetRace);
    const weather = await p.evaluate(()=>({ lamps:ride.G.life.headlamps.value, canopies:ride.G.life.cover.count }));
    ok('showers light vehicle lamps and open umbrellas', weather.lamps>=.47 && weather.canopies>0, JSON.stringify(weather));
    if (out) await shot(p, 'wet');
    const spray = await p.evaluate(async () => {
      const { depth } = await import('./src/spray.js');
      const s=ride.G.spray, sounds=[], fake={splash:(k,pan,d)=>sounds.push({k,pan,d})};
      s.next=0;
      let x=0;
      while(x<100 && depth(x,0)<.95) x+=.1;
      const b={x,z:.5,v:9,yaw:0,wet:true};
      const car={X:x+4,Z:0,yaw:0,half:2,v:10};
      while(car.X<x+17 && depth(car.X+.74,-1.22)<.95) car.X+=.1;
      s.update(.04,b,[car],0,fake);
      const n=s.live;
      b.v=0;
      for(let i=0;i<22;i++) s.update(.04,b,[],0,fake);
      return {sounds,n,settled:!s.live};
    });
    ok('puddle spray follows bike and passing car then falls',spray.n>0 && spray.settled && spray.sounds.length===2 &&
      spray.sounds[1].pan>0, JSON.stringify(spray));
    const rejoin = await p.evaluate(() => {
      const r=ride.state().run; r.started=true;
      const before=r.penalty; ride.act.menu();
      document.querySelector('[data-a=street]').click();
      return ride.state().run === r && r.penalty-before===3000 && !ride.state().open;
    });
    ok('recover onto route with a three second penalty',rejoin);
    const pad = await p.evaluate(() => {
      const controller = { connected: true, axes: [], buttons: Array.from({ length: 10 }, () => ({ pressed: false, value: 0 })) };
      Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [controller] });
      const press = pressed => { controller.buttons[9].pressed = pressed; ride.step(.02, 0); };
      press(true);
      const paused = ride.state().open;
      press(false); press(true); press(false);
      delete navigator.getGamepads;
      return paused && !ride.state().open;
    });
    ok('gamepad can pause and resume', pad);
    await p.evaluate(() => ride.act.menu());
    await p.click('[data-a=quitRun]');
    ok('exit clears route', await p.evaluate(() => !ride.state().target && !ride.state().open && !ride.state().run));
    const ranks = await p.evaluate(() => {
      localStorage.setItem('casa.market.wet', JSON.stringify({time:184000}));
      ride.act.brief();
      const row=document.querySelector('[data-course=market]');
      return { stars:row.querySelector('em').textContent, best:row.querySelector('.chosen').textContent,
        total:document.querySelector('.cupScore').textContent };
    });
    ok('cup counts best stars but highlights current weather time', ranks.stars==='★★★' &&
      ranks.best.includes('3:04.0') && ranks.total.includes('3 / 9'),JSON.stringify(ranks));
    const quiet = await p.evaluate(()=>{
      ride.act.startRun('market');
      ride.act.menu();
      document.querySelector('[data-sw=game]').click();
      ride.act.close();
      const p=ride.play, before=p.h.save.cats.length, c=p.cats[0], b=ride.G.bike;
      Object.assign(b,{x:c.x,z:c.z,v:0});
      ride.step(.04,1);
      const opts=JSON.parse(localStorage.getItem('casa.settings'));
      return !opts.game && !ride.state().run && !ride.state().target && p.h.save.cats.length===before &&
        document.getElementById('race').hidden && !!localStorage.getItem('casa.market');
    });
    ok('turning off the game keeps records and removes scoring and route',quiet);
    const same = await p.evaluate(()=>{
      ride.act.jump('clock');
      ride.step(.02,0);
      ride.aim('clock');
      ride.step(.02,1);
      return !ride.state().target && !ride.state().auto;
    });
    ok('nearby landmark navigation ends on arrival',same);
    await p.close();
  },

  async audio() {
    // Exercise the real Web Audio graph independently of the GPU and city load.
    const p = await browser.newPage();
    await p.goto(url + 'src/audio.js');
    const r = await p.evaluate(async () => {
      const { Audio } = await import('./audio.js'), { voices } = await import('./voices.js'), { SAY } = await import('./talk.js');
      const c = new OfflineAudioContext(2, 48000 * 3, 48000), a = new Audio();
      a.build(c);
      const s = a.street;
      await s.ready;
      const lines = new Set(Object.values(SAY).flat().map(w => w.ar));
      const { takes, friends, Conversations } = await import('./conversations.js');
      const { orders } = await import('./orders.js');
      const {speechMotion}=await import('./soundscape.js');
      const tracks=orders.every(([offset,length])=>{
        const clock={currentTime:0};
        const jaw=speechMotion(s.buffers.shops,offset,length,clock,0);
        const values=[], widths=[];
        for(let i=0;i<length*50;i++) {
          clock.currentTime=i/50;
          values.push(jaw()); widths.push(jaw.width());
        }
        clock.currentTime=length;
        return jaw()===0 && jaw.width()===0 && Math.max(...widths)-Math.min(...widths)>.18 && Math.max(...values)>.55 && Math.min(...values)<.42;
      });
      const valid = tracks && friends.every(([a,b])=>a+b<=s.buffers.friends.duration+.01) && orders.every(([offset,length])=>offset+length<=s.buffers.shops.duration+.01) && takes.every(([offset,length]) => offset+length <= s.buffers.neighbours.duration+.01) && voices.every(([, ar, start, duration]) => lines.has(ar) && start >= 0 && start + duration <= s.buffers.voices.duration + .01);
      const car = { d: 9, kind: 'taxi', pan: -.5, v: 9, close: 10 }, moped = { ...car, kind: 'scooter' };
      const bus = { ...car, kind: 'bus', x: 9, z: 0 };
      const w = { cars: [car, moped, bus], v: 0, crowd: 0, yaw: 0, rider: { x: 0, z: 0 }, city: { roof: x => x >= 4 ? 8 : 0 } };
      Object.assign(car, { x: -9, z: 0 });
      Object.assign(moped, { x: 0, z: -9 });
      s.update(w, 1, 0, 0);
      const loop = s.traffic.get(car);
      w.cars.reverse();
      s.update(w, 1, 0, 0);
      const stable = loop && loop === s.traffic.get(car) && loop.source.buffer !== s.traffic.get(moped).source.buffer;
      const wall = s.traffic.get(bus).blocked && !loop.blocked && s.traffic.get(bus).source.buffer === s.buffers.bus;
      w.cars.length = 0;
      s.update(w, 1, 0, 0);
      await s.locations.pending;
      await s.locations.prepare('market');
      const dry = Object.keys(s.buffers).length;
      w.rider.wet = true;
      s.update(w, 1, 0, 0);
      await s.rainReady;
      s.update(w, 1, 0, 0);
      const rain = s.beds.showers.source.loopEnd;
      for (const bed of Object.values(s.beds)) bed.source.stop(0);
      s.speak('سلام خويا!', { f: false }, -.8, .12);
      s.update(w, 1, 0, 0); // A stationary greeting may have no world coordinates.
      const mix = await c.startRendering();
      const energy = ch => mix.getChannelData(ch).slice(14400, 43000).reduce((sum, v) => sum + v * v, 0);
      const pair = [-1,1].map(X => ({ X, Z: -4, f: false, here: true, sits: true }));
      pair.distance = 4;
      const clock = { currentTime: 0 }, replies = [], captions = [];
      const street = { c: clock, buffers: s.buffers, nextVoice: 0, utter: (...args) => replies.push(args[3].X) };
      const G = { bike: { x: 0, z: 0, yaw: 0 }, life: { pairs: [pair] }, sky: { hour: 16 } };
      const play = { chat: 0, h: { audio: { on: true, street }, G, set: { lang: 'fr' } },
        bubble: (q,ar,fr) => captions.push(fr) };
      const chat = new Conversations();
      for (const t of [0,.3,2,4,12,20]) { clock.currentTime = t; chat.update(play); }
      const dialogue = replies.join() === '-1,1,-1' && captions[1] === 'Un thé à la menthe.';
      pair.until = 0;
      play.chat = 0;
      clock.currentTime = 100;
      chat.update(play);
      G.bike.z = 100;
      clock.currentTime = 103;
      chat.update(play);
      return { dialogue, leftScene: replies.length===4 && !chat.scene, dry, rain, valid, stable, wall, bytes: s.pcmBytes, released: !s.traffic.size, count: Object.keys(s.buffers).length, left: energy(0), right: energy(1) };
    });
    ok('all sound files decode and voice cues match captions', r.count === 25 && r.dry === 24 && r.rain > 12 && r.valid, JSON.stringify(r));
    ok('two neighbours trade lines, honour cooldown and stop when out of earshot', r.dialogue && r.leftScene);
    ok('decoded street audio stays under 45 MiB', r.bytes > 0 && r.bytes < 45 * 1048576);
    ok('vehicle audio follows identity and releases distant sources', r.stable && r.released);
    ok('a building blocks the bus but leaves the taxi audible', r.wall);
    ok('a left-hand greeting reaches the speakers', r.left > 1 && r.left > r.right * 2);
    await p.close();
  },
  async title() { const p = await page(); await shot(p, 'title'); const i = await p.evaluate(() => { const r = ride.info(); return { calls: r.calls, triangles: r.triangles }; }); ok('light enough to draw', i.calls < 900 && i.triangles < 5e6, JSON.stringify(i)); ok('three ways to start', await p.locator('#modes button').count() === 3); },
  async ride() { const p = await fast(); await p.click('[data-mode=ride]'); const r = await p.evaluate(() => { const b = ride.G.bike, z = b.z; dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowUp', key: 'ArrowUp' })); for (let i = 0; i < 240; i++) ride.step(1 / 60, i * 16); const o = { z, z1: b.z, v: b.v, street: ride.state().name }; for (let i = 0; i < 1800; i++) ride.step(1 / 60, i * 16); const z2 = b.z, inWall = ride.G.city.clearance(b.x, b.z, 2), y = b.yaw; Object.assign(b, { x: -1082, z: -1212, yaw: y, v: 4 }); dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight', key: 'ArrowRight' })); for (let i = 0; i < 120; i++) ride.step(1 / 60, i * 16); o.turned = b.yaw - y; return { ...o, z2, inWall }; }); ok('pedalling moves the bike north', r.z1 < r.z - 8, JSON.stringify(r)); ok('the right arrow turns right', r.turned > .8, r.turned); ok('the mosque stops the bike', r.z2 > -1400 && r.inWall > .3); await shot(p, 'ride'); },
  async nav() { const p = await fast(); await p.click('[data-mode=ride]'); const r = await p.evaluate(() => { const { G, act, step, state, aim } = ride, o = []; for (const id of ['mosque', 'marina', 'clock', 'globe', 'port', 'market', 'square', 'coeur', 'park', 'twins', 'cil', 'cfc']) { const t0 = performance.now(); aim(id); const len = state().route?.length | 0, ms = performance.now() - t0 | 0; let n = 0; while (state().target && n++ < 60 * 700) { G.bike.update(1 / 30, { go: 0, turn: 0 }, null); if (n % 2) step(1 / 30, 0); } o.push([id, len, ms, n, state().target ? 'STUCK ' + [G.bike.x | 0, G.bike.z | 0] : 'there']); if (state().target) act.jump(id); } return o; }); for (const q of r) ok('the bike finds its own way to ' + q[0], q[4] === 'there', q.join(' ')); },
  async streets() { const p = await fast(); const r = await p.evaluate(() => { const c = ride.G.city, bad = []; let n = 0; for (const e of c.edges) { if (e.kind > 5 || !c.main[e.a]) continue; n++; for (let s = .5; s < e.len; s += 1.5) { const q = e.path.at(s); if (c.clearance(q.x, q.z, 1) < .44) { bad.push([e.kind, e.w, q.x | 0, q.z | 0]); break; } } } return { n, bad: bad.length, some: bad.slice(0, 14) }; }); ok('every street can be ridden', r.bad === 0, JSON.stringify(r)); },
  async play() {
    const p = await fast(); await p.evaluate(()=>ride.act.set('game',true)); await p.click('[data-mode=ride]'); const r = await p.evaluate(() => { const { G, play, step, act } = ride, b = G.bike, o = {}, c = play.cats[3]; Object.assign(b, { x: c.x + 6, z: c.z, v: 0 }); step(.03, 0); o.near = !!play.cat; b.x = c.x + 2; step(.03, 0); o.cats = play.cats.length; o.stroked = play.h.save.cats.length; act.jump('market'); for (let i = 0; i < 90; i++) step(1 / 30, i); o.around = G.life.around; act.bell(); step(.03, 0); step(.03, 0); o.said = play.bubbles.length; o.pitch = !!G.life.pitch;
      // a car meets the rider head on and must find a way round
      ride.set.radio = 2; dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR', key: 'r' })); o.radio = ride.set.radio; const s = G.city.nearestStreet(420, -40, e => e.kind <= 3 && !e.one && e.w > 5.5 && e.len > 40, 900); const q = s.edge.path.at(20); Object.assign(b, { x: q.x, z: q.z, yaw: Math.atan2(q.dx, -q.dz), v: 0 }); const k = G.life.cars.find(c => c.model !== 'bus'); for (const c of G.life.cars) c.off = true; G.life.cars = [k]; Object.assign(k, { off: false, edge: s.edge, dir: -1, s: 0, X: undefined, v: 6 }); let t = 0; while (t < 25 && !(k.X !== undefined && (k.X - q.x) * q.dx + (k.Z - q.z) * q.dz < -5)) { step(1 / 30, 0); t += 1 / 30; if (k.off) break; } o.passed = t; act.set('cam', 'first'); for (const i of ['market', 'globe']) { act.jump(i); for (let j = 0; j < 270; j++) step(1 / 30, 0); } o.wear = play.h.save.wear; o.text = document.getElementById('toast').textContent;
      // sits down for a tea, then rides on; drinks a juice from a cart
      const near = k => { const q = [...ride.stops.cells.values()].flat().find(q => q.k === k && [0, 1, 2, 3, 4, 5].some(a => { const x = q.x + Math.sin(a) * 2.6, z = q.z + Math.cos(a) * 2.6; return !G.city.roof(x, z) && G.city.clearance(x, z, 1) > .6 && (Object.assign(b, { x, z, v: 0 }), true); })); for (let i = 0; i < 15; i++) step(1 / 30, 0); return document.getElementById('stop').innerText; }; o.tea = near('tea'); act.stop(); for (let i = 0; i < 240; i++) step(1 / 30, 0); o.seat = ride.stops.seated && ride.stops.level > .5; act.stop(); o.up = !ride.stops.at && b.rider.group.visible; o.juice = near('juice'); act.stop(); for (let i = 0; i < 150; i++) step(1 / 30, 0); o.boost = ride.stops.boost > 50 && !ride.stops.at; return o; });
    ok('a cat is found', r.near && r.stroked === 1 && r.cats === 30, JSON.stringify(r)); ok('people are about and answer the bell', r.around > 3 && r.said > 0); ok('R changes the station', r.radio === 3); ok('a car finds its way round the rider', r.passed < 24); ok('there is a football game', r.pitch); ok('places give things for the bike', r.wear.load === 'flowers' && r.wear.frame === 'taxi', r.text.slice(-40)); ok('one can stop for a tea and a juice', /tea/.test(r.tea) && r.seat && r.up && /juice/.test(r.juice) && r.boost, JSON.stringify([r.tea, r.seat, r.up, r.juice, r.boost])); await p.evaluate(() => ride.act.garage()); await p.click('[data-id=oranges]'); ok('and they can be changed', await p.evaluate(() => ride.play.h.save.wear.load) === 'oranges'); if (out) await p.screenshot({ path: out + '/garage.png' }); await p.keyboard.press('Escape'); await shot(p, 'play'); },
  async screens() { const p = await page(); await p.click('[data-mode=ride]'); await p.evaluate(() => ride.act.map()); await p.click('#found [data-id=clock]'); await p.evaluate(() => __raf && __raf(0)); if (out) await p.screenshot({ path: out + '/map.png' }); await p.keyboard.press('Escape'); ok('Escape closes the map', await p.locator('#veil').count() === 0); await p.keyboard.press('Escape'); await p.click('#veil [data-l=ar]'); ok('Arabic runs right to left', await p.evaluate(() => document.getElementById('ui').dir) === 'rtl'); if (out) await p.screenshot({ path: out + '/menu-ar.png' }); },
  async find() { const p = await fast(); await p.click('[data-mode=ride]'); await p.click('#bMap'); await p.waitForFunction(() => ride.G.find.data, null, { timeout: 20000 });
    const first = async s => { await p.fill('#q', s); return p.evaluate(() => document.querySelector('#found .p')?.innerText.replace(/\n/g, ' ') || document.querySelector('#found .fine')?.innerText || ''); }, all = {}; for (const [s, want] of [['bd zerktoni', /Zerktouni/], ['شارع الزرقطوني', /Zerktouni/], ['anfa zerktouni', /Anfa × .*Zerktouni/], ['23 rue tata', /Rue de Tata/], ['33.5842, -7.6325', /This point/], ['https://www.google.com/maps/place/X/@33.59,-7.62,17z/data=!3m1!3d33.6012!4d-7.6194', /This point/], ['https://maps.app.goo.gl/abc', /Short links/], ['xqxqxq', /Nothing found/]]) { const g = await first(s); if (!want.test(g)) all[s] = g; } ok('addresses, corners and map links are found', !Object.keys(all).length, JSON.stringify(all));
    await p.fill('#q', 'anfa zerktouni'); await p.press('#q', 'Enter'); await p.click('[data-do=here]'); const a = await p.evaluate(() => { const b = ride.G.bike, s = ride.G.city.nearestStreet(b.x, b.z, e => e.kind <= 5); return { open: ride.state().open, s: s.d, clear: ride.G.city.clearance(b.x, b.z, 2) }; }); ok('one jump and the bike is on the street there', !a.open && a.s < 6 && a.clear > .5, JSON.stringify(a));
    await p.click('#bMap'); { const r = await p.locator('#big').boundingBox(); await p.mouse.click(r.x + r.width * .6, r.y + r.height * .7); } ok('a tap on the map picks that point', await p.evaluate(() => !!document.querySelector('[data-do=ride]') && ride.G.maps.pin.kind === 'point')); await p.click('[data-do=ride]'); const r = await p.evaluate(() => { const s = ride.state(); return [!!s.route, s.target && Math.round(s.route.length)]; }); ok('and the way there is drawn', r[0], r[1] + ' m'); const u = await p.evaluate(() => ride.act.link({ x: 500, z: 200 })); ok('a link to a point can be shared', /#@33\.59\d+,-7\.61\d+$/.test(u), u.slice(-20)); },
  async extras() { const p = await fast(); await p.click('[data-mode=tour]'); const t = await p.evaluate(() => { for (let i = 0; i < 900; i++) ride.step(1 / 30, i * 33); return { ...ride.state(), route: 0, target: ride.state().target?.id, v: ride.G.bike.v, job: document.getElementById('job').innerText }; }); ok('the tour rides by itself', t.mode === 'tour' && t.auto && (t.v > 1 || t.reached > 0), JSON.stringify(t)); await p.click('#job button'); await p.evaluate(() => ride.act.photo()); ok('a photo is taken', await p.evaluate(() => document.querySelector('#veil img').src.length) > 20000); await p.click('#veil .x'); await p.evaluate(() => ride.act.jump('park')); const a = await p.evaluate(() => [ride.G.bike.x, ride.G.bike.z]); await p.evaluate(() => ride.act.menu()); await p.reload(); await p.waitForFunction(() => window.ride, null, { timeout: +(process.env.BOOT_MS || 240000), polling: 200 }); await p.click('[data-mode=ride]'); const b = await p.evaluate(() => [ride.G.bike.x, ride.G.bike.z]); ok('the ride resumes where it stopped', Math.hypot(a[0] - b[0], a[1] - b[1]) < 3, a + ' / ' + b); },
  async loop() { const p = await page({ viewport: { width: 480, height: 300 } }, true); await p.click('[data-mode=ride]'); await p.keyboard.down('ArrowUp'); await p.waitForFunction(() => ride.G.bike.dist > 6, null, { timeout: 40000, polling: 300 }).catch(() => {}); ok('it runs in a normal page', await p.evaluate(() => ride.G.bike.dist) > 6, await p.evaluate(() => 'dist ' + ride.G.bike.dist.toFixed(1))); },
  async phone() { const p = await page({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true, locale: 'fr-FR' }); await shot(p, 'phone-title'); ok('French is picked up', /Rouler/.test(await p.innerText('#modes'))); ok('nothing is cut off', await p.evaluate(() => [...document.querySelectorAll('#title>*')].every(e => { const r = e.getBoundingClientRect(); return !r.width || r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; }))); await p.click('[data-mode=ride]');
    const seen = await p.evaluate(() => [...document.querySelectorAll('[data-p]')].map(e => { const r = e.getBoundingClientRect(); return [e.dataset.p, r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && r.width >= 44 && r.height >= 44]; })); ok('six buttons to ride with', seen.length === 6 && seen.every(q => q[1]), JSON.stringify(seen));
    const cdp = await p.context().newCDPSession(p), mid = k => p.evaluate(k => { const r = document.querySelector(`[data-p=${k}]`).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, k), touch = (type, ...l) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: l.map((q, id) => ({ ...q, id })) }), run = n => p.evaluate(n => { const b = ride.G.bike; for (let i = 0; i < n; i++) ride.step(1 / 30, i * 33); return [b.v, b.yaw, b.steer, ride.gaze.yaw]; }, n);
    const go = await mid('go'), right = await mid('right'), left = await mid('left'), brake = await mid('brake'); await touch('touchStart', go); const a = await run(60); ok('the pedal button rides', a[0] > 2.5, a[0].toFixed(1)); await touch('touchStart', go, right); const c = await run(20); ok('the right arrow turns right', c[2] > .05, c[2].toFixed(2)); await touch('touchMove', go, left); const d = await run(20); ok('sliding to the left arrow turns left', d[2] < -.05, d[2].toFixed(2)); await p.waitForTimeout(250); await touch('touchMove', brake, left); await p.waitForTimeout(250); const e = await run(45); ok('sliding to the brake stops', e[0] < .5, e[0].toFixed(1)); await touch('touchEnd');
    await touch('touchStart', { x: 200, y: 330 }); await touch('touchMove', { x: 330, y: 300 }); const f = await run(3); ok('a finger on the picture leaves the camera alone', Math.abs(f[3]) < .01, f[3].toFixed(2)); await touch('touchEnd'); await shot(p, 'phone-ride');
    await p.evaluate(() => ride.act.menu()); await touch('touchStart', { x: 200, y: 370 }); for (let i = 0; i < 10; i++) { await touch('touchMove', { x: 200, y: 370 - i * 12 }, { x: 200, y: 430 + i * 12 }); await p.waitForTimeout(25); } await touch('touchEnd'); await p.waitForTimeout(400); const g = await p.evaluate(() => visualViewport.scale); ok('two fingers do not zoom the page', g < 1.01, g.toFixed(2));
    await p.evaluate(() => { ride.act.set('game',true); ride.act.startRun(); });
    await shot(p, 'phone-market-run');
    ok('race clock clears the speed and menu', await p.evaluate(() => {
      const r = document.querySelector('#race').getBoundingClientRect();
      return r.left >= 0 && r.right <= innerWidth && ['#speed','#mini','#tools'].every(id => {
        const b = document.querySelector(id).getBoundingClientRect();
        return r.top >= b.bottom || r.left >= b.right || r.right <= b.left;
      });
    }));
    { // a phone that failed three times is told so, instead of going round in circles
      await p.evaluate(() => { addEventListener('pagehide', () => localStorage.setItem('casa.start', JSON.stringify({ n: 3, at: '97%', t: Date.now() }))); location.reload(); }); await p.waitForSelector('#loadText button', { timeout: 20000 }); ok('three failed starts end the loop', await p.evaluate(() => !window.ride && document.getElementById('loadText').textContent.includes('97%'))); } } };
const views = { hall: [-1150, -1330, -.25, 16], tower: [-1150, -1375, -.7, 10], mosque: [-1082, -1212, -.43, 17.4], globe: [168, 45, 0, 12], square: [95, 352, 3.1, 10], market: [742, -32, 2.95, 9.5], boulevard: [420, -40, 1.8, 16], medina: [100, -700, 2.6, 13], night: [560, -20, 1.8, 22], coeur: [-372, 340, 3.55, 9.5], twins: [-1000, 760, 3.9, 18.6], port: [600, -400, .7, 15], third: [420, -40, 1.8, 16] };
const view = async names => { const p = await page(); await p.click('[data-mode=ride]'); for (const n of names) { const [x, z, yaw, h] = views[n]; await p.evaluate(([x, z, yaw, h, third, street]) => { ride.act.set('cam', third ? 'third' : 'first'); ride.set.flow = false; ride.act.hour(h); const b = ride.G.bike; Object.assign(b, { x, z, yaw, v: 0, steer: 0 }); const s = ride.G.city.nearestStreet(x, z, e => e.kind <= 5 && e.w > 3); if ((street || ride.G.city.clearance(x, z, 1.5) < 1.5) && s) { b.x = s.x; b.z = s.z; if (street) { const q = s.edge.path.at(s.s), k = q.dx * Math.sin(yaw) - q.dz * Math.cos(yaw) < 0 ? -1 : 1; b.yaw = Math.atan2(q.dx * k, -q.dz * k); b.x -= q.dz * k * s.edge.w * .28; b.z += q.dx * k * s.edge.w * .28; } } for (let i = 0; i < 50; i++) ride.step(1 / 30, i * 33); }, [x, z, yaw, h, n === 'third', ['boulevard', 'medina', 'night', 'third', 'twins'].includes(n)]); await p.evaluate(() => { document.getElementById('toast').style.display = 'none'; }); await shot(p, 'v-' + n); if (process.env.COUNT) console.log(n, await p.evaluate(() => { const l = {}; ride.G.scene.traverseVisible(o => { if (!o.isMesh || !o.geometry.attributes.position) return; const t = (o.geometry.index?.count || o.geometry.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1), k = (o.parent?.parent ? 'group' : 'top') + '/' + (o.isInstancedMesh ? 'inst' : 'mesh') + (o.castShadow ? '+shadow' : ''); l[k] = (l[k] || 0) + t | 0; }); return JSON.stringify([ride.info().calls, ride.info().triangles, l]); })); } };
// Follow the ribbon through both gates using only virtual gamepad inputs.
// Live traffic can block the way. Report position and progress on a failed attempt.
// Side-by-side pairs share one instanced draw. The same stride phase
// makes the arm swing, shoulder posture and leg proportions comparable.
if(only.includes('rigs')) jobs.rigs=async()=>{
  const {writeFile}=await import('node:fs/promises');
  const p=await browser.newPage();
  await p.route('**/src/main.js',r=>r.fulfill({contentType:'text/javascript',body:''}));
  p.on('console',m=>{if(m.type()==='error')ok('no rig errors',false,m.text().slice(-800))});
  await p.goto(url);
  const stats=await p.evaluate(async()=>{
    const T=await import('three'),{Crowd,loadPerson}=await import('./src/people.js');
    const names=['karim','khadija','nadia','youssef','salma','hassan','imane','driss'];
    const bodies=await Promise.all(names.map(loadPerson));
    const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
    r.setSize(1440,960);
    const scenes=[],cam=new T.OrthographicCamera(-3.2,3.2,2.04,-.093,.01,9);
    cam.position.z=4;
    r.setScissorTest(true);
    for(let i=0;i<2;i++){
      const scene=new T.Scene(),sun=new T.DirectionalLight(0xfff6df,2.35);
      sun.position.set(-2,3,4);
      scene.add(sun,new T.HemisphereLight(0xfffaff,0xffddbe,1.56));
      scenes.push(scene);
    }
    const palette=['#465c57','#ac6841','#346a88','#744054','#bb8e39','#465669','#537a70','#87382a'];
    const cast=bodies.map((body,i)=>{
      const crowd=new Crowd(body,2);
      scenes[i>>2].add(crowd.meshes[0]);
      return crowd;
    });
    let calls=0;
    window.gaits=t=>{
      for(let i=0;i<8;i++){
        const crowd=cast[i];
        crowd.begin();
        for(let j=0;j<2;j++){
          const mat=new T.Matrix4().makeRotationY(Math.PI-.44);
          mat.setPosition((i%4-1.5)*1.6+(j-.5)*.735,0,0);
          const actor={who:i,face:j?3:2,size:1};
          crowd.add(0,mat,(.12*i+t)%1,0,new T.Color(palette[i]),0,false,actor,t);
        }
        crowd.end();
        if(crowd.meshes[0].userData.w.getW(1)!==84)throw Error('Missing retargeted pose bank');
      }
      calls=0;
      scenes.forEach((s,i)=>{
        r.setViewport(0,(1-i)*480,1440,480);r.setScissor(0,(1-i)*480,1440,480);
        r.setClearColor(i?0xe1ddd4:0xf3ede1);
        r.render(s,cam);calls+=r.info.render.calls;
      });
      return r.domElement.toDataURL('image/png').split(',')[1];
    };
    window.gaits(.05);
    return {calls,alternates:cast.filter(q=>q.rigOffset>0).length,
      trajectories:cast.every(q=>q.otherWrist.some((x,i)=>Math.abs(x-q.wrist[i])>.035))};
  });
  ok('16 bodies, eight draws and separate wrist paths',stats.calls===8 && stats.alternates===8 && stats.trajectories,JSON.stringify(stats));
  if(out) for(let i=0;i<(process.env.GAITS?32:1);i++){
    const image=await p.evaluate(t=>window.gaits(t),i/32);
    await writeFile(out+'/rigs'+i+'.png',Buffer.from(image,'base64'));
  }
  await p.close();
};
// Render a reproducible street scenario through the actual Web Audio nodes.
// An explicit job because the PCM export needs a destination directory.
if(only.includes('longAudio')) jobs.longAudio=async()=>{
  const p=await browser.newPage();
  await p.goto(url+'src/audio.js');
  const report=await p.evaluate(async()=>{
    const {Audio}=await import('./audio.js');
    const {Spatial,reflection,wallsAt}=await import('./spatial.js');
    const rate=24000,c=new OfflineAudioContext(2,rate*155,rate),audio=new Audio();
    audio.build(c);
    const s=audio.street,l=s.locations;
    await s.ready;
    await s.loadRain();
    const seen=[],marks=[],w={rider:{x:736,z:-28},hour:14};
    // Start beside the counting vendor. Turn around, ride away and return.
    const stall=[];
    await l.prepare('market3');
    let size=0,count=0;
    const step=async()=>{
      const second=Math.floor(c.currentTime);
      w.yaw=second===2?Math.PI:0;
      w.rider.x=second===3?766:736;
      l.update(w,0,0,1);
      const direct=s.beds.market3?.stall;
      if(direct && second>=1 && second<=3 && c.currentTime-second>.3)
        stall.push([direct.channel.node.pan.value,direct.direct.gain.value]);
      await l.pending;
      l.update(w,0,0,1);
      size=Math.max(size,s.pcmBytes);
      count=Math.max(count,l.active.size);
      if(seen.at(-1)!==l.current){
        seen.push(l.current);
        marks.push(+c.currentTime.toFixed(2));
      }
    };
    await step();
    const ticks=[];
    for(let i=1;i<310;i++)ticks.push(c.suspend(i*.5).then(async()=>{await step();await c.resume()}));
    const buffer=await c.startRendering();
    await Promise.all(ticks);
    let floor=Infinity;
    for(let i=rate;i<buffer.length;i+=rate/4){
      const samples=buffer.getChannelData(0).subarray(i,i+rate/4);
      floor=Math.min(floor,samples.reduce((sum,v)=>sum+v*v,0));
    }
    const turn=new OfflineAudioContext(2,rate*4,rate);
    const pool=new Spatial(turn,1), head=pool.channel(3,-1,0,true), second=pool.channel(1,2,.1,true);
    const input=turn.createBufferSource();
    input.buffer=turn.createBuffer(1,rate,rate);
    let state=17;
    const wave=input.buffer.getChannelData(0);
    for(let i=0;i<rate;i++)wave[i]=.08*((state=state*16807%2147483647)/1073741824-1);
    input.loop=true;
    input.connect(head.node).connect(turn.destination);
    input.start(0);
    const steps=[1,2,3].map(i=>turn.suspend(i).then(()=>{
      head.steer(3,-1,i*Math.PI/2);
      return turn.resume();
    }));
    const mix=await turn.startRendering();
    await Promise.all(steps);
    const pow=(ch,n)=>mix.getChannelData(ch).subarray((n+.35)*rate,(n+.9)*rate).reduce((a,v)=>a+v*v,0);
    const stereo=[0,1,2,3].map(i=>+(10*Math.log10(pow(1,i)/pow(0,i))).toFixed(2));
    head.close();second.close();
    const wall=offset=>wallsAt({roof:x=>x>offset?8:0},{x:0,z:0});
    const alley=reflection(wall(3),0,-2,0),ave=reflection(wall(11),0,-2,0);
    return {seen,size,count,marks,floor,stereo,stall,hrtf:head.hrtf,fallback:!second.hrtf,
      released:pool.used===0,delays:[alley.delay,ave.delay]};
  });
  const a=report.seen;
  ok('155 seconds at the market without a skipped take or silent transition',a.length>=6 &&
    new Set(a.slice(0,5)).size===5 && a.every((k,i)=>!i || a[i-1]!==k)
    && report.floor>.001 && report.count===2 && report.size<45*1048576,JSON.stringify(report));
  ok('counting vendor changes sides and recedes at the far side of the market',
    report.stall.length===3 && report.stall[0][0]>.4 && report.stall[1][0]<-.4 &&
    report.stall[2][1]<report.stall[0][1]*.4);
  ok('head turn flips the near ear, wide street lengthens echo, processing cap works',
    report.hrtf && report.fallback && report.released && report.stereo[0]>2 && report.stereo[2]<-2 &&
    report.delays[1]>report.delays[0]);
  await p.close();
};
if(only.includes('placesAudio')) jobs.placesAudio=async()=>{
  const p=await browser.newPage();
  await p.goto(url+'src/audio.js');
  const r=await p.evaluate(async()=>{
    const {Audio}=await import('./audio.js');
    const c=new OfflineAudioContext(2,24000*16,24000),audio=new Audio();
    audio.build(c);
    const s=audio.street, l=s.locations;
    await s.ready;
    await s.loadRain();
    const seen=[],counts={},positions=[
      [{},0,.04], [{},.92,.1], [{},0,.05], [{medina:true},0,1],
      [{rider:{x:736,z:-28}},0,1], [{cafe:{d:6}},0,1], [{},0,1]
    ];
    let bytes=0, cached=0, worst=0;
    const decode=l.decode;
    l.decode=name=>{
      const zone=name.replace(/\d+$/, '');
      counts[zone]=(counts[zone]||0)+1;
      return decode(name);
    };
    const load=async i=>{
      const [w,sea,day]=positions[i];
      l.update(w,0,sea,day);
      await l.pending;
      l.update(w,0,sea,day);
      seen.push(l.audible);
      cached=Math.max(cached,l.active.size);
      bytes=Math.max(bytes,s.pcmBytes);
      for(const bed of l.active.values())if(bed) {
        const buf=bed.source.buffer;
        if(buf.numberOfChannels!==2 || !bed.source.loop) throw Error('missing stereo loop');
        for(let j=0;j<2;j++) {
          const data=buf.getChannelData(j);
          const cut=Math.round(bed.source.loopEnd*buf.sampleRate);
          worst=Math.max(worst,Math.abs(data[cut-1]-data[0]));
        }
      }
    };
    await load(0);
    for(let i=1;i<positions.length;i++)c.suspend(i*2+.1).then(async()=>{
      try { await load(i); }
      finally { await c.resume(); }
    });
    const output=await c.startRendering();
    const data=output.getChannelData(0);
    let min=Infinity;
    for(let j=1;j<64;j++){
      let total=0;
      for(let i=j*6000;i<(j+1)*6000;i++)total+=data[i]*data[i];
      min=Math.min(min,total);
    }
    return {seen,counts,bytes,cached,worst,min};
  });
  ok('six stereo environments, cached return and continuous crossfades',r.seen.join()===
    'balcony,surf,balcony,alley,market,terrace,avenue' && r.counts.balcony===1 &&
    r.cached===2 && r.min>.001 && r.bytes<45*1048576 && r.worst<.12, JSON.stringify(r));
  await p.close();
};
// A reproducible listening test with the live Web Audio mixer. The positions
// and timing are staged so a close pass or a dialogue can be checked in isolation.
if(only.includes('listen')) jobs.listen=async()=>{
  const {writeFile}=await import('node:fs/promises');
  const p=await browser.newPage();
  await p.goto(url+'src/audio.js');
  const report=await p.evaluate(async()=>{
    let seed=412;
    Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const {Audio}=await import('./audio.js'), {stall,takes,Conversations}=await import('./conversations.js');
    const rate=48000,seconds=50,c=new OfflineAudioContext(2,rate*seconds,rate),audio=new Audio();
    audio.build(c);
    audio.events=Infinity;
    const s=audio.street, l=s.locations;
    await s.ready;
    await l.prepare('alley');
    const rider={x:753,z:118,yaw:0,gear:1};
    const taxi={kind:'taxi',v:9}, scooter={kind:'scooter',v:12}, bus={kind:'bus',v:12};
    const tr={train:{},frontSpeed:9,v:9};
    const w={dt:.05,rider,yaw:0,night:0,coast:1000,calm:.15,green:0,fountain:400,mosque:2000,flow:true,ground:'asphalt',cars:[],crowd:.35,hour:15,tram:tr};
    // Scripted lanes open up at the tram crossing and close in again at the market.
    w.city={roof:(x,z)=>Math.abs(x-(x>790?817:753))>(z>85?5:z>45?10:z>22?24:8) ? 12 : 0};
    const zones=[],passes=new Set(), dialogue=[];
    let size=0, beds=0, focus=0;
    const say=(lines,i,person,behind=false)=>{
      const [start,length]=lines[i];
      s.utter(lines===stall?'stall':'neighbours',start,length,person,person.X>753?.56:-.56,.15,behind);
      dialogue.push(lines[i][2]);
    };
    const group=Object.assign([{X:750.4,Z:116,f:true,here:true},{X:751.5,Z:115,f:true,here:true}],{distance:3});
    // Fix the opening exchange for the reference mix.
    s.exchange=null;
    const chat=new Conversations(), scene={
      h:{audio,set:{lang:'en'},G:{life:{pairs:[group]},bike:rider,sky:{hour:16}}},
      bubble:(q,ar)=>dialogue.push(ar)
    };
    const update=async tick=>{
      const i=tick-200;
      const t=i*.05;
      w.medina=t<4.4;
      w.v=t<-1 ? 0 : t<0 ? 2.8*(t+1) : t<3 ? 2.8+1.23*t : t<16 ? 6.49 : t<19 ? 6.49*(19-t)/3 : t<25 ? 0 : t<28 ? (t-25)*2 : t<30 ? 6 : Math.max(0,6-3*(t-30));
      rider.z-=w.v*.05;
      rider.pressure=.52+.44*Math.sin(t*13);
      rider.gear=t<1.6||t>=19&&t<27.4?1:2;
      rider.shift=t>=1.6&&t<1.75||t>=27.4&&t<27.55?.12:0;
      w.pedal=t>=-1 && t<4.6 || t>24.9&&t<28.45;
      w.brake=t>=16 && t<18.93 || t>=30 && t<31.96 ? .57 : 0;
      w.crowd=t<12?.3:.8;
      w.crowdPan=.5;
      w.yaw=t<0 ? -.7*Math.min(1,-t*.47) : t<18 ? 0 : t<23 ? Math.min(.83,(t-18)*.65) : Math.max(0,.83-(t-23)*.45);
      const project=(q,x,z,vx,vz)=>{
        const d=Math.hypot(x,z);
        const pan=(x*Math.cos(w.yaw)+z*Math.sin(w.yaw))/Math.max(2.2,d);
        Object.assign(q,{x,z,vx,vz,d,pan,close:-(x*vx+z*vz)/d});
      };
      project(taxi,-2.5,(t-6.82)*15.49,0,15.49);
      project(scooter,1.8,(9.86-t)*5.51,0,-5.51);
      project(bus,-2.36,(2.75-t)*7,0,-7);
      w.cars=[taxi,scooter,bus].filter(q=>q.d<45);
      project(tr,(t-13.2)*9,-6,9,0);
      tr.front=tr.d;
      tr.frontPan=tr.pan;
      tr.ax=tr.x; tr.az=tr.z;
      // Cycling across a junction into a market, then turning away from the tracks.
      if(t>13.2) {
        tr.ax=0; tr.az=-6-Math.min(85,(t-13.2)*9);
        tr.d=-tr.az;
        tr.pan=.32;
      }
      if(i>=-187 && i<0) {
        scene.h.G.life.listenerYaw=w.yaw;
        chat.update(scene);
      }
      if(i===46 || i===49) audio.seam(.75,true,i===49);
      if(i===93) audio.bell();
      if(i===220) audio.tram(tr.frontPan);
      if(i===326) say(takes,14,{X:747,Z:9},true);
      if(i===355) say(takes,15,{X:744,Z:8},true);
      if(i===397) say(stall,0,{X:756,Z:7.6});
      if(i===445) say(stall,1,{X:754.2,Z:8.25});
      w.step=i>349 && i<496 && i%10===1?{id:Math.floor(i/10)%8,x:751,z:4+(t-17)*1.39,size:.97}:null;
      w.cup=null;
      if(t>=27.45) {
        w.cafe={};
        project(w.cafe,2.1,Math.min(-.4,(t-30)*6-6.4),0,0);
        if(w.cafe.d<12) rider.x=817;
        if(i===599) say(takes,8,{X:820,Z:rider.z-6});
        if(i===634) say(takes,9,{X:819,Z:rider.z-.33});
        if(i===659) say(takes,10,{X:820,Z:rider.z-1});
        if(i===689) audio.pour(2.8);
        if(i===592 || i===754)w.cup={id:i===592?8:10,x:819,z:rider.z-.35,size:1};
      }
      audio.mix(w);
      if(l.pending) await l.pending;
      if(zones.at(-1)!==l.audible) zones.push(l.audible);
      for(const [q,loop] of s.traffic) if(loop.pass) passes.add(q.kind);
      if(s.beds.rail?.pass)passes.add('tram');
      size=Math.max(size,s.pcmBytes);
      beds=Math.max(beds,l.active.size);
      focus=Math.min(focus,l.presence.gain.value);
    };
    await update(0);
    const suspends=[];
    for(let i=1;i<20*seconds;i++)suspends.push(c.suspend(i*.05).then(async()=>{await update(i);return c.resume()}));
    const buffer=await c.startRendering();
    await Promise.all(suspends);
    const left=buffer.getChannelData(0),right=buffer.getChannelData(1);
    let dot=0,ll=0,rr=0,peak=0;
    const pcm=new Int16Array(left.length*2);
    for(let i=0;i<left.length;i++){
      const a=left[i],b=right[i];
      ll+=a*a;rr+=b*b;dot+=a*b;
      peak=Math.max(peak,Math.abs(a),Math.abs(b));
      pcm[i*2]=a*32767;pcm[i*2+1]=b*32767;
    }
    const raw=new Uint8Array(pcm.buffer);
    let bytes='';
    for(let i=0;i<raw.length;i+=32768)bytes+=String.fromCharCode(...raw.subarray(i,i+32768));
    window.pcm=btoa(bytes);
    return {peak,corr:dot/Math.sqrt(ll*rr),zones,passes:[...passes],dialogue,beds,size,focus,parked:[...l.active].some(([name,bed])=>name.startsWith('market') && !bed && s.buffers[name])};
  });
  ok('stereo ride through alley, traffic, market and café',report.zones.join()==='alley,avenue,market,terrace'
    && report.peak<1 && report.corr<.99 && report.passes.length===4 && report.dialogue.length===10 && report.beds===2 && report.parked && report.focus<-3 && report.size<45*1048576,JSON.stringify(report));
  if(out) await writeFile(out+'/ride.pcm',Buffer.from(await p.evaluate(()=>window.pcm),'base64'));
  await p.close();
};
if(only.includes('soundcheck')) jobs.soundcheck=async()=>{
  const {writeFile}=await import('node:fs/promises');
  const p=await browser.newPage();
  await p.goto(url+'src/audio.js');
  const report=await p.evaluate(async()=>{
    const {Audio}=await import('./audio.js'), {takes}=await import('./conversations.js');
    const rate=32000,c=new OfflineAudioContext(2,rate*12,rate), audio=new Audio();
    audio.build(c);
    const s=audio.street;
    await s.ready;
    await s.locations.prepare('terrace');
    const taxi={kind:'taxi',v:9}, rider={x:0,z:0}, table=[{X:1,Z:-2},{X:2,Z:.4}];
    const w={dt:.05,rider,yaw:0,ground:'asphalt',cars:[taxi],crowd:.35,cafe:{d:3,pan:.5}};
    let sent=0,steps=0,glasses=0,clicks=0;
    const play=s.play.bind(s);
    s.play=(name,at,...args)=>{
      if(name==='foley') {
        if(at>=5.6) clicks++;
        else if(at>=3.36) glasses++;
        else steps++;
      }
      play(name,at,...args);
    };
    const update=i=>{
      const t=i*.05;
      w.v=t<2?5:Math.max(0,5-(t-2)*2.5);
      w.pedal=t<1;
      w.brake=t>=2 && t<4.2 ? .72:0;
      rider.z=t<2?15-5*t:Math.max(0,4-t)**2*1.25;
      taxi.x=-3;taxi.z=24-t*9;taxi.d=Math.hypot(taxi.x,taxi.z);taxi.pan=-3/taxi.d;taxi.close=-9*taxi.z/taxi.d;
      w.step=i%9===1?{id:Math.floor(i/9)%8,x:-1.3,z:8-t*1.35,size:1}:null;
      w.cup=i===84 || i===161 ? {id:i===84?8:11,x:2,z:0}:null;
      if([97,132,161].includes(i)){
        const [at,duration]=takes[8+sent];
        s.utter('neighbours',at,duration,table[sent%2],.55,.09);
        sent++;
      }
      s.update(w,.38,0,1);
    };
    update(0);
    const suspends=[];
    for(let i=1;i<240;i++) suspends.push(c.suspend(i*.05).then(()=>{update(i);return c.resume()}));
    const buffer=await c.startRendering();
    await Promise.all(suspends);
    const l=buffer.getChannelData(0),r=buffer.getChannelData(1);
    let peak=0,energy=0;
    const pcm=new Int16Array(l.length*2);
    for(let i=0;i<l.length;i++){
      peak=Math.max(peak,Math.abs(l[i]),Math.abs(r[i]));
      energy+=l[i]**2+r[i]**2;
      pcm[i*2]=l[i]*32767;pcm[i*2+1]=r[i]*32767;
    }
    const raw=new Uint8Array(pcm.buffer);
    let bytes='';
    for(let i=0;i<raw.length;i+=32768)bytes+=String.fromCharCode(...raw.subarray(i,i+32768));
    window.pcm=btoa(bytes);
    return {peak,energy,clicks,glasses,steps,sent};
  });
  ok('braking, crossing steps and tea with live spatial mix',report.peak<1 && report.energy>2 && report.steps>5 && report.clicks===1 && report.glasses===2 && report.sent===3,JSON.stringify(report));
  if(out) await writeFile(out+'/street.pcm',Buffer.from(await p.evaluate(()=>window.pcm),'base64'));
  await p.close();
};
if(only.includes('passing')) jobs.passing=async()=>{
  const p=await browser.newPage();
  await p.route('**/src/main.js',r=>r.fulfill({contentType:'text/javascript',body:''}));
  await p.goto(url);
  const runs=await p.evaluate(async()=>{
    const {Life}=await import('./src/life.js');
    return [30,60].flatMap(hz=>[-1,1].flatMap(side=>[false,true].flatMap(wall=>[true,false].map(ring=>{
      const bike={x:wall?-.65*side:0,z:0,yaw:0,v:5};
      const walker={X:side*.25,Z:-5,dx:0,dz:-1,yaw:0,link:0,from:0,s:0,len:55,
        pace:1.24,ph:.21,size:1,who:0,look:0,gaze:0,keep:side*.25,paid:true};
      const life=Object.assign(Object.create(Life.prototype),{
        time:{value:0},people:[walker],cell:new Map(),footways:new Map(),news:[],
        city:{roof:()=>0,clearance:x=>wall?.85-side*x:.34,walks:{over:[false],pts:[0,-5]}},cast:[{p:{stride:1.3}}],show(){}
      });
      if(ring) life.ring(bike);
      let extent=0, walked=0;
      let closest=10, glance=0, stepped=0, jumped=false, eyesFirst=false, turn=0;
      for(let i=0;i<4*hz;i++) {
        life.time.value=i/hz;
        const x=walker.X,z=walker.Z;
        life.walk(walker,1/hz,bike,bike,ring && i===0,false,0,-1);
        extent=Math.max(extent,side*walker.X);
        const ds=Math.hypot(walker.X-x,walker.Z-z);
        if(ds>.12/hz) walked+=ds;
        closest=Math.min(closest,Math.hypot(walker.X-bike.x,walker.Z-bike.z));
        eyesFirst ||= Math.abs(walker.gaze)>3 && Math.abs(walker.look)<.35;
        if(i/hz<1) stepped=Math.max(stepped,side*walker.X);
        turn=Math.max(turn,side*walker.yaw);
        glance=Math.max(glance,Math.abs(walker.look));
        jumped ||= walker.hop>0;
        bike.z-=bike.v/hz;
      }
      return {hz,side,ring,wall,extent,drift:Math.abs((walker.ph-.21)*1.3-walked),closest,stepped,glance,jumped,eyesFirst,turn,resumed:Math.abs(walker.yaw)<.04 &&Math.abs(walker.X-side*.25)<.04 &&
        Math.abs(walker.look)<.02 && walker.s>4.8 && walker.Z>bike.z};
    }))));
  });
  ok('moving rider passes on either side at 30 and 60 Hz',runs.filter(t=>!t.wall && t.ring).every(t=>
    t.closest>.85 && t.stepped>.68 && t.glance>.4 && t.turn>.25 && t.eyesFirst && !t.jumped && t.resumed),JSON.stringify(runs.filter(t=>!t.wall && t.ring)));
  ok('wall clearance and walk distance during narrow passes',runs.every(t=>t.drift<1e-6 &&
    (!t.wall || t.extent<=.53001 && t.extent>.35 && t.closest>.85 && t.resumed && !t.jumped)),
    JSON.stringify(runs.filter(t=>t.wall && t.ring)));
  ok('unannounced passes clear the walker without a false bell response',runs.filter(t=>!t.ring).every(t=>
    t.closest>.85 && t.glance===0 && t.extent>.35 && !t.jumped && t.resumed),JSON.stringify(runs.filter(t=>!t.ring)));
  await p.close();
};
// Close-up animation review using the same rig, expression shader and first
// three Darija takes as a ride. Optional output is a 25 fps sequence.
if (only.includes('dialogue')) jobs.dialogue=async()=>{
  const {writeFile}=await import('node:fs/promises');
  const p=await browser.newPage();
  await p.route('**/src/main.js',r=>r.fulfill({contentType:'text/javascript',body:''}));
  p.on('console',m=>{if(m.type()==='error')ok('no dialogue shader errors',false,m.text().slice(-800))});
  await p.goto(url);
  await p.evaluate(async()=>{
    const T=await import('three'),{Crowd,loadPerson}=await import('./src/people.js');
    const {speechMotion}=await import('./src/soundscape.js'),{takes}=await import('./src/conversations.js');
    const c=new OfflineAudioContext(1,1,24000);
    const audio=await c.decodeAudioData(await (await fetch('./assets/audio/neighbours.mp3')).arrayBuffer());
    const clock={currentTime:0};
    const clips=takes.slice(0,3).map(([start,duration],i)=>({
      start,end:start+duration,mouth:speechMotion(audio,start,duration,clock,start)
    }));
    const scene=new T.Scene(),camera=new T.OrthographicCamera(-.49,.49,.276,-.276,.01,8);
    camera.position.z=3;
    const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
    r.setSize(768,432);
    r.setClearColor(0xe4dbce);
    scene.add(new T.HemisphereLight(0xfffaff,0xffddbe,1.66));
    const key=new T.DirectionalLight(0xfff2dc,2.1);
    key.position.set(1,2,2);
    scene.add(key);
    const people=await Promise.all(['nadia','imane'].map(loadPerson));
    const actors=people.map((p,i)=>{
      const cast=new Crowd(p,1), id=p.bones.indexOf('head'), k=(p.bones.length*(p.frames+6)+id)*12;
      const anim=i?p.anim:p.variant.anim;
      const at=[0,1,2].map(n=>p.joints[id].reduce((v,x,j)=>v+x*anim[k+4*n+j],anim[k+4*n+3]));
      const sign=i?1:-1;
      const matrix=new T.Matrix4().makeTranslation(.207*sign,-.023,0)
        .multiply(new T.Matrix4().makeRotationY(Math.PI-.70*sign))
        .multiply(new T.Matrix4().makeTranslation(...at.map(x=>-x)));
      const actor={face:i?8:3,who:i?6:2,size:1};
      const color=new T.Color(i?'#6d2f24':'#355d5e');
      scene.add(cast.meshes[0]);
      return {actor,cast,matrix,color,sign};
    });
    window.frame=t=>{
      clock.currentTime=t;
      const active=clips.findIndex(q=>t>=q.start && t<q.end);
      actors.forEach(({actor,cast,matrix,color,sign},i)=>{
        actor.gaze=sign*5;
        actor.look=sign*(.16+.065*Math.sin(t*2.7+actor.face));
        actor.mouth=active%2===i?clips[active].mouth:null;
        actor.listener=active>=0 && !actor.mouth?clips[active].end-t:0;
        actor.listenFor=active>=0?clips[active].end-clips[active].start:0;
        cast.begin();
        cast.add(0,matrix,.2,1,color,6,false,actor,t);
        cast.end();
      });
      r.render(scene,camera);
      return r.domElement.toDataURL('image/png').split(',')[1];
    };
  });
  const frames=out?151:4;
  for(let i=0;i<frames;i++) {
    const png=await p.evaluate(t=>window.frame(t),i/25);
    if(out) await writeFile(out+'/frame'+String(i).padStart(3,'0')+'.png',Buffer.from(png,'base64'));
  }
  ok('two seated speakers rendered with decoded Darija',true,frames);
  await p.close();
};
if (only.includes('course')) jobs.course = async () => {
    const p = await fast();
    await p.evaluate(() => { ride.act.set('game',true); ride.act.start('ride'); ride.act.menu(); });
    await p.click('[data-a=brief]');
    if (out) await p.screenshot({path:out+'/cup.png'});
    const repeat = Number(process.env.HARBOUR_TRIALS || 0);
    for (const id of repeat ? Array(repeat).fill('harbour') : ['market','harbour','gardens']) {
    // The test drives frames manually. Dispatch the two DOM clicks without
    // waiting for animation frames from the software compositor between courses.
    await p.evaluate(id => {
      document.querySelector('[data-course='+id+']').click();
      document.querySelector('[data-a=startRun]').click();
    }, id);
    const drive = await p.evaluate(() => {
      const { state, act, G, step } = ride, b = G.bike;

      const pad = { connected: true, axes: [0], buttons: Array.from({length: 10}, () => ({ value: 0 })) };
      Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [pad] });
      const log = [], sectors = [];
      let sectorTime=0, sectorStart=0, slowest=0, time=0, penalty=0;
      let ticks = 0, stage = 0, blocked = 0, recoveries = 0, last = Infinity, stale = 0;
      ride.set.flow = false;
      // Allow a cautious 2 m/s pace through the longest route, including traffic stops.
      for(let t = 0; t < 22500 && state().run; t++) {
        ticks++;
        const { run, route } = state(), q = route.project(b.x, b.z);
        if(stage !== run.stage) {
          stage=run.stage;
          log.push({ stage, metres: Math.round(route.length), start: [b.x,b.z], end:[state().target.x,state().target.z] });
        }
        time=run.time/1000; penalty=run.penalty/1000;
        if (q.s < sectorStart-40 || q.s-sectorStart>=100) {
          const duration=ticks/25-sectorTime;
          if (q.s>sectorStart) {
            slowest=Math.max(slowest,duration);
            sectors.push([stage,Math.round(q.s),Math.round(duration)]);
          }
          sectorStart=q.s; sectorTime=ticks/25;
        }
        const remaining = route.length - q.s;
        if (remaining < last - 2 || last < remaining - 60) { last=remaining; stale=0; }
        if (++stale > 230 || blocked>100) {
          if (recoveries++ >= 3) break;
          act.menu();
          document.querySelector('[data-a=street]').click();
          if (!state().run) throw Error('recovery lost the race');
          stale=blocked=0; last=Infinity;
        }
        const ahead = route.at(q.s+3.4+b.v*.55);
        const turn = Math.atan2(ahead.x - b.x, b.z - ahead.z)-b.yaw;
        const angle = Math.atan2(Math.sin(turn),Math.cos(turn));
        pad.axes[0]=Math.max(-1,Math.min(1,angle*2.7));
        const speed = 6.4 - Math.min(4.5, Math.abs(angle)*6);
        pad.buttons[7].value = b.v < speed ? 1 : 0;
        pad.buttons[6].value = b.v > speed+.7 ? .75 : 0;
        step(1/25,t*40);
        if (b.v < .3) blocked++; else blocked = 0;
        if (blocked===15) act.bell();
      }
      delete navigator.getGamepads;
      return {log, recoveries, seconds:ticks/25, time, penalty, slowest, sectors, finished:!state().run, last:[b.x,b.z],dist:b.dist};
    });
    ok('ride the full course with steering and pedals '+id, drive.finished && drive.log.length === 2, JSON.stringify(drive));
    await p.evaluate(() => ride.act.brief());
    }
    await p.close();
};

// Explicit opt-in. The normal browser test harness uses software rendering.
if (only.includes('benchmark')) jobs.benchmark = async () => {
  const p = await page({ viewport: { width: 896, height: 512 } }, true);
  await p.click('[data-mode=ride]');
  const seconds = Number(process.env.SCENE_SECONDS || 30);
  console.log('GPU', await p.evaluate(() => {
    const gl = ride.G.renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  }));
  for (const name of ['market', 'boulevard', 'night']) {
    const from = await p.evaluate(([x, z, yaw, hour]) => {
      ride.act.jump('market');
      ride.act.hour(hour);
      ride.set.flow = false;
      Object.assign(ride.G.bike, { x, z, yaw, v:5 });
      ride.aim('globe');
      ride.resetPerf();
      return ride.G.bike.dist;
    }, views[name]);
    await p.waitForTimeout(seconds * 1000);
    await p.waitForFunction(() => ride.perf().frames >= 3, null, { polling: 500, timeout: 150000 });
    const r = await p.evaluate(() => ({ ...ride.perf(), ...ride.info(), distance: ride.G.bike.dist }));
    ok(name + ' live frame sample', r.frames > 0 && r.p95 > 0 && r.distance > from, JSON.stringify(r));
  }
  const download = p.waitForEvent('download');
  await p.evaluate(() => {
    ride.act.menu();
    document.querySelector('[data-a=exportPerf]').click();
  });
  const file = await download;
  const report = JSON.parse(await readFile(await file.path(), 'utf8'));
  ok('local frame report includes moving samples without position or trace', report.frames>0 &&
    report.scenes.night.frames>0 && report.width>0 && !('trace' in report) && !('x' in report));
  await p.close();
};
if(only.includes('talkCity')) jobs.talkCity=async()=>{
  const p=await browser.newPage();
  await p.goto(url+'src/audio.js');
  const r=await p.evaluate(async()=>{
    const {Audio}=await import('./audio.js'), {localTalk}=await import('./local-talk.js');
    const {Conversations}=await import('./conversations.js');
    const c=new OfflineAudioContext(2,24000*6,24000),audio=new Audio();
    audio.build(c);
    const s=audio.street;
    await s.ready;
    let valid=0,bytes=0;
    for(const [name,roles,cues] of localTalk) {
      const buf=await s.exchange(name);
      if(!buf || Math.abs(buf.duration-cues[1][0]-cues[1][1])>.06)throw Error(name);
      bytes=Math.max(bytes,buf.length*4*buf.numberOfChannels);
      for(const [time,length,ar,en,fr] of cues) {
        const samples=buf.getChannelData(0).subarray(time*buf.sampleRate,(time+length)*buf.sampleRate);
        if(ar&&en&&fr&&samples.some(v=>Math.abs(v)>.04))valid++;
      }
    }
    const pair=Object.assign([{X:2,Z:0,f:true,here:true},{X:3,Z:0,f:true,here:true}],{distance:2});
    const scene={h:{audio,set:{lang:'fr'},G:{bike:{x:0,z:0,yaw:0},sky:{hour:16},life:{pairs:[pair]}}},bubble(){}};
    const chat=new Conversations();
    chat.recent.set('yassine',50);
    chat.update(scene);
    const start=performance.now();
    while(!chat.scene?.clip && performance.now()-start<3000)await new Promise(r=>setTimeout(r,20));
    const checks=[];
    for(const when of [.5,3.8])checks.push(c.suspend(when).then(()=>{
      chat.update(scene);
      const n=s.voice?.person;
      checks.push(pair.indexOf(n));
      return c.resume();
    }));
    const mix=await c.startRendering();
    return {valid,bytes,turns:checks.slice(2),heard:mix.getChannelData(1).some(v=>Math.abs(v)>.005)};
  });
  ok('44 voiced lines, trilingual cues and two speakers using a streamed scene',r.valid===44 && r.turns.join()==='0,1' && r.heard && r.bytes<400000,JSON.stringify(r));
  await p.close();
};
if(only.includes('handoff')) jobs.handoff=async()=>{
  const p=await fast({viewport:{width:872,height:490}});
  await p.click('[data-mode=ride]');
  const r=await p.evaluate(async()=>{
    const {G,act,step,draw}=ride,{life,city,bike,cam}=G;
    const {startDelivery,rideDelivery}=await import('./src/couriers.js');
    const {customerStep}=await import('./src/curbside.js');
    act.jump('market');
    act.hour(16);
    for(let i=0;i<20;i++)step(.03,i*30);
    const c=life.mopeds.find(o=>o.delivery && !o.off);
    const q=life.people.find(o=>!o.off && !o.order && !o.carry);
    const results=[];
    if(!c||!q)return {results};
    // Keep the actual market pavement, tram network and parked obstacles.
    life.people=[q];life.cars=[];life.mopeds=[c];
    for(const [id,link,X,Z] of [[8799,37935,724.6434,-174.3119],[8815,38040,759.748,-183.3378],[8528,36140,634.754,-180.279]]) {
      Object.assign(c,{off:false,edge:city.edges[id],dir:1,s:6,v:9,next:null});
      startDelivery(c);
      Object.assign(q,{off:false,link,X,Z,order:null,carry:false,wave:0,notice:0,wait:0});
      Object.assign(bike,{x:X+8*c.dx,z:Z+8*c.dz,v:0});
      const stages=new Set();
      for(let tick=0;tick<450;tick++) {
        rideDelivery(life,c,bike,.03,true);
        if(!c.drop)break;
        stages.add(c.drop.stage);
        if(q.order)customerStep(life,q,bike,.03);
        if(c.drop.stage==='pass' && c.drop.clock>.72)break;
      }
      results.push({id,stages:[...stages],v:c.v});
      if(c.drop?.stage!=='pass')continue;
      bike.group.visible=false;
      life.lastX=bike.x;life.lastZ=bike.z;
      const x=(c.X+q.X)/2,z=(c.Z+q.Z)/2;
      cam.position.set(x+2.55*c.dx-.72*c.dz,1.46,z+2.55*c.dz+.72*c.dx);
      cam.lookAt(x,1.03,z);
      life.sees(Math.atan2(x-cam.position.x,cam.position.z-z),1.2);
      life.update(.02,bike,1000,false,cam.position);
      draw();
      const cast=life.cast[c.who]||life.cast[0], [grip,hand]=cast.grips;
      const arm=Math.hypot(...hand.map((v,i)=>v-grip[i]));
      const reaching=cast.meshes.some(m=>Array.from({length:m.count},(_,i)=>m.userData.w.getZ(i)).some(p=>p>9.9));
      return {results,boxes:life.cargo.count,bags:life.bags.count,take:c.drop?.take,arm,reaching};
    }
    return {results};
  });
  ok('courier reaches at least 12 cm while sharing the handle',r.reaching && r.arm>.12,JSON.stringify(r));
  ok('market handoff rendered with courier box and bag in transit',r.boxes>0 && r.bags>0 && r.take>0 && r.take<1,JSON.stringify(r));
  if(out)await p.screenshot({path:out+'/handoff.png',timeout:150000});
  await p.close();
};
if(only.includes('courierVisit')) jobs.courierVisit=async()=>{
  const p=await fast();
  await p.click('[data-mode=ride]');
  const r=await p.evaluate(async()=>{
    const {G,act,step,draw}=ride;
    act.jump('market');
    act.hour(16);
    for(let i=0;i<60;i++)step(.03,i*30);
    const q=G.life.mopeds.filter(c=>c.delivery && !c.off).sort((a,b)=>Math.hypot(a.X-G.bike.x,a.Z-G.bike.z)-Math.hypot(b.X-G.bike.x,b.Z-G.bike.z))[0];
    if(!q)return {};
    const {X,Z,dx,dz}=q;
    G.bike.x=X-dx*5;G.bike.z=Z-dz*5; G.bike.yaw=q.yaw;
    step(.01,1800);
    G.bike.group.visible=false;
    G.cam.position.set(q.X-q.dx*3-q.dz*2,1.52,q.Z-q.dz*3+q.dx*2);
    G.cam.lookAt(q.X,.94,q.Z);
    G.life.sees(q.yaw,1.2);
    G.life.update(.01,G.bike,1000,false,G.cam.position);
    draw();
    return {boxes:G.life.cargo.count,moving:q.v,active:G.life.mopeds.filter(c=>c.delivery&&!c.off).length};
  });
  ok('courier with insulated box in the market traffic',r.boxes>0 && r.active>0,JSON.stringify(r));
  if(out)await p.screenshot({path:out+'/courier.png',timeout:150000});
  await p.close();
};
if(only.includes('travel')) jobs.travel=async()=>{
  const p=await page({viewport:{width:740,height:420},isMobile:true,hasTouch:true},false);
  await p.evaluate(()=>ride.level(0));
  await p.click('[data-mode=ride]');
  const starts=await p.evaluate(()=>{
    ride.act.hour(16); ride.act.set('flow',false);ride.act.set('clearView',true);
    const b=ride.G.bike;
    return {x:b.x,z:b.z,yaw:b.yaw};
  });
  for(const kind of ['motorbike','skateboard','carrossa','bicycle']){
    await p.evaluate(()=>ride.act.menu());
    const hidden=!(await p.locator('[data-ride=carrossa]').isVisible());
    if(kind==='motorbike')ok('cart kept inside settings and three direct choices',hidden && await p.locator('.rides button').count()===3);
    if(out && kind==='motorbike')await p.screenshot({path:out+'/menu.png',timeout:150000});
    if(kind==='carrossa' && hidden)await p.click('.menu summary');
    await p.click('[data-ride='+kind+']');
    const label=await p.locator('.p-go small').innerText();
    ok('touch control reflects '+kind,label===({motorbike:'Throttle',skateboard:'Push',carrossa:'Walk',bicycle:'Pedal'})[kind],label);
    const info=await p.evaluate(({kind,starts})=>{
      const {G,act,step}=ride,b=G.bike;
      act.set('cam','third');
      Object.assign(b,starts);
      const old=b.dist;
      dispatchEvent(new KeyboardEvent('keydown',{code:'ArrowUp',key:'ArrowUp'}));
      for(let i=0;i<60;i++)step(.025,i*25);
      dispatchEvent(new KeyboardEvent('keyup',{code:'ArrowUp',key:'ArrowUp'}));
      const speed=b.v, distance=b.dist-old;
      let good=true;
      b.group.updateMatrixWorld(true);
      b.group.traverseVisible(q=>{if(!q.matrixWorld.elements.every(Number.isFinite))good=false;});
      return {good,vehicle:b.vehicle,speed,distance,rider:b.rider.group.visible,stored:JSON.parse(localStorage.getItem('casa.settings')).vehicle,
        visible:b.body.children.filter(o=>o.visible).length};
    },{kind,starts});
    ok('mode change and propulsion '+kind,info.good && info.stored===kind && info.vehicle===kind && info.distance>.5 && info.speed>.5 && info.rider===(kind!=='carrossa'),JSON.stringify(info));
    if(out)for(const cam of kind==='bicycle'?['third']:['third','first']){
      await p.evaluate(cam=>{ride.act.set('cam',cam);ride.step(.01,1650);ride.draw()},cam);
      await p.screenshot({path:out+'/'+kind+'-'+cam+'.png',timeout:120000});
    }
    const v=await p.evaluate(()=>{
      const {G,step}=ride,b=G.bike;
      dispatchEvent(new KeyboardEvent('keydown',{code:'ArrowDown',key:'ArrowDown'}));
      for(let i=0;i<100;i++)step(.025,1700+i*25);
      dispatchEvent(new KeyboardEvent('keyup',{code:'ArrowDown',key:'ArrowDown'}));
      return b.v;
    });
    ok('brake holds '+kind,v===0,String(v));
  }
  await p.close();
};
if(only.includes('cabin')) jobs.cabin=async()=>{
  const p=await browser.newPage({viewport:{width:1080,height:480}});
  await p.route('**/src/main.js',r=>r.fulfill({contentType:'text/javascript',body:''}));
  p.on('console',m=>{ if(m.type()==='error')ok('no driver shader errors',false,m.text().slice(-800)) });
  await p.goto(url);
  const r=await p.evaluate(async()=>{
    const T=await import('three'),{carsReady,carShape,carMat}=await import('./src/cars.js');
    const {loadPerson}=await import('./src/people.js');
    const [,{atlas}]=await Promise.all([carsReady,loadPerson('karim')]);
    const renderer=new T.WebGLRenderer({preserveDrawingBuffer:true,antialias:true});
    renderer.setSize(1080,480);
    renderer.toneMapping=T.AgXToneMapping;
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(16,360/480,.05,30);
    scene.add(new T.HemisphereLight(0xc6d0dc,0xd8bd98,2.1));
    const key=new T.DirectionalLight(0xfff5e4,3);
    key.position.set(.56,.82,-.39);scene.add(key);
    let valid=true;
    for(const shape of ['sedan','box','hatch','lodgy','van','suv']){
      const g=carShape(shape),park=carShape(shape,0,'',true);
      valid &&=g.userData.who>0 && park.groups[0].start===g.userData.who && g.groups[1].start===park.groups[1].start
        && g.index.array.every(i=>i<g.attributes.position.count) && g.attributes.position.array.every(Number.isFinite);
    }
    const geo=carShape('sedan',0,'petit'),mat=carMat(geo,{value:0},true,{drivers:atlas});
    const spin=new T.InstancedBufferAttribute(new Float32Array(4),4);
    geo.setAttribute('aSpin',spin);
    const car=new T.InstancedMesh(geo,mat,1);
    car.setColorAt(0,new T.Color('#b01e1b'));scene.add(car);
    camera.position.set(-.36,1.4,-2.62);camera.lookAt(-.36,1.16,.14);
    renderer.setScissorTest(true);
    for(const [i,t] of [0,.98,-.72].entries()){
      spin.setXYZW(0,0,0,5,t);spin.needsUpdate=true;
      renderer.setViewport(i*360,0,360,480);renderer.setScissor(i*360,0,360,480);
      renderer.render(scene,camera);
    }
    // Compare matched regions of the three views, in top-left pixels.
    // The sleeves must move but the two hands must stay on the wheel.
    const gl=renderer.getContext(), pixels=new Uint8Array(1080*480*4);
    gl.readPixels(0,0,1080,480,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    function motion(x,y,w,h) {
      let diff=0;
      for(let j=y;j<y+h;j++) for(let i=x;i<x+w;i++) {
        const pos=((479-j)*1080+i)*4;
        for(const offset of [360*4,720*4])
          if(Math.abs(pixels[pos]-pixels[pos+offset])>3)diff++;
      }
      return diff/(w*h*2);
    }
    const shoulder=motion(20,271,320,85);
    const grip=Math.max(motion(43,441,39,30),motion(276,441,39,30));
    return {valid,shoulder,grip,triangles:geo.userData.who/3,png:renderer.domElement.toDataURL('image/png').split(',')[1]};
  });
  ok('occupied and parked models agree and driver stays under 2680 triangles',r.valid && r.triangles<=2680,r.triangles);
  ok('shoulders move with the hit and both grips stay planted',r.shoulder>.07 && r.grip<.015,JSON.stringify({shoulder:r.shoulder,grip:r.grip}));
  if(out)await (await import('node:fs/promises')).writeFile(join(out,'cabin.png'),Buffer.from(r.png,'base64'));
  await p.close();
};
// Fixed pose, exposure, grain and simulation time, with and without wall light.
if(only.includes('daylight')) jobs.daylight=async()=>{
  const p=await page({viewport:{width:960,height:540},isMobile:true,hasTouch:true},false);
  try {
    await p.evaluate(()=>ride.level(0));
    await p.click('[data-mode=ride]');
    const {writeFile}=await import('node:fs/promises');
    for(const [name,x,z,yaw,hour] of [['morning',742,-32,2.95,8.5],['evening',100,-700,2.6,17.5]]){
      const r=await p.evaluate(({x,z,yaw,hour})=>{
        const {G,act,step}=ride, {renderer,post,scene,bike}=G;
        act.set('flow',false);act.set('cam','first');act.set('clearView',true);
        act.hour(hour);
        Object.assign(bike,{x,z,yaw,v:0,steer:0,lean:0});
        for(let i=0;i<80;i++)step(.02,20*i);
        ride.draw();
        const materials=new Set();
        scene.traverse(m=>{
          if(m.material) for(const mat of [m.material].flat()) {
            const u=renderer.properties.get(mat).uniforms;
            if(u?.uWallLight)materials.add(u);
          }
        });
        const gl=renderer.getContext();
        const {width:w,height:h}=renderer.domElement;
        function shoot(power){
          for(const u of materials)u.uWallLight.value=power;
          post.mOut.uniforms.uSeed.value=13;
          post.mOut.uniforms.uShut.value=0;
          // Reuse the same sun depth map. The normal ride refreshes it
          // every third Low frame, which adds draws to one side only.
          renderer.shadowMap.needsUpdate=false;
          post.render(scene,G.cam,G.sky);
          const pixels=new Uint8Array(w*h*4);
          gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
          return {pixels,exposure:renderer.toneMappingExposure,info:ride.info(),
            frame:renderer.domElement.toDataURL('image/png').split(',')[1]};
        }
        const off=shoot(0), on=shoot(1);
        let lifted=0,darker=0,peak=0;
        for(let i=0;i<w*h*4;i+=4) {
          const d=on.pixels[i]-off.pixels[i];
          if(d>2)lifted++;
          if(d<-2)darker++;
          peak=Math.max(peak,d);
        }
        return {images:[off.frame,on.frame],materials:materials.size,
          lifted,darker,peak,exposure:on.exposure,info:on.info,offInfo:off.info,
          locked:off.exposure===on.exposure && off.info.calls===on.info.calls &&
            off.info.triangles===on.info.triangles};
      },{x,z,yaw,hour});
      const {images,...details}=r;
      ok(name+' fixed exposure, reflected light in the street, same geometry',
        r.locked && r.materials>10 && r.lifted>1000 && r.darker<500,JSON.stringify(details));
      if(out) for(const [i,image] of images.entries())
        await writeFile(join(out,name+(i?'-on':'-off')+'.png'),Buffer.from(image,'base64'));
    }
  } finally {await p.close()}
};
// Stage a real red taxi on Avenue des Forces Armées Royales. Only initial
// positions are prescribed. Contact, recoil and recovery run through step().
if(only.includes('impacts')) jobs.impacts=async()=>{
  const p=await page({viewport:{width:740,height:420},isMobile:true,hasTouch:true},false);
  try {
    await p.evaluate(()=>ride.level(0));
    await p.click('[data-mode=ride]');
    const baseline=await p.evaluate(async()=>{
      const {G,act,step}=ride, {bike,life,city}=G;
      const {seeded}=await import('./src/city.js');
      const {pick}=await import('./src/props.js');
      act.set('flow',false);act.set('clearView',true);act.hour(16);
      const edge=city.edges[8531], s=edge.len/2, spot=edge.path.at(s);
      if(!edge.one || edge.len<110 || city.clearance(spot.x,spot.z,7)<6)
        throw Error('Avenue fixture no longer clear');
      life.r=seeded(4385);
      Object.assign(bike,{x:spot.x,z:spot.z,yaw:Math.atan2(spot.dx,-spot.dz),v:0});
      act.set('cam','third');
      // Keep ordinary street traffic for the CPU timing baseline.
      const ms=[];
      let now=0;
      for(let i=0;i<510;i++){
        // Drain queued startup work on software WebGL before sampling CPU time.
        if(i===90){
          ride.draw();
          const gl=G.renderer.getContext();
          gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
        }
        const start=performance.now();
        step(.02,now+=20);
        if(i>=90)ms.push(performance.now()-start);
      }
      ms.sort((a,b)=>a-b);
      const traffic=life.cars.filter(c=>!c.off).length;
      // Preserve the city and crowd but isolate the vehicle under test.
      for(const c of [...life.cars,...life.mopeds])c.off=true;
      life.beat=1e6;
      life.on.cars=life.want.cars=life.on.mopeds=life.want.mopeds=0;
      const taxi=life.cars[0];
      Object.assign(taxi,pick(()=>0,true),{half:2.175,id:5});
      const events=[];
      const push=life.news.push;
      life.news.push=function(...items){
        for(const e of items)if(e.k==='crash')events.push(e);
        return push.apply(this,items);
      };
      window.impactFixture={edge,s,spot,taxi,events,now};
      return {road:city.names[edge.name][0],traffic,samples:ms.length,cpuMedianMs:ms[210],
        cpuP95Ms:ms[399],cpuP99Ms:ms[415],startupMs:ride.perf().startupMs};
    });
    console.log('Touch viewport, Low, simulation steps only',JSON.stringify(baseline));
    const trial=async(mode,side,speed,hz,capture=false)=>{
      const r=await p.evaluate(({mode,side,speed,hz,capture})=>{
        const {G,act,step,gaze}=ride, {bike:b,life}=G;
        const fixture=window.impactFixture;
        const {edge,s,spot,taxi:c,events}=fixture;
        const {dx,dz}=spot, dt=1/hz;
        const advance=()=>step(dt,fixture.now+=dt*1000);
        const key=(code,down)=>dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,key:code}));
        act.release();
        ride.play.spill.length=0;
        act.set('vehicle',mode);
        act.set('cam','third');
        const yaw=Math.atan2(dx,-dz)-(side||1)*Math.PI/2;
        // Front impact into a stationary car, or an approaching bumper from
        // either side. Allow extra room for the animal leading the carrossa.
        const offset=side ? .18 : mode==='carrossa'?4.05:2.45;
        const x=spot.x-Math.sin(yaw)*offset,z=spot.z+Math.cos(yaw)*offset;
        Object.assign(b,{x,z,yaw,v:0,steer:0,lean:0,slide:0,skid:0,h:0,vh:0,bump:0});
        Object.assign(gaze,{yaw:side?-.57*side:-.68,up:0,hold:3});
        for(let i=0;i<Math.ceil(.55*hz);i++)advance();
        const distance=side?3.9:0, carSpeed=side?speed:0;
        Object.assign(c,{off:false,edge,dir:1,s:s-distance+carSpeed*.20,
          X:spot.x-distance*dx,Z:spot.z-distance*dz,yaw:Math.atan2(dx,-dz),
          dx,dz,mx:carSpeed*dx,mz:carSpeed*dz,v:carSpeed,car:true,spin:0,
          hc:0,cl:0,plan:null,braking:0,ghost:0,wait:0,stuck:0,long:0,
          reaction:0,dodge:0,dg:0,impactBrake:side?0:1.6});
        life.on.cars=life.want.cars=1;
        b.v=side?1.6:speed;
        events.length=0;
        const start={x:c.X,z:c.Z};
        for(let i=0;i<hz && !events.length;i++)advance();
        const e=events[0], hitSpeed=b.v;
        const carTravel=Math.hypot(c.X-start.x,c.Z-start.z);
        let valid=true;
        for(let i=0;i<Math.round(.29*hz);i++)advance();
        b.group.updateMatrixWorld(true);
        b.group.traverseVisible(o=>{if(!o.matrixWorld.elements.every(Number.isFinite))valid=false});
        const visible=life.fleet.taxi.some(m=>m.visible && m.count);
        const reaction=b.impact && {power:b.impact.power,side:b.impact.side,fore:b.impact.fore,brace:b.impact.brace,bank:b.impact.bank,support:b.impact.support};
        // The taxi follows the same one-way lane while the rider turns 180°.
        // Resolve displacement against the rider's original right axis.
        const lateral=(b.x-x)*Math.cos(yaw)+(b.z-z)*Math.sin(yaw);

        let png,render,cabin;
        if(capture && e) {
          const begin=performance.now();
          ride.draw();
          png=G.renderer.domElement.toDataURL('image/png').split(',')[1];
          render={...ride.info(),drawAndReadbackMs:Math.round(performance.now()-begin)};
          if(mode==='bicycle') {
            const {cam,renderer}=G;
            const eye=cam.position.clone(),pose=cam.quaternion.clone(),fov=cam.fov;
            const targetX=c.X-.36*Math.cos(c.yaw),targetZ=c.Z-.36*Math.sin(c.yaw);
            cam.position.set(targetX+2.6*dx,1.42,targetZ+2.6*dz);
            cam.lookAt(targetX,1.20,targetZ);
            cam.fov=17;cam.updateProjectionMatrix();cam.updateMatrixWorld();
            ride.draw();
            cabin=renderer.domElement.toDataURL('image/png').split(',')[1];
            cam.position.copy(eye);cam.quaternion.copy(pose);cam.fov=fov;
            cam.updateProjectionMatrix();cam.updateMatrixWorld();
          }
        }
        for(let i=0;i<Math.round(.42*hz);i++)advance();
        // Clear only the obstacle for an unobstructed steering check. Keep all
        // velocities and impact state from the collision through the recovery.
        c.off=true;
        life.on.cars=life.want.cars=0;
        for(let i=0;i<Math.ceil(1.6*hz);i++)advance();
        const settled=!b.impact && !b.impactMotion;
        const before={x:b.x,z:b.z,yaw:b.yaw};
        key('ArrowUp',true); key('ArrowRight',true);
        for(let i=0;i<hz;i++)advance();
        key('ArrowUp',false); key('ArrowRight',false);
        const moved=Math.hypot(b.x-before.x,b.z-before.z);
        const turned=Math.atan2(Math.sin(b.yaw-before.yaw),Math.cos(b.yaw-before.yaw));
        return {mode,side,speed,hz,count:events.length,event:e && {v:e.v,side:e.side,fore:e.fore,kind:e.kind},
          hitSpeed,carTravel,valid,visible,reaction,lateral,settled,moved,turned,after:b.v,png,cabin,render};
      },{mode,side,speed,hz,capture:capture && !!out});
      const {png,cabin,...info}=r;
      if(png) {
        const {writeFile}=await import('node:fs/promises');
        await writeFile(join(out,'impact-'+mode+'.png'),Buffer.from(png,'base64'));
        if(cabin)await writeFile(join(out,'driver.png'),Buffer.from(cabin,'base64'));
      }
      ok(mode+' taxi contact '+(side>0?'from left':side<0?'from right':'front')+' '+speed+' m/s',
        r.count===1 && r.event?.kind==='car' && r.event.v>2 && r.valid && r.reaction?.power>0 &&
        r.visible && (side ? r.carTravel>.2 : Math.abs(r.hitSpeed)<speed*.8),JSON.stringify(info));
      ok(mode+' rider settles and regains drive and steering at '+hz+' Hz',
        r.settled && r.after>.25 && r.moved>.25 && r.turned>.015);
      return r;
    };
    for(const mode of ['bicycle','skateboard','motorbike','carrossa']){
      const fast=await trial(mode,0,mode==='carrossa'?4.6:mode==='motorbike'?12:8,60);
      const left=await trial(mode,1,11,60,true);
      const right=await trial(mode,-1,11,30);
      ok(mode+' mirrored taxi contacts reverse lateral recoil',
        left.event?.side>0 && right.event?.side<0 && left.lateral>.025 && right.lateral<-.025 &&
        Math.abs(left.lateral+right.lateral)<.3*left.lateral &&
        left.reaction?.side>0 && right.reaction?.side<0 && fast.event?.fore<0);
      if(mode==='bicycle'||mode==='motorbike') {
        ok(mode+' catches the fall on the correct side',
          left.reaction?.bank>.06 && right.reaction?.bank<-.06 &&
          left.reaction?.support===1 && right.reaction?.support===-1);
      }
      if(mode==='bicycle'){
        const slow=await trial(mode,0,3.8,60);
        ok('a faster bicycle impact produces a stronger reaction',
          slow.event?.v<fast.event?.v && slow.reaction?.power<fast.reaction?.power);
      }
    }
  } finally { await p.close(); }
};
if(only.includes('travelAudio')) jobs.travelAudio=async()=>{
  const p=await browser.newPage();
  await p.goto(url+'src/audio.js');
  const r=await p.evaluate(async()=>{
    const {Audio}=await import('./audio.js'), {Conversations}=await import('./conversations.js');
    const rate=24000,c=new OfflineAudioContext(2,rate*18,rate),audio=new Audio();
    audio.build(c);
    const s=audio.street;
    await s.ready;
    await s.loadRain();
    const l=s.locations;
    await l.prepare('market3');await l.prepare('market4');
    const base=s.pcmBytes,clip=await s.exchange('supper');
    const release=s.retain(clip),release2=s.retain(clip);
    const delta=s.pcmBytes-base;
    release();release2();
    const countOnce=delta===clip.length*clip.numberOfChannels*4 && s.pcmBytes===base;
    const chat=new Conversations();
    chat.recent.set('yassine',90);
    const pair=Object.assign([{X:2,Z:0,f:true,here:true},{X:3,Z:0,f:true,here:true}],{distance:2});
    const bike={x:0,z:0,yaw:0};
    const scene={h:{audio,set:{lang:'fr'},G:{bike,sky:{hour:16},life:{pairs:[pair]}}},bubble(){}};
    chat.update(scene);
    const request=chat.scene.request;
    bike.x=50;
    chat.update(scene);
    const aborted=request.signal.aborted;
    const views=['motorbike','skateboard','carrossa','bicycle'];
    const rider={model:{group:{userData:{phase:0,trot:0}}}};
    const w={rider,live:true};
    let size=0;
    async function tick(i){
      const time=i*.05;
      rider.vehicle=views[Math.min(3,Math.floor(time/5.5))];
      const gas=Math.min(1,(time%5.5)*.8,Math.max(0,5.5-time%5.5));
      Object.assign(rider,{throttle:gas,v:gas*6,rpm:.82+gas,kickCount:Math.floor(time),kickWeight:.8});
      Object.assign(rider.model.group.userData,{phase:time%1,trot:0});
      w.v=rider.v;
      s.travel(rider);
      if(s.personal)await s.personal.ready;
      s.vehicleSound(w);
      size=Math.max(size,s.pcmBytes);
    }
    await tick(0);
    for(let i=1;i<360;i++)c.suspend(i*.05).then(async()=>{try{await tick(i)}finally{await c.resume()}});
    const buffer=await c.startRendering();
    const a=buffer.getChannelData(0);
    const levels=views.map((v,i)=>a.subarray(5.5*i*rate+rate*.4,5.5*(i+1)*rate).reduce((t,v)=>t+v*v,0));
    const bytes=new Uint8Array(new Int16Array(a.map(v=>Math.max(-1,Math.min(v,1))*32767)).buffer);
    let pcm='';
    for(let i=0;i<bytes.length;i+=32000)pcm+=String.fromCharCode(...bytes.subarray(i,i+32000));
    window.modesPCM=btoa(pcm);
    return {levels,aborted,countOnce,size,base,after:s.pcmBytes};
  });
  ok('throttle, wheel buzz and hoofbeats stop on switching back to cycling',
    r.levels.slice(0,3).every(n=>n>1) && r.levels[3]<.001,JSON.stringify(r));
  ok('mode changes with rain and both market beds stay within 45 MiB',r.size<45*1048576);
  ok('one dialogue buffer, stale fetch aborted, mode memory released',r.countOnce&&r.aborted&&r.after===r.base);
  if(out) {
    const {writeFile}=await import('node:fs/promises');
    await writeFile(out+'/modes.pcm',Buffer.from(await p.evaluate(()=>window.modesPCM),'base64'));
  }
  await p.close();
};
const names = only.length ? only : [...Object.keys(jobs), ...(out ? Object.keys(views) : [])], queue = names.filter(n => jobs[n]).map(n => jobs[n]), vs = names.filter(n => views[n]); if (vs.length) for (let k = 0; k < 2; k++) { const l = vs.filter((_, i) => i % 2 === k); if (l.length) queue.push(() => view(l)); }
await Promise.all([0, 1, 2].map(async () => { while (queue.length) await queue.shift()().catch(e => ok('finished', false, e.message.slice(0, 300))); })); await browser.close(); srv.close(); process.exit(bad ? 1 : 0);
