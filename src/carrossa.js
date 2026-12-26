// The axle, shafts, harness and animal share one skeleton, material and draw.
// Model space is metres from the leading edge of the cart. Forward is -Z.
import * as THREE from 'three';
import { Shape } from './kit.js';

const PI=Math.PI, turn=PI*2, both=[-1,1];
const leather='#532b19', edge='#aa6840', stud='#e3b557', steel='#43453e';
const coat='#887767', dark='#4d4036', cream='#e5d7b6', hair='#28221e';
const blue='#086c76', aqua='#1f9593', red='#b32d21', yellow='#ffc448';

function join(parent,x=0,y=0,z=0) {
  const b=new THREE.Bone();
  b.position.set(x,y,z);
  b.part=new Shape();
  if(parent) parent.add(b);
  return b;
}
function bar(s,a,b,r,color,n=6) { s.tube([a,b],r,{color},1,n); }
function line(s,points,r,color,steps=8) { s.tube(points,r,{color},steps,6); }
function box(s,color,x,y,z,w,h,d,rot) { s.box(w,h,d,{at:[x,y,z],color,rot}); }
function oval(s,color,x,y,z,w,h,d,rot,n=10) {
  s.ball(1,{at:[x,y,z],scale:[w,h,d],color,rot},n);
}

// Contour rings from bottom to top: height, half-width, depth, offset Z, offset X.
// Also used horizontally, e.g. for the belly with its pale underside.
function loft(s,color,rings,n=12,rot,at,shade) {
  const points=[],ix=[];
  for(const [y,w,d,z=0,x=0] of rings) {
    for(let i=0;i<n;i++) {
      const a=i*turn/n;
      points.push(x+Math.cos(a)*w,y,z+Math.sin(a)*d);
    }
  }
  const last=(rings.length-1)*n;
  for(let i=0;i<n;i++) {
    const j=(i+1)%n;
    for(let k=0;k<last;k+=n) ix.push(k+i,k+i+n,k+j,k+j,k+i+n,k+j+n);
    if(i>0 && j!==0) ix.push(0,i,j,last,last+j,last+i);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  g.setIndex(ix);
  g.computeVertexNormals();
  const start=s.p.length;
  s.add(g,{color,rot,at});
  if(shade) {
    const c=new THREE.Color();
    for(let i=start;i<s.p.length;i+=3) {
      c.fromArray(s.c,i);
      shade(c,s.p[i],s.p[i+1],s.p[i+2]).toArray(s.c,i);
    }
  }
}

// Subtle fibre streaks on the coat, timber and woven fabrics. Tile in model
// space so a rotating wheel and a moving leg carry their texture with them.
function surface() {
  let bits=4926;
  const noise=()=>((bits=Math.imul(bits,1664525)+1013904223>>>0)>>>24)/256;
  const pixels=new Uint8Array(128*128*4);
  for(let i=0;i<128;i++) {
    let v=noise();
    for(let j=0;j<128;j++) {
      v=v*.83+.17*noise();
      const f=171+v*80+noise()*40,k=(128*i+j)*4;
      pixels[k]=pixels[k+1]=pixels[k+2]=Math.min(255,f);
      pixels[k+3]=255;
    }
  }
  const map=new THREE.DataTexture(pixels,128,128);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.generateMipmaps=true;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.magFilter=THREE.LinearFilter;
  map.needsUpdate=true;
  return new THREE.MeshStandardMaterial({map,vertexColors:true,roughness:.82});
}

function skin(root) {
  root.updateMatrixWorld();
  const bones=[];
  let n=0;
  root.traverse(b=>{bones.push(b); n+=b.part.p.length/3});
  const geometry=new THREE.BufferGeometry(), p=new Float32Array(3*n), normal=new Float32Array(3*n);
  const c=new Uint8Array(n*3),uv=new Float32Array(n*2);
  const indices=new Uint8Array(n*4),weights=new Uint8Array(n*4);
  const origin=new THREE.Vector3();
  let next=0;
  bones.forEach((b,id)=>{
    origin.setFromMatrixPosition(b.matrixWorld);
    const a=b.part;
    for(let j=0;j<a.p.length;j+=3) {
      const i=next++, k=i*3;
      p[k]=a.p[j]+origin.x; p[k+1]=a.p[j+1]+origin.y; p[k+2]=a.p[j+2]+origin.z;
      normal[k]=a.n[j]; normal[k+1]=a.n[j+1]; normal[k+2]=a.n[j+2];
      uv[2*i]=p[k]+p[k+2]*.74;
      uv[2*i+1]=p[k+1]*1.8+p[k+2]*.24-p[k]*.11;
      // Preserve dark paint and hair values with square-root packing.
      for(let d=0;d<3;d++) c[k+d]=Math.round(255*Math.sqrt(a.c[j+d]));
      indices[4*i]=id; weights[4*i]=255;
    }
    delete b.part;
  });
  const put=(name,data,size,norm=false)=>geometry.setAttribute(name,new THREE.BufferAttribute(data,size,norm));
  put('position',p,3);put('normal',normal,3);put('uv',uv,2);
  put('color',c,3,true);put('skinIndex',indices,4);put('skinWeight',weights,4,true);
  const material=surface();
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <color_vertex>','#include <color_vertex>\n vColor.rgb *= vColor.rgb;');
  };
  material.customProgramCacheKey=()=> 'carrossa-coat';
  const mesh=new THREE.SkinnedMesh(geometry,material);
  mesh.name='Carrossa';
  mesh.add(root);
  mesh.bind(new THREE.Skeleton(bones));
  mesh.castShadow=mesh.receiveShadow=true;
  mesh.renderOrder=10;
  mesh.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,1,-.55),3.2);
  return mesh;
}

