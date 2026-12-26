// Sun, sky, clouds and the colour of the air, for any hour of the day.
import * as THREE from 'three';
const C = h => new THREE.Color(h), V = THREE.Vector3;
//        elevation: zenith, horizon, sunlight, sun strength, sky fill, fill strength, exposure
const KEYS = [
  [-.30, C('#040817'), C('#0f1a30'), C('#8fa8dc'), .8, C('#44557f'), 1.1, 1.35],
  [-.17, C('#081226'), C('#25344f'), C('#8fa3cc'), .7, C('#505c7c'), 1.1, 1.3],
  [-.06, C('#122450'), C('#96586a'), C('#a892bd'), .5, C('#74789f'), 1.1, 1.2],
  [.05, C('#2a5294'), C('#f09c62'), C('#ff8a45'), 3.2, C('#a093a4'), 1.0, 1.02],
  [.24, C('#3a74c0'), C('#e8cda8'), C('#ffcf9c'), 5.4, C('#c3c6cc'), 1.5, .84],
  [.6, C('#3a78c4'), C('#c4d9e8'), C('#fff5e4'), 6.4, C('#c6d0dc'), 1.6, .76],
  [1.2, C('#3f80ca'), C('#c2d8e8'), C('#fffaf1'), 6.8, C('#cad5e0'), 1.6, .74]];

