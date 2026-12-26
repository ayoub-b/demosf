// Render street-lit faces from game meshes. Pass an output directory, set MOBILE=1 for touch.
import { createServer } from 'node:http'; import { readFile } from 'node:fs/promises'; import { createRequire } from 'node:module'; import { extname, join, normalize } from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright'), root = fileURLToPath(new URL('..', import.meta.url)), out = process.argv[2], types = { '.mp3': 'audio/mpeg', '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
const srv = createServer(async (q, r) => { try { const p = normalize(decodeURIComponent(q.url.split('?')[0])); const b = await readFile(join(root, p.endsWith('/') ? p + 'index.html' : p)); r.writeHead(200, { 'content-type': types[extname(p)] || (p.endsWith('/') ? 'text/html' : 'application/octet-stream') }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(0); const url = `http://localhost:${srv.address().port}/`;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: process.env.NATIVE_GPU ? ['--enable-pinch'] : ['--enable-pinch', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); let bad = 0; const ok = (n, v, x = '') => { console.log(v ? 'ok  ' : 'FAIL', n, x); if (!v) bad++; };
try {
  const mobile=!!process.env.MOBILE, width=1280,height=800;
  const p=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile});
  await p.route('**/src/main.js',r=>r.fulfill({contentType:'text/javascript',body:''}));
  p.on('console',m=>{ if (m.type()==='error') ok('no character shader errors',false,m.text().slice(-800)) });
  p.on('pageerror',e=>ok('no crash',false,e.message));
  await p.goto(url);
  const views=await p.evaluate(async({width,height})=>{
    const T=await import('three'), {Crowd,loadPerson}=await import('./src/people.js');
    const {men,women}=await import('./src/faces.js');
    document.body.replaceChildren();
    const names=['karim','khadija','nadia','youssef','salma','driss','imane','hassan'];
    const people=await Promise.all(names.map(loadPerson));
    const camera=new T.OrthographicCamera(-.164,.164,.205,-.205,.01,8);
    camera.position.z=3;
    const scene=new T.Scene(), renderer=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});
    renderer.setSize(width,height);
    renderer.toneMapping=T.AgXToneMapping;
    renderer.toneMappingExposure=.76;
    document.body.append(renderer.domElement);
    renderer.setClearColor(0xa6a7a7);
    scene.add(new T.HemisphereLight(0xc6d0dc,0xd8bd98,1.60));
    const key=new T.DirectionalLight(0xfff5e4,6.4);
    key.position.set(.56,.82,.39); scene.add(key);
    const palette=['#30776b','#ae6b63','#db9637','#365687','#406857','#733727','#dcc49f','#696352'];
    const cast=people.map(a=>new Crowd(a,1));
    renderer.setScissorTest(true);
    function shoot(i,face,angle,expression,lod=0) {
      const a=people[i], crowd=cast[i];
      const j=a.bones.indexOf('head'), k=(a.bones.length*(a.frames+3)+j)*12;
      const anim=face%2 && a.variant ? a.variant.anim : a.anim;
      const h=a.joints[j].reduce((v,x,i)=>v+x*anim[k+4+i],anim[k+7]);
      const depth=a.joints[j].reduce((v,x,i)=>v+x*anim[k+8+i],anim[k+11]);
      const build=face?([1,2,4,6].includes(i)?women:men)[face-1][6]:1;
      const mat=new T.Matrix4().makeRotationY(Math.PI+angle);
      mat.scale(new T.Vector3(build,1,(1+build)/2));
      mat.setPosition(Math.sin(angle)*(depth-.015),-h+.005,0);
      const actor={who:i,size:1,face,look:.055,shoes:0};
      if(expression)actor.mouth=Object.assign(()=>.78,{width:()=>.25});
      crowd.begin();
      crowd.add(lod,mat,.2,1,new T.Color(palette[i]),3,false,actor,.4);
      crowd.end();scene.add(crowd.meshes[lod]);
      renderer.setScissor(i%4*320,i<4?400:0,320,400);
      renderer.setViewport(i%4*320,i<4?400:0,320,400);
      renderer.render(scene,camera);
      scene.remove(crowd.meshes[lod]);
    }
    const results={};
    for(const [name,angle,variant,lod] of [['face',0,false,0],['street',.84,true,0],['speech',-.42,true,0],['mid',0,true,1]]) {
      for(let i=0;i<8;i++)shoot(i,variant?[3,21,4,10,16,15,9,23][i]:0,angle,name==='speech',lod);
      results[name]=renderer.domElement.toDataURL('image/png').split(',')[1];
    }
    const tris=people.map(a=>a.lods.map(g=>g.index.count/3));
    return {results,tris};
  },{width,height});
  const {writeFile}=await import('node:fs/promises');
  ok('head and gesture views',Object.keys(views.results).length===4,JSON.stringify(views.tris));
  for (const [k,v] of Object.entries(views.results))await writeFile(join(out,k+'.png'),Buffer.from(v,'base64'));
} finally {
  await browser.close();srv.close();
}
process.exitCode=bad?1:0;
