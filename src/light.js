// Light from the sky, as a city lets it in: little in lanes and arcades, all of it on the roofs; what the walls take away comes back as warm light from the sunlit side.
// The picture is made by scripts/skyview.mjs. The change is made in three's own lighting code, so every material has it.
import * as THREE from 'three';
import { bitmap } from './surface.js';
const W = 1843, H = 1664, CELL = 4, X0 = -5054, Z0 = -2218;

export async function skyLight() {
  const t = new THREE.Texture(await bitmap('sky.webp', false)); t.format = THREE.RedFormat; t.unpackAlignment = 1; t.onUpdate = () => { t.image.close?.(); t.onUpdate = null; }; /* one channel, a quarter of the memory */ t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  for (const k of ['standard', 'physical']) THREE.ShaderLib[k].uniforms.tSky = { value: t }; const C = THREE.ShaderChunk;
  C.lights_pars_begin += `
    uniform sampler2D tSky;
    float skySeen(vec3 p,vec3 n){vec2 u=(p.xz+n.xz*3.-vec2(${X0}.,${Z0}.))/vec2(${W * CELL}.,${H * CELL}.);if(u.x<.001||u.y<.001||u.x>.999||u.y>.999)return 1.;
      float v=texture2D(tSky,vec2(u.x*.5,u.y)).r,h=texture2D(tSky,vec2(u.x*.5+.5,u.y)).r*127.5,k=clamp(p.y/max(h,3.),0.,1.);return mix(v,1.,k*k);}`;
  C.lights_fragment_end = `
    #if defined(RE_IndirectDiffuse)
      {vec3 pw=-vViewPosition*mat3(viewMatrix)+cameraPosition,nw=geometryNormal*mat3(viewMatrix);float v=skySeen(pw,nw);
      irradiance*=v;
      #if NUM_DIR_LIGHTS>0
        irradiance+=directionalLights[0].color*vec3(.34,.295,.245)*(1.-v)*(.35+.65*v)*(.75-.25*nw.y);
      #endif
      #if defined(RE_IndirectSpecular)
        radiance*=mix(.30,1.,smoothstep(.0,.9,v));
      #endif
      }
    #endif
  ` + C.lights_fragment_end;
}