function carriage(frame,root) {
  const s=frame.part;
  const wheels=[];
  for(const side of both) {
    const wheel=join(root,side*.657,.37,.76);
    wheel.name=side<0?'Left wheel':'Right wheel';
    wheels.push(wheel);
    const g=wheel.part,rot=[0,0,PI/2];
    g.torus(.311,.059,{color:'#262626',rot:[0,PI/2,0],scale:[1,1,1.18]},9,40);
    for(const [r,w,col,x] of [[.301,.014,'#332f2c',.068],[.271,.012,'#b3a896',.061]]) {
      g.torus(r,w,{color:col,rot:[0,PI/2,0],at:[side*x,0,0]},5,32);
    }
    g.cyl(.267,.267,.115,32,{color:steel,rot});
    g.cyl(.218,.218,.122,28,{color:'#b3a18a',rot});
    g.cyl(.08,.08,.157,12,{color:blue,rot});
    for(let i=0;i<8;i++){
      const a=i*PI/4;
      g.cyl(.035,.035,.01,8,{rot,at:[side*.061,.166*Math.cos(a),.166*Math.sin(a)],color:'#1e2424'});
      g.cyl(.012,.012,.02,6,{rot,at:[side*.079,.062*Math.cos(a),.062*Math.sin(a)],color:'#d2c49c'});
    }
    // Long tapered shafts and their wrapped ends.
    line(s,[[side*.49,.51,.73],[side*.455,.61,.02],[side*.39,.79,-1.13],[side*.348,.81,-1.98]],.034,'#975932',10);
    bar(s,[side*.354,.81,-1.82],[side*.348,.81,-1.98],.039,red);
    for(let i=0;i<4;i++) bar(s,[side*.352,.81,-1.82-i*.041],[side*.352,.81,-1.833-i*.041],.041,cream);
    box(s,steel,side*.415,.485,.775,.073,.102,1.58);
    for(let j=0;j<3;j++) box(s,'#444741',side*.396,.374+.025*j,.76,.068,.025,.59+.14*j);
    box(s,blue,side*.569,.704,.783,.032,.24,1.53);
    for(let j=0;j<2;j++)box(s,aqua,side*.579,.91+j*.111,1.011,.036,.091,1.101);
    for(const z of [.48,1.01,1.54]) {
      box(s,'#16464c',side*.60,.835,z,.034,.496,.047);
      for(const y of [.68,.91,1.02]) s.cyl(.009,.009,.038,6,{color:stud,rot,at:[side*.60,y,z]});
    }
    box(s,yellow,side*.59,.805,.78,.009,.022,1.50);
  }
  bar(s,[-.657,.37,.76],[.657,.37,.76],.045,steel);
  for(let j=0;j<11;j++)box(s,['#ae7244','#985933','#ba824f'][j%3],(j-5)*.1,.559,.775,.098,.056,1.55);
  // Hand-painted tailboard. Repeated diamonds, tail reflectors and metal hinges.
  for(let j=0;j<4;j++)box(s,j%2?aqua:blue,0,.645+j*.114,1.556,1.158,.106,.04);
  for(const y of [.602,.909,1.045]) box(s,'#ffb938',0,y,1.578,1.121,.012,.01);
  for(let j=-4;j<=4;j++) {
    const x=j*.119;
    for(const [size,col,z] of [[.077,cream,1.58],[.056,red,1.586],[.026,yellow,1.592]]) {
      box(s,col,x,.964,z,size,size,.006,[0,0,PI/4]);
    }
  }
  box(s,red,0,.775,1.581,.698,.12,.021);
  for(let i=-2;i<=2;i++) {
    box(s,cream,i*.119,.775,1.594,.066,.066,.007,[0,0,PI/4]);
    box(s,blue,i*.119,.775,1.599,.036,.036,.004,[0,0,PI/4]);
  }
  for(const side of both) {
    box(s,steel,side*.411,.636,1.588,.06,.17,.014);
    bar(s,[side*.411-.052,.582,1.59],[side*.411+.052,.582,1.59],.017,steel);
    box(s,steel,side*.51,.77,1.581,.103,.071,.016);
    box(s,'#e0200d',side*.51,.77,1.593,.084,.055,.013);
    box(s,'#ffab5e',side*.51,.788,1.601,.077,.009,.002);
    box(s,'#664328',side*.45,.68,.236,.065,.30,.15);
  }
  box(s,'#774124',0,.86,.24,1.15,.082,.39);
  box(s,red,0,.926,.24,.89,.052,.364);
  box(s,'#a56536',0,.55,-.098,.918,.052,.22);
  return wheels;
}

