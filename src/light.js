// The sky visibility and the first bounce from façades are independent.
// Both are sampled in world space, including on passing traffic and people.
import * as THREE from 'three';
import { bitmap } from './surface.js';
import { PHONE, THRIFT } from './device.js';
const W = 1843, H = 1664, CELL = 4, X0 = -5054, Z0 = -2218;

function field(image,red=false) {
  const t=new THREE.Texture(image);
  if(red) { t.format=THREE.RedFormat; t.unpackAlignment=1; }
  t.onUpdate=()=>{ t.image.close?.(); t.onUpdate=null; };
  t.flipY=false;
  t.generateMipmaps=false;
  t.minFilter=t.magFilter=THREE.LinearFilter;
  t.needsUpdate=true;
  return t;
}

export async function skyLight() {
  const [sky,walls]=await Promise.all([
    bitmap('sky.webp',false),
    THRIFT ? null : bitmap('daylight.webp',false).catch(()=>null)
  ]);
  const t=field(sky,true), bounce=walls && field(walls);
  for(const k of ['standard','physical']) {
    const u=THREE.ShaderLib[k].uniforms;
    u.tSky={value:t};
    if(bounce) { u.tDaylight={value:bounce}; u.uWallLight={value:1}; }
  }
  const C=THREE.ShaderChunk;
  C.lights_pars_begin += `
    uniform sampler2D tSky;
    float skySeen(vec3 p,vec3 n){vec2 u=(p.xz+n.xz*3.-vec2(${X0}.,${Z0}.))/vec2(${W * CELL}.,${H * CELL}.);if(u.x<.001||u.y<.001||u.x>.999||u.y>.999)return 1.;
      float v=texture2D(tSky,vec2(u.x*.5,u.y)).r,h=texture2D(tSky,vec2(u.x*.5+.5,u.y)).r*127.5,k=clamp(p.y/max(h,3.),0.,1.);return mix(v,1.,k*k);}`;
  if(bounce) C.lights_pars_begin+=`
    uniform sampler2D tDaylight;
    uniform float uWallLight;
    vec3 streetBounce(vec3 p,vec3 n,vec3 sun) {
      // The adjacent panels hold morning, noon and afternoon. Interpolate
      // linear irradiance, undoing the square-root encoding before blending.
      vec2 uv=(p.xz+2.6*n.xz-vec2(${X0}.,${Z0}.))/vec2(7376.,6656.);
      uv=clamp(uv,.0015,.9985);
      vec2 noon=vec2((uv.x+1.)/3.,uv.y);
      vec3 a=texture2D(tDaylight,noon).rgb;
      vec3 b=texture2D(tDaylight,noon-vec2(sign(sun.x)/3.,0.)).rgb;
      float time=clamp(abs(sun.x)/.857,0.,1.);
      // A wall that receives sun faces away from the solar azimuth.
      // Let the reflected field reach the shaded side of passing objects.
      float facing=1.-.56*dot(sun.xz,n.xz)-.13*n.y;
      return .22*mix(a*a,b*b,time)*facing;
    }`;
  const ambient='vec3(.34,.295,.245)*(1.-v)*(.35+.65*v)*(.75-.25*nw.y)';
  C.lights_fragment_end = `
    #if defined(RE_IndirectDiffuse)
      {vec3 pw=-vViewPosition*mat3(viewMatrix)+cameraPosition,nw=geometryNormal*mat3(viewMatrix);float v=skySeen(pw,nw);
      irradiance*=v;
      #if NUM_DIR_LIGHTS>0
        vec3 fill=${ambient};
        ${bounce?`
        float street=1.-smoothstep(3.,21.,pw.y);
        // Keep a small sky interreflection term in alleys. Above the
        // sampled street volume ease back to the roof approximation.
        ${PHONE?'street*=1.-smoothstep(42.,76.,length(vViewPosition));':''}
        if(street>0. && uWallLight>0.) {
          vec3 sun=directionalLights[0].direction*mat3(viewMatrix);
          fill=mix(fill,streetBounce(pw,nw,sun)+.26*fill,street);
        }
        fill*=uWallLight;`:''}
        irradiance+=directionalLights[0].color*fill;
      #endif
      #if defined(RE_IndirectSpecular)
        radiance*=mix(.30,1.,smoothstep(.0,.9,v));
      #endif
      }
    #endif
  ` + C.lights_fragment_end;
}
