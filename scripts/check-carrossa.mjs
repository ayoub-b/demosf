import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';

// Resolve the browser's local Three build for a CPU-only rig check.
registerHooks({resolve(spec,context,next) {
  return spec==='three' ?
    {shortCircuit:true,url:new URL('../vendor/three.module.js',import.meta.url).href} :
    next(spec,context);
}});
const {carrossa}=await import('../src/carrossa.js');
const {Vector3,Box3}=await import('three');
const {group,pose}=carrossa();
const meshes=[];
group.traverse(m=>{if(m.isMesh) meshes.push(m)});
assert.equal(meshes.length,1);
const [mesh]=meshes;
const {bones}=mesh.skeleton;
const feet=bones.filter(b=>b.name.endsWith('hoof'));
assert.equal(feet.length,4);
const wheel=group.getObjectByName('Left wheel');
const head=group.getObjectByName('Driver head');
group.updateMatrixWorld();
const box=new Box3().setFromObject(group,true);
assert.ok(box.min.x>-.76 && box.max.x<.76 && box.min.z> -2.85 && box.max.z<1.65);
const bike={clock:0,v:0,steer:0,brake:0,dist:0};
const p=new Vector3();
for(const hz of [30,60]) {
  const highs=feet.map(()=>-1), lows=feet.map(()=>1);
  let expected=wheel.rotation.x;
  for(let i=0;i<10*hz;i++) {
    const t=i/hz;
    bike.v=t<3?1.32:t<6?3.75:t<8?-1:0;
    bike.dist+=Math.abs(bike.v)/hz;
    bike.clock+=1/hz;
    bike.steer=.5*Math.sin(t*2.35);
    bike.brake=Number(t>7.5);
    expected-=bike.v/hz/.37;
    const first=t<5;
    pose(bike,1/hz,first);
    group.updateMatrixWorld();
    assert.equal(head.scale.x<.001,first);
    assert.ok(Math.abs(Math.cos(expected)-Math.cos(wheel.rotation.x))<1e-6);
    for(let j=0;j<feet.length;j++) {
      const y=p.set(0,-.114,-.034).applyMatrix4(feet[j].matrixWorld).y;
      assert.ok(Number.isFinite(y) && y>-.015 && y<.21, 'hoof y '+y);
      highs[j]=Math.max(highs[j],y);
      lows[j]=Math.min(lows[j],y);
    }
  }
  assert.ok(highs.every(h=>h>.13) && lows.every(h=>h<.005));
  console.log(hz+' Hz, four independent hooves, height range (m)', Math.min(...lows), Math.max(...highs));
}
console.log('Single mesh with',bones.length,'bones,',mesh.geometry.attributes.position.count/3,'triangles');
// kit.js keeps a MessageChannel open for browser load scheduling.
process.exit(0);