function produce(s) {
  // Fruit boxes with contrasting end slats and uneven piles of citrus and tomatoes.
  let seed=127;
  const r=()=>((seed=Math.imul(seed,48271)>>>0)>>>8)/16777216;
  for(const side of both) {
    const x=.267*side;
    box(s,'#76532f',x,1.039,1.242,.49,.133,.508);
    for(const dir of both) {
      for(let i=0;i<3;i++) {
        const color=i%2?'#d5a56b':'#c48c4e';
        box(s,color,x,.922+i*.075,1.24+dir*.25,.503,.066,.018);
        box(s,color,x+.245*dir,.922+i*.075,1.24,.018,.066,.49);
      }
      for(const d of both) box(s,'#704420',x+.217*dir,1.004,1.24+d*.224,.036,.251,.036);
    }
    for(let j=0;j<5;j++)for(let i=0;i<5;i++){
      const height=1.111+Math.min(i,j,4-i,4-j)*.034+.016*r();
      const u=x+(j-2)*.091, v=1.24+(i-2)*.091;
      oval(s,side<0 ? (r()<.4?'#d4411d':'#ed6422') : (r()<.45?'#fe9515':'#f9b935'),
        u,height,v,.05,.046,.048,undefined,7);
      if(r()<.4) oval(s,'#56732a',u-.009,height+.044,v,.024,.004,.011,[0,r()*5,.22],6);
    }
  }
  // Sacks cinched above the shoulders. The larger one sits opposite the driver's arm.
  for(let i=0;i<3;i++) {
    const x=(i-1)*.349, y=.642-.058*i, z=.732;
    loft(s,['#dfc99e','#937044','#d2b37d'][i],[[0,.127,.16],[.09,.176,.208],[.44,.177,.202,.019],[.57,.108,.13],[.61,.045,.055,0,.014],[.68,.084,.101]],10,undefined,[x,y,z]);
    s.cyl(.052,.054,.032,10,{at:[x+.014,y+.607,z],color:'#805827'});
  }
  for(const x of [-.32,.32]) line(s,[[x,.715,.484],[x,1.101,.54],[x,1.167,.717],[x,1.105,.97],[x,1.173,1.49],[x,.925,1.581]],.008,'#81502e',14);
}

