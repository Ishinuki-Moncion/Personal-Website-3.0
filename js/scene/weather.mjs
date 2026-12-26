/* The room round the ring: one full-screen backdrop (the night sky, the water, the projector's beam, the ring's line and halo), then the
   rings and splashes of the rain, which are there only while it rains at Tokyo (setRain). Closed-form: positions are computed in the vertex
   shaders from a seed and the clock; every frame only writes uniforms.

   World: metres, camera at the origin looking down +z, the water at y = -CAM_H. Projection is a pinhole with a vertical lens shift, so
   the horizon is a level line without tilting the verticals: ndc = (x / (z·t·aspect), y / (z·t) + shift).

   THE WATER (the owner's picks R1, R2, R6, R7, 24 December 2026): one thin sheet of still black water over a dark floor, and the ring stands on it.
   - Each pixel of the floor sends its own ray up off the water. The ray meets the haze over the horizon, or goes back to the ring's own
     plane and meets the ring there, upside down: its line, its halo and, where there is one, the picture of what is in it (mirror.mjs, setMirror).
     What is far from the foot is softer, as water makes it; at a steep look little is mirrored (Fresnel), so the image fades toward the viewer.
   - A swell too slow to notice moves the image by a few pixels. The rain's rings, the ring of light (pulse) and a press on the water (touch)
     bend the same surface, so each of them bends what is mirrored.
   - Under the water lies the floor, nearly black, lit by the ring's foot. The live site's grid lay on it until the mix (LOOK.room.grid).
   - On a phone the ring hangs far above the horizon and its true image would be off the screen: it stands where the water is free, just
     under the buttons, as the moon does in a lake (place, imageTop).
   A first mirror was built in November and cut: the globe then floated 24 cm over the floor, so its image fell below the screen. Set a little
   farther off and larger (FOOT) it looks the same and stands on the water.

   THE FAR SHORE (R11, 25 December 2026): beyond the water, on the horizon, the few small lights of a shore, beside the ring and passing behind it as the pointer moves the
   camera. They are part of the sky the water's rays meet, so their images cost no second drawing; each is a soft glint, as far under the waterline as its light stands over it.
   Which there are, how bright, and where the page leaves them room (never behind a word): shore.mjs.

   ONE RAIN (the owner, 24 December 2026: "Yes, one rain"): it falls inside the ring, at Tokyo (tokyo3d.mjs), and nothing falls through the room. The room
   shows it on the water alone: drops land and rings spread round the ring's foot, and the mirror breaks there and heals.

   THE LOOK is the owner's pick "The mix" (24 December 2026); its values are in look.mjs. The ring's cyan is the one light in the room: nothing in the
   ring colours the floor or the air (until then the hour in Tokyo had). What is in the ring shows in the water only as its image.

   The ring (decision D16, "Ring, then Earth"): uSolid is how much of the disc is the opaque dark body
   of the rain study (1 while the page arrives as the pure ring, 0 once the hologram Earth is inside).
   The backdrop paints that body itself, so in one context nothing drawn later has to cover anything. */
import * as THREE from 'three';
import { LOOP_GLSL, shaderTime } from './weather-clock.mjs?v=2';   // C6: the clock's loop (no jump once an hour)
import { LOOK, num, vec3 } from './look.mjs?v=2';
import { SHORE, shoreLights } from './shore.mjs?v=1';

const CAM_H = 1.6;                                  // camera height above the water (m)
const TAN = Math.tan((50 / 2) * Math.PI / 180);     // 50 degree vertical field of view
const FOOT = 0.985;                                 // how much of the way down to the water the ring's foot stands
export const MPAD = 1.04;                           // the mirror's picture reaches this far past the ring (ring radii; mirror.mjs)
const AWAY_GLOW = 7.0;   // the room's own light with the Earth away, a GLSL constant in COMMON too; lightDebug reports it
/* T2, the middle sections' light: the cyan, the owner's choice of 2026-11-28 from three trial variants. Hues from his
   photographs of Tokyo Bay at dusk (docs/rebuild/references/owner-bay/, patch averages); the strengths are the
   scene's own, set low so the copy wins: sky/band are linear multipliers of the colour. bandW: the afterglow's height (NDC). The water mirrors both as they are. */
export const LIGHTS = {
  c: { name: 'cyan', sky: '#2f8fa8', band: '#5cc9de', skyK: 0.03, bandK: 0.18, bandW: 0.07, dim: 1.0 },   // dim: how far a section's veil value lowers it (next.mjs)
};

