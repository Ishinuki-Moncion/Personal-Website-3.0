import * as THREE from 'three';
import { makeLandLookup } from './data/land-mask.mjs?v=1';
import { makeReliefLookup } from './data/relief-mask.mjs?v=1';
import { TOKYO, DALLAS, AREAS, latLonToXYZ, xyzToLatLon } from './data/places.mjs?v=2';
import { sunSubpoint } from './sky-math.mjs?v=1';
import { AIR_GLSL, AIR_STRENGTH, HAZE, HAZE_GLSL, airAt, riseAt } from './air.mjs?v=2';
import { FRONT, GLSL_FRONT, frontAt } from './front.mjs?v=1';
import { GLSL_ROUND, placeUnder, roundAt } from './round.mjs?v=1';
import { ORBIT_TILT } from './satellite.mjs?v=2';
import { spring, springStep, springSet } from './spring.mjs?v=1';
import { AMBER, EARTH, litGL, shownGL } from './look.mjs?v=4';

const DEG = Math.PI / 180;
export const INTRO_S = 1.2;
export const ORBIT_R = 1.45;
const ARC_START = 0.55, ARC_DUR = 1.6;
const PULSE_AT = 0.75;
export const RUN = { calm: [0.5, 1.4], japan: 0.6, tokyo: 0.8, wait: 1.6, first: 0.9, tail: 0.06 };
const CITY_KM = 90, CITY_KM_W = 180, CITY_I = 0.2, CITY_GAIN = 3.0;
export const JAPAN = { lat: 36.6, lon: 137.6 };
export const FOOT_DEG = 14;
export const DETAIL_S = 1.2;
const TOKYO_MARK = 0.0085, MARK_Q = 2.4;
const LIGHT_GAIN = 7.0;
export const TILE_NEAR_OPEN = [0.62, 1.2], TILE_ZOOM_OPEN = [1.2, 2.4];
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const glf = v => v.toFixed(2);
export const GLINT = { core: [1100, 0.80], patch: [170, 0.15], sheen: [30, 0.016] }, TWILIGHT = { sea: 0.0022, land: 0.44, width: 0.034 };
export const GLASS = { day: [0.0004, 0.0008, 0.0009], rim: [0.0016, 0.0036, 0.0042] };
export const ENGRAVED = { step: 0.65, least: 3.8, ink: 0.158, tone: 0.014, dusk: 0.55 };
const SWAY_SPIN = 8 * Math.PI / 180, SWAY_TILT = 2.5 * Math.PI / 180, SWAY_S = 32;
const IDLE_MAX = (2 * Math.PI) / 180;
const maxBlend = m => Object.assign(m, { blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation });

const lin = hex => { const c = new THREE.Color(hex); return new THREE.Vector3(c.r, c.g, c.b); };

const GLSL_COMMON = `
uniform float uExposure;
// hue-preserving roll-off: compress by the brightest channel, so a hot cyan stays cyan
vec3 tonemap(vec3 c){ c = max(c, 0.0); float m = max(max(c.r, c.g), c.b); return m > 1e-5 ? c * ((1.0 - exp(-m * uExposure)) / m) : c; }
vec3 toSRGB(vec3 c){ c = clamp(c, 0.0, 1.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0/2.4)) - 0.055, step(vec3(0.0031308), c)); }
// 1 when the segment camera->p clears the unit sphere, soft near the limb
float sphereVis(vec3 cam, vec3 p){
  vec3 d = p - cam; float t = clamp(dot(-cam, d) / dot(d, d), 0.0, 1.0);
  return smoothstep(0.985, 1.003, length(cam + d * t));
}
`;
export const GLSL_GLOBE = GLSL_COMMON + `
uniform vec4 uLens; uniform float uFade;
// GP1 (glow.mjs): a material compiled with GLOW writes its light alone, linear, into the glow's source, whose texel is
// uGlowPx device px; uGlowGain is that mesh's share
#ifdef GLOW
uniform float uGlowPx, uGlowGain;
#define FRAG_XY (gl_FragCoord.xy * uGlowPx)
#else
#define FRAG_XY gl_FragCoord.xy
#endif
float lensK(){
  float d = length(FRAG_XY - uLens.xy);
  return mix(1.0, 1.0 - smoothstep(uLens.z - 1.5, uLens.z + 0.5, d), uLens.w);
}
float globeK(){ return lensK() * uFade; }
/* THE HOLOGRAM'S SHARE, for the ball, its dots, its coasts and its air: on the way to the map of Japan the material changes behind a front that runs out from Tokyo (front.mjs; the map draws the change). While
   the map is there the hologram stands whole before it and is gone behind it, so nothing cross-fades; without the map (uFront.w 0 or less) it has its share as everything has. The line, the marks and the
   orbit keep their own fade. */
${GLSL_FRONT}${GLSL_ROUND}float holoK(){ return uFront.w > 0.0 ? lensK() * uFront.w * (1.0 - onMap(FRAG_XY)) : globeK(); }
// 1 on the ball, 0 off it, smooth over a pixel and a half: its edge is the ring's radius at every level (placeCamera)
float ballCover(){ return smoothstep(-0.8, 0.8, uLens.z - length(FRAG_XY - uLens.xy)); }
`;

const PLAIN = 1.9999;
export const lensAt = (u, [, n, N]) => (u >= 1 || n > PLAIN ? u : Math.sin(n * Math.atan(Math.tan(Math.asin(N) / n) * u / (1 + Math.sqrt(1 - u * u)))) / N);
export const GLSL_BENT = `
uniform vec4 uLens; uniform vec3 uRound; uniform vec2 uRes;
float lensAt(float u){ return u >= 1.0 ? u : sin(uRound.y * atan(tan(asin(uRound.z) / uRound.y) * u / (1.0 + sqrt(1.0 - u * u)))) / uRound.z; }
/* how much larger the lens makes what stands at c (1: there is none) */
float swell(vec4 c){ if (uRound.y > ${PLAIN} || c.w <= 0.0) return 1.0; float u = max(length((c.xy / c.w - 2.0 * uLens.xy / uRes + 1.0) / (2.0 * uLens.z / uRes)), 1e-6); return lensAt(u) / u; }
vec4 bent(vec4 c){
  if (uRound.y > ${PLAIN} || c.w <= 0.0) return c;
  vec2 k = 2.0 * uLens.z / uRes, o = 2.0 * uLens.xy / uRes - 1.0, q = (c.xy / c.w - o) / k; float u = max(length(q), 1e-6);
  return vec4((o + q * (lensAt(u) / u) * k) * c.w, c.zw);
}
`;