function driver(frame) {
  const seat=join(frame,0,.945,.25),s=seat.part;
  const skin='#ac6947', shirt='#24536c', denim='#333741', trim='#b4c7b9';
  const face=join(seat,0,.70,-.012), f=face.part;
  loft(s,shirt,[[.048,.178,.14],[.158,.187,.135],[.29,.166,.133,-.021],
    [.49,.198,.151,-.025],[.553,.219,.119,-.021],[.595,.114,.098,-.018],[.609,.062,.058,-.018]],16);
  // Raised collar, centre back seam and work jacket yoke.
  line(s,[[-.193,.536,.017],[-.115,.522,.086],[0,.512,.119],[.115,.522,.086],[.193,.536,.017]],.006,trim);
  bar(s,[0,.51,.118],[0,.135,.137],.005,'#38728d');
  s.cyl(.093,.116,.065,14,{at:[0,.60,-.017],color:'#163c52'});
  s.cyl(.073,.092,.032,14,{at:[0,.638,-.017],color:trim});
  face.name='Driver head';
  f.cyl(.067,.07,.131,11,{at:[0,-.045,0],color:skin});
  loft(f,skin,[[-.044,.039,.045,-.06],[0,.069,.083,-.035],[.068,.085,.104,-.019],[.131,.089,.111],[.182,.081,.099],[.217,.04,.05]],14);
  oval(f,'#2c221f',0,.12,.028,.093,.10,.098);
  oval(f,'#bf7951',0,.068,-.125,.018,.024,.021);
  oval(f,'#38241b',0,.032,-.122,.046,.009,.006);
  for(const side of both) {
    oval(f,skin,side*.084,.073,.006,.014,.032,.02);
    oval(f,hair,side*.035,.091,-.115,.014,.005,.004);
    oval(f,hair,side*.035,.104,-.114,.024,.005,.004);
  }
  // Flat cap with a russet leather band and stitched peak.
  oval(f,'#ad8455',0,.135,-.089,.111,.011,.078,[-.12,0,0]);
  loft(f,'#d7b884',[[.135,.098,.118],[.161,.111,.134,-.008],[.195,.089,.105],[.218,.044,.052],[.22,.008,.01]],16);
  f.cyl(.101,.099,.022,16,{scale:[1,1,1.21],at:[0,.135,0],color:'#664334'});
  line(f,[[0,.15,-.139],[0,.20,-.088],[0,.222,0],[0,.20,.089],[0,.148,.127]],.003,'#b89368');
  const hands=[];
  for(const side of both) {
    const x=side*.16;
    line(s,[[side*.087,.104,.028],[x,.113,-.174],[x,.072,-.364]],.097,denim,7);
    loft(s,denim,[[-.359,.062,.061,-.407],[-.255,.067,.067,-.374],[-.131,.081,.081,-.344],[.052,.087,.085,-.37],[.125,.026,.031,-.367]],11,undefined,[x,0,0]);
    oval(s,'#462d21',x,-.317,-.452,.075,.061,.14);
    box(s,hair,x,-.36,-.45,.14,.016,.25);
    const arm=join(seat,side*.192,.494,-.026), a=arm.part;
    hands.push(arm);
    const u=side*.061;
    line(a,[[0,.02,0],[u,-.072,-.065],[u,-.238,-.204],[u*.43,-.187,-.401]],.065,shirt,10);
    oval(a,shirt,0,.009,0,.073,.075,.077);
    line(a,[[u*.53,-.193,-.368],[-u*.33,-.146,-.482]],.055,shirt,2);
    for(const z of [-.445,-.482]) line(a,[[u*(z===-.445?.01:-.27),-.151,z],[u*(z===-.445?-.10:-.38),-.147,z-.012]],.055,trim,1);
    line(a,[[-u*.2,-.146,-.457],[-u*.84,-.121,-.539]],.036,skin,2);
    oval(a,skin,-u*.8,-.128,-.55,.041,.046,.047);
    for(let i=0;i<4;i++)oval(a,skin,-u*.96,-.099-i*.018,-.576,.034,.011,.018,undefined,7);
    oval(a,skin,-u*1.35,-.119,-.555,.016,.033,.019,[.23,0,side*.12]);
  }
  return {seat,face,hands};
}

