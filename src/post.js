// What happens to the picture after the city is drawn: contact shade in the corners, glow round bright things, haze towards the sun, and the final grade.
import * as THREE from 'three';
const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', HF = THREE.HalfFloatType;
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), qs = new THREE.Scene(); quad.frustumCulled = false; qs.add(quad);
const pass = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false });
const POS = `uniform sampler2D tDepth;uniform mat4 uInv;uniform vec2 uNF;float lin(float d){return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x));}vec3 pos(vec2 uv){float d=texture2D(tDepth,uv).x;vec4 p=uInv*vec4(uv*2.-1.,d*2.-1.,1.);return p.xyz/p.w;}`;

export class Post {
  constructor(r, lean = false) { // lean: half the memory for the picture, for phones
    const small = lean && r.extensions.has('EXT_color_buffer_float') ? { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat } : {};
    this.r = r; const rt = (o = {}) => new THREE.WebGLRenderTarget(2, 2, { type: HF, depthBuffer: false, ...small, ...o }); this.main = rt({ depthBuffer: true, samples: 4 }); this.main.depthTexture = new THREE.DepthTexture(2, 2, THREE.UnsignedIntType);
    this.ao = [rt({ type: THREE.UnsignedByteType, format: THREE.RGBAFormat }), rt({ type: THREE.UnsignedByteType, format: THREE.RGBAFormat })]; this.mip = Array.from({ length: 5 }, () => [rt(), rt()]); const V2 = () => ({ value: new THREE.Vector2() }), inv = { value: new THREE.Matrix4() }, nf = V2(), dep = { value: this.main.depthTexture };
    this.mAO = pass(`varying vec2 vUv;${POS}uniform vec2 uPx;uniform float uProj;
      float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
      void main(){float d0=texture2D(tDepth,vUv).x;if(d0>=.99999){gl_FragColor=vec4(1.);return;}vec3 p=pos(vUv);
        vec3 r=pos(vUv+vec2(uPx.x,0.))-p,l=p-pos(vUv-vec2(uPx.x,0.)),u=pos(vUv+vec2(0.,uPx.y))-p,b=p-pos(vUv-vec2(0.,uPx.y));
        vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(u.z)<abs(b.z)?u:b));
        float occ=0.,ph=ign(gl_FragCoord.xy);for(int s=0;s<2;s++){float R=s==0?.42:2.4;float px=clamp(R*uProj/-p.z,3.*uPx.y,.32);float o=0.;
          for(int i=0;i<4;i++){float a=(float(i)+ph)*1.5707963;vec2 dir=vec2(cos(a)*uPx.x/uPx.y,sin(a));float h=0.;
            for(int j=1;j<=3;j++){float t=(float(j)-.35+ph*.6)/3.;vec3 q=pos(vUv+dir*px*t*t)-p;float q2=dot(q,q);float c=dot(q,n)/sqrt(q2+1e-6)-.09;h=max(h,c*max(0.,1.-q2/(R*R)));}
            o+=h;}
          occ+=o*(s==0?.20:.24);}
        gl_FragColor=vec4(clamp(1.-occ*1.15,0.,1.),0.,0.,1.);}`, { tDepth: dep, uInv: inv, uNF: nf, uPx: V2(), uProj: { value: 1 } });
    this.mBlur = pass(`varying vec2 vUv;${POS}uniform sampler2D tA;uniform vec2 uDir;void main(){float z=lin(texture2D(tDepth,vUv).x),s=0.,w=0.;for(int i=-3;i<=3;i++){vec2 u=vUv+uDir*float(i);float k=exp(-float(i*i)*.12)*exp(-abs(lin(texture2D(tDepth,u).x)-z)/(z*.02+.03));s+=texture2D(tA,u).r*k;w+=k;}gl_FragColor=vec4(s/w,0.,0.,1.);}`, { tDepth: dep, uInv: inv, uNF: nf, tA: { value: null }, uDir: V2() });
    this.mDown = pass(`varying vec2 vUv;uniform sampler2D tA;uniform vec2 uPx;uniform float uCut;vec3 g(vec2 o){vec3 c=min(texture2D(tA,vUv+o*uPx).rgb,vec3(24.));if(uCut>0.){float l=max(c.r,max(c.g,c.b));c*=smoothstep(uCut,uCut*3.,l)/(1.+l*.12);}return c;}void main(){gl_FragColor=vec4(g(vec2(0.))*.25+(g(vec2(-1.))+g(vec2(1.))+g(vec2(-1.,1.))+g(vec2(1.,-1.)))*.125+(g(vec2(-2.,0.))+g(vec2(2.,0.))+g(vec2(0.,2.))+g(vec2(0.,-2.)))*.0625,1.);}`, { tA: { value: null }, uPx: V2(), uCut: { value: 0 } });
    this.mUp = pass(`varying vec2 vUv;uniform sampler2D tA,tB;uniform vec2 uPx;void main(){vec3 s=vec3(0.);for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)s+=texture2D(tA,vUv+vec2(i,j)*uPx).rgb*(i==0?2.:1.)*(j==0?2.:1.)/16.;gl_FragColor=vec4(texture2D(tB,vUv).rgb+s*.9,1.);}`, { tA: { value: null }, tB: { value: null }, uPx: V2() });
    this.mOut = pass(`varying vec2 vUv;uniform sampler2D tC,tA,tB;${POS}uniform float uAO,uBloom,uSeed,uNight;uniform vec2 uPx;uniform vec3 uSunV,uSunC,uHaze,uMe;uniform mat4 uWas,uCam;uniform float uShut;
      void main(){vec3 c=texture2D(tC,vUv).rgb;float d=texture2D(tDepth,vUv).x;vec3 p=pos(vUv);float z=length(p),sky=step(.99999,d);
        #ifdef SHARP
          vec3 e=texture2D(tC,vUv+vec2(uPx.x,0.)).rgb+texture2D(tC,vUv-vec2(uPx.x,0.)).rgb+texture2D(tC,vUv+vec2(0.,uPx.y)).rgb+texture2D(tC,vUv-vec2(0.,uPx.y)).rgb;vec3 s=c+(c-e*.25)*.35;c=mix(c,clamp(s,c*.6,c*1.5),1.-sky);
        #endif
        #ifdef BLUR
          // a half-open shutter: what the camera's own movement smears, but not the rider, who moves along with it
          {vec3 wp=(uCam*vec4(p,1.)).xyz,m=(wp-uMe)*vec3(1.,.8,1.);float own=smoothstep(1.15,1.5,length(m));vec4 q=uWas*vec4(wp,1.);vec2 vel=(vUv-(q.xy/q.w*.5+.5))*uShut*own;float k=length(vel);if(k>uPx.x*.7&&q.w>0.){vel*=min(1.,.03/k);float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;float w=1.;for(int i=-3;i<=3;i++){if(i==0)continue;vec2 u=vUv+vel*(float(i)+j)/7.;vec3 r=(uCam*vec4(pos(u),1.)).xyz-uMe;float g=step(1.2,length(r*vec3(1.,.8,1.)));c+=texture2D(tC,u).rgb*g;w+=g;}c/=w;}}
        #endif
        float ao=mix(1.,texture2D(tA,vUv).r,uAO*exp(-z/220.)*mix(.35,1.,smoothstep(.7,2.5,z)));float lu=dot(c,vec3(.3,.6,.1));c*=mix(vec3(ao),vec3(1.),clamp(lu*.22,0.,.45))*mix(vec3(1.),vec3(1.05,.99,.94),1.-ao);
        float sd=max(0.,dot(normalize(p),uSunV)),far=(1.-sky)*(1.-exp(-z/1500.));c=mix(c,uHaze,far*.22);c+=uSunC*(pow(sd,5.)*.10+pow(sd,24.)*.16)*((1.-sky)*(1.-exp(-z/420.))+sky*.35);
        c+=texture2D(tB,vUv).rgb*uBloom;gl_FragColor=vec4(max(c,0.),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        c=gl_FragColor.rgb;float l=dot(c,vec3(.2126,.7152,.0722));c=max(mix(vec3(l),c,mix(.72,1.26,smoothstep(.03,.34,l))),0.);c=mix(c,c*c*(3.-2.*c),.40);c*=mix(vec3(1.,1.,1.01),vec3(1.015,1.,.975),smoothstep(.15,.75,l));
        vec2 v=vUv-.5;c*=1.-dot(v,v)*.30;float n=fract(sin(dot(gl_FragCoord.xy+uSeed,vec2(12.9898,78.233)))*43758.5453)-.5;c+=n*(.014+.012*uNight);gl_FragColor=vec4(c,1.);
      }`, { tC: { value: this.main.texture }, tA: { value: null }, tB: { value: null }, tDepth: dep, uInv: inv, uNF: nf, uAO: { value: 1 }, uBloom: { value: .5 }, uSeed: { value: 0 }, uNight: { value: 0 }, uPx: V2(), uSunV: { value: new THREE.Vector3() }, uSunC: { value: new THREE.Color() }, uHaze: { value: new THREE.Color() }, uMe: { value: new THREE.Vector3(0, -99, 0) }, uWas: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Matrix4() }, uShut: { value: 0 } });
    this.mOut.toneMapped = true; this.white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); this.white.needsUpdate = true; this.size = new THREE.Vector2(); this.full = this.glow = true; this.black = new THREE.DataTexture(new Uint8Array(4), 1, 1); this.black.needsUpdate = true;
  }
  draw(m, target) { quad.material = m; this.r.setRenderTarget(target); this.r.render(qs, qcam); }
  /** Edge samples: fewer on small machines. */
  samples(n) { if (this.main.samples !== n) { this.main.dispose(); this.main.samples = n; } }
  fit() { this.r.getDrawingBufferSize(this.size); const { x: w, y: h } = this.size; if (this.w === w && this.h === h) return; this.w = w; this.h = h; this.main.setSize(w, h); const a = [Math.ceil(w / 2), Math.ceil(h / 2)]; for (const t of this.ao) t.setSize(...a); this.mip.forEach((p, i) => p.forEach(t => t.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))))); }
  render(scene, cam, sky) {
    this.fit(); const { r, w, h, mOut: O } = this; r.setRenderTarget(this.main); r.render(scene, cam); this.calls = { calls: r.info.render.calls, triangles: r.info.render.triangles };
    O.uniforms.uInv.value.copy(cam.projectionMatrixInverse); O.uniforms.uNF.value.set(cam.near, cam.far);
    if (this.full) { const u = this.mAO.uniforms; u.uPx.value.set(1 / w, 1 / h); u.uProj.value = cam.projectionMatrix.elements[5] * .5; this.draw(this.mAO, this.ao[0]); const b = this.mBlur.uniforms; b.tA.value = this.ao[0].texture; b.uDir.value.set(2 / w, 0); this.draw(this.mBlur, this.ao[1]); b.tA.value = this.ao[1].texture; b.uDir.value.set(0, 2 / h); this.draw(this.mBlur, this.ao[0]); }
    let up = null; if (this.glow) { const d = this.mDown.uniforms, U = this.mUp.uniforms, n = this.mip.length; for (let i = 0; i < n; i++) { const src = i ? this.mip[i - 1][0] : this.main; d.tA.value = src.texture; d.uPx.value.set(1 / src.width, 1 / src.height); d.uCut.value = i ? 0 : 1.15; this.draw(this.mDown, this.mip[i][0]); }
    up = this.mip[n - 1][0]; for (let i = n - 2; i >= 0; i--) { U.tA.value = up.texture; U.tB.value = this.mip[i][0].texture; U.uPx.value.set(1 / up.width, 1 / up.height); this.draw(this.mUp, up = this.mip[i][1]); } }
    const o = O.uniforms; o.tA.value = this.full ? this.ao[0].texture : this.white; o.tB.value = up ? up.texture : this.black; o.uPx.value.set(1 / w, 1 / h); o.uSeed.value = (o.uSeed.value + 7.31) % 97; o.uNight.value = sky.night.value; o.uBloom.value = .16 + .16 * sky.night.value; o.uSunV.value.copy(sky.sunDir).transformDirection(cam.matrixWorldInverse); o.uSunC.value.copy(sky.sun.color).multiplyScalar(sky.sun.intensity * .22 * (1 - sky.night.value * .8)); o.uHaze.value.copy(sky.horizon);
    { const e = cam.matrixWorld.elements, f = o.uCam.value.elements; if (Math.hypot(e[12] - f[12], e[13] - f[13], e[14] - f[14]) > 1.6) o.uShut.value = 0; } o.uCam.value.copy(cam.matrixWorld); this.draw(O, null); o.uWas.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  }
}

