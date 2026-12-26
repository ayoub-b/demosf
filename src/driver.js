// One seated figure per close car geometry, shared by every matching car.
// Offsets are measured from the driver's head. The face material uses the
// same portrait centres as nearby walkers. No extra draw for the occupant.
import * as THREE from 'three';
const skin=new THREE.Color(.36,.195,.122), hair=new THREE.Color(.017,.011,.008);
const shirt=new THREE.Color(.84,.84,.84);
export function seatDriver(mesh,c) {
  // Seat and wheel centres from inside() in scripts/blender/cars.py.
  const sh=Math.min(1.08+c.lift,c.H-.47);
  const x=-.36, y=sh+.214, z=THREE.MathUtils.lerp(c.cab[0],c.cab[1],c.pil[0])-.12;
  function add(g,colour,kind=15) {
    const rest=g.attributes.position.array.slice();
    g.translate(x,y,z);
    mesh.add(g,kind,colour,null,0,rest);
  }
  function loft(n,rows,point,colour,kind){
    const p=[],t=[];
    for(let i=0;i<rows.length;i++)for(let j=0;j<n;j++){
      const a=j*2*Math.PI/n;
      p.push(...point(rows[i],Math.sin(a),Math.cos(a),a));
      if(i){
        const l=(i-1)*n+j,r=(i-1)*n+(j+1)%n;
        t.push(l,l+n,r,r,l+n,r+n);
      }
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
    g.setIndex(t);g.computeVertexNormals();
    add(g,colour,kind);
  }
  // Section through chin, lower lip, cheekbones, brow, forehead and crown.
  const head=[[-103,8,-74,12],[-98,33,-55,38],[-83,51,-29,66],[-64,62,-8,87],
    [-47,68,-3,92],[-28,74,1,93],[-13,78,2,96],[0,79,3,97],[15,78,5,96],
    [31,79,4,99],[58,74,4,94],[81,65,6,79],[99,48,7,56],[114,5,8,7]];
  loft(24,head,([height,w,centre,d],s,c)=>{
    const x=w*s;
    const nose=Math.exp(-(x*x/380+(height+13)**2/1024))*17*Math.max(c,0);
    const socket=4*Math.exp(-((Math.abs(x)-32)**2/480+(height-15)**2/220))*Math.max(c,0);
    return [x*.001,height*.001,(centre-d*c-nose+socket)*.001];
  },skin);
  // Hair turns under at the temples. The ears move with the jaw.
  loft(24,[[1,.94],[.95,1],[.81,1],[.63,1],[.4,1],[.2,1],[0,1]],([u,r],s,c,a)=>{
    const angle=u*(1.46-.49*Math.max(0,c)**3+.68*Math.max(0,-c)+.060*Math.sin(5*a)+.026*Math.cos(9*a));
    return [.087*s*Math.sin(angle)*r,.01+.118*Math.cos(angle)*r,.011-.112*c*Math.sin(angle)*r];
  },hair);
  for(const side of [-1,1]) {
    const ear=new THREE.SphereGeometry(1,8,5).scale(.011,.03,.019).translate(side*.076,-.01,-.003);
    add(ear,skin);
  }
  function oval([h,rx,rz,offset],s,c){return [rx*s,h,offset-rz*c]}
  loft(14,[[-.24,.088,.08,.018],[-.156,.062,.062,.015],[-.12,.056,.055,.014],[-.06,.058,.061,.012]],oval,skin);
  loft(18,[[-.72,.154,.127,.013],[-.48,.174,.132,.022],[-.32,.205,.135,.015],
    [-.237,.219,.119,.022],[-.201,.191,.102,.021],[-.183,.137,.089,.018],
    [-.163,.09,.078,.018],[-.161,.085,.077,.018],[-.15,.077,.071,.016],
    [-.149,.066,.062,.016],[-.164,.052,.053,.015]],oval,shirt,17);
  const gripY=.89+c.lift-y;
  for(const side of [-1,1]) {
    // Taper the sleeve at the wrist and bunch the fabric just above the cuff.
    const arm=[[.153,gripY,-.425,.04],[.155,gripY,-.411,.042],[.16,gripY,-.40,.04],
      [.17,gripY-.013,-.378,.047],[.184,gripY-.024,-.36,.043],
      [.211,gripY-.044,-.252,.059],[.215,gripY-.04,-.22,.058],
      [.219,gripY-.025,-.185,.063],[.203,-.27,-.084,.07],[.169,-.242,0,.074],
      [.143,-.283,.065,.044],[.14,-.3,.09,.015]];
    loft(10,arm,([a,b,d,r],s,c)=>[a*side+r*s,b+r*c,d],shirt,17);
    add(new THREE.SphereGeometry(1,10,7).scale(.039,.042,.062).translate(side*.16,gripY,-.455),skin);
    add(new THREE.SphereGeometry(1,7,5).scale(.015,.032,.019).translate(side*.132,gripY+.013,-.471),skin);
    for(let i=0;i<4;i++){
      add(new THREE.SphereGeometry(1,5,4).scale(.025,.011,.018)
        .translate(side*(.157-.004*i),gripY-.023+.016*i,-.503),skin);
    }
  }
  return mesh.i.length;
}