function donkey(root) {
  const body=join(root,0,.902,-1.46),s=body.part;
  const belly=new THREE.Color('#d5c6ab');
  // Rising breastbone, full barrel, shallow saddle and rounded croup.
  loft(s,coat,[[-.718,.042,.063,.029],[-.665,.146,.204,.039],
    [-.527,.226,.312,-.006],[-.406,.24,.307,-.004],[-.213,.244,.302,.027],
    [.016,.257,.325,.061],[.216,.255,.316,.034],[.385,.237,.293,-.008],
    [.483,.234,.301,-.021],[.585,.182,.237,-.006],[.655,.089,.144,-.028],[.678,.024,.048,-.019]],
    22,[PI/2,0,0],undefined,(c,x,y,z)=>c.multiplyScalar(.94-.49*y+.08*Math.sin(z*12))
      .lerp(belly,Math.min(.8,Math.max(0,(-y-.186)*4))));
  // A donkey's dorsal cross runs along the spine and down over both shoulders.
  line(s,[[0,.296,-.47],[0,.266,-.16],[0,.268,.108],[0,.30,.367],[0,.32,.49],[0,.237,.593]],.017,dark,15);
  for(const side of both) {
    line(s,[[0,.31,-.42],[side*.144,.256,-.428],[side*.217,.128,-.439],[side*.24,.022,-.451]],.017,dark);
    line(s,[[side*.17,-.017,-.58],[side*.221,-.10,-.53],[side*.265,-.082,-.217],
      [side*.277,-.051,.15],[side*.257,-.022,.436],[side*.15,-.058,.624],[0,-.064,.679]],.024,leather,18);
    line(s,[[side*.213,-.106,-.531],[side*.16,-.16,-.647],[0,-.157,-.716]],.035,leather);
    line(s,[[side*.257,-.038,.436],[side*.2,.182,.436],[side*.107,.285,.44],[0,.308,.44]],.018,leather);
    // The tugs run down from the saddle to the timber shafts.
    line(s,[[side*.16,.289,-.12],[side*.279,.175,-.124],[side*.385,-.107,-.113]],.022,leather);
    s.torus(.051,.012,{at:[side*.37,-.103,-.113],color:edge},5,14);
    for(const z of [-.53,.1,.418]) oval(s,stud,side*(z<0?.222:z<.3?.276:.255),z<0?-.099:-.042,z,.018,.016,.016,undefined,7);
  }
  // Stripes woven across a folded saddle blanket.
  for(const [z,r,color] of [[-.157,.067,red],[-.063,.043,yellow],[.021,.061,aqua],[.077,.018,cream],[-.22,.015,cream]]) {
    line(s,[[-.27,.028,z],[-.239,.18,z],[-.141,.272,z],[0,.305,z],[.141,.272,z],[.239,.18,z],[.27,.028,z]],r,color,16);
  }
  box(s,leather,0,.347,-.119,.332,.053,.085);
  for(const side of both) {
    s.torus(.033,.007,{at:[side*.145,.383,-.119],color:stud},5,12);
    for(let j=0;j<6;j++) {
      const z=-.21+j*.056;
      bar(s,[side*.283,.045,z],[side*.282,-.023-(j%2)*.027,z],.007,j%2?cream:red);
    }
  }
  // Hand-braided saddle piping, a brass centre plate and red wool tassel.
  for(const z of [-.24,-.202,.04,.077]) {
    line(s,[[-.309,.047,z],[-.261,.228,z],[-.126,.332,z],[0,.354,z],[.126,.332,z],[.261,.228,z],[.309,.047,z]],.0065,cream,16);
  }
  for(const x of [-.081,0,.081]) {
    box(s,stud,x,.347,-.074,.039,.039,.009,[0,0,PI/4]);
    box(s,red,x,.347,-.068,.022,.022,.005,[0,0,PI/4]);
  }
  for(const side of both) {
    bar(s,[side*.146,.389,-.099],[side*.166,.34,-.012],.006,yellow);
    s.cyl(.011,.026,.067,9,{at:[side*.17,.32,.018],rot:[-.69,0,side*.44],color:red});
    oval(s,stud,side*.164,.347,-.009,.013,.013,.013);
  }
  const neck=join(body,0,.125,-.48),n=neck.part;
  loft(n,coat,[[-.136,.119,.17,-.041],[.012,.202,.191,-.092],[.133,.182,.213,-.135],
    [.269,.15,.173,-.224],[.417,.111,.148,-.322],[.49,.082,.112,-.355]],16);
  for(let i=0;i<16;i++){
    const u=i/15;
    oval(n,i%3===0?'#372c22':hair,.007*Math.sin(i),.18+.34*u,.054-.279*u,.018,.062,.023,[.68,0,.055*Math.sin(i*2)],7);
  }
  const head=join(neck,0,.395,-.344),h=head.part;
  loft(h,coat,[[-.411,.042,.041,.329],[-.395,.079,.089,.312],[-.338,.093,.091,.282],
    [-.262,.085,.092,.214],[-.201,.087,.118,.181],[-.124,.126,.159,.119],
    [-.053,.14,.167,.077],[.042,.125,.137,.03],[.128,.087,.106,.012],[.165,.04,.065,.016]],
    18,[0,PI,0],undefined,(c,x,y,z)=>c.lerp(belly,Math.min(.93,Math.max(0,(-y-.24)*17))));
  oval(h,'#4e4440',0,-.385,-.359,.078,.037,.063);
  bar(h,[-.053,-.373,-.398],[.053,-.373,-.398],.006,hair);
  const ears=[];
  for(const side of both) {
    oval(h,'#433934',side*.055,-.316,-.354,.022,.035,.017,[-.62,.46*side,0]);
    oval(h,'#ccbaa2',side*.122,-.04,-.146,.025,.048,.057);
    oval(h,hair,side*.139,-.043,-.153,.014,.023,.028);
    oval(h,'#fcf2d5',side*.151,-.035,-.16,.004,.005,.005,undefined,6);
    const ear=join(head,side*.074,.094,.018),e=ear.part;
    ears.push(ear);
    loft(e,coat,[[-.013,.028,.024],[.05,.034,.029],[.156,.048,.034,.017],
      [.217,.038,.023,.019],[.265,.015,.013,.012],[.279,.003,.003,0]],10,undefined,undefined,
      (c,x,y)=>c.multiplyScalar(y>.21?.33:.92));
    oval(e,'#b68471',0,.146,-.012,.029,.098,.009,[.047,0,0]);
    // Headstall, noseband and bit ring.
    const x=side*.145;
    line(h,[[0,.151,.063],[side*.106,.093,.071],[x,-.061,-.016],[side*.112,-.23,-.196],[side*.104,-.318,-.244]],.013,leather);
    line(h,[[side*.113,-.209,-.187],[side*.068,-.214,-.299],[0,-.214,-.329]],.013,red);
    line(h,[[x,.017,-.025],[side*.125,.059,-.075],[0,.065,-.123]],.012,red);
    h.torus(.027,.005,{at:[side*.107,-.314,-.244],rot:[0,PI/2,0],color:stud},5,14);
    oval(h,stud,x,.006,-.03,.024,.024,.025);
    oval(h,red,x*1.12,.012,-.03,.012,.013,.013);
  }
  const tail=join(body,0,.19,.569);
  line(tail.part,[[0,.016,0],[0,-.11,.112],[0,-.388,.152],[0,-.536,.186]],.022,dark,12);
  for(let j=-2;j<3;j++) oval(tail.part,hair,j*.012,-.634,.213,.019,.157,.027,[-.26,0,.09*j],7);
  return {body,neck,head,tail,ears};
}