const COMMON = /* glsl */`
precision highp float;
uniform vec2 uRes; uniform float uDpr, uTan, uAspect, uShift, uCamH;
uniform vec3 uGlobe; uniform float uGlobeR; uniform vec2 uGlobeS; uniform float uGlobeSR;
uniform vec2 uMirS, uTokyoQ; uniform vec4 uStand;
uniform float uTime, uGround, uHaze, uReflK, uSolid, uTokyoK;
uniform float uRainK;   // how hard it rains in the ring: 0 dry, 1 as the weather asks (setRain)
// each drop has its own moment (own: 0..1): as it starts, the first few and then all of them, and the other way when it stops
float falling(float own) { return smoothstep(own * 0.92, own * 0.92 + 0.08, uRainK); }
// where on the water it lands (p: metres): round the ring's foot, 1 there and none two of its radii off
float landing(vec2 p) { return 1.0 - smoothstep(0.9, 1.9, length(p - uStand.xz) / uStand.w); }
// Step L2: the stage's strength (next.mjs), 0..1: the disc's own light on the floor follows it; the sky and the floor themselves stay
uniform float uStage;
// TRIAL, the open layout: uAway, 0..1, is how far the Earth has gone (next.mjs). With its light gone the room keeps a
// light of its own: the haze along the whole horizon comes up, and the water mirrors it.
uniform float uAway;
const float AWAY_GLOW = 7.0;
uniform vec2 uPoolC; uniform float uBeam, uBeamK, uRim; uniform vec3 uRimMode; uniform vec3 uSunQ;
// The floor moves with the camera (next.mjs, motion): uCam = lean (m, the camera swung sideways round the globe), travel (m, the
// ground gone by), scale (the ground seen from lower down); uCamV = the travel's speed (m/s)
uniform vec3 uCam; uniform float uCamV;
// the projector cone: vertical, from the pool on the floor (radius 0.1 R) to the globe's equator (radius R)
float coneK(vec3 p, out float fy) {
  fy = (p.y + uCamH) / max(uGlobe.y + uCamH, 0.1);
  float rad = uGlobeR * mix(0.10, 1.0, clamp(fy, 0.0, 1.0));
  float hd = length(p.xz - uGlobe.xz);
  return (1.0 - smoothstep(rad * 0.72, rad * 1.04, hd)) * step(0.0, fy) * (1.0 - smoothstep(0.95, 1.1, fy));
}
// tokens, linearised: --signal #39f0ff, --signal-hot #b4f7ff, --event #ff9e2c, --event-hot #ffd9a0
const vec3 CYAN  = vec3(0.0395, 0.8714, 1.0);
const vec3 HOT   = vec3(0.4564, 0.9301, 1.0);
const vec3 AMBER = vec3(1.0, 0.3419, 0.0252);
const vec3 AMBERHOT = vec3(1.0, 0.6939, 0.3515);
const vec3 VOID_D = vec3(0.0196, 0.0235, 0.0392);  // --void #05060a, display space
const vec3 BODY_D = vec3(0.031, 0.039, 0.059);     // the ring's dark disc (--ink-2), display space

vec2 proj(vec3 p) { return vec2((p.x - uCam.x * (1.0 - p.z / max(uGlobe.z, 0.1))) / (p.z * uTan * uAspect), p.y / (p.z * uTan) + uShift); }
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec4 hash42(vec2 p) { vec4 p4 = fract(vec4(p.xyxy) * vec4(0.1031, 0.1030, 0.0973, 0.1099)); p4 += dot(p4, p4.wzxy + 33.33); return fract((p4.xxyz + p4.yzzw) * p4.zywx); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
}
${LOOP_GLSL}
vec3 encode(vec3 c) {               // roll hot values off by the brightest channel (hue kept: no neutral white), then sRGB
  c = max(c, 0.0); float m = max(max(c.r, c.g), c.b);
  c = m > 1e-6 ? c * ((1.0 - exp(-m)) / m) : c;
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
// THE RING's light round the disc (u: the unit direction from its middle): it comes from the upper left; and F1a, the sun: the ring brightens on the
// sun's side by at most a quarter, and is never dimmer than before anywhere
vec3 ringTint(vec2 u) { return CYAN * (0.60 + 0.55 * pow(0.5 + 0.5 * dot(u, normalize(vec2(-0.50, 0.86))), 2.0)) * (1.0 + 0.25 * max(0.0, dot(u, uSunQ.xy)) * uSunQ.z); }
// a line of light, w css px to either side, d css px off its middle
float fine(float d, float w) { return exp(-d * d / (w * w)); }
// screen distance from the disc centre in disc radii
float discDist(vec2 nd) { return length(vec2((nd.x - uGlobeS.x) * uAspect, nd.y - uGlobeS.y)) / uGlobeSR; }
// TRIAL T2, the middle sections' light (?light=a|b|c, LIGHTS below): with the Earth away, a dusk of the owner's Tokyo Bay
// photographs: a sky colour that thins upward and a low afterglow band at the horizon, both mirrored by the water.
// uLit is 0 with no variant chosen: every term of it is then multiplied out and the scene is today's.
uniform float uLit, uBandW; uniform vec3 uSkyC, uBandC; uniform vec2 uLightK;   // uLightK: sky, band
vec3 duskSky(float h, float x) {
  h = max(h, 0.0);
  float uneven = 0.65 + 0.7 * vnoise(vec2(x * 0.8 + 2.3, 0.5));   // the afterglow is uneven along the horizon (fixed)
  vec3 sky = uSkyC * uLightK.x * (0.3 + 0.7 * exp(-h * 2.0));
  vec3 band = uBandC * uLightK.y * uneven * (0.7 * exp(-h / uBandW) + 0.4 * exp(-h / (uBandW * 3.5)));
  return sky + band;
}
`;
const FRAG_OUT = 'layout(location = 0) out highp vec4 fragColor;\n';