/** The city as the cars see it: a small cube picture taken at the rider, renewed one side at a time. */
export class Probe {
  constructor(r, scene, pm) { this.r = r; this.scene = scene; this.pm = pm; this.rt = new THREE.WebGLCubeRenderTarget(256, { type: HF, generateMipmaps: false }); this.one = new THREE.WebGLRenderTarget(256, 256, { type: HF, generateMipmaps: false }); this.calm = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: this.one.texture } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 v;uniform sampler2D t;void main(){vec3 c=texture2D(t,v).rgb;gl_FragColor=vec4(c.r+c.g+c.b<1e6?min(c,vec3(9.)):vec3(1.),1.);}' }); this.cam = new THREE.CubeCamera(.6, 1500, this.rt); this.side = -1; this.at = null; this.users = []; this.rest = 0; for (const c of this.cam.children) c.layers.set(1); }
  /** env: what they mirror until the first picture is ready; it has the same size, so no shader changes later. */
  use(env, ...m) { this.users.push(...m); for (const q of m) q.envMap = env; }
  update(x, z, hour) {
    if (this.rest-- > 0) return;
    if (this.side < 0) { if (this.at && Math.hypot(x - this.at[0], z - this.at[1]) < 18 && Math.abs(hour - this.at[2]) < .12) return; this.at = [x, z, hour]; this.cam.position.set(x, 1.5, z); this.cam.updateMatrixWorld(true); if (this.cam.coordinateSystem !== this.r.coordinateSystem) { this.cam.coordinateSystem = this.r.coordinateSystem; this.cam.updateCoordinateSystem(); this.cam.updateMatrixWorld(true); } this.side = 0; }
    const r = this.r; this.rest = 2; r.setRenderTarget(this.one); r.render(this.scene, this.cam.children[this.side]); r.setRenderTarget(this.rt, this.side); quad.material = this.calm; r.render(qs, qcam); r.setRenderTarget(null); // one glint thousands of times brighter than white would set every car alight
    if (++this.side < 6) return; this.side = -1; const old = this.env; this.env = this.pm.fromCubemap(this.rt.texture); for (const m of this.users) m.envMap = this.env.texture; old?.dispose();
  }
}