function leg(body,side,rear) {
  const x=side*(rear?.14:.127), z=rear?.437:-.468;
  const a=rear?.423:.392,b=rear?.38:.366;
  const top=join(body,x,-.036,z),shin=join(top,0,-a,0),foot=join(shin,0,-b,0);
  foot.name=(rear?'Rear':'Front')+(side<0?' left':' right')+' hoof';
  // A full thigh sweeps forwards into the stifle, then back to the hock.
  const forward=rear?-.093:.014;
  loft(top.part,coat,[[-a-.024,.04,.043],[-a+.035,.062,.059],
    [-.268,.065,.077,forward*.55],[-.171,.093,.132,forward],
    [-.06,.116,rear?.173:.137,forward*.71],[.086,.111,.154,-.01],[.184,.063,.071]],12);
  loft(shin.part,coat,[[-b-.01,.036,.048],[-b+.044,.046,.048],
    [-.185,.033,.039],[-.079,.039,.048],[-.018,.054,.058],[.034,.046,.053]],10,
    undefined,undefined,(c,x,y)=>c.multiplyScalar(y<-.22?.49:.9));
  loft(foot.part,dark,[[-.067,.041,.046,-.016],[-.008,.038,.04],[.041,.039,.042]],10);
  loft(foot.part,hair,[[-.114,.061,.071,-.034],[-.094,.06,.073,-.032],
    [-.054,.049,.051,-.017],[-.046,.044,.043,-.014]],11);
  return {top,shin,foot,a,b,side,rear};
}