export function createGlobe({ candidates, sunHour = null, footDim = 0, from = null }) {
  const START = from ?? DALLAS;
  const C = {
    ice: lin(EARTH.white), teal: lin('#343f42'), deep: lin(AMBER.around),
    signal: lin(EARTH.coast), signalHot: lin(EARTH.white), event: lin('#ff9e2c'), eventHot: lin('#ffd9a0'), orbit: lin(EARTH.orbit),
    spark: lin(EARTH.sparks[0]), sparkHot: lin(EARTH.sparks[1]),
  };
  const col = v => ({ value: v });
  const pick = (obj, ...keys) => { const o = { uLens: obj.uLens, uFade: obj.uFade, uRound: obj.uRound, uRes: obj.uRes }; for (const k of keys) o[k] = obj[k]; return o; };

  const U = {
    uLens: { value: new THREE.Vector4(0, 0, 1e5, 0) }, uFade: { value: 1 },
    uDotK: { value: 1 },
    uMarkK: { value: 1 },
    uTime: { value: 0 }, uReveal: { value: 0 }, uExposure: { value: 1.45 },
    uSun: { value: new THREE.Vector3(1, 0, 0) },
    uHover: { value: -1 },
    uFocus: { value: new THREE.Vector4(0, 1, 0, 0) },
    uPulse0: { value: -100 }, uRings: { value: 2 },
    uDpr: { value: 1 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uZoom: { value: 0 },
    uPx: { value: 1 / 300 },
    uObjPx: { value: 300 },
    uFootN: { value: new THREE.Vector3(...latLonToXYZ(JAPAN.lat, JAPAN.lon)) },
    uFootK: { value: new THREE.Vector3(Math.cos(FOOT_DEG * DEG), Math.cos(3 * FOOT_DEG * DEG), footDim) },
    uFootA: { value: 1 },
    uFootP: { value: 0 },
    uEyeA: { value: 0 },
    uRise: { value: new THREE.Vector3(1, 0, 0) },
    uAirK: { value: 1 },
    uHazeK: { value: 1 },
    uFront: { value: new THREE.Vector4(0, 0, 0, 0) },
    uWords: { value: new THREE.Vector4() },
    uOcean: { value: 0 },
    uRound: { value: new THREE.Vector3(1, 2, 1) },
  };
  const blank = () => { const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); t.needsUpdate = true; return t; };
  const TX = { land: { value: blank() }, lightsW: { value: blank() }, lightsJ: { value: blank() } };

  const camera = new THREE.PerspectiveCamera(22, 1, 0.1, 50);
  const root = new THREE.Group();
  const followGroup = new THREE.Group();
  const tiltGroup = new THREE.Group();
  const earth = new THREE.Group();
  tiltGroup.add(earth); followGroup.add(tiltGroup); root.add(followGroup);
  const meshes = [];
  const add = (mesh, order, { parent = earth, screen = false } = {}) => {
    mesh.frustumCulled = false; mesh.renderOrder = order; parent.add(mesh); meshes.push(mesh);
    if (screen) Object.assign(mesh.material, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneMinusDstColorFactor, blendDst: THREE.OneFactor });
    return mesh;
  };

  const v3l = a => `vec3(${a.map(v => v.toFixed(4)).join(', ')})`, lobe = ([p, k]) => `pow(sp, ${p.toFixed(1)}) * ${k.toFixed(3)}`;
  const bodyMat = new THREE.ShaderMaterial({
    uniforms: { ...pick(U, 'uSun', 'uExposure', 'uReveal', 'uOcean', 'uFront'), uLand: TX.land, uLightsW: TX.lightsW, uLightsJ: TX.lightsJ, cSignal: col(C.signal), cIce: col(C.ice), cEvent: col(C.event), cEventHot: col(C.eventHot) },
    vertexShader: `
      varying vec3 vW; varying vec3 vN; varying vec3 vO;
      void main(){
        vO = position;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz; vN = normalize(mat3(modelMatrix) * position);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: GLSL_GLOBE + `
      uniform vec3 uSun, cSignal, cIce, cEvent, cEventHot; uniform float uReveal, uOcean; uniform sampler2D uLand, uLightsW, uLightsJ; uniform mat4 modelMatrix;
      varying vec3 vW; varying vec3 vN; varying vec3 vO;
      const vec3 VOID = ${shownGL(EARTH.black)};   // the ball's own black, display space
      void main(){
        vec3 n, v, o;
        if (uRound.y > ${PLAIN}) { n = normalize(vN); v = normalize(cameraPosition - vW); o = normalize(vO); }
        else { vec2 q = (FRAG_XY - uLens.xy) / uLens.z; n = placeUnder(q); v = eyeOver(q, n); o = n * mat3(modelMatrix); }   // the rounder view: which place stands under this pixel, and seen from where
        float ndl = dot(n, uSun); float ndv = clamp(dot(n, v), 0.0, 1.0);
        float day = smoothstep(-0.10, 0.65, ndl), lit = smoothstep(-0.12, 0.75, ndl);
        float term = exp(-pow(ndl / 0.32, 2.0));                 // the limb is brightest toward the terminator
        // the glass: nearly black, a little lighter by day and at its edge
        vec3 c = (${v3l(GLASS.day)} * lit + ${v3l(GLASS.rim)} * pow(1.0 - ndv, 3.2) * (0.16 + 1.15 * lit)) * uReveal;
        // a breath of light on its silhouette
        c += cSignal * (0.006 + 0.040 * day + 0.010 * term) * pow(1.0 - ndv, 10.0) * uReveal;
        // once the detail has landed: the sun on the sea, a faint lift along the coasts, the day and night line, the cities
        if (uOcean > 0.001) {
          vec2 uv = vec2(fract(atan(o.z, -o.x) / 6.2831853 + 1.0), acos(clamp(o.y, -1.0, 1.0)) / 3.14159265);   // the world's pictures, row 0 = 90 N
          vec2 lm = texture2D(uLand, uv).rg;
          float sea = 1.0 - smoothstep(0.35, 0.65, lm.r);
          /* THE LAND IS DRAWN WITH LINES, as an engraver would: its parallels, very fine. By night they are hardly there; as the Sun stands over it they turn white, over a breath of its light; on the line of day and night
             they are gold. Where they would run closer than two or three pixels they are the tone they come to, so nothing beats against the pixels */
          float per = min(${(180 / Math.PI / ENGRAVED.step).toFixed(3)}, uLens.z / ${ENGRAVED.least.toFixed(2)}), la = asin(clamp(o.y, -1.0, 1.0)) * per, wl = max(fwidth(la), 1e-4);   // per: lines to a radian
          float hair = mix(clamp(0.95 - abs(fract(la) - 0.5) / wl, 0.0, 1.0), 0.9 * wl, smoothstep(0.30, 0.52, wl)) * min(1.0, ${ENGRAVED.ink.toFixed(3)} * uLens.z / per);   // a line is a pixel wide: where fewer pixels make the ball it has less ink
          float sunny = smoothstep(0.0, 0.85, ndl), dusk = exp(-pow((ndl + 0.03) / ${TWILIGHT.width.toFixed(4)}, 2.0));
          vec3 ink = mix(mix(${litGL(EARTH.land[0])}, ${litGL(EARTH.land[1])}, sunny), cEvent * 0.50, dusk * ${ENGRAVED.dusk.toFixed(2)});
          c += (ink * hair + cIce * ${ENGRAVED.tone.toFixed(4)} * sunny) * (1.0 - sea) * uOcean * uReveal;
          // the sun is mirrored in the sea by day only, so the night's sea stays black; low over the water it is warm
          float sp = max(dot(reflect(-uSun, n), v), 0.0);
          float glint = (${lobe(GLINT.core)} + ${lobe(GLINT.patch)} + ${lobe(GLINT.sheen)}) * smoothstep(0.04, 0.34, ndv);
          vec3 glintC = mix(cEventHot, mix(cIce, vec3(1.0, 0.98, 0.94), smoothstep(0.9965, 0.9999, sp)), smoothstep(0.05, 0.45, ndl));   // white at its heart alone: the light round it is the sea's ice, or it reads as a brown smudge
          c += (glintC * glint + cSignal * lm.g * 0.006) * sea * day * smoothstep(0.0, 0.25, ndl) * uOcean * uReveal;
          // the line the land's dots draw in amber runs on across the water, just on the night side of it (the afterglow)
          c += cEvent * ${TWILIGHT.sea.toFixed(4)} * exp(-pow((ndl + 0.05) / ${TWILIGHT.width.toFixed(4)}, 2.0)) * sea * uOcean * uReveal;
          /* the cities as light: the night picture itself (stored level / 15; linear light is its square), from gold to
             nearly white (look.mjs EARTH), the Japan picture in its box; the dots over it are its sparks.
             NO SHIMMER (25 December 2026): Japan's picture is five times finer than the world's, and at the Earth four to seven of its cells lay under one pixel, one of them read: as the globe sways its
             cities twinkled falsely, and a fifth of their light was lost. So each picture is read where its cells fit the pixels, at four places in the pixel, and what is read is averaged as light. */
          vec2 ux = dFdx(uv), uy = dFdy(uv); ux.x -= floor(ux.x + 0.5); uy.x -= floor(uy.x + 0.5);   // (not across the picture's seam)
          float fits = 1.0 - smoothstep(1.5, 3.0, max(length(dFdx(o)), length(dFdy(o))) * ${(480 / 24 * 180 / Math.PI).toFixed(1)}), L = 0.0;   // Japan's cells to a pixel
          for (int i = 0; i < 4; i++) {
            float a = float(i) * 0.25 - 0.375, c0 = i == 0 ? -0.125 : i == 1 ? 0.375 : i == 2 ? -0.375 : 0.125; vec2 q = uv + ux * a + uy * c0;   // four of a turned square
            vec2 j = vec2((q.x * 360.0 - 302.0) / 24.0, (q.y * 180.0 - 44.0) / 22.0);
            float inJ = smoothstep(0.0, 0.05, min(min(j.x, 1.0 - j.x), min(j.y, 1.0 - j.y))) * fits, v = textureLod(uLightsW, q, 0.0).r;
            if (inJ > 0.0) v = mix(v, textureLod(uLightsJ, clamp(j, 0.0, 1.0), 0.0).r, inJ);
            L += v * v * 0.25;
          }
          float lv = sqrt(L);
          vec3 li = mix(mix(${litGL(EARTH.cities[0])}, ${litGL(EARTH.cities[1])}, smoothstep(${EARTH.over.slice(0, 2).map(v => v.toFixed(2)).join(', ')}, lv)), ${litGL(EARTH.cities[2])}, smoothstep(${EARTH.over.slice(2).map(v => v.toFixed(2)).join(', ')}, lv)) * (0.55 * L + 2.6 * L * L + 0.030 * smoothstep(0.08, 0.35, lv));
          li *= (1.0 - smoothstep(-0.16, 0.02, ndl)) * uOcean * uReveal;
          float lm0 = max(li.r, 1e-5); c += li * ((1.0 - exp(-lm0 * 1.5)) / lm0);   // rolled off by its red, the brightest: the hue is kept
        }
        vec3 outc = toSRGB(c);
        outc += VOID * (1.0 - outc) + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
        float a = ballCover() * min(1.0, uReveal * 1.2) * holoK();
        gl_FragColor = vec4(outc * a, a);
      }`,
    transparent: false, depthWrite: true,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const bodyMesh = add(new THREE.Mesh(new THREE.SphereGeometry(1, 160, 112), bodyMat), 2);

  const N = Math.max(1000, Math.round(candidates));
  const land = makeLandLookup(), relief = makeReliefLookup();
  const spacing = Math.sqrt(4 * Math.PI / N);
  const BK = 10, BLON = 36, BLAT = 18;
  function cityLightAt(buckets, x, y, z, lat, lon) {
    let city = 0;
    const by = Math.min(BLAT - 1, Math.floor((lat + 90) / BK)), bx = Math.min(BLON - 1, Math.floor((lon + 180) / BK));
    const span = Math.abs(lat) > 75 ? BLON >> 1 : 1;
    for (let j = Math.max(0, by - 1); j <= Math.min(BLAT - 1, by + 1); j++) {
      for (let k = -span; k <= span; k++) {
        const cell = buckets[j * BLON + ((bx + k + BLON) % BLON)];
        for (let c = 0; c < cell.length; c++) {
          const q = cell[c], dp = x * q[0] + y * q[1] + z * q[2];
          if (dp <= q[5]) continue;
          const f = 1 - Math.acos(Math.min(1, dp)) / q[4]; city += q[3] * f * f * f;
        }
      }
    }
    return city > 0.02 ? 1 - Math.exp(-city * CITY_GAIN) : 0;
  }
  let citiesSet = false;
  function setCities(list) {
    const buckets = Array.from({ length: BLON * BLAT }, () => []);
    for (const [, la, lo, w] of list) {
      const p = latLonToXYZ(la, lo), rad = (CITY_KM + CITY_KM_W * w) / 6371;
      const bx = Math.min(BLON - 1, Math.floor((lo + 180) / BK)), by = Math.min(BLAT - 1, Math.floor((la + 90) / BK));
      buckets[by * BLON + bx].push([p[0], p[1], p[2], CITY_I + (1 - CITY_I) * w, rad, Math.cos(rad)]);
    }
    const pos = dotGeo.getAttribute('aPos').array, aux = dotGeo.getAttribute('aAux');
    for (let i = 0; i < coarseCount; i++) {
      const x = pos[i * 4], y = pos[i * 4 + 1], z = pos[i * 4 + 2];
      const lat = Math.asin(Math.max(-1, Math.min(1, y))) / DEG;
      let lon = Math.atan2(z, -x) / DEG - 180; if (lon < -180) lon += 360;
      aux.array[i * 3] = cityLightAt(buckets, x, y, z, lat, lon);
    }
    aux.needsUpdate = true;
    citiesSet = true;
  }
  const isLand = (lon, lat) => land(((lon + 540) % 360) - 180, Math.max(-89.9, Math.min(89.9, lat)));
  const tmpPos = new Float32Array(N * 4), tmpAux = new Float32Array(N * 3), tmpGeo = new Float32Array(N * 2);
  let count = 0, coarseBox = 0;
  const GA = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < N; i++) {
    const y = 1 - 2 * (i + 0.5) / N, r = Math.sqrt(1 - y * y), th = i * GA;
    const x = Math.cos(th) * r, z = Math.sin(th) * r;
    const lat = Math.asin(y) / DEG;
    let lon = Math.atan2(z, -x) / DEG - 180; if (lon < -180) lon += 360;
    if (!isLand(lon, lat)) continue;
    const k = 1 / Math.max(0.15, Math.cos(lat * DEG));
    let coast = false;
    for (let a = 0; a < 8 && !coast; a++) {
      const ca = Math.cos(a * Math.PI / 4), sa = Math.sin(a * Math.PI / 4);
      if (!isLand(lon + 1.2 * ca * k, lat + 1.2 * sa)) coast = true;
    }
    const hill = relief(lon, lat);
    tmpPos.set([x, y, z, spacing * (coast ? 0.52 : 0.43) * (hill ? 1.12 : 1)], count * 4);
    tmpAux[count * 3] = 0; tmpAux[count * 3 + 1] = (Math.sin(i * 12.9898) * 43758.5453 % 1) * 6.2832; tmpAux[count * 3 + 2] = hill;
    tmpGeo[count * 2] = (lon + 180) / 360; tmpGeo[count * 2 + 1] = (90 - lat) / 180;
    if (lat >= 24 && lat <= 46 && lon >= 122 && lon <= 146) coarseBox++;
    count++;
  }
  const coarseCount = count;
  const quad = geo => {
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]); return geo;
  };
  const dotGeo = quad(new THREE.InstancedBufferGeometry());
  dotGeo.setAttribute('aPos', new THREE.InstancedBufferAttribute(tmpPos.slice(0, count * 4), 4));
  dotGeo.setAttribute('aAux', new THREE.InstancedBufferAttribute(tmpAux.slice(0, count * 3), 3));
  dotGeo.setAttribute('aGeo', new THREE.InstancedBufferAttribute(tmpGeo.slice(0, count * 2), 2));
  dotGeo.instanceCount = count;
  const dotMaterial = fine => new THREE.ShaderMaterial({
    uniforms: {
      ...pick(U, 'uSun', 'uExposure', 'uReveal', 'uTime', 'uFocus', 'uZoom', 'uDotK', 'uObjPx', 'uFootN', 'uFootK', 'uFront'),
      uLightsW: TX.lightsW, uLightsJ: TX.lightsJ, uDprD: U.uDpr, uFine: { value: fine ? 1 : 0 }, uMeshA: { value: fine ? 0 : 1 },
      uFarK: { value: 5 },
      cIce: col(C.ice), cTeal: col(C.teal), cDeep: col(C.deep), cEvent: col(C.spark), cEventHot: col(C.sparkHot), cHot: col(C.signalHot), cDusk: col(C.event),
    },
    vertexShader: GLSL_BENT + `
      attribute vec4 aPos; attribute vec3 aAux;   // x city light (coarse), y flicker phase, z relief (0|1)
      attribute vec2 aGeo;                        // u, v on the world's equirectangular images (row 0 = 90N)
      uniform vec3 uSun, cIce, cTeal, cDeep, cDusk, cHot, uFootN, uFootK; uniform float uTime, uReveal, uZoom, uDotK, uObjPx, uFine, uMeshA; uniform vec4 uFocus;
      uniform sampler2D uLightsW, uLightsJ; uniform float uDprD, uFarK;
      #ifdef GLOW
      uniform float uGlowPx;
      #endif
      varying vec2 vUv; varying vec3 vCol; varying float vGlow; varying float vQuad; varying float vA;
      void main(){
        vec3 n = aPos.xyz;
        vec3 nw = normalize(mat3(modelMatrix) * n);
        vec3 cw = (modelMatrix * vec4(n, 1.0)).xyz;
        float ndv = dot(nw, normalize(cameraPosition - cw));
        float ndl = dot(nw, uSun);
        bool far = ndv < 0.0;
        // assembly: a latitude sweep north -> south; behind it every dot settles onto the surface
        // along its normal from a short distance out, growing from nothing
        float edge = mix(1.25, -1.6, uReveal);
        float rev = clamp((n.y - edge) / 0.45, 0.0, 1.0); rev = rev * rev * (3.0 - 2.0 * rev);
        float night = 1.0 - smoothstep(-0.16, 0.03, ndl);
        float tw = 1.0 - 0.15 * (0.5 + 0.5 * sin(uTime * 1.3 + aAux.y));   // the scarce city-light flicker
        float city = aAux.x;
        if (uFine > 0.5 && !far) {
          // night lights from the images (stored level / 15; linear light is its square); the Japan image in its box
          vec2 j = vec2((aGeo.x * 360.0 - 302.0) / 24.0, (aGeo.y * 180.0 - 44.0) / 22.0);
          bool inJ = j.x >= 0.0 && j.x <= 1.0 && j.y >= 0.0 && j.y <= 1.0;
          float lv = inJ ? textureLod(uLightsJ, j, 0.0).r : textureLod(uLightsW, aGeo, 0.0).r;
          city = 1.0 - exp(-${LIGHT_GAIN.toFixed(1)} * lv * lv);
          city = city > 0.02 ? city : 0.0;
        }
        float glow = far ? 0.0 : city * night * tw;
        float lit = uFocus.w * step(0.99972, dot(n, uFocus.xyz));
        if (uFine > 0.5 && glow <= 0.002 && lit < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }   // the land is the ball's own fine lines: of the dots on the picture only the cities' stand, as its sparks
        float q = (glow > 0.002 || lit > 0.5) ? 2.2 : 1.0;
        float zk = uFine > 0.5 ? mix(1.0, 0.62, uZoom) : mix(1.0, 0.62, uZoom) * uDotK;
        float r = aPos.w * rev * (0.8 + 0.25 * glow * glow + (glow > 0.002 ? 0.0 : 0.2)) * (far ? 0.75 : 1.0) * (1.0 + 0.5 * lit) * zk;
        r *= mix(0.80, 1.06, smoothstep(-0.08, 0.85, ndl));   // one sun: a dot in the light is a little larger than one in the shade, so the ball has a form before it has a colour
        vA = uMeshA;
        if (uFine > 0.5) {
          /* The tile's level of detail (aAux.x: 0 the world; 0.25 the tile's far set, one cell per half-degree block;
             0.5 its near set, every second cell each way; 1 its zoom-only set, the rest). At orbit the tile's cells
             are under a pixel apart, and even one in four of them read as a sharper patch over Japan and Korea
             beside the half-degree world. So only the far set stands there, at uFarK times the radius (the tile
             cells across its block, 5; 10 on the phone's one-degree world: the world's dot size, as it stands for
             its block); the near set arrives first as the view comes down (openB, at twice
             the radius: it stands for four), then the zoom-only set as the cells open into a halftone (open), and
             every set ends at its own radius. sp: css px between neighbouring tile cells (0.1 degree = 0.0017453 rad). */
          float sp = 0.0017453 * uObjPx / uDprD;
          float open = smoothstep(${glf(TILE_ZOOM_OPEN[0])}, ${glf(TILE_ZOOM_OPEN[1])}, sp);
          float openB = smoothstep(${glf(TILE_NEAR_OPEN[0])}, ${glf(TILE_NEAR_OPEN[1])}, sp);
          if (aAux.x > 0.75) vA *= open;
          else if (aAux.x > 0.375) { vA *= openB; r *= mix(2.0, 1.0, open); }
          else if (aAux.x > 0.125) r *= mix(mix(uFarK, 2.0, openB), 1.0, open);
          // never larger than 1.7 css px: the coarser world beside the tile stays a halftone below orbit
          float rpx = min(r * uObjPx, 1.7 * uDprD), rd = max(rpx, 0.75);
          r = rpx / uObjPx;
          vA *= min(1.0, (rpx < 0.75 ? 1.15 : 1.0) * (rpx * rpx) / (rd * rd));   // a sub-pixel dot keeps its light, not its size (2.2 as first built: too pale by day)
          r *= rd / max(rpx, 1e-6);
          q = (glow > 0.002 && rd > 1.6) ? 2.2 : 1.0;     // a lit fine dot gets its halo only once it is a real halftone dot
        }
        #ifdef GLOW
        // GP1: only a lit dot is in the glow's source, as its disc alone, never under 0.9 of a source texel in radius
        // (a smaller dot keeps its light, not its size: it must not flicker between texels as the Earth sways)
        if (glow <= 0.002) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        q = 1.0;
        float gr = r * uObjPx, gmin = 0.9 * uGlowPx;
        if (gr < gmin) { vA *= (gr * gr) / (gmin * gmin); r *= gmin / max(gr, 1e-6); }
        #endif
        vec3 ref = abs(n.y) > 0.99 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
        vec3 t = normalize(cross(ref, n)); vec3 b = cross(n, t);
        vec3 p = n * (1.0015 + 0.30 * (1.0 - rev)) + (t * position.x + b * position.y) * r * q;
        vUv = position.xy * q; vQuad = q;
        // one sun: palest right under it, through ice to teal toward the terminator; night: dim teal
        float dayT = smoothstep(0.0, 0.98, ndl);
        vec3 dayCol = mix(cTeal * 0.62, cIce * 0.62, dayT * (0.45 + 0.55 * dayT * (3.0 - 2.0 * dayT))) + vec3(0.275, 0.231, 0.165) * pow(max(ndl, 0.0), 7.0);
        vec3 nightCol = cTeal * 0.30;
        vec3 base = mix(nightCol, dayCol, smoothstep(-0.10, 0.10, ndl));
        // the one sanctioned cyan->warm transition: a narrow dusk band at the terminator, on the land
        float dusk = exp(-pow((ndl + 0.03) / ${TWILIGHT.width.toFixed(4)}, 2.0));
        base = mix(base, cDusk * 0.42, dusk * ${TWILIGHT.land.toFixed(3)});
        base *= 1.0 + 0.30 * aAux.z;                                                  // relief: the same dot, a little brighter
        base *= far ? 0.0 : mix(0.98, 0.80, pow(1.0 - clamp(ndv, 0.0, 1.0), 2.2));   // a ball: a little less toward its edge
        // F1a: full brightness inside the eye's footprint, falling off smoothly outside it (Japan is the brightest
        // land by its distance from the footprint's centre, never by a border)
        base *= 1.0 - uFootK.z * (1.0 - smoothstep(uFootK.y, uFootK.x, dot(n, uFootN)));
        if (far) base = mix(cTeal * 0.55, cDeep * 0.30, 0.5) * 0.14 * (0.5 + 0.5 * smoothstep(-1.0, -0.2, ndv)) * 1.6 * (1.0 - uZoom);
        base += cHot * lit * 1.4;
        vCol = base * mix(0.35, 1.0, rev); vGlow = glow;
        #ifndef GLOW
        if (uFine > 0.5) vGlow *= mix(0.30, 0.62, smoothstep(0.55, 0.95, glow));   // the light itself is the ball's (the night picture): the dots are its sparks. The coarse set has no picture under it and keeps its own
        #endif
        gl_Position = (r < 1e-5 || vA < 0.002) ? vec4(2.0, 2.0, 2.0, 1.0) : bent(projectionMatrix * viewMatrix * modelMatrix * vec4(p, 1.0));
      }`,
    fragmentShader: GLSL_GLOBE + `
      uniform vec3 cEvent, cEventHot;
      varying vec2 vUv; varying vec3 vCol; varying float vGlow; varying float vQuad; varying float vA;
      void main(){
        float d = length(vUv);
        if (d > vQuad) discard;
        float aa = fwidth(d) * 0.75;
        float disc = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, d);
        float e = vGlow;
        #ifdef GLOW
        gl_FragColor = vec4((cEvent * e * 2.1 + cEventHot * e * e * e * 2.6 * (1.0 - smoothstep(0.0, 0.7, d))) * disc * vA * holoK() * uGlowGain, 1.0);
        return;
        #endif
        vec3 c = vCol * disc;
        c += cEvent * e * 2.1 * disc;
        c += cEventHot * e * e * e * 2.6 * (1.0 - smoothstep(0.0, 0.7, d));
        c += cEvent * e * e * 0.30 * exp(-d * d * 1.1) * (1.0 - smoothstep(vQuad * 0.6, vQuad, d));
        c += vCol * 0.10 * exp(-d * d * 1.5) * step(1.5, vQuad) * (1.0 - smoothstep(vQuad * 0.6, vQuad, d));
        gl_FragColor = vec4(toSRGB(tonemap(c)) * vA * holoK(), 1.0);
      }`,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
  });
  const dotMat = dotMaterial(false);
  const dotMesh = add(new THREE.Mesh(dotGeo, dotMat), 3, { screen: true });
  let fineMesh = null, fineDots = null, detailK = 0, detailOn = false;
  let litGeo = null, litCount = null;
  let density = 1, fullGeo = null, thinGeo = null, thinK = 0;
  function applyDensity() {
    if (!fineMesh) return;
    if (density >= 1) { fineMesh.geometry = fullGeo; return; }
    if (!thinGeo || thinK !== density) {
      const d = fineDots, keep = [];
      for (let i = 0; i < d.count; i++) if (d.aux[i * 3 + 1] / 6.2832 < density) keep.push(i);
      const pos = new Float32Array(keep.length * 4), aux = new Float32Array(keep.length * 3), geo = new Float32Array(keep.length * 2), grow = 1 / Math.sqrt(density);
      keep.forEach((i, k) => {
        pos.set(d.pos.subarray(i * 4, i * 4 + 4), k * 4); pos[k * 4 + 3] *= grow;
        aux.set(d.aux.subarray(i * 3, i * 3 + 3), k * 3); geo.set(d.geo.subarray(i * 2, i * 2 + 2), k * 2);
      });
      thinGeo?.dispose();
      thinGeo = fineGeoOf({ pos, aux, geo, count: keep.length }); thinK = density;
    }
    fineMesh.geometry = thinGeo;
  }
  function setDensity(k) { density = Math.max(0.3, Math.min(1, k)); applyDensity(); }
  const fineGeoOf = d => {
    const g = quad(new THREE.InstancedBufferGeometry());
    g.setAttribute('aPos', new THREE.InstancedBufferAttribute(d.pos, 4));
    g.setAttribute('aAux', new THREE.InstancedBufferAttribute(d.aux, 3));
    g.setAttribute('aGeo', new THREE.InstancedBufferAttribute(d.geo, 2));
    g.instanceCount = d.count;
    return g;
  };

  const airMat = new THREE.ShaderMaterial({
    uniforms: { ...pick(U, 'uSun', 'uExposure', 'uReveal', 'uDpr', 'uRise', 'uAirK', 'uWords', 'uFront'), cSignal: col(C.signal), cHot: col(C.signalHot), cDeep: col(C.deep), cEvent: col(C.event), cEventHot: col(C.eventHot) },
    vertexShader: `
      void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: GLSL_GLOBE + `
      uniform vec3 uSun, cSignal, cHot, cDeep, cEvent, cEventHot, uRise; uniform float uReveal, uDpr, uAirK; uniform vec4 uWords;
      void main(){
        ${AIR_GLSL}
        gl_FragColor = vec4(toSRGB(tonemap(c * uAirK)) * uReveal * holoK(), 1.0);
      }`,
    side: THREE.BackSide, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
  });
  const airMesh = add(new THREE.Mesh(new THREE.SphereGeometry(1.065, 128, 64), airMat), 4, { screen: true });
  const hazeMat = new THREE.ShaderMaterial({
    uniforms: pick(U, 'uReveal', 'uDpr', 'uHazeK', 'uWords', 'uFront'),
    vertexShader: `
      void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: GLSL_GLOBE + `
      uniform float uReveal, uDpr, uHazeK; uniform vec4 uWords;
      void main(){
        ${HAZE_GLSL}
        hz *= uReveal * holoK(); gl_FragColor = vec4(${shownGL(HAZE.colour)} * hz, hz);
      }`,
    side: THREE.BackSide, transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const hazeMesh = add(new THREE.Mesh(airMesh.geometry, hazeMat), 4);

  const v3 = (p, r = 1) => new THREE.Vector3(p[0] * r, p[1] * r, p[2] * r);
  const xyz = pl => latLonToXYZ(pl.lat, pl.lon);
  const TOKYO_OBJ = v3(xyz(TOKYO), 1.02);

  const MARK_MIN_PX = 4;
  let markMesh, arcMesh, spriteMesh;
  const marks = AREAS.filter(a => a.region === 'us').map((a, i) => ({ ...a, area: a.id, id: i + 2, obj: v3(xyz(a), 1.003) }));
  {
    const rows = [];
    const row = (p, size, c, type, phase, id) => rows.push([...p, size, c.x, c.y, c.z, type, phase, id]);
    const tk = xyz(TOKYO), dl = xyz(START);
    row(tk, TOKYO_MARK, C.eventHot, 0, 0, 0);
    row(tk, 0.04, C.event, 1, 0, 0);
    row(tk, 0.04, C.event, 1, 0.35, 0);
    row(dl, 0.0085, C.event, 2, 0, 1);
    marks.forEach(mk => row(xyz(mk), mk.km / 6371, C.signal, 3, 0, mk.id));
    const g = quad(new THREE.InstancedBufferGeometry());
    const a = (k, s, e) => new THREE.InstancedBufferAttribute(new Float32Array(rows.flatMap(r => r.slice(s, e))), k);
    g.setAttribute('aPos', a(4, 0, 4)); g.setAttribute('aCol', a(4, 4, 8)); g.setAttribute('aMeta', a(2, 8, 10));
    g.instanceCount = rows.length;
    const m = new THREE.ShaderMaterial({
      uniforms: { ...pick(U, 'uTime', 'uExposure', 'uReveal', 'uHover', 'uPulse0', 'uRings', 'uZoom', 'uPx', 'uDpr', 'uMarkK'), uMinPx: { value: MARK_MIN_PX } },
      vertexShader: GLSL_BENT + `
        attribute vec4 aPos; attribute vec4 aCol; attribute vec2 aMeta;
        uniform float uTime, uReveal, uHover, uPulse0, uRings, uZoom, uPx, uMinPx, uMarkK;
        varying vec2 vUv; varying vec3 vCol; varying float vType; varying float vA;
        void main(){
          vec3 n = aPos.xyz; float s = aPos.w * mix(1.0, 0.4, uZoom); float a = 1.0;
          float since = uTime - uPulse0;
          if (aCol.w == 1.0) {   // Tokyo's rings, once a trigger, never on a timer: two at the arrival, one when the line's light lands
            float ph = since / 1.5 - aMeta.x;
            a = ph < 0.0 || ph > 1.0 || (aMeta.x > 0.0 && uRings < 1.5) ? 0.0 : pow(1.0 - ph, 1.7);
            s *= 0.12 + 0.88 * clamp(ph, 0.0, 1.0);
          }
          float hov = abs(aMeta.y - uHover) < 0.5 ? 1.0 : 0.0;
          if (aCol.w == 2.0) s *= 1.0 + 0.9 * hov;
          if (aCol.w == 3.0) s = max(s, uMinPx * uPx);
          float lit = aCol.w == 0.0 && since > 0.0 ? exp(-since * 2.6) : 0.0;   // Tokyo's own point brightens as it is reached
          if (aCol.w == 0.0) s = aPos.w * uMarkK * (1.0 + 0.45 * lit);   // F1a: Tokyo stays one small point below orbit too
          vec3 ref = abs(n.y) > 0.99 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
          vec3 t = normalize(cross(ref, n)); vec3 b = cross(n, t);
          float q = aCol.w == 1.0 ? 1.0 : (aCol.w == 3.0 ? 1.35 : ${MARK_Q.toFixed(2)});
          vec3 p = n * 1.003 + (t * position.x + b * position.y) * s * q;
          vUv = position.xy * q; vCol = aCol.rgb * (1.0 + (aCol.w == 3.0 ? 1.3 : 1.0) * hov + 1.2 * lit); vType = aCol.w; vA = a * smoothstep(0.6, 1.0, uReveal);
          gl_Position = a < 0.001 ? vec4(2.0, 2.0, 2.0, 1.0) : bent(projectionMatrix * viewMatrix * modelMatrix * vec4(p, 1.0));
        }`,
      fragmentShader: GLSL_GLOBE + `
        uniform float uDpr;
        varying vec2 vUv; varying vec3 vCol; varying float vType; varying float vA;
        void main(){
          float d = length(vUv); float aa = fwidth(d);
          vec3 c;
          if (vType == 1.0) {
            float w = max(aa * 1.3, 0.02);
            c = vCol * (1.0 - smoothstep(0.0, w, abs(d - 0.96))) * 1.4 + vCol * 0.10 * (1.0 - smoothstep(0.0, 1.0, d));
          } else if (vType == 3.0) {
            // a thin open circle (about 1 css px), a faint wash inside it: an area, not a point
            float hw = 0.5 * uDpr * aa;
            float line = 1.0 - smoothstep(hw, hw + aa, abs(d - 1.0));
            c = vCol * (line * 1.25 + 0.07 * (1.0 - smoothstep(0.85, 1.0, d)));
          } else {
            float disc = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, d);
            c = vCol * disc * (vType == 0.0 ? 6.0 : 2.2) + vCol * exp(-d * d * 1.6) * 0.45;
          }
          #ifdef GLOW
          if (vType == 3.0) discard;   // an area's circle is a thin line: it does not glow
          gl_FragColor = vec4(c * vA * globeK() * uGlowGain, 1.0);
          return;
          #endif
          gl_FragColor = vec4(toSRGB(tonemap(c * vA)) * globeK(), 1.0);
        }`,
      transparent: true, depthWrite: false,
    });
    markMesh = add(new THREE.Mesh(g, maxBlend(m)), 12);
  }

  const ARC_A = v3(xyz(START)), ARC_B = v3(xyz(TOKYO));
  const ARC_W = Math.acos(ARC_A.dot(ARC_B)), ARC_S = Math.sin(ARC_W), ARC_LIFT = 0.22 * Math.min(1, ARC_W / 1.6);
  function arcPoint(t, out) {
    const ka = Math.sin((1 - t) * ARC_W) / ARC_S, kb = Math.sin(t * ARC_W) / ARC_S, lift = 1.003 + ARC_LIFT * Math.sin(Math.PI * t);
    return out.set((ARC_A.x * ka + ARC_B.x * kb) * lift, (ARC_A.y * ka + ARC_B.y * kb) * lift, (ARC_A.z * ka + ARC_B.z * kb) * lift);
  }
  let arcMat;
  {
    const SEG = 220, pos = [], nxt = [], side = [], tt = [], idx = [];
    const p = new THREE.Vector3(), q = new THREE.Vector3();
    for (let i = 0; i <= SEG; i++) {
      const t = i / SEG; arcPoint(t, p);
      if (i < SEG) arcPoint(t + 1 / SEG, q); else { arcPoint(t - 1 / SEG, q); q.set(2 * p.x - q.x, 2 * p.y - q.y, 2 * p.z - q.z); }
      for (const s of [-1, 1]) { pos.push(p.x, p.y, p.z); nxt.push(q.x, q.y, q.z); side.push(s); tt.push(t); }
      if (i < SEG) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aNext', new THREE.Float32BufferAttribute(nxt, 3));
    g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1));
    g.setAttribute('aT', new THREE.Float32BufferAttribute(tt, 1));
    g.setIndex(idx);
    arcMat = new THREE.ShaderMaterial({
      uniforms: { ...pick(U, 'uExposure', 'uReveal', 'uRes', 'uDpr'), uDraw: { value: 0 }, uHeadK: { value: 0 }, cEvent: col(C.event), cEventHot: col(C.eventHot) },
      vertexShader: GLSL_BENT + `
        attribute vec3 aNext; attribute float aSide; attribute float aT; uniform float uDpr;
        varying float vSide; varying float vT;
        void main(){
          vec3 w = (modelMatrix * vec4(position, 1.0)).xyz, wn = (modelMatrix * vec4(aNext, 1.0)).xyz;
          vec3 tg = normalize(wn - w); vec3 sd = normalize(cross(tg, normalize(cameraPosition - w)));
          /* as wide as at the Earth's own size and never wider on the screen (3 css px): the camera comes down close by the line, and set in Earth radii alone it swelled into a bar across the ring */
          vec4 here = viewMatrix * vec4(w, 1.0); float px = 2.0 * uDpr * -here.z / (projectionMatrix[1][1] * uRes.y * swell(projectionMatrix * here));   // a css px here, in Earth radii
          w += sd * aSide * min(0.0042, 1.5 * px);
          vSide = aSide; vT = aT;
          gl_Position = bent(projectionMatrix * viewMatrix * vec4(w, 1.0));
        }`,
      fragmentShader: GLSL_GLOBE + `
        uniform float uDraw, uHeadK, uReveal; uniform vec2 uRun; uniform vec3 cEvent, cEventHot;   // uRun: where on the line its light is, and how strong
        varying float vSide; varying float vT;
        void main(){
          if (vT > uDraw) discard;
          float x = abs(vSide);
          float core = 1.0 - smoothstep(0.15, 1.0, x);
          float ends = smoothstep(0.0, 0.04, vT) * smoothstep(1.0, 0.96, vT);
          float d = uDraw - vT;
          float head = exp(-d * 9.0) * uHeadK;
          vec3 c = cEvent * (0.16 * ends * uReveal + 2.4 * head) * core + cEventHot * pow(head, 3.0) * 1.6 * core;
          if (uRun.y > 0.0) {   // the light on its way: a small head and a short tail behind it
            float b = (uRun.x - vT) * ${ARC_W.toFixed(4)}, run = (b > 0.0 ? exp(-b / ${RUN.tail.toFixed(3)}) : exp(-b * b / 2.0e-4)) * uRun.y;
            c += (cEvent * 2.3 * run + cEventHot * pow(run, 3.0) * 2.4) * core;
          }
          #ifdef GLOW
          gl_FragColor = vec4(c * globeK() * uGlowGain, 1.0);
          return;
          #endif
          gl_FragColor = vec4(toSRGB(tonemap(c)) * globeK(), 1.0);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    arcMat.uniforms.uRun = { value: new THREE.Vector2(0, 0) };
    arcMesh = add(new THREE.Mesh(g, arcMat), 13);
  }

  const headObj = new THREE.Vector3(), headAmp = { value: 0 }, headSize = { value: 1 };
  {
    const rows = [
      [...v3(xyz(START), 1.004).toArray(), 0.05, C.event.x, C.event.y, C.event.z, 1],
      [0, 0, 0, 0.07, C.eventHot.x, C.eventHot.y, C.eventHot.z, 2],
    ];
    const g = quad(new THREE.InstancedBufferGeometry());
    g.setAttribute('aPos', new THREE.InstancedBufferAttribute(new Float32Array(rows.flatMap(r => r.slice(0, 4))), 4));
    g.setAttribute('aCol', new THREE.InstancedBufferAttribute(new Float32Array(rows.flatMap(r => r.slice(4, 8))), 4));
    g.instanceCount = rows.length;
    const m = new THREE.ShaderMaterial({
      uniforms: { ...pick(U, 'uExposure', 'uReveal', 'uMarkK'), uHead: { value: headObj }, uHeadAmp: headAmp, uHeadSize: headSize },
      vertexShader: GLSL_BENT + GLSL_COMMON + `
        attribute vec4 aPos; attribute vec4 aCol; uniform vec3 uHead; uniform float uHeadAmp, uHeadSize, uReveal, uMarkK;
        varying vec2 vUv; varying vec3 vCol; varying float vA;
        void main(){
          vec3 c = aCol.w == 2.0 ? uHead : aPos.xyz;
          vec4 w = modelMatrix * vec4(c, 1.0);
          float vis = sphereVis(cameraPosition, w.xyz);
          float a = aCol.w == 2.0 ? uHeadAmp : (aCol.w == 0.0 ? 0.66 : 0.7);
          vec4 mv = viewMatrix * w; mv.xy += position.xy * aPos.w * uMarkK * (aCol.w == 2.0 ? uHeadSize : 1.0);
          vUv = position.xy; vCol = aCol.rgb; vA = a * vis * smoothstep(0.5, 1.0, uReveal);
          gl_Position = vA < 0.001 ? vec4(2.0, 2.0, 2.0, 1.0) : bent(projectionMatrix * mv);
        }`,
      fragmentShader: GLSL_GLOBE + `
        varying vec2 vUv; varying vec3 vCol; varying float vA;
        void main(){
          float d = length(vUv);
          float f = exp(-d * d * 9.0) * 0.9 + exp(-d * d * 60.0) * 1.4 + exp(-d * 4.5) * 0.12;
          f *= 1.0 - smoothstep(0.8, 1.0, d);
          #ifdef GLOW
          gl_FragColor = vec4(vCol * exp(-d * d * 60.0) * 1.4 * vA * 0.9 * globeK() * uGlowGain, 1.0);   // the hot core alone: the rest of f is already a drawn glow
          return;
          #endif
          gl_FragColor = vec4(toSRGB(tonemap(vCol * f * vA * 0.9)) * globeK(), 1.0);
        }`,
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    });
    spriteMesh = add(new THREE.Mesh(g, maxBlend(m)), 14);
  }

  const FOOT_SEG = 120;
  const footSegs = new Float32Array(FOOT_SEG * 7);
  {
    const n0 = new THREE.Vector3(...latLonToXYZ(JAPAN.lat, JAPAN.lon));
    const t = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), n0).normalize(), b = new THREE.Vector3().crossVectors(n0, t);
    const ca = Math.cos(FOOT_DEG * DEG), sa = Math.sin(FOOT_DEG * DEG), R = 1.0015;
    const at = (k, o) => { const a = (k / FOOT_SEG) * Math.PI * 2; const p = n0.clone().multiplyScalar(ca).addScaledVector(t, Math.cos(a) * sa).addScaledVector(b, Math.sin(a) * sa).multiplyScalar(R); footSegs.set([p.x, p.y, p.z], o); };
    for (let k = 0; k < FOOT_SEG; k++) { at(k, k * 7); at(k + 1, k * 7 + 3); footSegs[k * 7 + 6] = 0; }
  }
  const lineGeo = segs => {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0], 3));
    g.setIndex([0, 2, 1, 1, 2, 3]);
    const buf = new THREE.InstancedInterleavedBuffer(segs, 7);
    g.setAttribute('aA', new THREE.InterleavedBufferAttribute(buf, 3, 0));
    g.setAttribute('aB', new THREE.InterleavedBufferAttribute(buf, 3, 3));
    g.setAttribute('aKind', new THREE.InterleavedBufferAttribute(buf, 1, 6));
    g.instanceCount = segs.length / 7;
    return g;
  };
  const lineMat = new THREE.ShaderMaterial({
    uniforms: { ...pick(U, 'uExposure', 'uReveal', 'uRes', 'uDpr', 'uFootN', 'uFootK', 'uFootA', 'uFootP', 'uZoom', 'uFront'), cSignal: col(C.signal), cIce: col(C.ice) },
    vertexShader: GLSL_BENT + `
      attribute vec3 aA, aB; attribute float aKind;
      uniform float uDpr, uFootA, uFootP, uReveal; uniform vec3 uFootN, uFootK;
      varying float vD; varying float vK; varying float vHw;
      float faceOf(vec3 q){ return smoothstep(0.0, 0.2, dot(normalize(mat3(modelMatrix) * q), normalize(cameraPosition - (modelMatrix * vec4(q, 1.0)).xyz))); }
      void main(){
        float low = 1.0 - 0.0013 * (2.0 - uRound.y);   // the lines stand 1.5 thousandths over the ball; in the rounder view they lie down on it, so that they meet the map's own at the front and not two pixels beside them
        vec4 ca = bent(projectionMatrix * modelViewMatrix * vec4(aA * low, 1.0)), cb = bent(projectionMatrix * modelViewMatrix * vec4(aB * low, 1.0));
        vec2 sa = ca.xy / ca.w * uRes * 0.5, sb = cb.xy / cb.w * uRes * 0.5;
        vec2 d = sb - sa; vec2 dir = dot(d, d) > 1e-8 ? normalize(d) : vec2(1.0, 0.0); vec2 nrm = vec2(-dir.y, dir.x);
        vec4 c = position.x > 0.5 ? cb : ca;
        vec3 p = position.x > 0.5 ? aB : aA;
        float core = aKind < 0.5 ? 0.50 : 0.32;       // half the line's width, css px
        float hw = core * uDpr + 1.0;                                          // device px, with room for the edge's AA
        c.xy += nrm * position.y * hw / (uRes * 0.5) * c.w;
        vD = position.y * hw; vHw = core * uDpr;
        // brightness (on a small ball, a phone's, the coasts stand closer together and are quieter): the footprint (gone below orbit), the world coast, the Japan coast by the footprint's falloff down to the world's
        float f = smoothstep(uFootK.y, uFootK.x, dot(normalize(p), uFootN));
        float fa = faceOf(aA), fb = faceOf(aB), on = (aKind < 0.5 ? uFootA * uFootP : 1.0) * smoothstep(0.6, 1.0, uReveal);
        vK = (aKind < 0.5 ? 0.85 : (aKind < 1.5 ? 0.42 : mix(0.42, 0.68, f)) * mix(0.62, 1.0, smoothstep(110.0, 230.0, uLens.z / uDpr))) * (position.x > 0.5 ? fb : fa) * on;
        /* a piece is drawn whole or not at all: decided for each end by itself, a piece across the Earth's edge kept its near
           end and had its far end sent out of the picture, and was drawn as a thin ray to the page's corner */
        gl_Position = max(fa, fb) < 0.003 || on < 0.002 ? vec4(2.0, 2.0, 2.0, 1.0) : c;
      }`,
    fragmentShader: GLSL_GLOBE + `
      uniform vec3 cSignal, cIce;
      varying float vD; varying float vK; varying float vHw;
      void main(){
        float a = 1.0 - smoothstep(vHw - 0.5, vHw + 0.5, abs(vD));
        vec3 c = mix(cSignal, cIce, 0.35) * a * vK;
        gl_FragColor = vec4(toSRGB(tonemap(c)) * holoK(), 1.0);
      }`,
    transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
  });
  const lines = add(new THREE.Mesh(lineGeo(footSegs), lineMat), 5, { screen: true });
  let coastCount = 0;

  const TRAIL_REST = 0.13, TRAIL_FALL = 1.15;
  let orbit;
  {
    const SEG = 320, R = 1.45, pos = [], nxt = [], side = [], idx = [];
    for (let i = 0; i <= SEG; i++) {
      const a = (i / SEG) * Math.PI * 2, b = ((i + 1) / SEG) * Math.PI * 2;
      for (const s of [-1, 1]) { pos.push(Math.cos(a) * R, 0, Math.sin(a) * R); nxt.push(Math.cos(b) * R, 0, Math.sin(b) * R); side.push(s); }
      if (i < SEG) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aNext', new THREE.Float32BufferAttribute(nxt, 3));
    g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1));
    g.setIndex(idx);
    const m = new THREE.ShaderMaterial({
      uniforms: { ...pick(U, 'uExposure', 'uReveal', 'uRes', 'uDpr', 'uZoom', 'uEyeA'), cSignal: col(C.orbit), cHot: col(C.orbit) },
      vertexShader: `
        attribute vec3 aNext; attribute float aSide;
        uniform vec2 uRes; uniform float uDpr;
        varying float vD; varying float vNear; varying vec2 vAt;
        void main(){
          vAt = position.xz;
          vec4 c0 = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          vec4 c1 = projectionMatrix * modelViewMatrix * vec4(aNext, 1.0);
          vec2 s0 = c0.xy / c0.w * uRes * 0.5, s1 = c1.xy / c1.w * uRes * 0.5;
          vec2 dir = normalize(s1 - s0); vec2 nrm = vec2(-dir.y, dir.x);
          float hw = 7.0 * uDpr;                         // quad half-width, device px
          c0.xy += nrm * aSide * hw / (uRes * 0.5) * c0.w;
          vD = aSide * hw / uDpr;                        // css px from the centre line
          vNear = (modelViewMatrix * vec4(position, 1.0)).z - (modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0)).z;
          gl_Position = c0;
        }`,
      fragmentShader: GLSL_GLOBE + `
        uniform vec3 cSignal, cHot; uniform float uReveal, uZoom, uEyeA;
        varying float vD; varying float vNear; varying vec2 vAt;
        void main(){
          float d = abs(vD);
          float core = 1.0 - smoothstep(0.25, 0.85, d);           // ~1.1 css px hot line
          float glow = (exp(-d * 0.9) * 0.16 + exp(-d * 0.3) * 0.025) * (1.0 - smoothstep(3.0, 6.6, d));   // soft but short: no haze; and out before the ribbon's edge (7 px), or that edge is a hard line in the dark
          float k = mix(0.55, 1.0, smoothstep(-1.2, 1.2, vNear)) * smoothstep(0.3, 1.0, uReveal) * (1.0 - smoothstep(0.0, 0.5, uZoom));
          float back = mod(atan(vAt.y, vAt.x) - uEyeA, 6.2831853);   // radians behind the satellite
          k *= mix(${TRAIL_REST.toFixed(2)}, 1.0, exp(-back * ${TRAIL_FALL.toFixed(2)}) * smoothstep(0.0, 0.06, back));   // it comes up within the satellite's own width: a hard start showed beside its body
          vec3 c = (cSignal * glow * 0.25 + cHot * core * 0.85) * k;   // a thin line, next to no glow
          gl_FragColor = vec4(toSRGB(tonemap(c)) * globeK(), 1.0);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    orbit = add(new THREE.Mesh(g, m), 10, { parent: root, screen: true });
    orbit.rotation.set(ORBIT_TILT, 0, -0.06);
  }

  const sunObj = new THREE.Vector3(), sunNow = new THREE.Vector3(), POLE = new THREE.Vector3(0, 1, 0);
  let ahead = 0;
  function putSun(p) { sunNow.set(p[0], p[1], p[2]).normalize(); turnSun(); }
  function turnSun() { sunObj.copy(sunNow); if (ahead) sunObj.applyAxisAngle(POLE, -ahead * 15 * DEG); }
  function setDay(hours) { if (hours !== ahead) { ahead = hours; turnSun(); } }
  const when = (picked = null) => {
    const now = Date.now(); if (!ahead) return now;
    const from = picked == null ? now : (Math.floor((now + 9 * 3600000) / 86400000) * 24 - 9 + picked) * 3600000;
    return Math.round((from + ahead * 3600000) / 600000) * 600000;
  };
  const sunLive = sunHour == null;
  function setSun(h) {
    let lat, lon;
    if (h == null) ({ lat, lon } = sunSubpoint(Date.now()));
    else {
      const today = new Date();
      const dayOfYear = Math.floor((today.getTime() - Date.UTC(today.getUTCFullYear(), 0, 0)) / 86400000);
      lat = 23.44 * Math.sin(2 * Math.PI * (dayOfYear - 81) / 365.25);
      lon = 180 - (h * 60) / 4; lon = ((lon + 540) % 360) - 180;
    }
    putSun(latLonToXYZ(lat, lon));
  }
  setSun(sunLive ? null : ((sunHour % 24) + 24) % 24);

  const japanV = v3(xyz(JAPAN));
  const BASE_SPIN = Math.atan2(-japanV.x, japanV.z);
  const BASE_TILT = Math.max(-0.6, Math.min(1.0, JAPAN.lat * DEG));
  let spin = BASE_SPIN, tilt = BASE_TILT, vel = 0, swayT = 0;
  const L = { w: 1, h: 1, cx: 0, cy: 0, r: 1, dpr: 1 };
  const baseCamera = new THREE.PerspectiveCamera(22, 1, 0.1, 50);
  let D0 = 8, zoomZ = 1; const rule = [1, 2, 1];
  const ZOOM_FULL = 8;
  let airShare = AIR_STRENGTH, hazeShare = AIR_STRENGTH;
  function setAir(k, haze = k) { airShare = k; hazeShare = haze; placeCamera(); }
  function airWords(b, by = 0) { if (b) U.uWords.value.set(b[0], L.h - b[3] + by, b[2], L.h - b[1] + by).multiplyScalar(L.dpr); else U.uWords.value.set(0, 0, 0, 0); }
  function placeCamera() {
    const m0 = Math.sqrt((D0 + 1) / (D0 - 1)), K = (m0 * zoomZ) * (m0 * zoomZ); roundAt(zoomZ, m0 * zoomZ, rule); U.uRound.value.set(...rule);
    const [, n, N] = rule, t = n / (2 * N * m0 * zoomZ) * Math.tan(Math.asin(N) / n);
    const dist = zoomZ <= 1.0001 ? D0 : n > PLAIN ? (K + 1) / (K - 1) : (1 + t * t) / (1 - t * t);
    const ndcR = L.r / (L.h / 2);
    camera.position.set(0, 0, dist);
    camera.near = Math.max(0.002, (dist - 1) * 0.25);
    camera.fov = 2 * Math.atan(Math.tan(Math.asin(1 / dist)) / ndcR) / DEG;
    camera.updateProjectionMatrix();
    const sx = (L.cx / L.w) * 2 - 1, sy = 1 - (L.cy / L.h) * 2;
    camera.projectionMatrix.elements[8] = -sx; camera.projectionMatrix.elements[9] = -sy;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld();
    const on = Math.min(1, Math.max(0, (zoomZ - 1) / 0.05));
    U.uLens.value.set(L.cx * L.dpr, (L.h - L.cy) * L.dpr, L.r * L.dpr, on);
    U.uZoom.value = Math.min(1, Math.max(0, Math.log(zoomZ) / Math.log(ZOOM_FULL)));
    U.uDotK.value = Math.pow(zoomZ, -0.45);
    U.uMarkK.value = Math.pow(zoomZ, -0.85);
    U.uObjPx.value = L.r * L.dpr * zoomZ;
    U.uAirK.value = airAt(zoomZ) * airShare; airMesh.visible = U.uAirK.value > 0; U.uHazeK.value = airAt(zoomZ) * hazeShare; hazeMesh.visible = U.uHazeK.value > 0;
    U.uFootA.value = 1 - Math.min(1, Math.max(0, (zoomZ - 1.05) / 0.75));
  }
  function setZoom(z) { const v = Math.max(1, z); if (v !== zoomZ) { zoomZ = v; placeCamera(); } }
  function resize({ w, h, cx, cy, r, dpr }) {
    Object.assign(L, { w, h, cx, cy, r, dpr });
    const ndcR = r / (h / 2), tanHalf = Math.tan(22 * DEG / 2);
    const dist = 1 / Math.sin(Math.atan(ndcR * tanHalf));
    D0 = dist;
    camera.aspect = w / h;
    camera.fov = 2 * Math.atan(Math.tan(Math.asin(1 / dist)) / ndcR) / DEG;
    camera.position.set(0, 0, dist);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    const sx = (cx / w) * 2 - 1, sy = 1 - (cy / h) * 2;
    camera.projectionMatrix.elements[8] = -sx; camera.projectionMatrix.elements[9] = -sy;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld();
    baseCamera.copy(camera);
    baseCamera.projectionMatrix.copy(camera.projectionMatrix);
    baseCamera.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    baseCamera.updateMatrixWorld();
    U.uDpr.value = dpr; U.uRes.value.set(Math.round(w * dpr), Math.round(h * dpr));
    U.uPx.value = 1 / Math.max(1, r);
    placeCamera();
  }

  const TURN_HOLD = 4;
  const TURN_W = 6, turnSpin = spring(0), turnTilt = spring(0);
  let turn = null;
  let held = false;
  const wrapPi = a => Math.atan2(Math.sin(a), Math.cos(a));
  function turnTo(lat, lon, { cut = false } = {}) {
    const p = latLonToXYZ(lat, lon);
    const s = Math.atan2(-p[0], p[2]);
    const t = Math.max(-0.6, Math.min(1.0, lat * DEG));
    const flying = turn !== null;
    turn = { spin: spin + wrapPi(s - spin), tilt: t, lat, lon, landed: false, holdUntil: Infinity };
    vel = 0;
    springSet(turnSpin, spin, flying ? turnSpin.v : 0); springSet(turnTilt, tilt, flying ? turnTilt.v : 0);
    if (cut) { spin = turn.spin; tilt = turn.tilt; springSet(turnSpin, spin); springSet(turnTilt, tilt); turn.landed = true; turn.holdUntil = clock + TURN_HOLD; pose(); }
  }
  function hold(on) { held = on; if (!on && turn && turn.landed) turn.holdUntil = clock + TURN_HOLD; }
  let driven = false;
  function drive(on) { if (on === driven) return; driven = on; if (on) turn = null; else vel = 0; }
  function setPose(s, t) { spin = s; tilt = t; }
  function setFollow(yaw, pitch) { followGroup.rotation.set(-pitch, yaw, 0, 'YXZ'); }
  function poseFor(lat, lon, near = spin) {
    const p = latLonToXYZ(lat, lon);
    const s = Math.atan2(-p[0], p[2]);
    return { spin: near + wrapPi(s - near), tilt: Math.max(-0.6, Math.min(1.0, lat * DEG)) };
  }
  function pose() {
    earth.rotation.y = spin; tiltGroup.rotation.x = tilt;
    root.updateMatrixWorld(true);
    U.uSun.value.copy(sunObj).applyMatrix3(nm3.setFromMatrix4(earth.matrixWorld)).normalize();
    if (U.uAirK.value > 0) { const m = earth.matrixWorld.elements; axis.x = m[4]; axis.y = m[5]; axis.z = m[6]; riseAt(U.uSun.value, axis, camera.position.z, U.uRise.value); }
  }
  const axis = { x: 0, y: 1, z: 0 };

  let clock = 0, sunT = 0, introAt = null;
  const easeOut = x => 1 - Math.pow(1 - x, 3);
  const headTmp = new THREE.Vector3(), nm3 = new THREE.Matrix3();
  function assemble() { introAt = clock; asked = null; U.uPulse0.value = clock + PULSE_AT; U.uRings.value = 2; headSize.value = 1; arcMat.uniforms.uDraw.value = 0; }
  let asked = null, ride = null, rides = 0; const spot = { x: 0, y: 0 };
  function send(to) { if (introAt == null) asked = { to, wait: 0 }; }
  function comesOut() { let i = LN; while (i > 0 && lineAt((i - 1) / LN, spot)) i--; return i / LN; }
  function carry(dt) {
    const run = arcMat.uniforms.uRun.value;
    if (introAt != null) { run.y = 0; ride = null; return; }
    if (!(dt > 0)) { ride = null; if (asked?.to) asked = null; }
    if (asked && U.uFade.value > 0.5) {
      asked.wait += dt;
      if (asked.wait >= 0 && lineAt(1, spot)) {
        const from = Math.max(0, comesOut() - 0.02); ride = { t: 0, from, way: RUN[asked.to] ?? Math.max(RUN.calm[1], ARC_W * (1 - from) / RUN.calm[0]) }; asked = null; rides++;
      } else if (asked.wait > RUN.wait) asked = null;
    }
    if (!ride) { run.y = 0; headAmp.value = 0; return; }
    const before = ride.t; ride.t += dt;
    if (before < ride.way && ride.t >= ride.way) { U.uPulse0.value = clock; U.uRings.value = 1; }
    const u = Math.min(1, ride.t / ride.way), at = ride.from + (1 - ride.from) * (0.4 * u + 0.6 * u * u * (3 - 2 * u)), k = u < 1 ? smooth(0, 0.12, u) : 1 - (ride.t - ride.way) / 0.45;
    if (k <= 0 && u >= 1) { ride = null; run.y = 0; headAmp.value = 0; return; }
    run.set(at, k); headAmp.value = k; headSize.value = 0.4; headObj.copy(arcPoint(at, headTmp));
  }
  function settle() { introAt = null; asked = { to: null, wait: -RUN.first }; U.uReveal.value = 1; U.uExposure.value = 1.45; arcMat.uniforms.uDraw.value = 1; arcMat.uniforms.uHeadK.value = 0; headAmp.value = 0; }
  function hide() { introAt = -1; U.uReveal.value = 0; U.uExposure.value = 1.45 * 0.35; arcMat.uniforms.uDraw.value = 0; }
  let pointed = 0, pace = 0; const was = { spin, tilt };
  function point(on) { pointed = on ? 1 : 0; }
  function update(dt) {
    clock += dt;
    U.uTime.value = clock;
    { const p = U.uFootP, d = pointed - p.value; p.value = !(dt > 0) || Math.abs(d) < 0.01 ? pointed : p.value + d * (1 - Math.exp(-dt * 6)); }
    if (sunLive && (sunT += dt) > 60) { sunT = 0; setSun(null); }
    if (introAt != null && introAt >= 0) {
      const t = clock - introAt;
      const k = Math.min(1, t / INTRO_S);
      U.uReveal.value = easeOut(k);
      U.uExposure.value = 1.45 * (0.35 + 0.65 * easeOut(k));
      const ph = (t - ARC_START) / ARC_DUR;
      const head = Math.max(0, Math.min(1, ph)); const hs = head * head * (3 - 2 * head);
      arcMat.uniforms.uDraw.value = ph <= 0 ? 0 : hs;
      const hk = ph <= 0 ? 0 : ph <= 1 ? Math.min(1, ph * 6) : Math.max(0, 1 - (ph - 1) * ARC_DUR / 0.45);
      arcMat.uniforms.uHeadK.value = hk;
      if (hk > 0) { arcPoint(hs, headTmp); headObj.copy(headTmp); headAmp.value = hk * 0.9; } else headAmp.value = 0;
      if (ph > 1 && hk <= 0) introAt = null;
    }
    carry(dt);
    if (driven) {
    } else if (turn) {
      spin = springStep(turnSpin, turn.spin, TURN_W, dt).x; tilt = springStep(turnTilt, turn.tilt, TURN_W, dt).x;
      if (!turn.landed && Math.abs(turn.spin - spin) < 0.002 && Math.abs(turn.tilt - tilt) < 0.002) { turn.landed = true; turn.holdUntil = clock + TURN_HOLD; }
      if (turn.landed && !held && clock >= turn.holdUntil) turn = null;
    } else {
      swayT += dt;
      const ts = BASE_SPIN + SWAY_SPIN * Math.sin((2 * Math.PI * swayT) / SWAY_S);
      const tt = BASE_TILT + SWAY_TILT * Math.sin((2 * Math.PI * swayT) / (SWAY_S * 1.37));
      const k = 1 - Math.exp(-dt * 0.6), cap = IDLE_MAX * dt;
      spin += Math.max(-cap, Math.min(cap, wrapPi(ts - spin) * k));
      tilt += Math.max(-cap, Math.min(cap, (tt - tilt) * k));
    }
    if (fineMesh && detailK < 1) {
      detailK = Math.min(1, detailK + dt / DETAIL_S);
      setDetailK(detailK);
    }
    pace = dt > 0 ? Math.hypot(spin - was.spin, tilt - was.tilt) / dt : 0; was.spin = spin; was.tilt = tilt;
    pose();
    const byFront = U.uFront.value.w > 0.002 && frontAt(zoomZ) < FRONT.reach, visible = U.uReveal.value > 0.0005 && (U.uFade.value > 0.002 || byFront);
    tiltGroup.visible = visible; orbit.visible = visible && U.uZoom.value < 0.5;
  }

  const pv = new THREE.Vector3(), nv = new THREE.Vector3(), camW = new THREE.Vector3();
  function tokyo(out) {
    pv.copy(TOKYO_OBJ).applyMatrix4(earth.matrixWorld);
    nv.copy(pv).normalize();
    camW.copy(camera.position).sub(pv).normalize();
    out.facing = nv.dot(camW);
    out.wx = pv.x; out.wy = pv.y; out.wz = pv.z;
    pv.project(camera);
    out.x = (pv.x * 0.5 + 0.5) * L.w; out.y = (0.5 - pv.y * 0.5) * L.h;
    return bend(out);
  }

  const SUNSET = Math.sin(-0.833 * DEG);
  const tokyoN = v3(xyz(TOKYO)).normalize();
  const tokyoIsNight = () => sunObj.dot(tokyoN) < SUNSET;
  function bend(o) { const dx = o.x - L.cx, dy = o.y - L.cy, u = Math.hypot(dx, dy) / L.r; if (rule[1] > PLAIN || u >= 1 || u < 1e-9) return o; const k = lensAt(u, rule) / u; o.x = L.cx + dx * k; o.y = L.cy + dy * k; return o; }
  const inv = new THREE.Matrix4(), gv = new THREE.Vector3();
  function geoOf(world) {
    inv.copy(earth.matrixWorld).invert();
    gv.copy(world).transformDirection(inv);
    return xyzToLatLon(gv.x, gv.y, gv.z);
  }
  const toCam = new THREE.Vector3();
  const facing = () => geoOf(toCam.copy(camera.position).normalize());
  function project(world, out) {
    pv.copy(world).project(camera);
    out.x = (pv.x * 0.5 + 0.5) * L.w; out.y = (0.5 - pv.y * 0.5) * L.h;
    return bend(out);
  }
  function projectBase(world, out) {
    pv.copy(world).project(baseCamera);
    out.x = (pv.x * 0.5 + 0.5) * L.w; out.y = (0.5 - pv.y * 0.5) * L.h;
    return out;
  }
  const inLens = (x, y) => U.uLens.value.w < 0.5 || Math.hypot(x - L.cx, y - L.cy) <= L.r;
  const markScreen = marks.map(mk => ({ id: mk.id, area: mk.area, x: 0, y: 0, r: 0, facing: 0, inLens: true }));
  const mw = new THREE.Vector3();
  function placeMarks() {
    for (let i = 0; i < marks.length; i++) {
      const mk = marks[i], o = markScreen[i];
      mw.copy(mk.obj).applyMatrix4(earth.matrixWorld);
      nv.copy(mw).normalize(); camW.copy(camera.position).sub(mw).normalize();
      o.facing = nv.dot(camW);
      project(mw, o);
      o.r = Math.max(MARK_MIN_PX, (mk.km / 6371) * L.r);
      o.inLens = inLens(o.x, o.y);
    }
    return markScreen;
  }
  const setHover = id => { U.uHover.value = id == null ? -1 : id; };
  const ray = new THREE.Vector3(), hit = new THREE.Vector3();
  let standIn = 0;
  const shown = () => Math.max(U.uFade.value, standIn);
  function pickAt(x, y) {
    if (!inLens(x, y) || shown() < 0.5) return null;
    if (rule[1] <= PLAIN) return geoOf(hit.fromArray(placeUnder((x - L.cx) / L.r, (L.cy - y) / L.r, rule)));
    ray.set((x / L.w) * 2 - 1, 1 - (y / L.h) * 2, 0.5).unproject(camera).sub(camera.position).normalize();
    const o = camera.position, b = o.dot(ray), c = o.lengthSq() - 1, disc = b * b - c;
    if (disc < 0) return null;
    hit.copy(ray).multiplyScalar(-b - Math.sqrt(disc)).add(o);
    return geoOf(hit);
  }

  function setDetailK(k) {
    dotMat.uniforms.uMeshA.value = 1 - k;
    fineMesh.material.uniforms.uMeshA.value = k;
    dotMesh.visible = k < 1;
    U.uOcean.value = k;
  }
  function setDetail({ dots, landTex, coast, lightsW, lightsJ, lit = null }, { fade = true } = {}) {
    const dotGeoOf = fineGeoOf;
    const g = dotGeoOf(dots);
    litGeo = lit && lit.count > 0 ? dotGeoOf(lit) : null; litCount = lit ? lit.count : null;
    const tex = (img, wrap) => {
      const t = new THREE.Texture(img);
      Object.assign(t, { flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: wrap, wrapT: THREE.ClampToEdgeWrapping, colorSpace: THREE.NoColorSpace });
      t.needsUpdate = true;
      return t;
    };
    TX.lightsW.value = tex(lightsW, THREE.RepeatWrapping);
    TX.lightsJ.value = tex(lightsJ, THREE.ClampToEdgeWrapping);
    const lt = new THREE.DataTexture(landTex.data, landTex.width, landTex.height, THREE.RGFormat, THREE.UnsignedByteType);
    Object.assign(lt, { flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, unpackAlignment: 1 });
    lt.needsUpdate = true;
    TX.land.value = lt;
    if (coast) {
      const all = new Float32Array(footSegs.length + coast.seg.length);
      all.set(footSegs, 0); all.set(coast.seg, footSegs.length);
      const old = lines.geometry; lines.geometry = lineGeo(all); old.dispose();
      coastCount = coast.count;
    }
    const fineMat = dotMaterial(true);
    fineMat.uniforms.uFarK.value = dots.block ?? 5;
    fineMesh = add(new THREE.Mesh(g, fineMat), 3, { screen: true });
    fineDots = dots;
    fullGeo = g; applyDensity();
    detailK = fade ? 0 : 1;
    setDetailK(detailK);
  }
  const fpC = new THREE.Vector3(), fpP = new THREE.Vector3(), fpOut = { x: 0, y: 0 }, fp = { x: 0, y: 0, r: 0, alpha: 0, place: 0, here: 0, facing: 0 };
  function footprint() {
    fpC.copy(japanV).multiplyScalar(Math.cos(FOOT_DEG * DEG) * 1.0015).applyMatrix4(earth.matrixWorld);
    project(fpC, fpOut); fp.x = fpOut.x; fp.y = fpOut.y;
    let r = 0;
    for (let k = 0; k < FOOT_SEG; k += 6) {
      fpP.set(footSegs[k * 7], footSegs[k * 7 + 1], footSegs[k * 7 + 2]).applyMatrix4(earth.matrixWorld);
      project(fpP, fpOut); r = Math.max(r, Math.hypot(fpOut.x - fp.x, fpOut.y - fp.y));
    }
    fp.r = r;
    nv.copy(japanV).applyMatrix4(earth.matrixWorld).normalize(); camW.copy(camera.position).normalize();
    fp.facing = nv.dot(camW);
    fp.here = U.uFootA.value * smoothstep01((U.uReveal.value - 0.6) / 0.4) * U.uFade.value;
    fp.place = fp.here * smoothstep01((fp.facing - 0.1) / 0.3);
    fp.alpha = fp.place * U.uFootP.value;
    return fp;
  }
  const smoothstep01 = x => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
  const LN = 48, lnW = new THREE.Vector3(), lnD = new THREE.Vector3(), lnAll = Array.from({ length: LN + 1 }, () => ({ x: 0, y: 0 })), lnSeen = [];
  const behind = p => { lnD.copy(p).sub(camera.position); const a = lnD.lengthSq(), b = camera.position.dot(lnD), c = camera.position.lengthSq() - 1, q = b * b - a * c; return q > 0 && (-b - Math.sqrt(q)) / a < 0.9995; };
  function lineAt(t, out) { arcPoint(t, lnW).applyMatrix4(earth.matrixWorld); return behind(lnW) ? null : project(lnW, out); }
  function lineSeen() { lnSeen.length = 0; for (let i = 0; i <= LN; i++) { const p = lineAt(i / LN, lnAll[i]); if (p) lnSeen.push(p); } return lnSeen; }
  const outer = { x: 0, y: 0 };
  function lineOut() {
    const far = t => { project(arcPoint(t, lnW).applyMatrix4(earth.matrixWorld), outer); return Math.hypot(outer.x - L.cx, outer.y - L.cy); };
    let at = 0, d = 0; for (let i = 0; i <= LN; i++) { const q = far(i / LN); if (q > d) { d = q; at = i; } }
    let a = Math.max(0, at - 1) / LN, b = Math.min(LN, at + 1) / LN;
    for (let i = 0; i < 12; i++) { const p = a + (b - a) * 0.382, q = a + (b - a) * 0.618; if (far(p) > far(q)) b = q; else a = p; }
    return lineAt((a + b) / 2, outer);
  }
  const orbitNear = [];
  function orbitSeen() {
    if (!orbitNear.length) { orbit.updateMatrixWorld(true); for (let i = 0; i <= 24; i++) { const a = Math.PI * i / 24, o = { x: 0, y: 0 }; lnW.set(Math.cos(a) * ORBIT_R, 0, Math.sin(a) * ORBIT_R).applyMatrix4(orbit.matrixWorld); projectBase(lnW, o); orbitNear.push({ u: (o.x - L.cx) / L.r, v: (o.y - L.cy) / L.r, x: 0, y: 0 }); } }
    for (const p of orbitNear) { p.x = L.cx + p.u * L.r; p.y = L.cy + p.v * L.r; }
    return orbitNear;
  }
  const start = { x: 0, y: 0, near: false }, startN = ARC_A.clone();
  function lineStart() { lnW.copy(startN).multiplyScalar(1.003).applyMatrix4(earth.matrixWorld); project(lnW, start); start.near = !behind(lnW) && lnD.copy(camera.position).sub(lnW).normalize().dot(lnW.normalize()) > 0.3; return start; }
  function landAt(x, y) { const g = pickAt(x, y); return g ? isLand(g.lon, g.lat) : 0; }
  const jp = { x: 0, y: 0, off: 0 }, jw = new THREE.Vector3();
  function japan() {
    jw.copy(japanV).applyMatrix4(earth.matrixWorld); project(jw, jp);
    jp.off = Math.hypot(jp.x - L.cx, jp.y - L.cy) / Math.max(1, L.r);
    return jp;
  }
  const tokyoMarkPx = () => 2 * TOKYO_MARK * MARK_Q * U.uMarkK.value * L.r * zoomZ;
  const japanBoxDots = () => (fineDots ? fineDots.boxCount : coarseBox);
  let tileCounts = null;
  function tileSets() {
    if (!fineDots) return null;
    if (!tileCounts) {
      tileCounts = { far: 0, near: 0, zoom: 0 };
      for (let i = fineDots.worldCount; i < fineDots.count; i++) {
        const k = fineDots.aux[i * 3];
        if (k > 0.75) tileCounts.zoom++; else if (k > 0.375) tileCounts.near++; else if (k > 0.125) tileCounts.far++;
      }
    }
    const sp = 0.0017453 * U.uObjPx.value / U.uDpr.value;
    return { sp: +sp.toFixed(3), counts: { ...tileCounts }, farK: fineMesh?.material.uniforms.uFarK.value ?? null, far: 1,
      near: +smooth(TILE_NEAR_OPEN[0], TILE_NEAR_OPEN[1], sp).toFixed(3), zoom: +smooth(TILE_ZOOM_OPEN[0], TILE_ZOOM_OPEN[1], sp).toFixed(3) };
  }
  const tw = new THREE.Vector3(), to = { x: 0, y: 0 };
  function tileDotsIn(x0, y0, x1, y1) {
    if (!fineDots) return null;
    let n = 0;
    const p = fineDots.pos;
    for (let i = fineDots.worldCount; i < fineDots.count; i++) {
      tw.set(p[i * 4], p[i * 4 + 1], p[i * 4 + 2]).applyMatrix4(earth.matrixWorld);
      if (tw.dot(camW.copy(camera.position).sub(tw)) <= 0) continue;
      project(tw, to);
      if (to.x >= x0 && to.x <= x1 && to.y >= y0 && to.y <= y1) n++;
    }
    return n;
  }

  return {
    setDetail, footprint, point, lineSeen, lineAt, lineOut, lineStart, orbitSeen, landAt, japan, tokyoMarkPx, japanBoxDots, tileDotsIn, relief,
    send,
    carried: () => { const run = arcMat.uniforms.uRun.value, p = run.y > 0 ? lineAt(run.x, { x: 0, y: 0 }) : null; return { on: ride !== null, rides, at: +run.x.toFixed(4), k: +run.y.toFixed(3), x: p && +p.x.toFixed(1), y: p && +p.y.toFixed(1), t: ride && +ride.t.toFixed(3), way: ride && +ride.way.toFixed(3), answered: +(clock - U.uPulse0.value).toFixed(3) }; },
    detail: () => ({ landed: fineMesh !== null, k: +detailK.toFixed(3), dots: fineDots?.count ?? 0, coarse: coarseCount, coast: coastCount, tile: tileSets() }),
    root, camera, baseCamera, meshes, U, setSun, putSun, setDay, ahead: () => ahead, when, setAir, airWords, count: coarseCount, dotsDrawn: () => (fineDots && detailK >= 1 ? (density < 1 && thinGeo ? thinGeo.instanceCount : fineDots.count) : coarseCount), setDensity, candidates: N, resize, update, assemble, settle, hide, tokyo, reveal: () => U.uReveal.value, layout: L,
    setCities, citiesSet: () => citiesSet, orbit, earth, sun: sunObj, tokyoIsNight, geoOf, facing, project, projectBase, marks, placeMarks, setHover, turnTo, hold,
    turning: () => (turn ? { lat: turn.lat, lon: turn.lon, landed: turn.landed } : null),
    drive, setPose, poseFor, setZoom, pick: pickAt, inLens, setFollow, earthPoint: latLonToXYZ,
    view: () => { const d = camera.position.z; return { dist: d, fov: camera.fov, limbPx: (Math.tan(Math.asin(1 / d)) / Math.tan(camera.fov * DEG / 2)) * (L.h / 2), ringPx: L.r }; },
    pose: () => ({ spin, tilt }), rate: () => pace, zoom: () => zoomZ, round: () => rule, hero: () => ({ spin: BASE_SPIN, tilt: BASE_TILT }),
    setFade(a) { U.uFade.value = a; }, fade: () => U.uFade.value,
    setStandIn(a) { standIn = a; }, shown,
    tex: TX,
    glow: {
      body: bodyMesh, lit: () => litCount,
      sources: () => [
        { mesh: dotMesh, key: 'city', blend: 'add' }, fineMesh && { mesh: fineMesh, key: 'city', blend: 'add', geometry: litGeo },
        { mesh: markMesh, key: 'mark', blend: 'max' }, { mesh: arcMesh, key: 'arc', blend: 'add' }, { mesh: spriteMesh, key: 'sprite', blend: 'max' },
      ],
    },
  };
}
