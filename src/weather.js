import * as THREE from 'three';

// Wrap in world space so the rider can move through the shower.
export function showers(scene, sky, calm) {
  const count = 4200, points = new Float32Array(count * 6);
  for (let i = 0; i < points.length; i += 6) {
    points[i] = points[i + 3] = Math.random() * 32;
    points[i+2] = points[i + 5] = Math.random() * 32;
    points[i+1] = Math.random() * 13;
    points[i+4] = points[i+1] + 16;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(points, 3));
  const drops = new THREE.LineSegments(geo, new THREE.ShaderMaterial({
    uniforms: { seconds: sky.time, night: sky.night },
    transparent: true, depthWrite: false,
    vertexShader: `
      uniform float seconds, night;
      varying float opacity;
      void main(){
        float tip=step(16.,position.y);
        float rate=7.6+fract(position.x*.83)*2.3;
        float y=mod(position.y-tip*16.-seconds*rate,13.);
        vec2 wind=vec2(1.7,-.66);
        vec2 delta=mod(position.xz+seconds*wind-cameraPosition.xz+16.,32.)-16.;
        vec3 p=vec3(cameraPosition.x+delta.x,y,cameraPosition.z+delta.y);
        float d=distance(p,cameraPosition);
        p+=tip*.019*vec3(-wind.x,rate,-wind.y);
        opacity=(.21-.15*tip)*smoothstep(.65,2.4,d)*(1.-smoothstep(6.,16.,d))*(1.-.62*night);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      varying float opacity;
      void main(){
        gl_FragColor=vec4(.71,.81,.9,opacity);
        #include <colorspace_fragment>
      }`
  }));
  drops.visible = false;
  drops.frustumCulled = false;
  drops.renderOrder = 90;
  drops.density = level => geo.setDrawRange(0, 2 * (calm ? 600 : [1450,2200,3200,count][level]));
  scene.add(drops);
  return drops;
}