// Solve in the sagittal plane, holding each planted hoof level with the road.
// The walk has four distinct contacts. At a trot opposite diagonals land together.
function plant(l,phase,lift,travel,stride,trot,height,pitch) {
  const {a,side,rear,top,shin,foot}=l;
  const u=(phase+(side<0?.5:0)+(rear?0:.24+.26*trot)+1)%1;
  const duty=.59-.245*trot, swing=Math.max(0,(u-duty)/(1-duty));
  const reach=duty*stride;
  const slide=swing ? reach*(.5-swing*swing*(3-2*swing)) : stride*(u-duty*.5);
  const rise=Math.sin(PI*swing)*lift;
  const dz=slide*travel+(rear?.041:-.021);
  const down=height-.036-top.position.z*Math.sin(pitch)+
    top.position.x*Math.sin(top.parent.rotation.z)-.114-rise;
  // Follow the shoulder blade forwards on long steps instead of stretching
  // the cannon bone. Keep the knee almost straight in the standing pose.
  const reachY=Math.sqrt(Math.max(0,(a+l.b-.003)**2-dz*dz));
  const drop=Math.max(0,down-reachY);
  const vertical=down-drop, b=l.b;
  top.position.y=-.036-drop;
  const knee=(rear?1:-1)*Math.acos(THREE.MathUtils.clamp((dz*dz+vertical*vertical-a*a-b*b)/(2*a*b),-1,1));
  const hip=Math.atan2(-dz,vertical)-Math.atan2(b*Math.sin(knee),a+b*Math.cos(knee));
  top.rotation.x=hip-pitch;
  shin.rotation.x=knee;
  foot.rotation.x=-hip-knee-.42*Math.sin(swing*turn)*travel;
}

const up=new THREE.Vector3(0,1,0);
function reins(root,driver,animal) {
  const delta=new THREE.Vector3();
  // Seven short leather strips pivot on the line from fist to saddle to bit.
  // Compute anchors relative to the cart, even while the parent is turning.
  function anchor(dst,node,x,y,z) {
    dst.set(x,y,z);
    for(let b=node;b!==root;b=b.parent) dst.applyQuaternion(b.quaternion).add(b.position);
  }
  return both.map((side,k)=>{
    const points=Array.from({length:8},()=>new THREE.Vector3());
    const links=points.slice(1).map(()=>{
      const b=join(root);
      box(b.part,'#342018',0,.5,0,.018,1.027,.007);
      return b;
    });
    return (brake,steer,time)=>{
      anchor(points[0],driver.hands[k],-side*.058,-.126,-.58);
      anchor(points[4],animal.body,side*.145,.383,-.119);
      anchor(points[7],animal.head,side*.107,-.314,-.244);
      const loose=.064*(1-.78*brake)+.021*Math.sin(time*7+side)-side*.046*steer;
      for(let j=1;j<4;j++) {
        const f=j/4;
        points[j].lerpVectors(points[0],points[4],f);
        points[j].y-=loose*Math.sin(f*PI);
        points[j].x+=side*.056*Math.sin(f*PI);
      }
      for(let j=5;j<7;j++){
        points[j].lerpVectors(points[4],points[7],(j-4)/3);
        points[j].x+=side*.071;
        points[j].y-=loose*.64;
      }
      for(let j=0;j<links.length;j++){
        const b=links[j];
        b.position.copy(points[j]);
        delta.subVectors(points[j+1],points[j]);
        b.scale.y=delta.length();
        b.quaternion.setFromUnitVectors(up,delta.normalize());
      }
    };
  });
}