export class Sky {
  constructor(scene, renderer) {
    Object.assign(this, { scene, renderer }); this.hour = 17; this.night = { value: 0 }; this.time = { value: 0 };
    this.sunDir = new V(0, 1, 0); this.horizon = new THREE.Color(); this.rain = { value: 0 }; this.u = { uRain: this.rain, uZen: { value: new THREE.Color() }, uHor: { value: this.horizon }, uSun: { value: new THREE.Color() }, uDir: { value: new V() }, uTime: this.time, uNight: this.night, uDisc: { value: 1 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w;}', // behind everything
      fragmentShader: `varying vec3 vD;uniform vec3 uZen,uHor,uSun,uDir;uniform float uTime,uNight,uDisc,uRain;
        float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
        float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
        void main(){vec3 d=normalize(vD);float y=max(d.y,0.),sd=max(dot(d,uDir),0.);
          vec3 c=mix(uHor,uZen,1.-pow(1.-y,3.2));
          c+=uSun*(pow(sd,7.)*.10+pow(sd,60.)*.18)*(1.-uNight*.8);
          vec2 p=d.xz/(y+.13)*1.15+vec2(uTime*.006,uTime*.002);
          float b=fbm(p),f=fbm(p+uDir.xz*.16),cov=smoothstep(.52,.80,b)*smoothstep(.015,.16,d.y);
          vec3 lit=mix(uHor*.62+uZen*.22,uSun*.55+uHor*.52,clamp(.55+(b-f)*3.2,0.,1.));
          c=mix(c,lit,cov*.86);
          float st=h(floor(d.xz/(y+.35)*190.));c+=uNight*(1.-cov)*step(.9982,st)*y*1.6*(.6+.4*sin(uTime*2.+st*9e3));
          c+=uSun*uDisc*smoothstep(.99965,.9999,dot(d,uDir))*(1.-cov)*6.;
          if(uRain>.5)c=mix(uHor,uZen*(.61+.82*b+.24*(b-f)),smoothstep(0.,.26,y)) + uSun*pow(sd,12.)*.095*(1.-uNight);
          if(uDisc<.5&&d.y<0.)c=mix(c,uHor*.15+uSun*vec3(.50,.43,.34)*clamp(uDir.y*1.7,0.,1.)*(1.-uNight*.85),smoothstep(0.,-.12,d.y)); // for reflections and fill: the ground
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`});
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 20), mat); this.dome.frustumCulled = false; this.dome.renderOrder = 95; this.dome.layers.enable(1); scene.add(this.dome);
    this.sun = new THREE.DirectionalLight('#fff', 3); this.sun.castShadow = true; this.sun.shadow.bias = -.0004; this.sun.shadow.normalBias = .12; scene.add(this.sun, this.sun.target); this.sun.layers.enable(1);
    this.fill = new THREE.HemisphereLight('#fff', '#d8bd98', 1); scene.add(this.fill); this.fill.layers.enable(1);
    scene.fog = new THREE.Fog('#fff', 250, 3600);
    this.pm = new THREE.PMREMGenerator(renderer); this.envScene = new THREE.Scene(); this.envDome = new THREE.Mesh(this.dome.geometry, mat); this.envScene.add(this.envDome); this.shadowSize(2048, 95);
  }
  shadowSize(px, r) { const s = this.sun.shadow; this.r = r; this.sun.castShadow = px > 0; if (!px) return; s.mapSize.set(px, px); s.map?.dispose(); s.map = null; const c = s.camera; c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = 700; c.updateProjectionMatrix(); this.texel = r * 2 / px; }
  setHour(h, force) {
    this.hour = (h % 24 + 24) % 24; const a = (this.hour - 6.5) / 13 * Math.PI, e = Math.sin(a); // up at 6:30, down at 19:30
    const up = new V(Math.cos(a), e * .92, .12 + Math.max(0, e) * .45).normalize(), el = up.y;
    let i = 0; while (i < KEYS.length - 2 && el > KEYS[i + 1][0]) i++;
    const A = KEYS[i], B = KEYS[i + 1], t = THREE.MathUtils.clamp((el - A[0]) / (B[0] - A[0]), 0, 1), L = THREE.MathUtils.lerp;
    this.u.uZen.value.lerpColors(A[1], B[1], t); this.horizon.lerpColors(A[2], B[2], t); this.sun.color.lerpColors(A[3], B[3], t); this.sun.intensity = L(A[4], B[4], t); this.fill.color.lerpColors(A[5], B[5], t); this.fill.intensity = L(A[6], B[6], t); this.renderer.toneMappingExposure = L(A[7], B[7], t);
    this.night.value = THREE.MathUtils.smoothstep(-el, -.09, .1);
    // after sunset the moon takes over, high in the south-west; the change is hidden at the horizon, where light is weakest
    if (el < -.02) { this.sunDir.set(-.45, .7, .5).normalize(); this.sun.intensity *= THREE.MathUtils.smoothstep(-el, .02, .16); } else { this.sunDir.copy(up); this.sunDir.y = Math.max(.07, this.sunDir.y); this.sunDir.normalize(); this.sun.intensity *= THREE.MathUtils.smoothstep(el, -.02, .06); }
    this.u.uDir.value.copy(this.sunDir); this.u.uSun.value.copy(this.sun.color).multiplyScalar(this.night.value > .5 ? .5 : 1);
    const wet = this.rain.value;
    if (wet) {
      this.horizon.lerp(C('#a4b7c3').multiplyScalar(1 - this.night.value*.95), .78);
      this.u.uZen.value.copy(this.horizon).multiplyScalar(.69);
      this.sun.intensity *= .19;
      this.fill.intensity *= 1.17;
    }
    this.scene.fog.near = wet ? 42 : 250;
    this.scene.fog.far = wet ? 590 : 3600;
    this.scene.fog.color.copy(this.horizon);
    if (force || this.envHour === undefined || Math.abs(this.hour - this.envHour) > .25) { this.envHour = this.hour; this.u.uDisc.value = 0; const old = this.env, tm = this.renderer.toneMapping; this.renderer.toneMapping = THREE.NoToneMapping; this.env = this.pm.fromScene(this.envScene, 0, 1, 100, {size:this.lite ? 128 : 256}); this.renderer.toneMapping = tm; this.scene.environment = this.env.texture; this.scene.environmentIntensity = .5; this.onEnvironment?.(this.env.texture); old?.dispose(); this.u.uDisc.value = 1; }
  }
  update(dt, cam, focus) {
    this.time.value += dt; this.dome.position.copy(cam.position); const s = this.texel * 4 || 1, f = this.sun.target.position; f.set(Math.round(focus.x / s) * s, 0, Math.round(focus.z / s) * s);
    this.sun.position.copy(f).addScaledVector(this.sunDir, 350);
  }
}