export function createWeather({ ripples: nRipples, beam, still }) {
  const U = {
    uRes: { value: new THREE.Vector2(1, 1) }, uDpr: { value: 1 },
    uTan: { value: TAN }, uAspect: { value: 1 }, uShift: { value: -0.24 }, uCamH: { value: CAM_H },
    uGlobe: { value: new THREE.Vector3(0, 0, 14) }, uGlobeR: { value: 3 },
    uGlobeS: { value: new THREE.Vector2(0.3, 0.1) }, uGlobeSR: { value: 0.56 },
    uMirS: { value: new THREE.Vector2(0.3, -1.1) },
    uTokyoQ: { value: new THREE.Vector2(-0.42, 0.46) },
    uTime: { value: 0 }, uGround: { value: 1 }, uHaze: { value: 1 },
    uCam: { value: new THREE.Vector3(0, 0, 1) }, uCamV: { value: 0 },
    uReflK: { value: 1 },
    uStage: { value: 1 }, uAway: { value: 0 },           // step L2: the stage's strength (the disc and everything of it)
    uSolid: { value: 1 },           // the ring's opaque disc: 1 = pure ring (arrival), 0 = the hologram Earth inside
    uTokyoK: { value: 1 },
    uPoolC: { value: new THREE.Vector2(0, 14) }, uBeam: { value: beam ? 1 : 0 }, uBeamK: { value: 1 },
    uRim: { value: 0 },             // the study's ring (hot core + falloff + halo) round the disc, strength
    uSunQ: { value: new THREE.Vector3(1, 0, 0) },   // F1a: the sun's direction on screen (x, y, unit) and how much of it lies across the view (z)
    uRimMode: { value: new THREE.Vector3(1, 1, 0) },   // x: the inner limb light, y: the amber Tokyo point, z: ring pushed out (device px)
    // T2 (trial): the middle sections' light; uLit 0 = none chosen, today's scene exactly
    uLit: { value: 0 }, uBandW: { value: 0.05 }, uSkyC: { value: new THREE.Vector3() }, uBandC: { value: new THREE.Vector3() },
    uLightK: { value: new THREE.Vector2(0, 0) },
    uRainK: { value: 1 },           // setRain
    uWindow: { value: 0 },          // setWindow
    uStand: { value: new THREE.Vector4(0, 0, 10, 3) },    // where the ring stands for the water: its middle and its radius (m; place)
    uMir: { value: null }, uMirK: { value: 0 }, uMirPx: { value: 1 },   // setMirror
    uPulse: { value: new THREE.Vector4(0, 0, 0.5, 0) },   // the ring of light: its radius (m), its strength, its width (m)
    uTouch: { value: new THREE.Vector4(0, 0, 0, 0) },     // a press on the water: where (m), its ripple's radius (m) and strength
    uShore: { value: new THREE.Vector4(0, 0, 0, 1) }, uShoreL: { value: new THREE.DataTexture(shoreLights(), SHORE.n, 1, THREE.RGBAFormat, THREE.FloatType) },   // setShore
  };
  U.uShoreL.value.needsUpdate = true;
  const meshes = [];
  const add = (geo, mat, order) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = order; meshes.push(m); return m; };

  // ---------------------------------------------------------------- backdrop: sky, water, beam, ring
  const backdropMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms: U, depthTest: false, depthWrite: false,
    vertexShader: /* glsl */`
      out vec2 vNdc;
      void main() { vNdc = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: COMMON + FRAG_OUT + /* glsl */`
      in vec2 vNdc;
      uniform sampler2D uMir; uniform float uMirK, uMirPx, uWindow; uniform vec4 uPulse, uTouch;
      const float RING_HAZE = ${num(LOOK.ring.haze)}, GRID = ${num(LOOK.room.grid)};
      // the haze round the ring, o ring radii off it: in the air, and in the water
      float halo(float o) { return (0.080 * exp(-o * 8.0) + 0.012 * exp(-o * 2.0) + 0.0017 * exp(-o * 0.8)) * RING_HAZE * uHaze; }
      // the faint light that stands over the horizon: h over it, x across from the ring's middle (half heights)
      vec3 lowSky(float x, float h) { return ${vec3(LOOK.room.lowSky)} * (0.10 * exp(-h / 0.045) + 0.12 * exp(-h / 0.26) + 0.035 * exp(-h / 0.9)) * (0.35 + 0.65 * exp(-x * x / 1.6)); }
      // THE FAR SHORE's lights near x (half heights from the ring's middle), up css px over the water; wet: their images, up css px under it
      uniform highp sampler2D uShoreL; uniform vec4 uShore;   // how bright; from, to: where they may stand; css px a half height
      vec3 shore(float x, float up, bool wet) {
        vec3 sum = vec3(0.0);
        int i = int(floor((x - ${num(SHORE.x0)}) / ${num(SHORE.cell)}));
        for (int j = max(i - 1, 0); j <= min(i + 1, ${SHORE.n - 1}); j++) {
          vec4 L = texelFetch(uShoreL, ivec2(j, 0), 0); if (L.z <= 0.0) continue;
          float at = ${num(SHORE.x0)} + (float(j) + L.x) * ${num(SHORE.cell)}, dx = (x - at) * uShore.w, dy = up - L.y;
          float lit = L.z * smoothstep(uShore.y, uShore.y + 0.09, at) * (1.0 - smoothstep(uShore.z - 0.04, uShore.z, at));   // by the light's own place: whole, or not there
          float w = (0.55 + 0.45 / uDpr) * (0.80 + 0.50 * L.z);   // a point a css px and a half across, the brighter the larger, and never finer than the screen
          // its glint: as far under the waterline as the light stands over it, with dark water between, or the two would read as one stroke; soft, and a little longer than wide
          float d = wet ? ${num(SHORE.image)} * exp(-dx * dx / (w * w * 2.2) - (dy < 0.0 ? dy * dy / (w * w * 1.4) : dy / (${num(SHORE.long)} * (0.35 + L.z))))
                        : exp(-(dx * dx + dy * dy) / (w * w)) + 0.06 * exp(-length(vec2(dx, dy)) / 1.9);
          sum += mix(${vec3(SHORE.colour)}, ${vec3(SHORE.pale)}, L.w) * lit * d;
        }
        return sum * uShore.x;
      }
      // a swell a hand could hardly feel: the slope of the surface, five long waves from three sides, whole cycles in LOOP_S (C6); each goes where a pixel covers it
      vec2 swell(vec2 p, vec2 fw) {
        vec2 s = vec2(0.0); float f = max(fw.x, fw.y);
        p += 0.35 * vec2(sin(p.y * 0.7), sin(p.x * 0.6 + 1.0));
        #define WAVE(dx, dy, k, a, r) { vec2 d = vec2(dx, dy); s += d * (a) * cos(dot(p, d) * (k) + 6.2831853 * fract(uTime * loopRate(r))) * exp(-f * (k) * 0.9); }
        WAVE(0.95, 0.31, 1.3, 0.0009, 0.060) WAVE(-0.50, 0.87, 2.1, 0.0011, 0.085) WAVE(0.20, 0.98, 3.4, 0.0012, 0.120) WAVE(-0.88, 0.47, 5.2, 0.0011, 0.160) WAVE(0.60, -0.80, 8.6, 0.0009, 0.230)
        return s * ${num(LOOK.room.swell)};
      }
      // procedural ripple normals (xz), two layers of cells, one impact per cell per ~1.1 s
      vec2 rippleField(vec2 p, float t) {
        vec2 acc = vec2(0.0);
        for (int l = 0; l < 2; l++) {
          float s = l == 0 ? 1.6 : 2.7;
          vec2 pp = p * s + float(l) * vec2(0.37, 0.61);
          vec2 cell = floor(pp); vec2 f = fract(pp);
          vec4 h = hash42(cell + float(l) * 17.0);
          float a = fract(t * loopRate(1.0 / (0.85 + 0.5 * h.w)) + h.z);   // C6: whole cycles in LOOP_S
          vec2 dv = f - (0.25 + 0.5 * h.xy);
          float d = length(dv);
          float x = d - a * 0.27;
          float wv = sin(x * 58.0) * exp(-x * x * 260.0) * (1.0 - a) * (1.0 - a);
          acc += dv / (d + 1e-3) * wv;
        }
        return acc;
      }
      #ifdef GLOW
      // GP1 (glow.mjs): the glow's source: the ring's hot line and the pure ring's amber point, linear, nothing else
      uniform float uGlowPx, uGlowGain;
      void main() {
        vec2 q = vec2((vNdc.x - uGlobeS.x) * uAspect, vNdc.y - uGlobeS.y) / uGlobeSR;
        float pxR = uGlobeSR * uRes.y * 0.5, r = length(q), wide = uGlowPx * uGlowPx;
        vec2 u = q / max(r, 1e-4);
        float dpx = (r - 1.0) * pxR - uRimMode.z;   // its line drawn wide px^2 wider with the same light, so a coarser target cannot alias it
        vec3 g = mix(ringTint(u), vec3(1.0), 0.22) * exp(-dpx * dpx / (1.4 + wide)) * sqrt(1.4 / (1.4 + wide)) * 1.6 * RING_HAZE * uRim;
        float dt = length(q - uTokyoQ) * pxR;
        g += AMBERHOT * exp(-dt * dt / (2.6 + wide)) * 4.0 * (2.6 / (2.6 + wide)) * uTokyoK * uRimMode.y;
        fragColor = vec4(g * uGlowGain, 1.0);
      }
      #else
      void main() {
        vec2 n = vNdc;
        float dyH = n.y - uShift;
        float gx = abs((n.x - uGlobeS.x) * uAspect);
        vec3 hCol = ${vec3(LOOK.room.haze)};
        float under = 0.3 + 1.3 * exp(-gx * 1.5 / max(uGlobeSR, 0.2));
        under = mix(under, 0.85, uAway);            // TRIAL: away, the glow runs the whole horizon, not under the globe
        float awayK = 1.0 + AWAY_GLOW * uAway;
        vec3 col;
        if (dyH >= 0.0 || uGround < 0.5) {
          // night sky: void (the base below), lifted a touch toward the horizon (city haze)
          col = hCol * 0.0007 * exp(-max(dyH, 0.0) * 2.5) * uHaze * awayK;
          col += hCol * (exp(-abs(dyH) * 26.0) * 0.005 + exp(-abs(dyH) * 120.0) * 0.012) * under * uHaze * uGround * awayK;
          col += lowSky((n.x - uGlobeS.x) * uAspect, max(dyH, 0.0)) * uGround;
          if (uLit * uAway > 0.0) col += duskSky(dyH, n.x * uAspect) * uAway * uLit;   // T2: the dusk over the horizon
          if (uShore.x > 0.0 && dyH * uShore.w < 14.0) col += shore((n.x - uGlobeS.x) * uAspect - uCam.x / (max(uGlobe.z, 0.1) * uTan), dyH * uShore.w, false) * uGround;   // (it goes with the far water, not with the stars)
        } else {
          // ---- the water: one thin sheet, still and black, over a dark floor
          float z = uCamH / (-dyH * uTan);
          vec3 G = vec3(n.x * z * uTan * uAspect, -uCamH, z);
          G.x += uCam.x * (1.0 - z / max(uGlobe.z, 0.1));   // the lean: the camera swings round the globe
          vec2 gp = G.xz, fw = fwidth(gp);
          // the ground itself: travelled over (y), and seen from lower down (a scale about the ring's foot)
          vec2 gq = (gp - uPoolC) * uCam.z + uPoolC + vec2(0.0, uCam.y);
          float detail = clamp(1.4 - max(fw.x, fw.y) * 9.0, 0.0, 1.0);   // drop detail where a pixel covers too much water
          // the slope of its surface: the swell, the rain's rings, the ring of light as it passes, a press
          vec2 rd = gp - uPoolC, td = gp - uTouch.xy; float rr = length(rd), tr = length(td);
          float px0 = (rr - uPulse.x) / max(uPulse.z, 1e-3), pk = exp(-px0 * px0) * uPulse.y;
          float tx = (tr - uTouch.z) / (0.07 + 0.05 * uTouch.z), tk = exp(-tx * tx) * uTouch.w;
          float wet = uRainK > 0.001 ? uRainK * landing(gp) : 0.0;   // the rain, where it lands
          vec2 rain = wet > 0.001 ? rippleField(gq, uTime) * wet * detail * 0.085 : vec2(0.0);
          vec2 sl = swell(gq, fw) + rain + rd / max(rr, 0.1) * pk * px0 * 0.020 + td / max(tr, 0.05) * tk * tx * 0.030;
          // the eye's ray off it, and how much light a flat sheet of water gives back at that angle
          vec3 D = normalize(vec3(n.x * uTan * uAspect - uCam.x / max(uGlobe.z, 0.1), dyH * uTan, 1.0)), N = normalize(vec3(-sl.x, 1.0, -sl.y)), R = reflect(D, N);
          R.y = abs(R.y);
          float F = 0.02 + 0.98 * pow(1.0 - clamp(dot(-D, N), 0.0, 1.0), 5.0);
          // the sky it meets: the haze, as far over the horizon as this point lies under it
          vec2 nd = vec2(R.x / (R.z * uTan * uAspect), R.y / (R.z * uTan) + uShift);
          float h = nd.y - uShift, gm = abs((nd.x - uGlobeS.x) * uAspect);
          float um = mix(0.3 + 1.3 * exp(-gm * 1.5 / max(uGlobeSR, 0.2)), 0.85, uAway);
          vec3 sky = hCol * (0.0007 * exp(-h * 2.5) + (exp(-h * 26.0) * 0.005 + exp(-h * 120.0) * 0.012) * um) * uHaze * awayK + lowSky((nd.x - uGlobeS.x) * uAspect, max(h, 0.0) * 0.9);
          if (uLit * uAway > 0.0) {   // the sections' dusk lies long on the water, in slow bands, over a darker line of far water: words lie there
            float far = smoothstep(2.0, 16.0, z), bands = 0.45 + 1.10 * smoothstep(0.30, 0.78, vnoise(vec2(G.x * 0.30 + 0.15 * z, z * 0.62)));
            sky += duskSky(h * mix(0.42, 0.62, far), nd.x * uAspect) * uAway * uLit * mix(1.0, bands, 0.55 * exp(-z / 40.0)) * mix(1.75, 1.0, far) * (1.0 - 0.48 * exp(dyH * 22.0));
          }
          if (uShore.x > 0.0 && h * uShore.w < 60.0) sky += shore((nd.x - uGlobeS.x) * uAspect, h * uShore.w, true);
          // the ring stands on the water (uStand: its middle and its radius, m): the ray goes on to the ring's own plane and meets it there, upside down.
          // t: how far the light has come, in ring radii; what is far is soft, and the rain's rings blur it all
          float ahead = uStand.z - G.z, t = max(ahead, 0.0) / max(R.z, 1e-3) / uStand.w;
          vec2 mq = ((G.xy + R.xy * t * uStand.w) - uStand.xy) / uStand.w;
          float mr = length(mq), md = mr - 1.0, near = smoothstep(0.0, 0.12, ahead), front = smoothstep(0.0, 3.4, ahead), inside = near * (1.0 - smoothstep(0.985, 1.0, mr));
          vec2 qi = vec2((nd.x - uGlobeS.x) * uAspect, nd.y - uGlobeS.y) / uGlobeSR, mu = mq / max(mr, 1e-4);
          float ri = length(qi), soft = 0.0016 + 0.0062 * t + 0.05 * wet;
          // its halo: before the ring as it stands there; behind it, in the far water, without an edge
          vec3 air = CYAN * (halo(ri > 1.0 ? ri - 1.0 : (1.0 - ri) * 0.9) * (1.0 - front) * (1.0 - inside) * mix(0.26, 1.15, smoothstep(0.0, 0.15, -dyH)) + halo(max(md, 0.0)) * step(1.0, mr) * 1.15 * front) * uRim * uStage;
          vec3 line = ringTint(mu) * (exp(-md * md / (soft * soft)) * 3.0 * pow(0.0016 / soft, 0.78) + exp(-abs(md) / (0.009 + 0.8 * soft)) * 0.58) * uRim * near;
          vec3 pic = vec3(0.0);   // what is in it (mirror.mjs): five looks at the small picture, a little up and down, as water draws things long
          if (uMirK > 0.0 && ahead > 0.0) {
            float lod = log2(1.0 + uMirPx * (0.0004 + 0.0026 * t + 0.03 * wet)), sp = 0.002 + 0.013 * t + 0.08 * wet, ws = 0.0;
            for (int i = -2; i <= 2; i++) {
              vec2 p = mq + vec2(0.0, float(i) * 0.5 * sp); float w = 1.0 - 0.28 * abs(float(i));
              pic += pow(textureLod(uMir, p / ${(2 * MPAD).toFixed(2)} + 0.5, lod).rgb, vec3(2.2)) * (1.0 - smoothstep(0.990, 1.0, length(p))) * w; ws += w;
            }
            pic *= uMirK / ws * near;
          }
          // under the water: the floor, nearly black, lit by the ring's foot; and the live site's grid on it, where the look has one
          float d2 = dot(rd, rd) / (uGlobeR * uGlobeR);
          vec3 floorC = ${vec3(LOOK.room.water)} + CYAN * (0.120 * exp(-d2 / 0.05) + 0.052 * exp(-d2 / 0.50) + 0.0085 * exp(-d2 / 3.0)) * ${num(LOOK.room.footLight)} * uStage;
          if (GRID > 0.0) {
            vec2 gg = (gq + sl * 1.6) / 0.52, fwg = fwidth(gg), dl = abs(fract(gg - 0.5) - 0.5) / max(fwg, 1e-4);
            float ln = max((1.0 - smoothstep(0.4, 1.2, dl.x)) * smoothstep(0.012, 0.05, 1.0 / max(fwg.x, 1e-4) * 0.004),
                           (1.0 - smoothstep(0.4, 1.2, dl.y)) * smoothstep(2.5, 9.0, 1.0 / max(fwg.y, 1e-4)));
            float lamp = (0.95 * exp(-d2 / 0.9) + 0.30 * exp(-d2 / 3.2)) * uStage + 0.10 * uAway;   // gone before it reaches the words
            floorC += ${vec3(LOOK.room.gridColor)} * ln * (lamp * 0.040 + pk * uStage * 0.13) * GRID;
          }
          col = floorC * (1.0 - F) + (sky * (1.0 - inside * uStage) + (air + line + pic) * uReflK) * F;
          col += mix(CYAN, HOT, 0.35) * (pk * (0.030 + 0.085 * F) + tk * (0.020 + 0.060 * F)) * uStage;
          if (wet > 0.001) col += mix(CYAN, HOT, 0.3) * length(rain) * wet * 0.25 * under * uStage * (0.3 + F);   // the rings' crests catch the light
        }
        // the beam body, seen from the front: evaluated on the vertical plane through the globe's centre,
        // thickest on its axis, with a faint low-frequency mist drifting upward
        if (uBeam > 0.5) {
          vec3 Pb = vec3(n.x * uGlobe.z * uTan * uAspect, (n.y - uShift) * uGlobe.z * uTan, uGlobe.z);
          float fy; float k = coneK(Pb, fy);
          float rad = uGlobeR * mix(0.10, 1.0, clamp(fy, 0.0, 1.0));
          float x = clamp(length(Pb.xz - uGlobe.xz) / rad, 0.0, 1.0);
          float thick = sqrt(max(1.0 - x * x, 0.0));
          // C6: each drifts a whole number of noise cells a loop through a noise that tiles by that number
          float mist = vnoiseY(vec2(Pb.x * 0.9, Pb.y * 0.7 - uTime * loopRate(0.22)), loopCount(0.22)) * 0.6 + vnoiseY(vec2(Pb.x * 2.3 + 4.0, Pb.y * 1.6 - uTime * loopRate(0.41)), loopCount(0.41)) * 0.4;
          float base = mix(1.0, 0.35, clamp(fy, 0.0, 1.0));
          col += CYAN * k * thick * base * (0.005 + 0.014 * mist * mist) * uBeamK;
        }
        // the disc: while the page arrives as the pure ring it is the study's opaque dark body;
        // once the Earth is inside, the hologram is drawn over the open sky
        vec2 q = vec2((n.x - uGlobeS.x) * uAspect, n.y - uGlobeS.y) / uGlobeSR;
        float pxR = uGlobeSR * uRes.y * 0.5;           // pixels per disc radius
        float r = length(q);
        float cover = 1.0 - smoothstep(-0.8, 0.8, (r - 1.0) * pxR);
        col *= 1.0 - cover * max(uSolid, uWindow);
        // THE RING round the disc (LOOK.ring): a thin exact line with a short fall, the haze, and a little outside them a second, finer edge, as a made
        // thing has, which only catches the light at the upper left and the lower right. uRimMode.x adds the study's inner limb light (the pure ring),
        // uRimMode.y its amber Tokyo point; uRimMode.z pushes the ring just off the limb once the Earth is inside, so it never lands on the amber limb
        // dots (cyan over amber would add up to white)
        float d = ((r - 1.0) * pxR - uRimMode.z) / uDpr; vec2 u = q / max(r, 1e-4); vec3 tint = ringTint(u);
        vec3 rc = mix(tint, vec3(0.80, 0.97, 1.0), 0.50) * fine(d, ${num(LOOK.ring.line)}) * 2.6 + tint * ((d > 0.0 ? exp(-d / 1.8) : exp(d)) * 0.30 + halo(max(r - 1.0, 0.0)) * step(1.0, r));
        rc += tint * 0.10 * RING_HAZE * pow(clamp(r, 0.0, 1.0), 14.0) * cover * uRimMode.x;
        float glint = pow(max(dot(u, normalize(vec2(-0.52, 0.85))), 0.0), 4.0) + 0.42 * pow(max(dot(u, normalize(vec2(0.58, -0.81))), 0.0), 8.0);
        rc += vec3(0.62, 0.90, 1.0) * (0.12 + glint) * fine(d - ${num(LOOK.ring.edge)}, 0.60) * ${num(LOOK.ring.edgeLight)};
        col += rc * uRim;
        float dt = length(q - uTokyoQ) * pxR;
        col += (AMBERHOT * exp(-dt * dt / 2.6) * 4.0 + AMBER * (exp(-dt / 6.0) * 0.45 + exp(-dt / 30.0) * 0.035 * uHaze)) * uTokyoK * uRimMode.y;
        // the study screen-blended this layer over a canvas holding the void (or, inside the pure ring, the
        // ring's dark body); the same blend, in display space, in one pass
        vec3 outc = encode(col);
        vec3 base = mix(VOID_D, BODY_D, cover * uSolid);
        outc += base * (1.0 - outc);
        outc += (hash12(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) / 255.0;   // dither the gradients
        fragColor = vec4(outc, 1.0);
      }
      #endif`,
  });
  add(new THREE.PlaneGeometry(2, 2), backdropMat, 0);

  // ---------------------------------------------------------------- instancing helpers
  function seeds(count, salt) {
    // deterministic, so every reload and every still frame is the same photograph
    let s = 0x9e3779b9 ^ salt;
    const rnd = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 1e9) / 1e9; };
    const a = new Float32Array(Math.max(1, count) * 4);
    for (let i = 0; i < a.length; i++) a[i] = rnd();
    return new THREE.InstancedBufferAttribute(a, 4);
  }
  function quadGeometry(x0, x1) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([x0, -1, 0, x1, -1, 0, x1, 1, 0, x0, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    return g;
  }
  const additive = {
    glslVersion: THREE.GLSL3, uniforms: U, transparent: true, depthTest: false, depthWrite: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  };

  // ---------------------------------------------------------------- ripples + splashes (share one seed buffer)
  const rippleSeeds = seeds(nRipples, 0x51);
  const RIPPLE_CHUNK = /* glsl */`
    in vec4 aSeed;
    // one impact per instance per cycle, round the ring's foot, fewer farther off; its place re-rolled each cycle from (seed, cycle index)
    void impact(out vec2 c, out float a, out float per, out vec4 h) {
      float rate = loopRate(1.0 / (0.9 * (0.8 + 0.4 * aSeed.w)));   // C6: whole cycles in LOOP_S, the cycle's index modulo them
      per = 1.0 / rate;
      float tc = uTime * rate + aSeed.z;
      float k = mod(floor(tc), loopCount(rate)); a = fract(tc);
      h = hash42(vec2(aSeed.x * 137.0 + k * 1.37, aSeed.y * 91.0 - k * 0.71));
      float way = h.y * 6.2831853;
      c = uStand.xz + 1.75 * uStand.w * pow(h.x, 0.62) * vec2(cos(way), sin(way));
      c.y = max(c.y - uCamV * a * per, 0.3);   // a ring on the water goes by with the ground for as long as it lives
    }
    // how much of the ring's light an impact at c catches: the mirrored column and the pool; none is seen through the ring
    vec3 impactLight(vec2 c, out float vis) {
      vec3 P = vec3(c.x, -uCamH, c.y);
      vec2 sn = proj(P);
      float col = exp(-max(abs((sn.x - uMirS.x) * uAspect) / uGlobeSR - 0.8, 0.0) * 4.5);
      float dd = length(P - uGlobe) / uGlobeR;
      float pool = 1.0 / (1.0 + dd * dd * 1.5);
      vis = uGround * falling(aSeed.x) * (c.y > uGlobe.z ? smoothstep(0.98, 1.05, discDist(sn)) : 1.0);
      return mix(CYAN, HOT, 0.25) * (0.02 + (0.8 * col * uHaze + 0.25 * pool) * uStage) * exp(-c.y / 26.0) * vis;
    }
  `;
  const rippleGeo = quadGeometry(-1, 1);
  rippleGeo.setAttribute('aSeed', rippleSeeds);
  rippleGeo.instanceCount = nRipples;
  const falls = [];   // what is there only while it rains
  falls.push(add(rippleGeo, new THREE.ShaderMaterial({
    ...additive,
    vertexShader: COMMON + RIPPLE_CHUNK + /* glsl */`
      out vec2 vL; out float vRc; out float vW; out vec3 vCol; out vec2 vLd;
      void main() {
        vec2 c; float a, per; vec4 h; impact(c, a, per, h);
        float Rm = mix(0.09, 0.24, h.z);
        vec3 wp = vec3(c.x + position.x * Rm, -uCamH, c.y + position.y * Rm);
        vec2 nd = proj(wp);
        gl_Position = vec4(nd * wp.z, 0.0, wp.z);   // w = depth: perspective-correct varyings, true ellipses
        vL = position.xy * Rm;
        vRc = Rm * (1.0 - pow(1.0 - a, 2.4));
        vW = 0.005 + 0.016 * a;
        float vis; vec3 L = impactLight(c, vis);
        vCol = L * pow(1.0 - a, 1.5) * smoothstep(0.0, 0.05, a) * 0.34;   // F2: quieter (was 0.8; 0.45 until the finer rain of December 2026); the rings read by bending the reflection
        vLd = normalize(uGlobe.xz - c);
      }`,
    fragmentShader: COMMON + FRAG_OUT + /* glsl */`
      in vec2 vL; in float vRc; in float vW; in vec3 vCol; in vec2 vLd;
      void main() {
        float r = length(vL);
        float w = max(vW, fwidth(r) * 0.9);            // never thinner than ~1 px, energy kept
        float e = vW / w;
        float x1 = (r - vRc) / w, x2 = (r - vRc * 0.6) / w;
        float ring = (exp(-x1 * x1) + 0.25 * exp(-x2 * x2)) * e;
        float facing = dot(vL / max(r, 1e-4), vLd);
        float lit = 0.25 + 1.5 * pow(max(facing, 0.0), 2.0) + 0.35 * pow(max(-facing, 0.0), 3.0);
        fragColor = vec4(encode(vCol * ring * lit), 1.0);
      }`,
  }), 11));

  const splashGeo = quadGeometry(-1, 1);
  splashGeo.setAttribute('aSeed', rippleSeeds);
  splashGeo.instanceCount = nRipples;
  falls.push(add(splashGeo, new THREE.ShaderMaterial({
    ...additive,
    vertexShader: COMMON + RIPPLE_CHUNK + /* glsl */`
      out vec2 vL; out vec3 vCol;
      void main() {
        vec2 c; float a, per; vec4 h; impact(c, a, per, h);
        float tt = a * per;
        vL = position.xy; vCol = vec3(0.0);
        if (tt > 0.12 || c.y > uStand.z || uGround < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        float s = tt / 0.12;
        vec3 wp = vec3(c.x + (h.w - 0.5) * 0.02 * s, -uCamH + 0.055 * sin(3.14159 * s) * (0.5 + h.z), c.y);
        vec2 px = (proj(wp) * 0.5 + 0.5) * uRes;
        float size = (1.0 + 4.0 / c.y) * uRes.y / 900.0;
        px += position.xy * vec2(size, size * 1.8) * 1.6;
        gl_Position = vec4(px / uRes * 2.0 - 1.0, 0.0, 1.0);
        float vis; vec3 L = impactLight(c, vis);
        vCol = (L * 2.2 + HOT * 0.06 * vis) * (1.0 - s * s) * 0.35;
      }`,
    fragmentShader: COMMON + FRAG_OUT + /* glsl */`
      in vec2 vL; in vec3 vCol;
      void main() { fragColor = vec4(encode(vCol * exp(-dot(vL, vL) * 2.6)), 1.0); }`,
  }), 12));

  // ---------------------------------------------------------------- layout (the globe's disc and the horizon)
  const geo = { w: 1, h: 1, aspect: 1, shift: 0, sx: 0, sy: 0, sr: 0.5, R: 3, portrait: false };
  /** w, h css px; dpr; disc { cx, cy, r } css px; horizon 0..1 from the top; reflK the reflection cap; imageTop: how far down the page (css px)
      the ring's image begins in the water where it does not begin at the ring's own foot (a phone; null: at its foot, as light does it). */
  function place({ w, h, dpr, disc, horizon, reflCap = 1, imageTop = null }) {
    U.uRes.value.set(Math.round(w * dpr), Math.round(h * dpr)); U.uDpr.value = dpr;
    const aspect = w / h, portrait = h > w;
    U.uAspect.value = aspect;
    const shift = 1 - 2 * horizon;
    U.uShift.value = shift;
    const sx = 2 * disc.cx / w - 1, sy = 1 - 2 * disc.cy / h, sr = 2 * disc.r / h;
    // the ring stands on the water, or, where it hangs over the horizon, above the point 40% (30% portrait) down the floor's band
    const yPool = shift + (-1 - shift) * (portrait ? 0.30 : 0.40);
    let zG = CAM_H / (TAN * Math.max(0.02, shift - yPool));
    const under = shift + sr - sy;
    if (under > 0) zG = Math.min(zG, (CAM_H * FOOT) / (TAN * under));
    const C = U.uGlobe.value.set(sx * zG * TAN * aspect, (sy - shift) * zG * TAN, zG);
    const R = sr * zG * TAN;
    U.uGlobeR.value = R;
    U.uGlobeS.value.set(sx, sy);
    U.uGlobeSR.value = sr;
    U.uPoolC.value.set(C.x, C.z);
    if (imageTop == null) U.uStand.value.set(C.x, C.y, C.z, R);
    else {   // the same ring, set so that its foot meets the water at imageTop (never in the page's last tenth)
      const foot = 1 - 2 * Math.min(0.90, imageTop / h), z = (CAM_H * FOOT) / (TAN * Math.max(0.05, shift - foot));
      U.uStand.value.set(sx * z * TAN * aspect, (foot + sr - shift) * z * TAN, z, sr * z * TAN);
    }
    const mz = C.z, my = -2 * CAM_H - C.y;   // the globe mirrored in the floor
    U.uMirS.value.set(C.x / (mz * TAN * aspect), my / (mz * TAN) + shift);
    Object.assign(geo, { w, h, aspect, shift, sx, sy, sr, R, portrait });
    base.refl = (portrait ? 0.6 : 1) * reflCap;
    base.beam = portrait ? 0.45 : 1;
    U.uReflK.value = base.refl * U.uStage.value;
    U.uBeamK.value = base.beam * U.uStage.value;   // phones: the beam passes behind the type, keep the column quiet there
  }
  /** Tokyo's place on the disc (disc radii, y up) and how much its light counts (0..1). */
  function setTokyo(qx, qy, k) { U.uTokyoQ.value.set(qx, qy); U.uTokyoK.value = k; }
  /** solid: the ring's dark body 0..1; rim: ring strength; outPx: the ring pushed off the limb (device px). */
  /** F1a: the sun in world space (y up, x right on screen): the ring lifts on its side. */
  function setSun(x, y) { const l = Math.hypot(x, y); U.uSunQ.value.set(l > 1e-6 ? x / l : 1, l > 1e-6 ? y / l : 0, Math.min(1, l)); }
  /** Step L2: the stage's strength, 0..1 (next.mjs): the disc's reflection on the floor, its pool, its beam and its light
      on the rain's rings follow it. The ring, its body and Tokyo's point come in through setRing and setTokyo. */
  const base = { refl: 1, beam: 1 };
  function setStage(k) {
    if (U.uStage.value === k) return;
    U.uStage.value = k; U.uReflK.value = base.refl * k; U.uBeamK.value = base.beam * k;
  }
  /** TRIAL, the open layout: how far the Earth has gone, 0..1; the room's own light comes up with it. */
  function setAway(a) { U.uAway.value = a; }
  /** T2: how much of the light is on, 0..1 (next.mjs lowers it evenly where a section's text needs it, in place of boxes). */
  function setLit(k) { U.uLit.value = lightKey ? Math.max(0, Math.min(1, k)) : 0; }
  /** T2 (trial): the middle sections' light, a key of LIGHTS or null (today's scene). */
  let lightKey = null;
  function setLight(key) {
    const L = key ? LIGHTS[key] : null;
    lightKey = L ? key : null;
    U.uLit.value = L ? 1 : 0;
    const lin = hex => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };   // sRGB hex to the linear working space
    U.uSkyC.value.set(...(L ? lin(L.sky) : [0, 0, 0]));
    U.uBandC.value.set(...(L ? lin(L.band) : [0, 0, 0]));
    U.uLightK.value.set(L?.skyK ?? 0, L?.bandK ?? 0);
    U.uBandW.value = L?.bandW ?? 0.05;
  }
  function lightDebug() {
    const L = lightKey ? LIGHTS[lightKey] : null;
    return { variant: lightKey, lit: U.uLit.value, away: +U.uAway.value.toFixed(4), sky: L?.sky ?? null, band: L?.band ?? null,
      k: U.uLightK.value.toArray().map(v => +v.toFixed(4)), bandW: U.uBandW.value, glow: AWAY_GLOW };
  }
  /** GV4, the speed governor's last saving: this share of the rain's rings and splashes. Their seeds are
      random, so the first share of each is an even thinning of the whole. */
  function setDensity(k) {
    const s = Math.max(0.1, Math.min(1, k));
    rippleGeo.instanceCount = splashGeo.instanceCount = Math.max(1, Math.round(nRipples * s));
  }
  function setRing(solid, rim, outPx) { U.uSolid.value = solid; U.uRim.value = rim; U.uRimMode.value.set(solid, solid, outPx); }
  /** How hard it rains in the ring, 0..1 (next.mjs: at Tokyo, when the weather is rain): the rings and the splashes round its foot, and the ripples that
      break its mirror there. On the way up the drops come one by one (falling). Dry, none of them is drawn. */
  function setRain(k) { U.uRainK.value = Math.max(0, Math.min(1, k)); for (const m of falls) m.visible = U.uRainK.value > 0.002; }
  /** The picture of what is in the ring (mirror.mjs: a square, the disc filling it to 1 / MPAD), px a side, k its share; null: the water mirrors the
      ring's line and halo alone. */
  function setMirror(tex, px = 1, k = 0) { U.uMir.value = tex; U.uMirPx.value = px; U.uMirK.value = tex ? k : 0; }
  /** R11: the far shore: where its lights may stand, [from, to] in css px from the left (shore.mjs; null: nowhere), and how much of them is up, 0..1. */
  function setShore(span, k) {
    const half = geo.h / 2, mid = (geo.sx + 1) / 2 * geo.w;   // css px a half height; the ring's middle
    if (span) U.uShore.value.set(k * SHORE.light, (span[0] - mid) / half, (span[1] - mid) / half, half); else U.uShore.value.x = 0;
  }
  /** How far the ring is a window onto Tokyo, 0..1: the room behind it does not show through its night sky. */
  function setWindow(k) { U.uWindow.value = k; }

  // ---------------------------------------------------------------- what happens on the water, once: a ring of light, a press
  const PULSE_S = 1.7, TOUCH_S = 1.5;   // how long each runs
  let pulseT = -1, touchT = -1, pulses = 0, touches = 0;
  /** Something has changed (the arrival, the level, the hour, the weather): one ring of light runs out over the water from the ring's foot. One that has
      only just begun is let run. */
  function pulse() { if (still || (pulseT >= 0 && pulseT < 0.35)) return; pulseT = 0; pulses++; }
  /** A press at a point of the page (0..1 from the left and from the top): where it falls on the water, one small ripple. True when it did. */
  function touch(x, y) {
    const d = 1 - 2 * y - U.uShift.value; if (still || d > -0.03) return false;   // the sky, or too far out to see
    const z = CAM_H / (-d * TAN); U.uTouch.value.set((2 * x - 1) * z * TAN * geo.aspect + U.uCam.value.x * (1 - z / U.uGlobe.value.z), z, 0, 0); touchT = 0; touches++; return true;
  }
  function runWater(dt) {
    if (pulseT >= 0) {
      pulseT += dt / PULSE_S; if (pulseT >= 1) pulseT = -1;
      const t = Math.max(pulseT, 0), out = 1 - Math.pow(1 - t, 1.8);
      U.uPulse.value.set(U.uGlobeR.value * 0.25 + out * 8.5, pulseT < 0 ? 0 : Math.sin(Math.PI * Math.min(1, t * 6) / 2) * Math.pow(1 - t, 1.5), 0.16 + 0.55 * out, 0);
    }
    if (touchT >= 0) {
      touchT += dt / TOUCH_S; if (touchT >= 1) touchT = -1;
      const t = Math.max(touchT, 0); U.uTouch.value.z = 0.05 + 2.2 * (1 - Math.pow(1 - t, 1.6)); U.uTouch.value.w = touchT < 0 ? 0 : Math.pow(1 - t, 1.7);
    }
  }
  const waterDebug = () => ({ pulse: +pulseT.toFixed(3), pulses, touch: +touchT.toFixed(3), touches, mirror: +U.uMirK.value.toFixed(3), mirrorPx: U.uMir.value ? U.uMirPx.value : 0, window: +U.uWindow.value.toFixed(3), shore: U.uShore.value.toArray().map(v => +v.toFixed(3)),
    stand: U.uStand.value.toArray().map(v => +v.toFixed(3)), ring: [...U.uGlobe.value.toArray(), U.uGlobeR.value].map(v => +v.toFixed(3)), camH: CAM_H });

  // ---------------------------------------------------------------- clock
  /* C6 (weather-clock.mjs): `time` is never wrapped (a float64); the shaders get it reduced to their loop */
  let time = still ? 9.35 : 0;
  function update(dt) {
    if (still) { U.uTime.value = time; return; }
    time += dt;
    U.uTime.value = shaderTime(time);
    runWater(dt);
  }

  return { meshes, U, ripples: nRipples, setDensity, drawn: () => rippleGeo.instanceCount, place, setTokyo, setRing, setMirror, setWindow, setShore, pulse, touch, waterDebug, setRain, rain: () => U.uRainK.value, setSun, setStage, setAway, setLight, setLit, lightDebug, update };
}