export function carrossa() {
  const builder=assembleCart();
  let step;
  do step=builder.next(); while(!step.done);
  return step.value;
}

export function* assembleCart() {
  const group=new THREE.Group(), root=join(), frame=join(root);
  group.name='Donkey and carrossa';
  const wheels=carriage(frame,root);
  yield;
  produce(frame.part);
  yield;
  const man=driver(frame);
  yield;
  const animal=donkey(root);
  yield;
  const {body,head,tail,ears,neck}=animal;
  const legs=both.flatMap(side=>[leg(body,side,true),leg(body,side,false)]);
  const leatherLines=reins(root,man,animal);
  yield;
  const mesh=skin(root);
  group.add(mesh);
  let phase=0, spin=0, step=0, bend=0;
  function pose(bike,dt,firstPerson) {
    const t=bike.clock, speed=Math.abs(bike.v), brake=bike.brake || 0;
    const h=bike.impact, brace=h?.brace||0, sway=h?.sway||0, jolt=h?.pitch||0;
    const trot=THREE.MathUtils.smoothstep(speed,1.75,3.55);
    const stride=1.19+trot*.91;
    const travel=bike.v*dt;
    phase=(phase+travel/stride+1)%1;
    spin=(spin-travel/.37)%turn;
    step+=(Math.min(1,speed*2.7)-step)*(1-Math.exp(-dt*13));
    bend+=((bike.steer||0)-bend)*(1-Math.exp(-dt*6.5));
    const a=turn*phase;
    const gait=Math.sin(a)*step, bounce=(.015+.017*trot)*Math.cos(2*a)*step;
    const pitch=.018*gait*(1-trot)+.005*Math.sin(t*1.67);
    const breath=.004*Math.sin(t*2.3);
    const height=.894+bounce+breath;
    body.position.set(.017*gait+.104*bend,height,-1.46);
    body.rotation.set(pitch,-.233*bend,.025*gait);
    // A check on the reins lifts the head. Leave the leg solver's
    // hoof contacts alone while the driver takes up the slack.
    neck.rotation.set(.053*gait+.03*Math.sin(t*2.14)+.13*brace,-.25*bend+.09*sway,0);
    head.rotation.set(.063*gait-.082*brake+.027*Math.sin(t*1.75)+.085*brace,
      -.29*bend+.077*Math.sin(t*1.42),.019*Math.sin(t*2.85));
    tail.rotation.set(-.03+.032*Math.sin(2*a)*step,0,.109*gait+.39*Math.sin(4.1*t)*Math.pow(.5+.5*Math.sin(1.71*t),4));
    for(let j=0;j<2;j++) {
      const side=both[j];
      wheels[j].rotation.x=spin;
      const twitch=Math.pow(.5+.5*Math.sin(2.42*t+j*4),10)*Math.cos(19*t);
      ears[j].rotation.set(-.13+.073*gait+.25*twitch-.24*brace,.31*side-.38*bend,-side*(.21+.068*Math.sin(t*2+j)+.13*twitch));
      man.hands[j].rotation.x=.045*gait+.18*bend*side+.155*brake+.22*brace+.09*side*sway;
    }
    const hop=.004*step*Math.sin(spin*4)+.003*step*Math.sin(spin*7+.45);
    frame.position.y=hop-.017*brace;
    frame.rotation.z=.007*step*Math.sin(spin*3.1)-.036*sway;
    man.seat.rotation.set(-.052+brake*.062+.009*gait+.16*jolt,-.16*bend+.11*sway,.018*gait-.15*sway);
    man.face.rotation.y=-.44*bend+.069*Math.sin(t*.83)+.24*sway;
    man.face.scale.setScalar(firstPerson?.0001:1);
    for(const l of legs) plant(l,phase,step*(.103+trot*.064),step,stride,trot,height,pitch);
    // Expose contacts to a sound engine without walking the skeleton again.
    group.userData.phase=phase;
    group.userData.trot=trot;
    for(const line of leatherLines) line(Math.max(brake,brace),bend,t);
  }
  pose({clock:0,v:0,brake:0,steer:0},0,false);
  return {group,pose};
}
