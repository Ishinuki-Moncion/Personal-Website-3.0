import {
  makeCamera, lookFrom, fitFocal, project, layerRuns, cumulative, pointAt, buildCitySteps, hexRGB, R_EARTH, FOLLOW_K, BOXM, ground, PHONE_NAMES, trainAt, placeNames, aimAt, MX, MY, ORIGIN,
} from './tokyo.mjs?v=4';
import { spring, springStep, springLand, springSet } from './spring.mjs?v=1';
import { LENS_GLSL, LENS_CUT, cutsFor, fitLens, rayOf, toRing } from './tokyo-lens.mjs?v=2';
import { RELIT, RELIT_CITY, RELIT_GROUND, RELIT_ROAD, relitLook, relitGrade, relitTones } from './tokyo-relight.mjs?v=4';
import { patchCity, tokyoTower, skytree, rainbowBridge, crossings, BRIDGE_GLSL, WAY, deckAt, onBridge, cutRun, isBridgeRun } from './tokyo-landmarks.mjs?v=3';
import { SEASON_GLSL, calendarOf, momentAsked, seasonOf, sevenAt, weathersOf } from './tokyo-calendar.mjs?v=1';
import { makeKit, kitMeshes, kindOf, treeSpots, treeMesh, SHADE, shading } from './tokyo-kit.mjs?v=3';
import { blocksOf, seenSteps } from './tokyo-seen.mjs?v=2';
import { BEACH, fujiTV, onBeach, rooftops, roadTrees } from './tokyo-near.mjs?v=3';
import { createBoats } from './tokyo-boats.mjs?v=2';
import { createSky } from './tokyo-sky.mjs?v=3';
import { TOKYO_LINES } from './data/tokyo-map.mjs?v=1';
import { decodeCityAsync, loadCityAsync } from './data/tokyo-city.mjs?v=2';
import { TOKYO, latLonToXYZ } from './data/places.mjs?v=2';
import { lightState, hourJST, BENDS, BEND } from './tokyo-light.mjs?v=5';
import { buildMovers3, buildCars3, onSurface, UNDER, INST_FLOATS, NC_MAX, CAR_FLOATS, TIME_K3 } from './tokyo-movers.mjs?v=5';
import { decodeLod2Async } from './data/tokyo-lod2.mjs?v=1';
import { MOON_GLSL, STAND, dirOf, moonLook, momentOf } from './tokyo-moon.mjs?v=1';

export const URL_G = new URL('./data/tokyo-ground.bin.gz?v=1', import.meta.url).href;
export const URL_L2 = new URL('./data/tokyo-lod2.bin.gz?v=1', import.meta.url).href;
export const URL_M = { ginza: [new URL('./data/tokyo-models-ginza.bin.gz?v=1', import.meta.url).href, new URL('./data/tokyo-models-ginza-phone.bin.gz?v=1', import.meta.url).href],
  station: [new URL('./data/tokyo-models-station.bin.gz?v=1', import.meta.url).href, new URL('./data/tokyo-models-station-phone.bin.gz?v=1', import.meta.url).href] };
export const URL_REST = new URL('./data/tokyo-ward-rest.bin.gz?v=1', import.meta.url).href;
export const URL_STREETS = new URL('./data/tokyo-streets.bin.gz?v=1', import.meta.url).href;
export const URL_W = { shinjuku: [new URL('./data/tokyo-ward-shinjuku.bin.gz?v=1', import.meta.url).href, new URL('./data/tokyo-ward-shinjuku-phone.bin.gz?v=1', import.meta.url).href],
  shibuya: [new URL('./data/tokyo-ward-shibuya.bin.gz?v=1', import.meta.url).href, new URL('./data/tokyo-ward-shibuya-phone.bin.gz?v=1', import.meta.url).href],
  fuji: [new URL('./data/tokyo-ward-fuji.bin.gz?v=1', import.meta.url).href, new URL('./data/tokyo-ward-fuji-phone.bin.gz?v=1', import.meta.url).href],
  city: [new URL('./data/tokyo-ward-city.bin.gz?v=1', import.meta.url).href, new URL('./data/tokyo-ward-city-phone.bin.gz?v=1', import.meta.url).href] };
export const MODELS_NEAR = 5200;
export const L2 = { fade: 0.45, texW: 2048, faceMargin: 0.14, slice: 9 };
export async function fetchLod2Raw(url = URL_L2, priority = 'low') {
  const res = await fetch(url, { priority });
  if (!res.ok) throw new Error(`tokyo-lod2: ${res.status}`);
  return new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
export async function loadGround(url = URL_G) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`tokyo-ground: ${res.status}`);
  const raw = new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  if (String.fromCharCode(raw[0], raw[1], raw[2], raw[3]) !== 'TKG1') throw new Error('tokyo-ground: bad magic');
  const hl = raw[4] | (raw[5] << 8) | (raw[6] << 16) | (raw[7] << 24);
  const header = JSON.parse(new TextDecoder().decode(raw.subarray(8, 8 + hl))), body = 8 + hl, s = header.streams;
  return { header, water: raw.subarray(body + s.water[0], body + s.water[0] + s.water[1]), park: raw.subarray(body + s.park[0], body + s.park[0] + s.park[1]) };
}
export const FAMILY = [0, 1, 2, 2, 2, 3, 3, 2, 2, 3, 4, 4, 5, 5, 5, 0];
export const AVIATION_M = 120;
export const GLASS_M = 60;
export const BRICK_STATION = 30347;
export function bentHit(p, d, focus, k) {
  const ex = p[0] - focus.x, ey = p[1] - focus.y;
  const A = (d[0] * d[0] + d[1] * d[1]) * (k + 1 / (2 * R_EARTH)), B = 2 * k * (ex * d[0] + ey * d[1]) + d[2], C = k * (ex * ex + ey * ey) + p[2];
  const D = B * B - 4 * A * C;
  return B < 0 && D > 0 ? 2 * C / (-B + Math.sqrt(D)) : Infinity;
}
const dipRay = [0, 0, 0];
export function horizonDipZ(p, F, focus, k) {
  const l = Math.hypot(F[0], F[1]) || 1, fx = F[0] / l, fy = F[1] / l, d = dipRay;
  let lo = -Math.PI / 2 + 0.01, hi = 0.2;
  for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; d[0] = fx * Math.cos(m); d[1] = fy * Math.cos(m); d[2] = Math.sin(m); if (bentHit(p, d, focus, k) < Infinity) lo = m; else hi = m; }
  return Math.sin(hi);
}
export const PLACE_SEEN = 12;
export function placeSeen(p, x, y, focus, k) {
  const dx = x - p[0], dy = y - p[1], dz = PLACE_SEEN - ((x - focus.x) ** 2 + (y - focus.y) ** 2) * k - (dx * dx + dy * dy) / (2 * R_EARTH) - p[2], l = Math.hypot(dx, dy, dz);
  return bentHit(p, [dx / l, dy / l, dz / l], focus, k) >= l - 12;
}
export const BEND_K = name => { const R = BENDS[name] ?? BENDS[BEND]; return R > 0 ? 1 / (2 * R) : 0; };
export const HUBS = [[139.7006, 35.6900], [139.7016, 35.6580], [139.7650, 35.6717], [139.7100, 35.7295], [139.7731, 35.6984]];

const T_N = latLonToXYZ(TOKYO.lat, TOKYO.lon), T_P = latLonToXYZ(90, 0);
const norm3 = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const T_UP = norm3(T_N), T_E = norm3(cross3(T_P, T_UP)), T_NO = cross3(T_UP, T_E);
export function sunLocal(s, out = [0, 0, 1]) {
  const v = norm3([s.x, s.y, s.z]);
  out[0] = v[0] * T_E[0] + v[1] * T_E[1] + v[2] * T_E[2];
  out[1] = v[0] * T_NO[0] + v[1] * T_NO[1] + v[2] * T_NO[2];
  out[2] = v[0] * T_UP[0] + v[1] * T_UP[1] + v[2] * T_UP[2];
  return out;
}
export const daylight = sinEl => { const a = Math.sin(-6 * Math.PI / 180), b = Math.sin(12 * Math.PI / 180), t = Math.min(1, Math.max(0, (sinEl - a) / (b - a))); return t * t * (3 - 2 * t); };

export const URL_A = new URL('./data/tokyo-city-a.bin.gz?v=2', import.meta.url).href;
export const URL_B = new URL('./data/tokyo-city-b.bin.gz?v=2', import.meta.url).href;
const DEG = Math.PI / 180;
const T0 = ground(139.7671, 35.6812);
const FINE = 0.6;
export const VEX = 1.35;
export const OPENING = Object.freeze(lookFrom({ name: 'odaiba', eye: [139.7800, 35.6225, 560], at: [139.7590, 35.6520], half: 45, lens: 1, vex: VEX }));
export const REACH = { yaw: [-8, 18], pitch: [-7, 6] };
const CAMS0 = {
  bay: { name: 'bay', tilt: 76, heading: 339, dist: 9800, horizon: 0.42, target: [T0[0] - 400, T0[1] + 700] },
  near: { name: 'near', tilt: 74, heading: 296, dist: 4300, horizon: 0.64, target: [T0[0] - 500, T0[1] + 300] },
  skyline: { name: 'skyline', tilt: 74, heading: 310, dist: 5720, horizon: 0.52, target: [T0[0] - 1013, T0[1] - 1065] },
};
export const CAMS3D = Object.fromEntries(Object.entries(CAMS0).map(([k, c]) => [k, Object.freeze({ ...c, focal: fitFocal(c) })]));
export function fitFocalBent(c, k) {
  const cam = makeCamera({ ...c, focal: 1 }), focus = { x: c.target[0], y: c.target[1] };
  const up = y => { const d = [0, 1, 2].map(i => cam.F[i] + cam.U[i] * y); const l = Math.hypot(d[0], d[1], d[2]); return [d[0] / l, d[1] / l, d[2] / l]; };
  let lo = -4, hi = 4;
  for (let i = 0; i < 48; i++) { const m = (lo + hi) / 2; if (bentHit(cam.pos, up(m), focus, k) < Infinity) lo = m; else hi = m; }
  return c.horizon / hi;
}
const CITY0 = { ...CAMS0.skyline, name: 'city', tilt: 66, dist: 6000, horizon: 0.44, bend: 40000 };
CAMS3D.city = Object.freeze({ ...CITY0, focal: fitFocalBent(CITY0, 1 / (2 * CITY0.bend)) });
const PROOF0 = { name: 'proof', tilt: 68, heading: 315, dist: 3000, horizon: 0.6, bend: 40000, target: [T0[0] - 70, T0[1] + 500] };
CAMS3D.proof = Object.freeze({ ...PROOF0, focal: fitFocalBent(PROOF0, 1 / (2 * PROOF0.bend)) });
export const NEAR = 40, FAR = 220000, BARE = 5200;
export const TOWER = { ratio: 1.3, min: 60, inset: 0.55 };
export const LOW = { far: 9000, wedge: 66 };
export const DRAW_S = 1.6, DRAW = { windows: [0, 0.8], streets: [0.4, 1.1], movers: [0.9, 1.6] };
export const COVER_PX = { desk: 2048, phone: 1024 };
export const LINE_FLOOR = 1.25;
export const NEAR_LAPSE = 6;
export const SLICE_MS = 8;
export const LANDMARKS = ['Tokyo Tower', 'Skytree', 'Rainbow Bridge', 'Fuji TV Building'];
export function keepLow(x, y, cam, far = LOW.far, wedge = LOW.wedge) {
  const dx = x - cam.pos[0], dy = y - cam.pos[1], d2 = dx * dx + dy * dy;
  if (d2 > far * far) return false;
  const h = Math.hypot(cam.F[0], cam.F[1]), c = (dx * cam.F[0] + dy * cam.F[1]) / (Math.sqrt(d2) * h || 1);
  return c >= Math.cos(wedge * DEG);
}
const glslV3 = hex => { const [r, g, b] = hexRGB(hex); return `vec3(${r.toFixed(4)}, ${g.toFixed(4)}, ${b.toFixed(4)})`; };
const GLSL = `
  uniform float uNear, uBare; uniform vec3 uOwn;   // the near plane (m); the circle whose streets a place lays by hand (tokyo-street.mjs): the map's roads and cars stay out of it; uBare: how far off (m) land without blocks is let go into the haze, and nothing drives there
  #define NEAR_M uNear
  #define RING_K clamp(uLens.z / (280.0 * uDpr), 0.65, 1.0)
  uniform vec4 uLens; uniform vec2 uRes; uniform float uDpr, uDraw, uClock, uStill;
  ${LENS_GLSL}
  uniform vec3 uCamPos, uCamF, uCamR, uCamU, uSun;
  uniform vec3 uSunCol, uZen, uMid, uHor, uSunSide, uAmb, uLimb, uCloudLit; uniform vec4 uWin;   // uWin: work, home, shop, lamps
  uniform float uSunK, uDay, uTwi, uHazeK, uWet, uGlitter, uOver, uCityGlow, uShadow, uCloud, uCloudH, uCloudA, uDawn, uAmber;   // uAmber: how much of the amber night there is (look.mjs)
  uniform mat2 uCloudM; uniform float uCloudTh; uniform vec4 uCloudS;   // the clouds' form (tokyo-light.mjs cloudsAt): the ground to the noise's cells; its threshold; edge, lean (m), the sines between which they end
  uniform vec2 uFocus; uniform float uBendK, uDipZ, uTraffic;
  uniform sampler2D uCov; uniform vec4 uCity;
  uniform sampler2D uOcc; uniform vec4 uLit;   // round 4 c2: the city's openness (made at load); uLit: lamp pools, windows' show, 0, 0
  uniform float uL2Fade;   // r4 l2: the detailed models' swap (0..1)
  uniform float uTwin;     // on the way between two places over one ward: which one's file draws the houses that both have (0 the place left, 1 the one ahead)
${SEASON_GLSL}  #define FINE ${FINE.toFixed(2)}
  /* T7 dive (setDive): uDiveMask the city's disc while the Japan map is still round it (x, y its centre, z..w the
     ground distance over which it gives way to the map); uFogT the haze's path length cap (from high above the haze is
     the air under the eye, not a horizontal path); uRoofK the unbuilt blocks' roofs laid flat on the ground */
  /* WHAT ONLY A WAY NEEDS hangs on these five. The programs the level comes with have them as noughts, and the driver drops all that hangs on them: the first fall to Tokyo waits until every program is linked and has drawn once, and it is not to wait
     for what no standing eye sees. In a program's second kind (WAYS, secondKind) they are the level's own values:
     uWay    how far the eye is on a way (0 as one stands, 1 on the way): the houses that only a way shows count for the light by it (the cover's blue: coverWay)
     uPaint  how far the town wears the colours it has from the air (tokyo-relight.mjs relitSurface): it takes them on and lays them down over a third of a way, or one would see the houses being painted
     uLow    how much of the whole city is NOT there (1 on a phone, and while it is still on its way over a slow line): there the ground shows a low town painted on it (tokyo-relight.mjs lowTown)
     uStreets, uShadeK  how much there is of the streets laid by rule (tokyo-streets.mjs) and of the finer shadows over them (tokyo-shade.mjs) */
  #ifdef WAYS
  uniform float uWay, uPaint, uLow, uStreets, uShadeK;
  float builtOf(vec4 t){ return max(t.g, min(1.0, t.b * 1.9) * uWay * (1.0 - uLow)); }   // how much of a ground point is built on, out of the cover (uCov, uSoft, uWide)
  uniform vec4 uLaid[2];   // where the streets laid by rule lie: [x, y, metres] twice
  float laidAt(vec2 g){ float k = 0.0; for (int i = 0; i < 2; i++) k = max(k, 1.0 - smoothstep(uLaid[i].z - 90.0, uLaid[i].z - 20.0, length(g - uLaid[i].xy))); return k * uStreets; }
  uniform sampler2D uOut; uniform vec4 uOutBox;   // on a way: the land past the nine wards, where blocks of theirs stand a second time (tokyo-whole.mjs beyondSteps)
  float beyondAt(vec2 g){ if (uWay < 0.004 || uOutBox.z < 1.0) return 0.0; vec2 c = (g - uOutBox.xy) / uOutBox.zw; return uWay * (min(c.x, c.y) > 0.0 && max(c.x, c.y) < 1.0 ? texture2D(uOut, c).r : 1.0); }
  float roadNear(vec2 g){ if (uWay < 0.004 || uOutBox.z < 1.0) return 0.0; vec2 c = (g - uOutBox.xy) / uOutBox.zw; return min(c.x, c.y) > 0.0 && max(c.x, c.y) < 1.0 ? texture2D(uOut, c).g : 0.0; }   // how near a main road is there (1: on it; 60 m off: 0)
  #else
  const float uWay = 0.0, uPaint = 0.0, uLow = 0.0, uStreets = 0.0, uShadeK = 0.0;
  #define builtOf(t) (t).g
  #define laidAt(g) 0.0
  #define beyondAt(g) 0.0
  #define roadNear(g) 0.0
  #endif
  uniform vec2 uWhole;   // on a way: from how far on (m) the roofs lie flat, because the small houses do not stand there any more (tokyo-whole.mjs)
  uniform vec4 uDiveMask; uniform float uFogT, uRoofK, uLineK, uFall;   // uFall: tokyo-relight.mjs fromAbove. uLineK: the streets' and rails' lines and what moves on them (from high above a web: they come as the view comes down)
  float diveMaskK(vec2 g){ return 1.0 - smoothstep(uDiveMask.z, uDiveMask.w, length(g - uDiveMask.xy)); }
  /* T7 points2: straight down from high above, the ground is shaded as the ball it is (darker toward the ring's edge,
     lit from the sun's side, a thin rim of air): the same rule as the Japan map's join (japan.mjs diveBall), by
     uDiveBall (1 seen straight down, 0 once the view has come down to the level's own camera) */
  uniform float uDiveBall, uDiveOpen;   // uDiveOpen: the ground past the wards' blocks is left open, for the plain that lies under it
  vec3 diveBall(vec3 c, vec2 q){
    float r2 = min(dot(q, q), 1.0), r = sqrt(r2), nz = sqrt(1.0 - r2);
    float lam = clamp(dot(vec3(q, nz), uSun) / max(uSun.z, 0.3), 0.3, 1.12);
    float f = (1.0 - 0.42 * (1.0 - nz)) * mix(1.0, lam, 0.45 * uDay);
    vec3 air = uLimb * mix(0.55, 1.0, uDay) * (1.0 - 0.5 * uOver);
    return c * f + air * (0.5 * pow(r, 30.0) + 0.14 * pow(r, 5.0));
  }
  float h1(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vn2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
  vec3 bend(vec3 p){ vec2 e = p.xy - uFocus; p.z -= dot(e, e) * uBendK; return p; }
  vec3 camOf(vec3 p){ vec3 d = bend(p) - uCamPos; d.z -= dot(d.xy, d.xy) / ${(2 * R_EARTH).toFixed(1)}; return vec3(dot(d, uCamR), dot(d, uCamU), dot(d, uCamF)); }
  /* round 2: 1 where the point p (drawn metres, unbent) is seen over the bent ground, 0 where the planet's curve hides
     it (the ground quad writes no depth, so this is the limb's occlusion: roads, lamps, trains and the feet of blocks
     past the horizon never float in the sky; a tower's top rising over the limb still shows) */
  float limbCut(vec3 p){
    if (uBendK <= 0.0) return 1.0;
    vec3 d = bend(p) - uCamPos; d.z -= dot(d.xy, d.xy) / ${(2 * R_EARTH).toFixed(1)};
    float L = length(d); vec3 r = d / L; vec2 ef = uCamPos.xy - uFocus;
    float A = dot(r.xy, r.xy) * (uBendK + ${(1 / (2 * R_EARTH)).toExponential(6)}), B = 2.0 * uBendK * dot(ef, r.xy) + r.z, C = uBendK * dot(ef, ef) + uCamPos.z;
    float D = B * B - 4.0 * A * C;
    float t = (B < 0.0 && D > 0.0) ? 2.0 * C / (-B + sqrt(D)) : 1e9;
    return step(L - 4.0 - 0.002 * L, t) * diveMaskK(p.xy);   // T7 dive: none outside the city's disc while the map is round it
  }
  vec2 devOf(vec3 c){ return uLens.xy + lensRing(c) * uLens.z; }
  /* never send a single corner away (vec4(2.0, 2.0, 2.0, 1.0)) because it lies behind the eye: its triangle would be drawn from there to the picture's upper right. clipOf is cut right by the chip itself; that is for what vanishes whole.
     A point of the city (in the eye's axes) for the chip; and as deep as that point, but drawn at another place of the ring (a line's width, a lamp's glow). Nearer to the eye by m metres: c * (1.0 - m / c.z) */
  vec4 clipOf(vec3 c){ vec4 p = lensClip(c, uNear, ${FAR.toFixed(1)}); p.xy = (uLens.xy * p.w + p.xy * uLens.z) / uRes * 2.0 - p.w; return p; }
  vec4 clipAs(vec2 dev, vec3 c){ vec4 p = clipOf(c); p.xy = (dev / uRes * 2.0 - 1.0) * p.w; return p; }
  float fogOf(float t){
    t = min(t, uFogT);   // T7 dive
    float L = mix(24000.0, 32000.0, uDay) / uHazeK;
    float f = 1.0 - exp(-max(t - 1200.0, 0.0) / L);
    return clamp(f * mix(0.92, 0.88, uDay), 0.0, 0.95);
  }
  float drawK(vec2 w){ return uStill > 0.5 ? 1.0 : smoothstep(w.x, w.y, uDraw); }
  /* ROUND 2 CLOUDS. The noise is turned 37 degrees and shifted between octaves (no octave lines up with another, so
     no tile repeats) and its domain is warped once (no round blobs). A cell of the deck is about 1.9 km (4.2 km
     overcast; at dawn and dusk long bands, 30 by 5.6 km); the deck drifts west to east at about 14 m/s. gCloudK: the ring's soft edge (the sky quad sets it). */
  float gCloudK = 1.0, gCloudCv = 0.0; vec3 gCloudCol = vec3(0.0);
  const mat2 CROT = mat2(0.80, -0.60, 0.60, 0.80);
  float fbmR(vec2 p, int oct){ float a = 0.5, s = 0.0, n = 0.0; for (int i = 0; i < 6; i++){ if (i == oct) break; s += a * vn2(p); n += a; p = CROT * p * 2.03 + vec2(17.3, 9.1); a *= 0.5; } return s / n; }
  vec2 cloudWind(){ return vec2(13.0, 4.5) * uClock; }
  float cloudN(vec2 w, int oct){
    vec2 p = uCloudM * (w + cloudWind());
    p += 0.40 * vec2(vn2(p * 0.45 + 3.1), vn2(p * 0.45 + 8.7)) - 0.20;
    return fbmR(p, oct);
  }
  /* the clouds' deck, soft (three octaves, a wide edge): the shadows on the city, large and soft */
  float cloudSoft(vec2 w){ return smoothstep(uCloudTh - 0.08, uCloudTh + 0.30, cloudN(w, 3)); }
  /* the sky in direction d: the horizon (orange toward the sun at the golden hour, cooler away from it), a middle band
     (peach to pale green-blue), the zenith; the sun's halo; the city's glow low down at night; and the clouds */
  vec3 skyBase(vec3 d){   // without the clouds: what the glass and the ground's horizon take (the noise of the clouds is most of a shader's size, and of the time its pipeline takes to build)
    float e = max(d.z - uDipZ, 0.0);   // measured from the bent horizon (round 2), not the true horizontal
    vec2 sh = normalize(uSun.xy + vec2(1e-5, 0.0));
    float az = clamp(dot(normalize(d.xy + vec2(1e-5, 0.0)), sh) * 0.5 + 0.5, 0.0, 1.0);          // 1 toward the sun, 0 away; clamped: rounding takes it a hair under 0 there, and pow() of that is no number (a dotted line up the calm dawn sky)
    vec3 hor = mix(uHor * mix(1.0, 0.78, uTwi), uSunSide, uTwi * pow(az, 2.2));
    vec3 midc = mix(uMid * mix(1.0, 0.8, uTwi * (1.0 - az)), uMid, az);
    vec3 s = mix(hor, midc, smoothstep(0.0, 0.10, e));
    s = mix(s, uZen * mix(1.0, 0.82, uTwi * (1.0 - az)), smoothstep(0.06, mix(0.32, 0.62, uTwi), e));   // at dawn and dusk the change goes on to the top of the picture: no line where the gold ends
    float c = max(dot(d, uSun), 0.0);
    s += uSunCol * uSunK * (pow(c, 16.0) * 0.30 + pow(c, 900.0) * 3.0) * (1.0 - uOver);
    s += uSunSide * uTwi * pow(c, 6.0) * 0.35 * (1.0 - uOver);
    s += mix(${glslV3('#6e3f44')}, ${glslV3('#74421c')}, uAmber) * (1.0 - uDay) * uCityGlow * mix(1.0, 0.35, uOver) * (0.30 * exp(-e * 14.0) + mix(0.05, 0.0, uOver) * exp(-e * 3.0));   // round 3: under an overcast only low down
    return s;
  }
  vec3 skyOf(vec3 d){
    vec3 s = skyBase(d);
    float e = max(d.z - uDipZ, 0.0), az = clamp(dot(normalize(d.xy + vec2(1e-5, 0.0)), normalize(uSun.xy + vec2(1e-5, 0.0))) * 0.5 + 0.5, 0.0, 1.0), c = max(dot(d, uSun), 0.0);
    // the clouds on their deck (seen from the camera's height); lit by the sun's colour, by night from below by the city
    /* round 2: the deck at least 1.5 km over the eye (the strong bend's camera flies above an overcast's true base); it
       fades out softly toward the bent horizon and with distance, and toward the ring's edge (gCloudK); lit by the
       Sun's colour (uCloudLit: white-gold, pink and orange low, blue-grey in the blue hour, faint at night), brighter
       on the sun's side, darker where thick, warm from under by the city at night */
    if (uCloud > 0.01 && gCloudK > 0.01) {
      /* the deck is a shell over the bent ground (z = H - |xy - focus|^2 kB, the planet's own curve), so under the
         strong bend the clouds wrap the little planet and are seen below the true horizontal too; the ray from the
         eye meets it once (the eye is under it): t = 2 (H - h) / (B + sqrt(B^2 + 4 A (H - h))) */
      vec2 efc = uCamPos.xy - uFocus;
      float hEye = uBendK * dot(efc, efc) + uCamPos.z;
      float Hd = max(uCloudH, hEye + 4000.0) - hEye;   // never closer than 4 km over the eye: no smoke in its face
      float Ac = dot(d.xy, d.xy) * (uBendK + ${(1 / (2 * R_EARTH)).toExponential(6)}), Bc = 2.0 * uBendK * dot(efc, d.xy) + d.z;
      float tc = 2.0 * Hd / max(Bc + sqrt(max(Bc * Bc + 4.0 * Ac * Hd, 0.0)), 1e-6);
      vec2 w = uCamPos.xy + d.xy * tc;
      /* round 3: in the blue hour and at night (clear) the clouds are few, thin and low near the horizon, a little
         darker than the sky with a faint warm underside: the sky's deep gradient is the picture, not the clouds */
      float nk = (1.0 - smoothstep(0.12, 0.6, uDay)) * (1.0 - uOver);
      float n = cloudN(w, 6), th = uCloudTh + 0.13 * nk;
      float cv = smoothstep(th - 0.012, th + uCloudS.x, n); cv = mix(cv * (1.35 - 0.35 * cv), cv, uOver) * (1.0 - smoothstep(60000.0, 200000.0, tc)) * (1.0 - smoothstep(uCloudS.z, uCloudS.w, e));   // the edge thins out over a quarter of the cloud
      cv *= mix(1.0, 0.45 * (1.0 - smoothstep(0.02, 0.20, e)), nk);
      // a cloud's body: bright at its thin edges, greyer in its thick core (its base, seen from under it)
      float core = smoothstep(0.02, 0.26, n - th);
      vec3 cl = uCloudLit * mix(1.08, mix(0.95, 0.80, uDay), core * (1.0 - 0.6 * uOver));
      /* it stands up: where the cloud is thicker on the Sun's side it lies in its own shade, and the side turned to the Sun is bright */
      float lean = clamp((n - cloudN(w + normalize(uSun.xy + vec2(1e-5, 0.0)) * uCloudS.y, 4)) * 7.0, -1.0, 1.0) * (1.0 - uOver);
      cl *= 1.0 + lean * mix(0.10, 0.17, uDay);
      cl += uSunSide * uTwi * pow(az, 2.0) * 0.55 * (1.0 - 0.7 * uOver) * (1.0 - 0.5 * core);   // the low light on the sun's side
      cl += uSunCol * uSunK * pow(c, 8.0) * 0.30 * (1.0 - uOver) * (1.0 - core);           // silver lining near the sun
      // an overcast deck: broad lighter and darker rolls (never blobs), and the rain's darker base
      float roll = fbmR((w + cloudWind()) / vec2(5200.0, 2400.0) + 4.0, 4);
      cl *= mix(1.0, mix(0.80, 1.10, smoothstep(0.30, 0.70, roll)), uOver);
      /* the city's light from under them: round 3, low near the horizon only and less orange (an overcast night had
         read as one orange-brown lid) */
      cl += ${glslV3('#8a6a58')} * (1.0 - uDay) * uCityGlow * 0.30 * mix(1.0, 0.6, core) * mix(1.0, 0.45 * exp(-e * 9.0), uOver);
      cl = mix(cl, s * 0.80 + ${glslV3('#6a4a3c')} * 0.35 * exp(-e * 16.0) * uCityGlow, nk);
      float fadeH = mix(smoothstep(0.0, 0.09, e), smoothstep(0.0, 0.05, e), uOver);
      cl = mix(cl, s, smoothstep(12000.0, 70000.0, tc) * 0.65);   // far clouds sink into the horizon's haze, never a cut
      gCloudCv = cv * fadeH * gCloudK; gCloudCol = cl;
      s = mix(s, cl, cv * uCloudA * fadeH * gCloudK);
    }
    return s;
  }
  /* the blocks' heights (the cover's red: metres / 1.5) at a ground point, nearest texel; 0 outside */
  float hAt(vec2 g){ vec2 cu = (g - uCity.xy) / (uCity.zw - uCity.xy); if (cu.x < 0.0 || cu.y < 0.0 || cu.x > 1.0 || cu.y > 1.0) return 0.0;
    vec4 t = texture2D(uCov, cu); return max(t.r * 382.5, (t.b * 255.0 - 128.0) * uWay * (1.0 - uLow)) * ${VEX.toFixed(2)}; }   // the canvas texture is flipped on upload: row 0 is the south
  /* the same out of the finer map that lies over the streets laid by rule, on a way alone (tokyo-shade.mjs; in true metres, not drawn ones): the light at p, and how far the map is to be believed there. uShadeAt: a square's corner and side (m) and its first column; uShadeOf: metres a point, the map's columns and rows, the metres its first byte ends at */
  #ifdef WAYS
  uniform sampler2D uShade; uniform vec4 uShadeAt[2], uShadeOf;
  vec2 nearShade(vec3 p){
    if (uShadeK > 0.004) for (int i = 0; i < 2; i++) { vec4 a = uShadeAt[i]; vec2 c = p.xy - a.xy; float e = min(min(c.x, c.y), min(a.z - c.x, a.z - c.y)); if (e < 20.0) continue;
      vec2 t = texture2D(uShade, vec2(a.w + c.x / uShadeOf.x, c.y / uShadeOf.x) / uShadeOf.yz).rg; float z = p.z / ${VEX.toFixed(2)}; return vec2(z < 0.9 ? smoothstep(0.28, 0.72, t.g) : clamp((z + 1.5 - t.r * uShadeOf.w) / 4.5 + 1.0, 0.0, 1.0), uShadeK * smoothstep(20.0, 140.0, e)); }
    return vec2(1.0, 0.0);
  }
  #else
  #define nearShade(p) vec2(1.0, 0.0)
  #endif
  /* the sun's light at p (unbent drawn metres): a march toward the sun over the height field, twelve steps out to
     about 1.2 km (the golden hour's long shadows) */
  float sunShadow(vec3 p){
    if (uShadow < 0.5 || uSunK < 0.01 || uSun.z < -0.02) return 1.0; vec2 near = nearShade(p); if (near.y > 0.996) return near.x;
    float l = max(length(uSun.xy), 1e-3); vec2 dir = uSun.xy / l; float tanE = max(uSun.z, 0.004) / l;
    /* round 3 (cost): eight steps growing by 1.83 reach as far as the twelve by 1.47 did (about 620 m); the near
       steps, where the short shadows are, keep their spacing within a step */
    float d = 9.0, lit = 1.0;
    for (int i = 0; i < 8; i++) {
      float hz = p.z + d * tanE, H = hAt(p.xy + dir * d);
      lit = min(lit, clamp((hz + 2.0 - H) / 6.0 + 1.0, 0.0, 1.0));
      if (lit < 0.01) break;
      d *= 1.83;
    }
    return mix(lit, near.x, near.y);
  }
  /* the clouds' shadows on the ground by day */
  float cloudShade(vec2 g){ if (uCloud < 0.01 || uSun.z < 0.02) return 1.0; return 1.0 - 0.55 * cloudSoft(g + uSun.xy / max(uSun.z, 0.15) * uCloudH) * (1.0 - uOver) * uSunK; }   // round 4 c2: 0.42 -> 0.55, so they read at noon
  /* round 4 c2: the city's openness (uOcc, made once at load) at a ground point g (metres): x the cover near, y the
     cover near weighted by sqrt(height / 150 m), z the same wide, w the mean height (m) of what stands near */
  vec4 occAt(vec2 g){
    vec2 c = (g - uCity.xy) / (uCity.zw - uCity.xy);
    float b = beyondAt(g); vec4 far = b * vec4(0.42, 0.10, 0.10, 8.0);   // past the wards: as among low houses
    if (c.x < 0.0 || c.y < 0.0 || c.x > 1.0 || c.y > 1.0) return far;
    vec4 o = texture2D(uOcc, c); o.w *= 510.0; return max(o, far);
  }
  /* the same before a wall (at: its place, n: where it faces, off: how far before it), top: its building's own height. A tower is itself most of what the map holds within 40 m of its walls, and stood in the
     shade of its own height, sooty to its middle: what stands about it is asked beyond that reach, 60 m off (a building up to 45 m: as it was) */
  vec4 occBy(vec2 at, vec2 n, float off, float top){
    vec4 o = occAt(at + n * off); if (top > 45.0) { vec4 f = occAt(at + n * 60.0); float k = smoothstep(45.0, 90.0, top); o.w = mix(o.w, min(o.w, f.w), k); o.x = mix(o.x, min(o.x, f.x), k); } return o;
  }
  /* how much of the sky the ground at g sees: 1 on open land, down to 0.3 deep in a narrow street among towers */
  float groundOpen(vec2 g){ vec4 o = occAt(g); return 1.0 - clamp(o.y * 2.2 + o.z * 1.2, 0.0, 0.75); }
`;
const v2 = a => `vec2(${a[0].toFixed(2)}, ${a[1].toFixed(2)})`;
const FRAG = GLSL + `
#define DRAW_W ${v2(DRAW.windows)}
#define DRAW_S ${v2(DRAW.streets)}
` + RELIT;
const WAYS = '#define WAYS 1\n', LATE = { GLSL: WAYS + GLSL, FRAG: WAYS + FRAG };

export const CITY_GLSL = `
  uniform vec2 uHubs[5];
  /* round 2: the city warm, its towers cool. Below GLASS_M: warm light concrete, cream, brick and pale stone by use;
     over it: steel and glass */
  /* r4 c3: the low city pale grey-white (it had read beige-brown beside the reference): light concretes and tiles,
     a little warm or cool by building; brick rarer and duller; the towers' frames and spandrels pale metal */
  vec3 famWall(float f, float s, float top){
    if (f > 5.5) return vec3(0.68, 0.40, 0.32);   // Tokyo Station: brick, its white bands of stone in the mean
    if (top > ${GLASS_M.toFixed(1)}) return mix(vec3(0.74, 0.77, 0.80), vec3(0.86, 0.87, 0.88), s);
    float b = fract(s * 13.7);
    if (b < 0.08 && f > 1.5 && f < 3.5) return mix(vec3(0.62, 0.46, 0.40), vec3(0.70, 0.56, 0.48), s);   // brick
    if (f < 0.5) return mix(vec3(0.84, 0.84, 0.82), vec3(0.90, 0.89, 0.86), s);   // unknown: light neutral
    if (f < 1.5) return mix(vec3(0.83, 0.84, 0.84), vec3(0.91, 0.90, 0.88), s);   // mid-rise offices: light concrete, pale tile
    if (f < 2.5) return mix(vec3(0.82, 0.80, 0.77), vec3(0.89, 0.87, 0.83), s);   // shops: light warm grey
    if (f < 3.5) return mix(vec3(0.91, 0.90, 0.87), vec3(0.80, 0.81, 0.81), s);   // housing: off-white to cool grey
    if (f < 4.5) return mix(vec3(0.88, 0.87, 0.84), vec3(0.93, 0.92, 0.89), s);   // public: pale stone
    return mix(vec3(0.70, 0.71, 0.70), vec3(0.78, 0.78, 0.76), s);                 // works: concrete
  }
  /* r4 c3: the detailed models' main roof height over their ground (true metres; buildLod2 finds it from the roofs'
     areas); 1e4 for the blocks. Walls above it are rooftop structures and parapets: no windows, dark at night, and
     a tower's crown sits under it, not on them. gFront: the same height where a model's front goes on past it (tokyo-places.mjs
     fronts), or 1e4: that one has windows to its top, and most of those upper rooms are lit at night, as such houses have their restaurants there */
  float gEave = 1e4, gFront = 1e4;
  /* metres along the wall for its signs, where a material counts them from elsewhere than its windows (wallCounts); 1e9: from the same place */
  float gSign = 1e9;
  vec3 accent(float r){ return r < 0.25 ? vec3(1.0, 0.28, 0.30) : r < 0.5 ? vec3(1.0, 0.70, 0.22) : r < 0.75 ? vec3(0.25, 0.85, 1.0) : vec3(1.0, 0.36, 0.78); }
  float cityHub(vec2 xy){ float hub = 0.0; for (int i = 0; i < 5; i++) { vec2 dh = xy - uHubs[i]; hub = max(hub, exp(-dot(dh, dh) / (650.0 * 650.0))); } return hub; }
  float cityWallU(vec3 p, vec3 n){ vec2 t = normalize(vec2(-n.y, n.x) + vec2(1e-6, 0.0)); return dot(p.xy, t); }
  /* how much of the sky a surface sees (0..1), from the openness in front of it: the mean height standing near over
     this point, against the width of the streets there (a dense ward: narrow). Low walls in narrow streets see little,
     a tower's upper floors all of it; roofs mostly all. */
  float citySkyView(vec3 p, vec3 n, float h, float top){
    vec4 o = occBy(p.xy, n.xy, 14.0, top);
    float dens = clamp(o.x * 1.4, 0.0, 1.0);
    float ex = max(o.w - h, 0.0), wSt = mix(80.0, 13.0, dens);
    float occ = dens * atan(ex / wSt) / 1.5708;
    return 1.0 - occ * mix(0.95, 0.35, clamp(n.z, 0.0, 1.0));
  }
  /* r4 c3: the march starts 18 m off a wall (was 1.5 m): the cover's texel is about 14 m, so a sunward wall's first
     samples fell inside its own building and shaded all but a sliver at its top (the golden hour's dim faces) */
  float cityShadow(vec3 p, vec3 n){ return sunShadow(vec3(p.xy + n.xy * 18.0, p.z + 0.3)) * cloudShade(p.xy); }
  /* the light falling on a surface (n: 3D normal, h: metres over its ground, sv: citySkyView, sh: cityShadow):
     the sky's light by how much sky it sees (cool: the golden hour's shade is the sky's blue, never the sun's orange;
     under an overcast brighter overhead and toward the hidden sun, so roofs, walls and their sides differ), the sun
     (strong and gold when low), the low sun's warm sky on the faces turned to it only, a little light thrown back by
     the sunlit street onto the walls; the foot of a wall a little darker (its street's own shade) */
  vec3 cityLight(vec3 n, float h, float sv, float sh){
    float lowSun = 1.0 - smoothstep(0.05, 0.35, uSun.z);
    float up = clamp(n.z, 0.0, 1.0);
    vec2 sxy = normalize(uSun.xy + vec2(1e-5, 0.0)), nxy = normalize(n.xy + vec2(1e-5, 0.0));
    float side = dot(nxy, sxy) * (1.0 - up);
    float skyK = mix(0.50, 0.66, up) * mix(1.0, 1.04, lowSun * uSunK);   // T7 points2: the golden hour's shade keeps more sky light (was x0.80: the low city went one blue-grey mass)
    /* r4 c3: by day (a high Sun, clear or overcast) the shade is lighter: the reference's noon city is pale even on
       its shaded sides; the golden hour's shade stays as it was */
    float hiSun = smoothstep(0.18, 0.5, uSun.z);
    skyK *= mix(1.0, mix(1.28, 1.15, up), hiSun);
    skyK *= mix(1.0, mix(0.84, 1.18, up) * (0.84 + 0.30 * (side * 0.5 + 0.5)), uOver);
    vec3 skyC = mix(uAmb, uZen * 1.6, 0.38 * lowSun * uSunK);   // the low sun's shade lit by the blue sky overhead
    vec3 light = skyC * skyK * sv;
    /* r4 c3: the golden hour's faces had read dim because the march shaded them (see cityShadow); with that mended
       x1.6 (was x1.75) keeps them gold: more clips to cream */
    light += uSunCol * uSunK * max(dot(n, uSun), 0.0) * mix(1.12, 1.6, lowSun) * sh;   // strong but saturated: gold, not cream
    light += uSunSide * uTwi * uSunK * 0.20 * max(side, 0.0) * sv;
    light += uSunCol * uSunK * max(uSun.z, 0.0) * mix(0.08, 0.22, hiSun) * (1.0 - up);   // r4 c3: the pale street's light thrown back (more by day)
    return light * mix(mix(0.66, 1.0, smoothstep(0.0, 12.0, h)), 1.0, up);
  }
  /* the lit share by use at this hour: offices, homes, shops' upper floors, public buildings, works, unknown */
  float cityShare(float fam){ return fam < 0.5 ? 0.5 * (uWin.x + uWin.y) : fam < 1.5 ? uWin.x : fam < 2.5 ? mix(uWin.y, uWin.z, 0.4) : fam < 3.5 ? uWin.y : fam < 4.5 ? 0.55 * uWin.x : 0.3 * uWin.x; }
  /* a roof: lighter than the walls, plant and service boxes on it; the block's lit share blooms onto it by night */
  /* r4 c3: a flat roof (nz > 0.96) light concrete or pale membrane, lighter than its walls, a darker rim inside its
     edge where the block has one (the blocks: none known, the models carry their own parapets), service boxes on it
     (flat roofs only); a sloped roof (the models') dark tile or metal: grey, blue-grey, brown. By night roofs are dark:
     only the low ones keep a faint warmth from their streets (round 4 c2's bloom had lit the towers' tops white) */
  void cityRoof(vec3 p, float nz, float seed, float top, vec3 base, vec3 light, float share, float hub, inout vec3 col, inout vec3 emit){
    float flatR = smoothstep(0.93, 0.97, nz);
    float rk = fract(seed * 6.13);
    vec3 rc = mix(vec3(0.70, 0.70, 0.69), vec3(0.78, 0.78, 0.76), rk);
    rc = mix(rc, vec3(0.58, 0.60, 0.61), step(0.78, rk));   // some darker membrane
    vec2 rc4 = floor(p.xy / 3.5), rf = fract(p.xy / 3.5);
    float box = step(0.78, h1(vec3(rc4, seed * 3.0))) * step(0.12, rf.x) * step(rf.x, 0.88) * step(0.12, rf.y) * step(rf.y, 0.88);
    vec2 fwr = fwidth(p.xy / 3.5) * FINE; box *= 1.0 - smoothstep(0.25, 0.6, max(fwr.x, fwr.y));
    float nearR = 1.0 - smoothstep(1900.0, 2700.0, length(p - uCamPos)); box *= 1.0 - nearR;   // near the eye real things stand on the roofs (tokyo-near.mjs)
    rc = mix(rc, mix(vec3(0.58, 0.60, 0.62), vec3(0.92, 0.92, 0.90), h1(vec3(rc4, 9.0))), box * flatR) * mix(1.0, 0.90 + 0.16 * vn2(p.xy / 11.0) * (0.7 + 0.6 * vn2(p.xy / 3.1)), nearR);
    /* T7 points2: roof colours that survive the golden hour's shade: the flat roofs' coats a little varied (a pale
       green urethane, a warm beige), the sloped tiles in their own colours (blue-grey, terracotta, green-grey, brown) */
    float rk2 = fract(seed * 9.71);
    rc = mix(rc, rk2 > 0.86 ? vec3(0.60, 0.70, 0.63) : vec3(0.80, 0.74, 0.64), (step(0.86, rk2) + step(rk2, 0.14)) * (1.0 - box));
    vec3 slope = rk < 0.3 ? vec3(0.36, 0.37, 0.39) : rk < 0.5 ? vec3(0.36, 0.46, 0.58) : rk < 0.68 ? vec3(0.62, 0.37, 0.28) : rk < 0.84 ? vec3(0.38, 0.50, 0.44) : vec3(0.52, 0.40, 0.31);
    rc = mix(slope, rc, flatR);
    col = rc * light;
    emit += vec3(1.0, 0.82, 0.60) * share * 0.10 * (1.0 + 0.6 * hub) * (1.0 - smoothstep(18.0, 35.0, top)) * uWin.w * mix(1.0, 0.5, uWet) * mix(1.0, 0.08, fromAbove());   // (from the air the low town is mostly roofs: with each of them faintly lit it was one brown sheet)
  }
  void cityFacade(vec3 p, vec3 n3, float h, float seed, float fam, float top, float fh0, float wallU, vec3 base, vec3 light, float sh, float sh0, float hub, inout vec3 col, inout vec3 emit){
    // r4 c3: a detailed model's rooftop structures and parapets (over its main roof): plain wall, no windows, dark by night
    if (h > gEave - 1.0 && gFront > 9e3) { col = base * light * 0.9; return; }   // (gEave is z + 0.5 for a roof in z +- 0.5: so from the roof up, all parapet)
    float tall = step(${GLASS_M.toFixed(1)}, top);
    float share = sh0 * mix(0.75, 1.2, fract(seed * 5.17));
    vec3 rd = normalize(p - uCamPos);
    float fh = fh0 > 0.5 ? fh0 : fam > 0.5 && fam < 1.5 ? 3.9 : fam > 1.5 && fam < 2.5 ? 3.5 : 3.1;
    float bay = fam > 0.5 && fam < 1.5 ? 3.2 : fam > 2.5 && fam < 3.5 ? 3.6 : 3.0;
    vec2 cell = vec2(wallU / bay, h / fh);
    vec2 id = floor(cell), f = fract(cell), fw = fwidth(cell);
    /* r4 c3: the towers by day differ one from the next: their glass pale silver, blue-grey, a few green-grey, a few
       dark; a third a pale wall with punched windows (the reference's close-up), the rest curtain walls whose frames
       and spandrels are darker or lighter than the glass, so the grid and the floor bands read */
    float gk = fract(seed * 19.31);
    vec3 gTone = gk < 0.40 ? vec3(0.84, 0.87, 0.90) : gk < 0.74 ? vec3(0.62, 0.71, 0.83) : gk < 0.87 ? vec3(0.63, 0.75, 0.72) : vec3(0.30, 0.34, 0.41);
    float punched = tall * step(0.66, fract(seed * 7.71));
    if (tall > 0.5) base = punched > 0.5 ? mix(vec3(0.82, 0.84, 0.86), vec3(0.90, 0.90, 0.89), fract(seed * 3.9)) : gk > 0.87 || fract(seed * 3.9) < 0.45 ? vec3(0.90, 0.91, 0.91) : gTone * 0.62;
    // the pane's rectangle by use: curtain walls for offices, punched windows for homes and public buildings
    vec4 rect = tall > 0.5 ? (punched > 0.5 ? vec4(0.16, 0.84, 0.32, 0.84) : vec4(0.05, 0.95, 0.27, 0.94)) : fam > 0.5 && fam < 1.5 ? vec4(0.14, 0.86, 0.30, 0.86) : fam > 2.5 && fam < 3.5 ? vec4(0.18, 0.82, 0.32, 0.86) : fam > 3.5 && fam < 4.5 ? vec4(0.24, 0.76, 0.26, 0.82) : fam > 4.5 ? vec4(0.34, 0.66, 0.5, 0.82) : vec4(0.14, 0.86, 0.24, 0.88);
    float wx = smoothstep(rect.x - fw.x, rect.x + fw.x, f.x) * (1.0 - smoothstep(rect.y - fw.x, rect.y + fw.x, f.x));
    float wy = smoothstep(rect.z - fw.y, rect.z + fw.y, f.y) * (1.0 - smoothstep(rect.w - fw.y, rect.w + fw.y, f.y));
    float area = (rect.y - rect.x) * (rect.w - rect.z);
    /* WHAT IS FINER THAN A PIXEL has gone into its mean by then: wd, wdR, wdn and wf say how much of a pane, a storey, a lit room and a lit storey can still be told apart, and what stands at nought is stepped over from here on, not worked out and multiplied away. The standing
       views keep every point (30 December 2026: compared, without compression); and on a flight most houses are that far off */
    vec2 fn = fw * FINE; float fwm = max(fn.x, fn.y), wdn = 1.0 - smoothstep(0.35, 0.9, fwm), fwM = max(fw.x, fw.y);
    float wd = 1.0 - smoothstep(0.24, 0.78, fwM);                   // far: the panes fade to their mean
    float wdR = 1.0 - smoothstep(0.45, 1.1, fw.y);                  // r4 c3: the floor bands hold further than the bays
    float above = step(1.0, id.y) * step(h, 1e4);
    float ground = 1.0 - step(1.0, id.y);
    // homes and the unknown: some bays plain wall (re-implemented from jeantimex/tokyo's idea)
    float plainBay = 0.0; if ((wd > 0.0 || wdn > 0.0) && (fam < 0.5 || (fam > 2.5 && fam < 3.5)) && tall < 0.5) plainBay = step(h1(vec3(id, seed * 31.0)), 0.2);
    float pane = mix(mix(area, wy * (rect.y - rect.x), wdR), wx * wy * (1.0 - plainBay), wd) * above;
    /* the large order, for what stands near the eye, where single panes run together at the page's own size: piers every few bays, a belt
       of wall every few storeys, each building its own; no window is lit behind them */
    float nearB = 1.0 - smoothstep(1500.0, 3200.0, length(p - uCamPos)), sty = fract(seed * 53.7), order = 0.0;
    if (nearB > 0.0 && top > 13.0) {
      vec2 mm = sty < 0.38 ? vec2(4.0, 5.0) : sty < 0.68 ? vec2(3.0, 40.0) : vec2(7.0, 3.0), mc = vec2(cell.x / mm.x, (cell.y - 1.0) / mm.y), mf = fract(mc), mw = fwidth(mc) + 1e-4;
      float hx = 0.42 / mm.x, hy = 0.85 / mm.y;
      order = max(1.0 - smoothstep(hx - mw.x * 0.6, hx + mw.x * 0.6, min(mf.x, 1.0 - mf.x)), 1.0 - smoothstep(hy - mw.y * 0.6, hy + mw.y * 0.6, mf.y)) * nearB;
      order = max(order, smoothstep(top - 2.6, top - 1.6, h) * nearB); pane *= 1.0 - 0.93 * order;
    }
    // by day: glass, the sky mirrored (towers most, more at a grazing look), the sun's glint
    vec3 rv = reflect(rd, n3); float rvz = rv.z; rv.z = abs(rv.z) * 0.6 + 0.04;
    vec3 skyR = skyBase(rv); skyR = mix(vec3(dot(skyR, vec3(0.333))), skyR, 0.6);   // the sky in glass, a little greyed
    float fres = pow(max(1.0 - abs(dot(rd, n3)), 0.0), 3.0);
    float mir = tall > 0.5 ? mix(0.62, 0.9, fres) : mix(0.14, 0.4, fres);
    vec3 gTint = tall > 0.5 ? gTone * mix(1.0, 0.62, punched) : vec3(0.40, 0.43, 0.46);
    if (tall > 0.5) gTint *= (0.93 + 0.12 * h1(vec3(id.y, seed * 2.9, 3.0))) * mix(1.0, 0.95 + 0.10 * h1(vec3(id, seed * 1.9)), wd);   // storey by storey, pane by pane
    float lowS = 1.0 - smoothstep(0.05, 0.35, uSun.z);
    float awayS = 1.0 - smoothstep(-0.1, 0.4, dot(n3.xy, normalize(uSun.xy + vec2(1e-5, 0.0))));
    vec3 glass = gTint * (light * (1.0 - mir) * 0.9 + skyR * mir * 1.12 * mix(1.0, 0.5, lowS * awayS * uSunK));   // the golden hour's shaded glass darker (the reference's)
    glass += uSunCol * uSunK * sh * pow(max(dot(rv, uSun), 0.0), mix(40.0, 9.0, lowS)) * mix(0.8, 1.7, lowS) * mir;   // r4 c3: the low Sun's mirror broad and strong
    glass += uSunCol * uSunK * sh * max(dot(n3, uSun), 0.0) * lowS * 0.55 * mir;   // and its gold over the whole sunlit face (glass is never quite flat)
    /* round 4 c2: by night a tower's dark glass is not black: a dim cool sheen of the night sky, the city's warm glow
       mirrored where the glass looks down onto the streets, a little different storey by storey and pane by pane; the
       frames between the panes stay darker, so the grid shows faintly */
    float nGl = (1.0 - smoothstep(0.25, 0.75, uDay)) * tall;
    if (nGl > 0.0) {
    vec3 sheen = mix(vec3(0.050, 0.068, 0.098), vec3(0.105, 0.092, 0.088) * mix(1.0, 0.75, uOver) * uCityGlow, smoothstep(0.05, -0.55, rvz));
    sheen *= (0.80 + 0.30 * h1(vec3(id.y, seed * 2.3, 5.0))) * mix(1.0, 0.85 + 0.30 * h1(vec3(id, seed * 4.7)), wd);
    glass = mix(glass, max(glass, sheen * 2.1), nGl);
    }
    col = mix(base * light, glass, pane);
    /* r4 c3: the low and mid-rise walls' detail: a window frame (white or dark metal by building), a floor line on
       offices and public buildings, balconies on some homes (a pale slab and its shadow under it), the ground floor
       darker, shopfronts along it on shops and round the hubs (all fading with distance as the panes do) */
    if (tall < 0.5) {
      if (wd > 0.0 || wdR > 0.0) {
      float eF = min(min(f.x - rect.x, rect.y - f.x), min(f.y - rect.z, rect.w - f.y));
      float frm = (1.0 - smoothstep(0.05 - fw.x, 0.05 + fw.x, eF)) * step(-0.01, eF) * wx * wy * wd * above * (1.0 - plainBay);
      vec3 frC = fract(seed * 3.3) < 0.55 ? vec3(0.90, 0.90, 0.88) : vec3(0.36, 0.37, 0.39);
      col = mix(col, frC * light, frm * 0.85);
      float officeL = fam > 0.5 && fam < 1.5 || fam > 3.5 && fam < 4.5 ? 1.0 : 0.0;
      float fl = (1.0 - smoothstep(0.03, 0.03 + fw.y, f.y)) * above * wdR;
      col *= 1.0 - 0.22 * fl * officeL;
      float balc = fam > 2.5 && fam < 3.5 && fract(seed * 5.9) > 0.45 ? 1.0 : 0.0;
      float slabB = (1.0 - smoothstep(0.10, 0.10 + fw.y, f.y)) * above * wdR * balc;
      float slabS = smoothstep(0.86 - fw.y, 0.86, f.y) * step(1.0, id.y + 1.0) * wdR * balc;
      col = mix(col, base * light * 1.15, slabB * 0.85);
      col *= 1.0 - 0.28 * slabS * (1.0 - slabB);
      }
      float sfw = fwidth(wallU / 4.5);   // (asked of every point: a slope is the difference to the next one)
      if (ground > 0.5) {
      float shopF = (fam > 1.5 && fam < 2.5 ? 1.0 : 0.0) + step(0.35, hub) * (fam < 1.5 ? 1.0 : 0.0);
      float sfx = fract(wallU / 4.5);
      float sfront = ground * step(0.3, h) * (1.0 - smoothstep(0.78, 0.78 + fw.y, f.y)) * smoothstep(0.04, 0.04 + sfw, sfx) * (1.0 - smoothstep(0.96 - sfw, 0.96, sfx));
      vec3 sfC = mix(vec3(0.16, 0.17, 0.19), vec3(0.30, 0.27, 0.22), h1(vec3(floor(wallU / 4.5), seed, 2.0)));
      col *= 1.0 - 0.25 * ground;
      col = mix(col, sfC * (0.5 + 0.5 * light) + skyR * 0.12, clamp(shopF, 0.0, 1.0) * ground * mix(0.6, sfront, wd) * 0.9);
      }
    }
    /* round 4: by night each building keeps its own habit (one asleep, the next busy: its lit share x 0.35..1.9);
       many offices light by the floor (a storey working late, the next dark); a tower (70 -> 110 m) is mostly dark
       glass, a few storeys lit as bands and few single rooms. The light's colour by use: homes warm bulbs in two
       tones, some cool, the odd television blue; an office building one kind of tube throughout, cool white more
       often than warm; brightness room by room and building by building; a few towers in one accent colour.
       nW: the new habits weigh in after sunset only, so the golden hour keeps its first windows as they were.
       (re-implemented from the ideas of jeantimex/tokyo's lit rooms) */
    float nW = 1.0 - smoothstep(0.35, 0.7, uDay);
    float b1 = fract(seed * 11.7), b2 = fract(seed * 17.3), b3 = fract(seed * 23.9);
    float office = fam > 0.5 && fam < 1.5 || fam > 3.5 ? 1.0 : 0.0;   // offices, public buildings and works: tubes
    float towerK = smoothstep(70.0, 110.0, top) * nW;
    float lowK = 1.0 - smoothstep(15.0, 32.0, top);   // round 4 c2: the low buildings a little more lit, warmer
    float rate0 = sh0 * mix(mix(0.75, 1.2, fract(seed * 5.17)) * 0.4, 0.42 * mix(0.35, 1.9, b1) * (1.0 + 0.3 * lowK), nW);
    float byFloor = office * step(0.4, b2) * nW;
    /* T7 points2: the towers' habits, one per tower (band after band on every tower had read as a repeat): about a
       fifth nearly dark, a sixth with one lit storey, a quarter with scattered rooms (warm and cool mixed), a quarter
       with bands (their spacing their own), the rest busy */
    float hab = fract(seed * 61.37);
    float nF = max(floor(top / fh) - 1.0, 1.0);
    float bandT2 = mix(0.78, 0.94, fract(seed * 43.1));
    float scat = mix(0.05, 0.22, fract(seed * 37.7));
    float busy = mix(0.28, 0.5, b1);
    float tMean = hab < 0.2 ? 0.012 : hab < 0.36 ? 0.01 + 0.8 / nF : hab < 0.62 ? scat : hab < 0.86 ? 0.02 + 0.8 * (1.0 - bandT2) : busy * (0.6 + 0.8 * (1.0 - bandT2));
    float roomsT = towerK * step(0.36, hab) * (1.0 - step(0.62, hab));   // scattered rooms: no storeys to show from afar
    float wf = (1.0 - smoothstep(0.45, 1.0, fn.y)) * max(byFloor, towerK) * (1.0 - roomsT), rowRate = 0.0;   // storeys only where they differ
    if (wdn > 0.0 || wf > 0.0) {
      float rowF = step(h1(vec3(id.y, seed * 13.1, 2.0)), rate0);        // this storey working late
      float oneF = step(abs(id.y - 1.0 - floor(fract(seed * 71.9) * nF)), 0.5), band2 = step(bandT2, h1(vec3(id.y, seed * 5.3, 7.0)));
      float tRow = hab < 0.2 ? 0.012 : hab < 0.36 ? mix(0.01, 0.8, oneF) : hab < 0.62 ? scat : hab < 0.86 ? 0.02 + 0.8 * band2 : busy * (0.6 + 0.8 * band2);
      rowRate = clamp(mix(mix(rate0, mix(0.04, 0.9, rowF), byFloor), tRow, towerK), 0.0, 0.95);
      rowRate = mix(rowRate, max(rowRate, 0.85), step(gFront - 1.0, h) * nW);   // (gFront)
    }
    // the building's mean over its storeys (what the far levels show)
    float bldRate = clamp(mix(mix(rate0, rate0 * 0.9 + (1.0 - rate0) * 0.04, byFloor), tMean, towerK), 0.0, 0.95);
    float glowB = mix(0.65, 1.25, b3);
    // colours: the old (golden hour) by use, the night's by room or by building
    vec3 wcOld = fam > 0.5 && fam < 1.5 ? vec3(1.0, 0.82, 0.58) : fam > 1.5 && fam < 2.5 ? vec3(1.0, 0.80, 0.54) : vec3(1.0, 0.70, 0.40);
    float homeCool = mix(0.22, 0.12, lowK);
    // the building's mean colour (far): homes the two warm tones and their share of cool; an office its tube
    vec3 wcB = office > 0.5 ? (b2 > 0.25 ? mix(vec3(1.0, 0.95, 0.86), vec3(0.80, 0.90, 1.0), b1) : vec3(1.0, 0.72, 0.46)) : mix(vec3(1.0, 0.72, 0.46), vec3(0.92, 0.92, 0.92), homeCool);
    /* a few towers lit in one colour: blue, golden yellow, now and then cyan or violet. round 4 c2: about one tower in
       five, and findable: the colour's faint wash over all its glass, its lit storeys and a crown in it */
    float hue = fract(seed * 47.3);
    float acc = towerK * step(0.80, fract(seed * 31.7));
    vec3 accC = hue < 0.42 ? vec3(0.22, 0.45, 1.0) : hue < 0.76 ? vec3(1.0, 0.74, 0.22) : hue < 0.89 ? vec3(0.2, 0.85, 1.0) : vec3(0.72, 0.36, 1.0);
    wcB = mix(wcB, accC, acc * 0.45); wcB = mix(wcOld, wcB, nW);
    vec3 wc = vec3(0.0); float lit = 0.0, bright = 0.0;   // the rooms themselves
    if (wdn > 0.0) {
      float litOld = max(step(h1(vec3(id.y, seed * 13.1, 2.0)), share * (fam > 0.5 && fam < 1.5 ? 0.55 : 0.18)), step(h1(vec3(floor(id.x / 2.0), id.y, seed * 91.7)), share * 0.9) * step(h1(vec3(id, seed * 17.3)), 0.82));
      litOld *= mix(1.0, step(h1(vec3(floor(id.x / 3.0), id.y, seed * 41.3)), 0.92), nearB);   // near: here and there a whole room dark among the lit
      vec2 idn = nearB > 0.5 ? vec2(floor(id.x * 0.5) + 0.25, id.y) : id;                      // near: a room is two bays wide
      lit = mix(litOld, step(h1(vec3(idn, seed * 17.3)), rowRate), nW);
      bright = mix(mix(0.55, 1.15, h1(vec3(id * 1.7, seed))), mix(0.3, 1.35, h1(vec3(idn * 1.7, seed))) * glowB, nW) * mix(1.0, 0.80, nW * nearB);   // (at the golden hour the near windows shine as in the picture the owner picked)
      float tint = h1(vec3(id, seed * 3.3));
      vec3 warmC = mix(vec3(1.0, 0.62, 0.32), vec3(1.0, 0.82, 0.60), step(0.5, h1(vec3(id, seed * 6.1))));
      vec3 coolC = mix(vec3(1.0, 0.95, 0.86), vec3(0.80, 0.90, 1.0), office > 0.5 ? b1 : h1(vec3(id, seed * 8.9)));
      float coolShare = office > 0.5 ? (b2 > 0.25 ? 0.95 : 0.1) : homeCool;
      float pickC = office > 0.5 ? b3 : tint;
      // T7 points2: a tower of scattered rooms or a busy one mixes warm and cool room by room (one tube a building elsewhere)
      float mixT = towerK * step(0.36, hab);
      coolShare = mix(coolShare, mix(0.35, 0.7, b2), mixT); pickC = mix(pickC, tint, mixT);
      wc = mix(warmC, coolC, step(1.0 - coolShare, pickC));
      wc = mix(wc, vec3(0.32, 0.55, 1.0), step(0.94, tint) * (1.0 - office));   // a television's blue
      wc = mix(wc, accC, acc * 0.45); wc = mix(wcOld, wc, nW);
    }
    float meanB = mix(0.85, 0.825 * glowB, nW);   // the rooms' mean brightness
    /* with distance (round 4): panes -> storeys (the floors still resolved, the bays averaged, so a tower's bands
       still read) -> the building's mean. Every level carries the mean light of what is lit: never a checker of
       blocks, never a big white square */
    /* the far level: the mean, dimmed a little, and over it single lit rooms as points a pixel or two wide (a cell
       of 1, 2, 4 ... rooms by the pixel's footprint, one in a few lit), carrying the rest of the mean: a sparkle
       that never grows into a square */
    float wxn = smoothstep(rect.x - fn.x, rect.x + fn.x, f.x) * (1.0 - smoothstep(rect.y - fn.x, rect.y + fn.x, f.x)), wyn = smoothstep(rect.z - fn.y, rect.z + fn.y, f.y) * (1.0 - smoothstep(rect.w - fn.y, rect.w + fn.y, f.y));
    float Ls = exp2(clamp(ceil(log2(max(fwm * 1.6, 1.0))), 0.0, 5.0));
    vec2 sc2 = cell / Ls, sid2 = floor(sc2), sf2 = fract(sc2);
    float sw = fwm / Ls;
    float dotS = smoothstep(0.2 - sw, 0.2 + sw, sf2.x) * (1.0 - smoothstep(0.8 - sw, 0.8 + sw, sf2.x)) * smoothstep(0.2 - sw, 0.2 + sw, sf2.y) * (1.0 - smoothstep(0.8 - sw, 0.8 + sw, sf2.y));
    dotS = mix(dotS, 0.36, smoothstep(0.45, 0.9, sw));
    float pS = clamp(bldRate * 0.7, 0.0, 1.0);
    float sOn = step(h1(vec3(sid2, seed * 29.1 + Ls)), pS) * mix(0.6, 1.4, h1(vec3(sid2, seed * 3.7 + Ls)));
    float Lfar = area * bldRate * meanB * 0.5 + dotS * sOn * 0.55 * area * meanB / (0.7 * 0.36);
    float Lrow = mix(Lfar, wyn * (rect.y - rect.x) * rowRate * meanB, wf);
    float Lw = mix(Lrow, wxn * wyn * (1.0 - plainBay) * lit * bright, wdn) * above * (1.0 + 0.5 * hub * (1.0 - wdn)) * (1.0 - order);
    emit += mix(wcB, wc, wdn) * Lw * 1.1;
    emit += accC * acc * 0.022 * pane;   // the accent tower's glass washed in its colour
    // the street level: shopfronts lit along the ground floor (shops, offices' lobbies), signs on the first floors
    float shopK = fam > 1.5 && fam < 2.5 ? 1.0 : fam > 0.5 && fam < 1.5 ? 0.45 : fam < 0.5 ? 0.3 : 0.1;
    if (ground > 0.5) emit += vec3(1.0, 0.84, 0.62) * ground * step(0.2, h) * shopK * uWin.z * 0.9 * (0.6 + 0.4 * h1(vec3(floor(wallU / 6.0), seed, 4.0)));
    // T7 points2: a few more signs off the hubs: one low or mid-rise in nine carries a coloured panel or a vertical sign (no words)
    float signy = max(max(fam > 1.5 && fam < 2.5 ? 1.0 : 0.0, step(0.35, hub)), (1.0 - tall) * step(0.89, fract(seed * 13.77)));
    if (signy > 0.5 && fam < 5.5 && fwM < 1.2) {   // (none on Tokyo Station)
      float su = gSign < 1e8 ? gSign : wallU; vec2 sc = vec2(su / mix(5.0, 8.0, hub), (h - fh) / (fh * mix(0.9, 2.6, hub)));
      vec2 sid = floor(sc), sf = fract(sc);
      float sgn = step(h1(vec3(sid, seed * 7.7)), mix(0.42, 0.62, hub)) * step(0.0, sc.y) * step(sc.y, mix(1.0, 2.0, hub)) * step(0.12, sf.x) * step(sf.x, 0.88) * step(0.25, sf.y) * step(sf.y, 0.75);
      // a vertical sign at the wall's first corner on taller shops
      float vs = step(0.5, fract(seed * 3.3)) * step(0.4, su) * step(su, 1.5) * step(fh, h) * step(h, min(fh * 6.0, 24.0));
      float anyS = max(sgn, vs) * (1.0 - smoothstep(0.6, 1.2, max(fw.x, fw.y)));
      vec3 ac = accent(h1(vec3(sid * (1.0 - vs), seed * 5.5)));
  #ifdef WAYS
      if (uWay * anyS > 0.004 && vs < 0.5) {   // from the air plain fields in five colours read as scraps of paper: on a way two in five of them go, one by one, and the others carry a mark (a line as of letters, a disc, a band)
        float few = step(h1(vec3(sid + 9.1, seed * 2.3)), 1.0 - 0.42 * uWay), m = h1(vec3(sid + 4.7, seed * 8.1)); vec2 q = vec2((sf.x - 0.12) / 0.76, (sf.y - 0.25) / 0.5); anyS *= few;
        float text = step(0.12, q.x) * step(q.x, 0.88) * step(0.34, q.y) * step(q.y, 0.66) * step(0.34, fract(q.x * mix(7.0, 11.0, m) + m * 5.0)), disc = step(length((q - vec2(0.20, 0.5)) * vec2(mix(2.4, 1.5, hub), 1.0)), 0.27), mark = m < 0.45 ? text : m < 0.75 ? max(disc, text * step(0.42, q.x)) : max(step(q.y, 0.24), text * step(0.4, q.y));
        ac = mix(ac, m * 7.0 - floor(m * 7.0) < 0.72 ? vec3(0.97, 0.96, 0.92) : ac * 0.12, mark * uWay * (1.0 - smoothstep(0.25, 0.75, max(fw.x, fw.y))));
      }
  #endif
      col = mix(col, ac * (0.35 + 0.65 * light), anyS * 0.85);
      emit += ac * anyS * mix(1.6, 2.6, hub) * uWin.z;
    }
    // the towers' crowns: a lit band at the top of some over 100 m (round 4 c2: every accent tower's, in its colour)
    /* r4 c3: FEW crowns (a third of the towers over 120 m, half the accent towers), one thin band (about 2.5 m) on the
       walls of the top storey under the main roof (gEave: a model's, not its penthouse's or its parapet's) */
    float cTop = min(top, gEave);
    float crownOn = max(step(150.0, top) * step(0.80, fract(seed * 11.3)), step(0.5, acc) * step(0.67, fract(seed * 2.9)));
    if (crownOn > 0.0) {
    float crown = crownOn * smoothstep(cTop - 4.2, cTop - 3.6, h) * (1.0 - smoothstep(cTop - 1.6, cTop - 1.1, h));
    // outer walls only: 22 m out from the wall the city is lower (a setback's or a light well's inner wall: not)
    if (crown > 0.0) crown *= step(hAt(p.xy + n3.xy * 22.0), p.z - 6.0);
    vec3 crownC = mix(mix(vec3(1.0, 0.84, 0.62), vec3(0.75, 0.9, 1.1), step(0.75, fract(seed * 4.1))), accC * 1.2, step(0.5, acc));
    emit += crownC * crown * 0.95 * uWin.w;
    }
  }
  /* the whole surface: its base colour by use, its light, then the roof's or the facade's own (see above) */
  /* a wide low deck in the data (fam 7: tokyo-whole.mjs GARDEN) is a garden or a car park on a podium in life: lawn, trees and paving, as its size asks for */
  #ifdef WAYS
  vec3 deckOf(vec2 g){ float a = vn2(g / 17.0 + 2.0) * 0.62 + vn2(g / 6.0) * 0.38, pave = smoothstep(0.03, 0.05, abs(vn2(g / 38.0 + 5.0) - 0.5)); vec3 grow = mix(vec3(0.36, 0.39, 0.27), vec3(0.17, 0.225, 0.165) * (0.75 + 0.6 * vn2(g / 3.1)), smoothstep(0.40, 0.47, a)); return mix(vec3(0.55, 0.54, 0.51), grow, pave); }
  #else
  #define deckOf(g) vec3(0.0)
  #endif
  void cityShade(vec3 p, vec3 n, float h, float seed, float fam, float top, float fh0, float wallU, out vec3 col, out vec3 emit){
    vec3 base = famWall(fam, fract(seed * 7.31), top);
    float hub = cityHub(p.xy);
    float sh = cityShadow(p, n);
    vec3 light = cityLight(n, h, citySkyView(p, n, h, top), sh);
    float sh0 = cityShare(fam);
    col = vec3(0.0); emit = vec3(0.0);
    if (n.z > 0.5) { cityRoof(p, n.z, seed, top, base, light, sh0 * mix(0.75, 1.2, fract(seed * 5.17)), hub, col, emit); if (fam > 6.5) { col = deckOf(p.xy) * light; emit = vec3(0.0); return; } if (fam > 5.5) col = mix(vec3(0.37, 0.39, 0.41) * light, col, smoothstep(0.93, 0.97, n.z)); }   // (Tokyo Station's steep roofs: slate)
    else cityFacade(p, n, h, seed, fam, top, fh0, wallU, base, light, sh, sh0, hub, col, emit);
    if (fam > 5.5) emit += vec3(1.0, 0.60, 0.34) * (1.0 - clamp(n.z, 0.0, 1.0)) * (0.16 + 0.30 * exp(-max(h, 0.0) / 14.0)) * uWin.w;   // floodlit from its foot
    // a lit window does not show on a wall in the full sun (the golden hour's first lights are in the shade)
    emit *= 1.0 - 0.8 * clamp(max(dot(n, uSun), 0.0) * sh * uSunK * 3.0, 0.0, 1.0) * smoothstep(0.3, 0.8, uDay);
  }
`;

const L2_DITHER = `
  /* T7 points2: the pattern moves every frame (the noise's own frame step, by the city's clock at 60 a second), so the
     eye takes the share as a soft cross-fade instead of a fixed grain; still complementary: in any one frame a pixel
     is the block's or the model's, never both, never neither */
  float l2Dither(){ vec2 f = gl_FragCoord.xy + 5.588238 * mod(floor(uClock * 60.0), 64.0); return fract(52.9829189 * fract(dot(f, vec2(0.06711056, 0.00583715)))); }
  /* a house that something else stands for just now (aHid): 1 a detailed model, as far as those are there; 2 and 3 its twin in another place's file: 2 goes as uTwin rises and 3 comes, each point one of the two, never both and never none; 4 gone */
  bool l2Gone(float hid){ return hid > 0.5 && (hid < 1.5 ? l2Dither() < uL2Fade : hid < 2.5 ? l2Dither() < uTwin : hid < 3.5 ? l2Dither() >= uTwin : true); }
`;

const pause = () => new Promise(r => setTimeout(r, 0));
export const SLICE_MAX = 250;
export const sliceBudget = (away, { soft = false, hidden = false } = {}) => (soft && !hidden ? Math.min(SLICE_MAX, Math.max(SLICE_MS, away * 0.25)) : SLICE_MS);
let hiddenFlips = 0;
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { hiddenFlips++; });
async function yieldTo(timing) {
  const t = performance.now(), f = hiddenFlips;
  await pause();
  const hidden = f !== hiddenFlips || (typeof document !== 'undefined' && document.hidden);
  timing.budget = sliceBudget(performance.now() - t, { soft: timing.soft, hidden });
  timing.budgetMax = Math.max(timing.budgetMax || SLICE_MS, timing.budget);
  await timing.rest?.();
}
const budgetOf = timing => timing.budget || SLICE_MS;

export const OCC_STEP = { buildings: 256, lines: 16, cells: 1 << 15 };
export function occGrid(occN, occPx, cx0, cy0) {
  const occNN = occN * occN, f = () => new Float32Array(occNN);
  return { occN, occNN, occPx, cx0, cy0, occD: f(), occH: f(), occM: f(), tmpA: f(), tmpB: f(), nD: f(), nX: f(), data: new Uint8Array(occNN * 4) };
}
export function occRelease(g) {
  g.occD = g.occH = g.occM = g.tmpA = g.tmpB = g.nD = g.nX = null;
  return g;
}
export function* occSplatSteps(g, d, but = null) {
  const { occN, occPx, cx0, cy0, occD, occH, occM } = g, S = OCC_STEP.buildings;
  for (let b = 0; b < d.n; b++) {
    if (b && b % S === 0) yield;
    if (but?.(b)) continue;
    let a = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let r = d.ringStart[b]; r < d.ringStart[b + 1]; r++) {
      const v0 = d.vertStart[r], v1 = d.vertStart[r + 1];
      for (let v = v0, w = v1 - 1; v < v1; w = v++) {
        const x = d.xy[2 * v], y = d.xy[2 * v + 1];
        a += (d.xy[2 * w] - x) * (d.xy[2 * w + 1] + y);
        if (r === d.ringStart[b]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      }
    }
    a = Math.abs(a) / 2;
    if (!(a > 1) || !(x1 >= x0)) continue;
    const hb = Math.max(d.height[b], d.peak[b] > d.height[b] * TOWER.ratio && d.peak[b] > TOWER.min ? d.peak[b] : 0);
    const i0 = Math.max(0, Math.floor((x0 - cx0) / occPx)), i1 = Math.min(occN - 1, Math.floor((x1 - cx0) / occPx));
    const j0 = Math.max(0, Math.floor((y0 - cy0) / occPx)), j1 = Math.min(occN - 1, Math.floor((y1 - cy0) / occPx));
    if (i1 < i0 || j1 < j0) continue;
    const k = a / ((i1 - i0 + 1) * (j1 - j0 + 1) * occPx * occPx), hn = Math.sqrt(Math.min(hb, 150) / 150);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = j * occN + i; occD[c] += k; occH[c] += k * hn; occM[c] += k * hb; }
  }
}
function* blur2Steps(g, src, dst, r) {
  const N = g.occN, inv = 1 / (2 * r + 1), L = OCC_STEP.lines;
  let a = src, b = g.tmpA;
  for (let it = 0; it < 2; it++) {
    for (let j = 0; j < N; j++) {
      if (j && j % L === 0) yield;
      const o = j * N; let s = 0;
      for (let i = 0; i <= r; i++) s += a[o + i];
      for (let i = 0; i < N; i++) { b[o + i] = s * inv; const ia = i + r + 1, ir = i - r; if (ia < N) s += a[o + ia]; if (ir >= 0) s -= a[o + ir]; }
    }
    yield;
    const c = it === 1 ? dst : g.tmpB;
    for (let i = 0; i < N; i++) {
      if (i && i % L === 0) yield;
      let s = 0;
      for (let j = 0; j <= r; j++) s += b[j * N + i];
      for (let j = 0; j < N; j++) { c[j * N + i] = s * inv; const ja = j + r + 1, jr = j - r; if (ja < N) s += b[ja * N + i]; if (jr >= 0) s -= b[jr * N + i]; }
    }
    yield;
    a = c;
  }
}
export function* occPackSteps(g, rW) {
  const { occNN, occD, occH, occM, data, nD, nX } = g, C = OCC_STEP.cells, rN = 1;
  yield* blur2Steps(g, occD, nD, rN);
  yield* blur2Steps(g, occH, nX, rN);
  for (let c0 = 0; c0 < occNN; c0 += C) {
    for (let c = c0, c1 = Math.min(occNN, c0 + C); c < c1; c++) { data[4 * c] = Math.min(255, nD[c] * 255 + 0.5); data[4 * c + 1] = Math.min(255, nX[c] * 255 + 0.5); }
    yield;
  }
  yield* blur2Steps(g, occH, nX, rW);
  for (let c0 = 0; c0 < occNN; c0 += C) {
    for (let c = c0, c1 = Math.min(occNN, c0 + C); c < c1; c++) data[4 * c + 2] = Math.min(255, nX[c] * 255 + 0.5);
    yield;
  }
  yield* blur2Steps(g, occM, nX, rN);
  for (let c0 = 0; c0 < occNN; c0 += C) {
    for (let c = c0, c1 = Math.min(occNN, c0 + C); c < c1; c++) data[4 * c + 3] = Math.min(255, nX[c] / Math.max(nD[c], 0.03) / 2 + 0.5);
    yield;
  }
}

export const CULL = { yaw: 3.5, pitch: 2, ring: 1.08, lens: 1.03, walk: [2.6, 1.15], desk: { r: 280, px: 0.5 }, phone: { r: 150, px: 1.2 }, deskLens: { r: 280, px: 0.8 }, phoneLens: { r: 117, px: 0.8 } };
export function reachCams(base, yaw = CULL.yaw, pitch = CULL.pitch, reach = null) {
  const corners = [[0, 0], [-yaw, -pitch], [-yaw, pitch], [yaw, -pitch], [yaw, pitch]].map(([y, p]) => makeCamera(base, y, p));
  if (!reach) return corners;
  const steps = ([a, b], most) => { const n = Math.max(1, Math.ceil((b - a) / most)); return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n); };
  for (const y of steps([reach.yaw[0] - yaw, reach.yaw[1] + yaw], 12)) for (const p of steps([reach.pitch[0] - pitch, reach.pitch[1] + pitch], 9)) corners.push(makeCamera(base, 0, 0, undefined, { yaw: y, pitch: p }));
  return corners;
}
const pc = [0, 0, 0];
export function buildingSeen(d, b, top, cams, size) {
  if (cams[0].k) return seenThroughLens(d, b, top, cams, size);
  let inView = false, minW = Infinity;
  const r0 = d.ringStart[b];
  for (let v = d.vertStart[r0]; v < d.vertStart[r0 + 1]; v++) {
    const x = d.xy[2 * v], y = d.xy[2 * v + 1];
    for (const c of cams) {
      for (let k = 0; k < 2; k++) {
        project(c, x, y, (k ? top * VEX : 0) - (c.bk ? c.bk * ((x - c.fo[0]) ** 2 + (y - c.fo[1]) ** 2) : 0), pc);
        if (pc[2] > (c.near || NEAR)) { if (pc[2] < minW) minW = pc[2]; if (!inView && pc[0] * pc[0] + pc[1] * pc[1] < CULL.ring * CULL.ring) inView = true; }
      }
    }
  }
  if (!inView) return 0;
  return (VEX * (top - d.ground[b]) * cams[0].f * size.r) / minW >= size.px ? 1 : 2;
}
const ray = [0, 0, 0], focusOf = { x: 0, y: 0 };
function seenThroughLens(d, b, top, cams, size) {
  const c0 = cams[0], p = c0.pos, v0 = d.vertStart[d.ringStart[b]], v1 = d.vertStart[d.ringStart[b] + 1], x = d.xy[2 * v0], y = d.xy[2 * v0 + 1];
  let r = top * VEX; for (let v = v0 + 1; v < v1; v++) r = Math.max(r, Math.hypot(d.xy[2 * v] - x, d.xy[2 * v + 1] - y));
  const dx = x - p[0], dy = y - p[1], fall = c0.bk ? c0.bk * ((x - c0.fo[0]) ** 2 + (y - c0.fo[1]) ** 2) : 0, dz = -fall - p[2], D = Math.hypot(dx, dy, dz);
  const reach = Math.asin(Math.min(1, CULL.lens / c0.f)) + Math.asin(Math.min(1, r / D));
  let inView = false; for (const c of cams) if (Math.acos(Math.min(1, Math.max(-1, (dx * c.F[0] + dy * c.F[1] + dz * c.F[2]) / D))) < reach) { inView = true; break; }
  if (!inView) return 0;
  if (c0.bk) { const tz = top * VEX + 6 - fall - (dx * dx + dy * dy) / (2 * R_EARTH) - p[2], T = Math.hypot(dx, dy, tz); ray[0] = dx / T; ray[1] = dy / T; ray[2] = tz / T; focusOf.x = c0.fo[0]; focusOf.y = c0.fo[1]; if (bentHit(p, ray, focusOf, c0.bk) < T - 60) return 0; }
  return (VEX * (top - d.ground[b]) * c0.f * size.r) / D >= size.px ? 1 : 2;
}
export const wallFaces = (eyes, nx, ny, mx, my) => eyes.some(c => nx * (c.pos[0] - mx) + ny * (c.pos[1] - my) > 0);
export const PACK = { xy: 0.5, z: 0.1, u: 0.25, g: 0.1 };
export const WAY_WALL = 2e-4;
const ROUND = [...ground(139.7640, 35.6785), 950];
export const packNormal = (nx, ny) => (Math.round(nx * 127) + 127) * 256 + (Math.round(ny * 127) + 127) - 32768;

async function buildingArrays(THREE, d, keep, timing, cams, size, sighted = false, eyes = cams.slice(0, 5), round = null, only = null) {
  const stands = only || ((nx, ny, x, y) => (round && Math.hypot(x - round[0], y - round[1]) < round[2]) || wallFaces(eyes, nx, ny, x, y));
  let nv = 0, ni = 0, kept = 0, outView = 0, small = 0;
  const on = new Uint8Array(d.n);
  let t0 = performance.now();
  const lap = async () => { const dt = performance.now() - t0; if (dt > budgetOf(timing)) { timing.maxSlice = Math.max(timing.maxSlice, dt); timing.slices++; await yieldTo(timing); t0 = performance.now(); } };
  const isTower = b => d.peak[b] > d.height[b] * TOWER.ratio && d.peak[b] > TOWER.min;
  const facing = (r, s, cx, cy) => {
    const v0 = d.vertStart[r], n = d.vertStart[r + 1] - v0;
    let k = 0;
    for (let i = 0; i < n; i++) {
      const a = v0 + i, e = v0 + ((i + 1) % n);
      const ax = cx + (d.xy[2 * a] - cx) * s, ay = cy + (d.xy[2 * a + 1] - cy) * s, dx = (d.xy[2 * e] - d.xy[2 * a]) * s, dy = (d.xy[2 * e + 1] - d.xy[2 * a + 1]) * s, L = Math.hypot(dx, dy);
      if (L < 0.01) continue;
      if (stands(dy / L, -dx / L, ax + dx / 2, ay + dy / 2)) k++;
    }
    return k;
  };
  for (let b = 0; b < d.n; b++) {
    if ((b & 31) === 31) await lap();
    if (!keep(b)) continue;
    const tower = isTower(b), seen = sighted ? 1 : buildingSeen(d, b, d.ground[b] + (tower ? d.peak[b] : d.height[b]), cams, size);
    if (seen !== 1) { if (seen) small++; else outView++; continue; }
    on[b] = 1; kept++;
    for (let r = d.ringStart[b]; r < d.ringStart[b + 1]; r++) {
      const c = d.vertStart[r + 1] - d.vertStart[r], w = only ? 0 : facing(r, 1, 0, 0);
      nv += 4 * w + c; ni += 6 * w + 3 * c;
      if (tower && r === d.ringStart[b]) { nv += 4 * c + c; ni += 6 * c + 3 * c; }
    }
  }
  if (only) nv = ni = 6000;
  let P = new Int16Array(nv * 3), X = new Int16Array(nv * 4), I = new Uint32Array(ni), UA = new Uint8Array(nv * 3);
  let useNow = 0, floorNow = 0, topNow = 0;
  const aviation = [];
  let pv = 0, pi = 0;
  const vr0 = new Uint32Array(d.n), vr1 = new Uint32Array(d.n);
  const stats = { buildings: kept, outView, small, walls: 0, backWalls: 0, roofTris: 0, towers: 0, cut: 0 };
  let seed16 = 0;
  const grow = (a, n) => { const b = new a.constructor(n); b.set(a); return b; };
  const ix = v => { if (pi === I.length) I = grow(I, Math.ceil(pi * 1.15) + 9000); I[pi++] = v; };
  const vert = (x, y, z, u, g, nq) => {
    if (3 * pv === P.length) { const n = Math.ceil(pv * 1.15) + 3000; P = grow(P, 3 * n); X = grow(X, 4 * n); UA = grow(UA, 3 * n); }
    P[3 * pv] = Math.round(x / PACK.xy); P[3 * pv + 1] = Math.round(y / PACK.xy); P[3 * pv + 2] = Math.round((z * VEX) / PACK.z);
    X[4 * pv] = Math.round(u / PACK.u) % 32768; X[4 * pv + 1] = Math.round(g / PACK.g); X[4 * pv + 2] = seed16; X[4 * pv + 3] = nq;
    UA[3 * pv] = useNow; UA[3 * pv + 1] = floorNow; UA[3 * pv + 2] = topNow;
    return pv++;
  };
  const ROOF = packNormal(0, 0);
  const eye = cams[0].k ? cams[0].pos : null;
  let cutting = false, g0 = 0, nq0 = 0;
  const far2 = p => (p[0] - eye[0]) ** 2 + (p[1] - eye[1]) ** 2 + (p[2] * VEX - eye[2]) ** 2;
  const width = (p, q) => ((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + ((p[2] - q[2]) * VEX) ** 2) / Math.min(far2(p), far2(q));
  function cutTri(a, b, c, deep = 0) {
    const ab = width(a, b), bc = width(b, c), ca = width(c, a), most = Math.max(ab, bc, ca);
    if (deep < 14 && most > LENS_CUT * LENS_CUT) {
      const [p, q, r] = most === ab ? [a, b, c] : most === bc ? [b, c, a] : [c, a, b], m = [0, 1, 2, 3].map(i => (p[i] + q[i]) / 2);
      cutTri(p, m, r, deep + 1); cutTri(m, q, r, deep + 1); return;
    }
    for (const v of [a, b, c]) ix(vert(v[0], v[1], v[2], v[3], g0, nq0));
    stats.cut++;
  }
  const wall = (ring, z0, z1, g, of) => {
    let u = 0;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
      if (L < 0.01) continue;
      const nx = dy / L, ny = -dx / L;
      if (!stands(nx, ny, a[0] + dx / 2, a[1] + dy / 2, L, z1 - z0, of)) { u += L; stats.backWalls++; continue; }
      const nq = packNormal(nx, ny);
      if (cutting) { g0 = g; nq0 = nq; const A0 = [a[0], a[1], z0, u], B1 = [b[0], b[1], z1, u + L]; cutTri(A0, [b[0], b[1], z0, u + L], B1); cutTri(A0, B1, [a[0], a[1], z1, u]); u += L; stats.walls++; continue; }
      const a0 = vert(a[0], a[1], z0, u, g, nq), b0 = vert(b[0], b[1], z0, u + L, g, nq);
      const b1 = vert(b[0], b[1], z1, u + L, g, nq), a1 = vert(a[0], a[1], z1, u, g, nq);
      ix(a0); ix(b0); ix(b1); ix(a0); ix(b1); ix(a1);
      u += L; stats.walls++;
    }
  };
  const v2s = [];
  const roof = (outer, holes, z, g) => {
    if (only) return;
    let k = 0;
    const vec = (p) => { const v = v2s[k] || (v2s[k] = new THREE.Vector2()); k++; return v.set(p[0], p[1]); };
    const c = outer.map(vec), h = holes.map(r => r.map(vec));
    const tris = THREE.ShapeUtils.triangulateShape(c, h), v0 = pv;
    if (cutting) { const all = [...outer, ...holes.flat()]; g0 = g; nq0 = ROOF; for (const t of tris) cutTri(...t.map(j => [all[j][0], all[j][1], z, 0])); stats.roofTris += tris.length; return; }
    for (const p of outer) vert(p[0], p[1], z, 0, g, ROOF);
    for (const r of holes) for (const p of r) vert(p[0], p[1], z, 0, g, ROOF);
    for (const t of tris) for (const j of t) ix(v0 + j);
    stats.roofTris += tris.length;
  };
  const area = r => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]); return a / 2; };
  for (let b = 0; b < d.n; b++) {
    if ((b & 63) === 63) await lap();
    if (!on[b]) continue;
    if (eye) { const v = d.vertStart[d.ringStart[b]], w = d.vertStart[d.ringStart[b] + 1]; let r2 = (Math.max(d.height[b], d.peak[b]) * VEX) ** 2; for (let i = v + 1; i < w; i++) r2 = Math.max(r2, (d.xy[2 * i] - d.xy[2 * v]) ** 2 + (d.xy[2 * i + 1] - d.xy[2 * v + 1]) ** 2); cutting = r2 * 1.4 > LENS_CUT * LENS_CUT * ((d.xy[2 * v] - eye[0]) ** 2 + (d.xy[2 * v + 1] - eye[1]) ** 2 + eye[2] ** 2); }
    vr0[b] = pv;
    const g = d.ground[b], top = g + d.height[b], seed = ((b * 2654435761 + (d.header.part === 'low' ? 7919 : 0)) % 4294967296) / 4294967296;
    seed16 = Math.floor(seed * 65536) - 32768;
    const ub = d.use ? d.use[b] : 0;
    useNow = ub & 15; floorNow = ub >> 4; topNow = Math.min(255, Math.round(Math.max(d.height[b], isTower(b) ? d.peak[b] : 0) / 2));
    const parts = [];
    for (let r = d.ringStart[b]; r < d.ringStart[b + 1]; r++) {
      const ring = [];
      for (let v = d.vertStart[r]; v < d.vertStart[r + 1]; v++) ring.push([d.xy[2 * v], d.xy[2 * v + 1]]);
      if (area(ring) > 0) parts.push({ outer: ring, holes: [] }); else if (parts.length) parts[parts.length - 1].holes.push(ring);
    }
    for (const p of parts) {
      wall(p.outer, 0, top, g, b);
      for (const h of p.holes) wall(h, 0, top, g, b);
      roof(p.outer, p.holes, top, g);
    }
    if (parts.length && isTower(b)) {
      const o = parts[0].outer;
      let cx = 0, cy = 0; for (const p of o) { cx += p[0]; cy += p[1]; } cx /= o.length; cy /= o.length;
      const t = o.map(p => [cx + (p[0] - cx) * TOWER.inset, cy + (p[1] - cy) * TOWER.inset]);
      wall(t, top - 0.5, g + d.peak[b], g, b);
      roof(t, [], g + d.peak[b], g);
      stats.towers++;
    }
    vr1[b] = pv;
    const hTop = Math.max(d.height[b], isTower(b) ? d.peak[b] : 0);
    if (parts.length && hTop > AVIATION_M && !only) {
      const o = parts[0].outer;
      let cx = 0, cy = 0; for (const p of o) { cx += p[0]; cy += p[1]; } cx /= o.length; cy /= o.length;
      aviation.push(cx, cy, (g + hTop) * VEX + 1.5);
    }
  }
  await lap();
  return { P: P.slice(0, pv * 3), X: X.slice(0, pv * 4), U: UA.slice(0, pv * 3), I: I.slice(0, pi), stats, aviation, vr0, vr1 };
}

export function modelSeen(L, b, cams, size) {
  const q = L.header.q; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, inView = false, minW = Infinity;
  for (let v = L.posStart[b]; v < L.posStart[b + 1]; v++) { const x = L.W[3 * v] * q, y = L.W[3 * v + 1] * q; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  for (let k = 0; k < 8; k++) {
    const x = k & 1 ? x1 : x0, y = k & 2 ? y1 : y0, z = k & 4 ? L.top[b] * VEX : 0;
    for (const c of cams) {
      project(c, x, y, z - (c.bk ? c.bk * ((x - c.fo[0]) ** 2 + (y - c.fo[1]) ** 2) : 0), pc);
      if (pc[2] > (c.near || NEAR)) { if (pc[2] < minW) minW = pc[2]; if (!inView && pc[0] * pc[0] + pc[1] * pc[1] < CULL.ring * CULL.ring) inView = true; }
    }
  }
  return !inView ? 0 : (VEX * (L.top[b] - L.ground[b]) * cams[0].f * size.r) / minW < size.px ? 2 : 1;
}
export const COUNT = { steps: 8, from: 4096, of: m => Math.min(65535, Math.max(1, Math.round((m + 4096) * 8))), at: k => k / 8 - 4096 };
export function wallCounts(L, b) {
  const q = L.header.q, p0 = L.posStart[b], np = L.posStart[b + 1] - p0, t0 = L.triStart[b], nt = L.triStart[b + 1] - t0, cx = Math.round(L.centre[2 * b] / q), cy = Math.round(L.centre[2 * b + 1] / q), gz = Math.round(L.ground[b] / q);
  const S = new Int32Array(3 * np), idx = new Uint32Array(3 * nt), known = [], twice = [], own = new Array(np).fill(0);
  for (let v = 0; v < np; v++) { const w = 3 * (p0 + v); S[3 * v] = L.W[w] - cx; S[3 * v + 1] = L.W[w + 1] - cy; S[3 * v + 2] = L.W[w + 2] - gz; }
  let vol = 0;
  for (let t = 0; t < nt; t++) {
    const a = 3 * L.local[3 * (t0 + t)], c = 3 * L.local[3 * (t0 + t) + 1], e = 3 * L.local[3 * (t0 + t) + 2];
    vol += S[a] * (S[c + 1] * S[e + 2] - S[c + 2] * S[e + 1]) - S[a + 1] * (S[c] * S[e + 2] - S[c + 2] * S[e]) + S[a + 2] * (S[c] * S[e + 1] - S[c + 1] * S[e]);
  }
  const flip = vol < 0;
  for (let t = 0; t < nt; t++) {
    let i0 = L.local[3 * (t0 + t)], i1 = L.local[3 * (t0 + t) + (flip ? 2 : 1)], i2 = L.local[3 * (t0 + t) + (flip ? 1 : 2)]; const a = 3 * i0, c = 3 * i1, e = 3 * i2;
    const ux = S[c] - S[a], uy = S[c + 1] - S[a + 1], uz = S[c + 2] - S[a + 2], vx = S[e] - S[a], vy = S[e + 1] - S[a + 1], vz = S[e + 2] - S[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, nh = Math.hypot(nx, ny);
    if (nh > 0 && nz < 0.6 * nh) {
      let k = COUNT.of((cy * nx - cx * ny) * q / nh), f = 0; while (f < known.length && Math.abs(known[f] - k) > 2) f++;
      if (f < known.length) k = known[f]; else known.push(k);
      let j = own[i2] === k ? 2 : own[i0] === k ? 0 : own[i1] === k ? 1 : !own[i2] ? 2 : !own[i0] ? 0 : !own[i1] ? 1 : 3;
      if (j === 3) { let d = 0; while (d < twice.length && !(own[np + d] === k && (twice[d] === i0 || twice[d] === i1 || twice[d] === i2))) d++; if (d === twice.length) twice.push(i2); if (twice[d] === i0) { i0 = np + d; j = 0; } else if (twice[d] === i1) { i1 = np + d; j = 1; } else { i2 = np + d; j = 2; } }
      if (j === 0) { const v = i0; i0 = i1; i1 = i2; i2 = v; } else if (j === 1) { const v = i1; i1 = i0; i0 = i2; i2 = v; }
      own[i2] = k;
    }
    idx[3 * t] = i0; idx[3 * t + 1] = i1; idx[3 * t + 2] = i2;
  }
  return { S, idx, own, twice, flip };
}
async function buildLod2(L, A, timing, cams, size, { fronts = [], whole = false } = {}) {
  const q = L.header.q, n = L.n, tw = L2.texW;
  const data = new Float32Array(Math.ceil((2 * n) / tw) * tw * 4);
  const on = new Uint8Array(n), hideL = [[], []];
  const t0w = performance.now();
  let t0 = t0w, work = 0, maxStep = 0;
  const lap = async () => { const dt = performance.now() - t0; if (dt > Math.min(L2.slice, budgetOf(timing))) { work += dt; maxStep = Math.max(maxStep, dt); await yieldTo(timing); t0 = performance.now(); } };
  const st = { buildings: 0, outView: 0, small: 0, triangles: 0, backTris: 0, vertices: 0, twice: 0, flipped: 0 };
  let nvAll = 0;
  for (let b = 0; b < n; b++) {
    if ((b & 7) === 7) await lap();
    const is = modelSeen(L, b, cams, size); if (!is) { st.outView++; continue; } if (is === 2) { st.small++; continue; }
    on[b] = 1; st.buildings++; nvAll += L.posStart[b + 1] - L.posStart[b];
    const part = L.lod1Part[b], bi = L.lod1Index[b];
    if (part < 2) hideL[part].push(bi);
    const s32 = part < 2 ? ((bi * 2654435761 + (part === 1 ? 7919 : 0)) % 4294967296) / 4294967296 : L.seed[b] / 4294967296;
    const seed = Math.floor(s32 * 65536) / 65536;
    const ub = part === 0 && A.use ? A.use[bi] : 0, fq = ub >> 4;
    const hTrue = L.top[b] - L.ground[b];
    const fh0 = fq ? 2.4 + 0.25 * fq : L.storeys[b] ? Math.min(6, Math.max(2.6, hTrue / L.storeys[b])) : 0;
    const o = 8 * b;
    data[o] = Math.round(L.centre[2 * b] / q) * q; data[o + 1] = Math.round(L.centre[2 * b + 1] / q) * q; data[o + 2] = Math.round(L.ground[b] / q) * q; data[o + 3] = 0;
    data[o + 4] = seed; data[o + 5] = part === 0 && bi === BRICK_STATION ? 6 : FAMILY[L.use[b] & 15]; data[o + 6] = fh0; data[o + 7] = hTrue;
  }
  const chunks = [];
  let P = null, Bi = null, I = null, cv = 0, ci = 0;
  const flush = () => { if (P && ci) chunks.push({ P: P.slice(0, 3 * cv), Bi: Bi.slice(0, 2 * cv), I: I.slice(0, ci) }); P = null; };
  const CH = 65536;
  const nrm = [0, 0, 0], cen = [0, 0, 0], dz = new Float32Array(3);
  const eb = new Float32Array(514), eaves = [];
  for (let b = 0; b < n; b++) {
    await lap();
    if (!on[b]) continue;
    const { S, idx, own, twice, flip } = wallCounts(L, b), n0 = S.length / 3, np = n0 + twice.length;
    if (!P || cv + np > CH) { flush(); const nvC = Math.min(CH, Math.max(np, nvAll)); P = new Int16Array(3 * nvC); Bi = new Uint16Array(2 * nvC); I = new Uint16Array(3 * 2 * nvC); cv = 0; ci = 0; }
    if (2 * (cv + np) > Bi.length) { const room = Math.min(CH, Math.ceil(1.1 * (cv + np))), Q = new Int16Array(3 * room), J = new Uint16Array(2 * room); Q.set(P); J.set(Bi); P = Q; Bi = J; }
    if (ci + 3 * (L.triStart[b + 1] - L.triStart[b]) > I.length) { const J = new Uint16Array(Math.max(2 * I.length, ci + 3 * (L.triStart[b + 1] - L.triStart[b]))); J.set(I); I = J; }
    const cxq = Math.round(L.centre[2 * b] / q), cyq = Math.round(L.centre[2 * b + 1] / q), gq = Math.round(L.ground[b] / q);
    for (let v = 0; v < np; v++) { const w = 3 * (v < n0 ? v : twice[v - n0]); P[3 * (cv + v)] = S[w]; P[3 * (cv + v) + 1] = S[w + 1]; P[3 * (cv + v) + 2] = S[w + 2]; Bi[2 * (cv + v)] = b; Bi[2 * (cv + v) + 1] = own[v]; }
    const t0b = 0, t1b = L.triStart[b + 1] - L.triStart[b];
    if (flip) st.flipped++;
    st.twice += twice.length;
    let aTot = 0, zTop = 0;
    for (let t = t0b; t < t1b; t++) {
      const a = 3 * (cv + idx[3 * t]), c = 3 * (cv + idx[3 * t + 1]), e = 3 * (cv + idx[3 * t + 2]);
      const ux = P[c] - P[a], uy = P[c + 1] - P[a + 1], uz = P[c + 2] - P[a + 2], vx = P[e] - P[a], vy = P[e + 1] - P[a + 1], vz = P[e + 2] - P[a + 2];
      const nz = ux * vy - uy * vx, nl = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, nz);
      if (!(nl > 0) || nz < 0.7 * nl) continue;
      const ar = 0.5 * nl * q * q, zb = Math.min(510, Math.max(1, Math.round((P[a + 2] + P[c + 2] + P[e + 2]) * q / 3)));
      eb[zb] += ar; aTot += ar; if (zb > zTop) zTop = zb;
    }
    let eave = 1e4;
    if (aTot > 0) {
      let maxW = 0;
      for (let z = zTop; z >= Math.max(1, zTop - 25); z--) maxW = Math.max(maxW, eb[z - 1] + eb[z] + eb[z + 1]);
      const need = Math.max(Math.min(150, 0.3 * aTot), 0.4 * maxW);
      for (let z = zTop; z >= 1; z--) if (eb[z - 1] + eb[z] + eb[z + 1] >= need) { eave = z + 0.5; break; }
      if (L.top[b] - L.ground[b] - eave > 25) eave = 1e4;
      eb.fill(0, 0, zTop + 2);
    }
    data[8 * b + 3] = L.lod1Part[b] === 0 && fronts.includes(L.lod1Index[b]) ? -eave : eave; eaves.push(eave);
    const cx = cxq * q, cy = cyq * q, g = gq * q;
    for (let t = t0b; t < t1b; t++) {
      const i0 = idx[3 * t], i1 = idx[3 * t + 1], i2 = idx[3 * t + 2];
      const a = 3 * (cv + i0), c = 3 * (cv + i1), e = 3 * (cv + i2);
      const za = P[a + 2], zc = P[c + 2], ze = P[e + 2];
      dz[0] = za < 4 ? 0 : (za * q + g) * VEX; dz[1] = zc < 4 ? 0 : (zc * q + g) * VEX; dz[2] = ze < 4 ? 0 : (ze * q + g) * VEX;
      const ux = (P[c] - P[a]) * q, uy = (P[c + 1] - P[a + 1]) * q, uz = dz[1] - dz[0], vx = (P[e] - P[a]) * q, vy = (P[e + 1] - P[a + 1]) * q, vz = dz[2] - dz[0];
      nrm[0] = uy * vz - uz * vy; nrm[1] = uz * vx - ux * vz; nrm[2] = ux * vy - uy * vx;
      const nl = Math.hypot(nrm[0], nrm[1], nrm[2]);
      if (!(nl > 1e-9)) { st.backTris++; continue; }
      cen[0] = cx + (P[a] + P[c] + P[e]) * q / 3; cen[1] = cy + (P[a + 1] + P[c + 1] + P[e + 1]) * q / 3; cen[2] = (dz[0] + dz[1] + dz[2]) / 3;
      let faces = whole;
      if (!faces) for (const cm of cams) {
        const wx = cm.pos[0] - cen[0], wy = cm.pos[1] - cen[1], wz = cm.pos[2] - cen[2];
        if (nrm[0] * wx + nrm[1] * wy + nrm[2] * wz > -L2.faceMargin * nl * Math.hypot(wx, wy, wz)) { faces = true; break; }
      }
      if (!faces) { st.backTris++; continue; }
      I[ci++] = cv + i0; I[ci++] = cv + i1; I[ci++] = cv + i2;
      st.triangles++;
    }
    cv += np; st.vertices += np;
  }
  flush();
  st.eaved = eaves.filter(e => e < 1e4).length;
  work += performance.now() - t0; maxStep = Math.max(maxStep, performance.now() - t0);
  return { chunks, data, rows: Math.ceil((2 * n) / tw), hide: hideL.map(h => Uint32Array.from(h)), stats: st, workMs: Math.round(work), maxStep: +maxStep.toFixed(1) };
}

export function rounded(run, m) {
  if (run.length < 3) return run; return run.flatMap((p, i) => {
    const a = run[i - 1], c = run[i + 1]; if (!a || !c || p.length > 2) return [p]; const u = [a[0] - p[0], a[1] - p[1]], v = [c[0] - p[0], c[1] - p[1]], lu = Math.hypot(...u), lv = Math.hypot(...v), turn = Math.acos(Math.max(-1, Math.min(1, -(u[0] * v[0] + u[1] * v[1]) / (lu * lv || 1))));
    if (!(turn > 0.1) || turn > 2.6) return [p]; const t = Math.min(m, 0.4 * lu, 0.4 * lv), n = Math.max(2, Math.ceil(turn / 0.16)); return Array.from({ length: n + 1 }, (_, k) => { const q = k / n, A = (1 - q) * (1 - q) * t / lu, B = q * q * t / lv; return [p[0] + u[0] * A + v[0] * B, p[1] + u[1] * A + v[1] * B]; });
  });
}
function ribbonArrays(runs, z, width, k, out) {
  runs.forEach((pts, r) => {
    let s = (r * 1313) % 20000;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      for (const [end, side] of [[0, -1], [1, -1], [1, 1], [0, -1], [1, 1], [0, 1]]) {
        out.A.push(a[0], a[1], a[2] ?? z); out.B.push(b[0], b[1], b[2] ?? z); out.S.push(end, side, width[0], width[1]); out.D.push(s, k);
      }
      s += Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
  });
}

export async function createTokyoCity({ THREE, globe, still = false, follow = null, phone = false, holdDraw = null, cam: camIn = null, look: lookIn = null, lod2: lod2In = false, prime = null, busy = null, softGL = false, redraw = null, compile = null, patch = null, oneKind = false }) {
  const base = camIn || OPENING, cam = makeCamera(base);
  const lod2 = lod2In && Math.hypot(cam.pos[0] - T0[0], cam.pos[1] - T0[1]) < MODELS_NEAR;
  let late = 0;
  const lateDrawn = () => { late++; if (typeof redraw === 'function') { try { redraw(); } catch {  } } };
  const timing = { maxSlice: 0, slices: 0, steps: {}, soft: !!softGL };
  let tm = performance.now();
  const mark = k => { const n = performance.now(); timing.steps[k] = Math.round(n - tm); tm = n; };
  const bend = BENDS[lookIn?.bend] != null ? lookIn.bend : BEND;
  const bendOf = bend === 'none' ? 0 : base.bend ? 1 / (2 * base.bend) : BEND_K(bend);
  const v3 = () => new THREE.Vector3();
  const U = {
    uLens: globe.U.uLens, uRes: globe.U.uRes, uDpr: globe.U.uDpr,
    uFocal: { value: cam.f }, uLensK: { value: cam.k }, uClock: { value: 0 }, uStill: { value: still ? 1 : 0 },
    uDraw: { value: still ? 1e4 : 0 },
    uCamPos: { value: v3() }, uCamF: { value: v3() }, uCamR: { value: v3() }, uCamU: { value: v3() }, uSun: { value: new THREE.Vector3(-0.3, -0.6, 0.74) },
    uSunCol: { value: v3() }, uZen: { value: v3() }, uMid: { value: v3() }, uHor: { value: v3() }, uSunSide: { value: v3() }, uAmb: { value: v3() },
    uLimb: { value: v3() }, uCloudLit: { value: v3() }, uCloud: { value: 0 }, uCloudH: { value: 9000 }, uCloudA: { value: 0.7 },
    uCloudM: { value: new Float32Array([1 / 1900, 0, 0, 1 / 1900]) }, uCloudTh: { value: 0.505 }, uCloudS: { value: new THREE.Vector4(0.17, 620, 2, 3) }, uDawn: { value: 0 },
    uFocus: { value: new THREE.Vector2(...base.target) }, uBendK: { value: bendOf }, uDipZ: { value: 0 },
    uWin: { value: new THREE.Vector4() }, uSunK: { value: 0 }, uDay: { value: 0 }, uTwi: { value: 0 }, uHazeK: { value: 1 }, uWet: { value: 0 }, uRain: { value: 0 },
    uMoon: { value: new THREE.Vector4(...dirOf(lookIn?.moonAt || STAND.at), 0.03) }, uMoonL: { value: new THREE.Vector4(0, 0, 1, 0) }, uMoonN: { value: new THREE.Vector2(0, 1) }, uMoonC: { value: new THREE.Vector3(1, 1, 1) },
    uAmber: { value: 0 }, uPale: { value: 0 }, uGlitter: { value: 0 }, uOver: { value: 0 }, uCityGlow: { value: 1 }, uTraffic: { value: 0.7 }, uShadow: { value: phone ? 0 : 1 },
    uHubs: { value: HUBS.map(([lon, lat]) => new THREE.Vector2(...ground(lon, lat))) },
    uCov: { value: null }, uWide: { value: null }, uCity: { value: new THREE.Vector4() },
    uOcc: { value: null }, uLit: { value: new THREE.Vector4(0, 0.12, 0, 0) },
    uTwin: { value: 0 }, uL2Fade: { value: 0 },
    uDiveMask: { value: new THREE.Vector4(0, 0, 1e9, 2e9) }, uFogT: { value: 1e9 }, uRoofK: { value: 0 }, uFall: { value: 0 }, uLineK: { value: 1 }, uWhole: { value: new THREE.Vector2(-2, -1) }, uWay: { value: 0 }, uPaint: { value: 0 }, uLow: { value: 0 }, uShade: { value: null }, uShadeAt: { value: [0, 1].map(() => new THREE.Vector4(0, 0, -1, 0)) }, uShadeOf: { value: new THREE.Vector4(1, 1, 1, 1) }, uShadeK: { value: 0 }, uGreen: { value: null }, uGreenAt: { value: [0, 1].map(() => new THREE.Vector4(0, 0, -1, 0)) }, uGreenOf: { value: new THREE.Vector3(1, 1, 1) }, uOut: { value: null }, uOutBox: { value: new THREE.Vector4() }, uStreets: { value: 0 }, uLaid: { value: [0, 1].map(() => new THREE.Vector4(0, 0, -1e6, 0)) },
    uNear: { value: NEAR }, uBare: { value: BARE }, uOwn: { value: new THREE.Vector3(0, 0, -1) },
    uSnow: { value: 0 }, uBlossom: { value: 0 }, uLampsK: { value: 0 }, uSeason: { value: new THREE.Vector3(0, 0, 1) },
    uDiveBall: { value: 0 }, uDiveOpen: { value: 0 },
  };
  const bendK0 = U.uBendK.value, cal = calendarOf(momentAsked(lookIn?.date), lookIn?.day);
  U.uBlossom.value = cal.blossom; U.uLampsK.value = cal.lamps; U.uSeason.value.set(...seasonOf(cal));
  const quiet = () => !fly && (typeof busy === 'function' ? !busy() : !dive);
  const waitQuiet = async () => { while (!quiet()) await new Promise(r => setTimeout(r, 150)); };
  let stand = { id: 'bay', view: base, bendK: bendK0, reach: base === OPENING ? REACH : { yaw: [0, 0], pitch: [0, 0] }, labels: 1, follow: 1 }, fly = null;
  const eyeView = () => dive || fly || stand.view, bendNow = () => (dive || fly || stand).bendK;
  let dive = null;
  const look = { time: lookIn?.time ?? null, weather: lookIn?.weather || 'clear', moonDay: lookIn?.moonDay ?? null };
  const LS = {};
  const sunV = [0, 0, 1];
  const root = new THREE.Group();
  root.visible = false;
  let fadeK = 0;
  const premul = { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
  const additive = { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };

  const groundP = loadGround();
  groundP.catch(() => {});
  const l2S = { state: lod2 ? 'waiting' : 'off', rawHeld: lod2, buildings: 0, triangles: 0, vertices: 0, chunks: 0, gpuBytes: 0, blockHideBytes: 0 };
  const l2T0 = performance.now();
  const A = await loadCityAsync(URL_A, { slice: () => budgetOf(timing), pause: () => yieldTo(timing) });
  timing.fetchA = A.fetchMs; mark('a');
  A.ground.fill(0);
  const patched = patchCity(A);
  let l2RawP = lod2 ? fetchLod2Raw() : null;
  if (l2RawP) { l2S.state = 'fetching'; l2RawP.then(r => { l2S.fetchMs = Math.round(performance.now() - l2T0); l2S.rawBytes = r.byteLength; if (l2S.state === 'fetching') l2S.state = 'fetched'; }, () => {}); }
  const tB = performance.now(); let rawBP = phone ? null : fetchLod2Raw(URL_B, 'auto');
  rawBP?.then(() => { timing.fetchB = Math.round(performance.now() - tB); }, () => {});
  const GR = await groundP;
  const tex8 = (data, n) => {
    const t = new THREE.DataTexture(data, n, n, THREE.RedFormat, THREE.UnsignedByteType);
    Object.assign(t, { flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1 });
    t.needsUpdate = true; return t;
  };
  { const n = GR.header.park.n, [x0, y0, x1, y1] = GR.header.box, i = x => Math.floor((x - x0) / (x1 - x0) * n), j = y => Math.floor((y1 - y) / (y1 - y0) * n); for (let r = j(-2560); r <= j(-3560); r++) for (let c = i(-420); c <= i(620); c++) GR.park[r * n + c] = 255; }
  const waterTex = tex8(GR.water, GR.header.water.n), parkTex = tex8(GR.park, GR.header.park.n);
  const gBox = GR.header.box;
  mark('ground');

  const C = await (async () => {
    const it = buildCitySteps({});
    let t0 = performance.now(), r = it.next();
    while (!r.done) {
      const dt = performance.now() - t0;
      if (dt > budgetOf(timing)) { timing.maxSlice = Math.max(timing.maxSlice, dt); timing.slices++; await yieldTo(timing); t0 = performance.now(); }
      r = it.next();
    }
    return r.value;
  })();
  mark('map');
  await pause();
  const masks = new THREE.DataTexture(C.masks.data, C.masks.size, C.masks.size, THREE.RGBAFormat, THREE.UnsignedByteType);
  Object.assign(masks, { flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1 });
  masks.needsUpdate = true;

  const hb = A.header.bounds, bx = [hb[0] - 1500, hb[1] - 1500, hb[2] + 1500, hb[3] + 1500];
  const cw = COVER_PX[phone ? 'phone' : 'desk'], ch = cw, span = Math.max(bx[2] - bx[0], bx[3] - bx[1]);
  const cpx = span / cw, cx0 = bx[0], cy0 = bx[1];
  const cov = document.createElement('canvas'); cov.width = cw; cov.height = ch;
  const g2 = cov.getContext('2d');
  g2.fillStyle = '#000'; g2.fillRect(0, 0, cw, ch); g2.fillStyle = '#fff';
  const hStyle = Array.from({ length: 256 }, (_, i) => `rgb(${i},255,0)`);
  const soft = document.createElement('canvas'); soft.width = 384; soft.height = 384;
  const wide = document.createElement('canvas'); wide.width = 48; wide.height = 48;
  const s2 = soft.getContext('2d'), w2 = wide.getContext('2d');
  const covTex = new THREE.CanvasTexture(cov), softTex = new THREE.CanvasTexture(soft), wideTex = new THREE.CanvasTexture(wide);
  for (const t of [covTex, softTex, wideTex]) Object.assign(t, { generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, colorSpace: THREE.NoColorSpace });
  async function fillCover(d, own = null, by = timing, but = null, way = false) {
    let t0 = performance.now(); const op = way ? 'lighter' : 'source-over'; g2.globalCompositeOperation = op;
    for (let b = 0; b < d.n; b++) {
      if ((b & 63) === 63) { const dt = performance.now() - t0; if (dt > budgetOf(by)) { by.maxSlice = Math.max(by.maxSlice, dt); by.slices++; g2.globalCompositeOperation = 'source-over'; await yieldTo(by); t0 = performance.now(); g2.globalCompositeOperation = op; } }
      if (but?.(b)) continue;
      const high = d.ground[b] + Math.max(d.height[b], d.peak[b] > d.height[b] * TOWER.ratio && d.peak[b] > TOWER.min ? d.peak[b] : 0);
      g2.fillStyle = way ? `rgb(0,0,${128 + Math.min(127, Math.max(0, Math.round(high)))})` : hStyle[Math.min(255, Math.max(0, Math.round(high / 1.5)))];
      g2.beginPath();
      for (let r = d.ringStart[b]; r < d.ringStart[b + 1]; r++) {
        for (let v = d.vertStart[r]; v < d.vertStart[r + 1]; v++) {
          const x = (d.xy[2 * v] - cx0) / cpx, y = ch - (d.xy[2 * v + 1] - cy0) / cpx;
          if (v === d.vertStart[r]) g2.moveTo(x, y); else g2.lineTo(x, y);
        }
        g2.closePath();
      }
      g2.fill('evenodd');
    }
    g2.globalCompositeOperation = 'source-over'; s2.imageSmoothingEnabled = true; s2.imageSmoothingQuality = 'high'; s2.drawImage(cov, 0, 0, soft.width, soft.height);
    w2.imageSmoothingEnabled = true; w2.imageSmoothingQuality = 'high'; w2.drawImage(soft, 0, 0, wide.width, wide.height);
    softTex.needsUpdate = wideTex.needsUpdate = true;
    if (!own || !patch) { covTex.needsUpdate = true; return; }
    const [x0, y0, x1, y1] = own, i0 = Math.max(0, Math.floor((x0 - cx0) / cpx) - 1), i1 = Math.min(cw, Math.ceil((x1 - cx0) / cpx) + 1), r0 = Math.max(0, Math.floor(ch - (y1 - cy0) / cpx) - 1), r1 = Math.min(ch, Math.ceil(ch - (y0 - cy0) / cpx) + 1);
    if (i1 > i0 && r1 > r0) patch({ data: g2.getImageData(i0, r0, i1 - i0, r1 - r0).data, width: i1 - i0, height: r1 - r0 }, covTex, i0, ch - r1);
  }
  await fillCover(A);
  mark('coverA');
  const uCity = new THREE.Vector4(cx0, cy0, cx0 + cw * cpx, cy0 + ch * cpx);
  U.uCov.value = covTex; U.uWide.value = wideTex; U.uCity.value.copy(uCity);
  const occN = phone ? 512 : 1024, occPx = (cw * cpx) / occN;
  const occ = occGrid(occN, occPx, cx0, cy0), occData = occ.data;
  const occTex = new THREE.DataTexture(occData, occN, occN, THREE.RGBAFormat, THREE.UnsignedByteType);
  Object.assign(occTex, { flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1 });
  async function runSteps(it, w, by = timing) {
    let t0 = performance.now();
    let r = it.next();
    for (; !r.done; r = it.next()) {
      const dt = performance.now() - t0;
      if (dt > budgetOf(by)) { w.ms += dt; by.maxSlice = Math.max(by.maxSlice, dt); by.slices++; await yieldTo(by); t0 = performance.now(); }
    }
    w.ms += performance.now() - t0;
    return r.value;
  }
  const placeTime = Object.create(timing, { rest: { value: null, writable: true } });
  const lowOwn = rawBP && rawBP.then(() => {}, () => {});
  let onLine = 0; const waiting = [], byLine = async p => { onLine++; try { return await p; } finally { if (!--onLine) for (const go of waiting.splice(0)) go(); } }, lineFree = async () => { await lowOwn; if (lowAsked) await lowComes; while (onLine) await new Promise(go => waiting.push(go)); };
  const laid = [], lay = ({ i0, j0, n, data }) => { const part = new Uint8Array(n * n * 4); for (let j = 0; j < n; j++) for (let i = 0; i < 4 * n; i++) { const a = 4 * n * j + i, b = 4 * (occN * (j0 + j) + i0) + i; part[a] = occData[b] = Math.max(occData[b], data[a]); } return part; };
  async function makeOcc(d, last) {
    const w = { ms: 0 };
    await runSteps(occSplatSteps(occ, d), w);
    await runSteps(occPackSteps(occ, phone ? 2 : 4), w); laid.forEach(lay);
    occTex.needsUpdate = true;
    if (last) occRelease(occ);
    (timing.occMs || (timing.occMs = [])).push(Math.round(w.ms));
  }
  await makeOcc(A, phone);
  mark('occ');
  U.uOcc.value = occTex;
  const covered = new Set(), OWN_LIGHT = 600;
  async function coverMore(id, d) {
    if (covered.has(id)) return; covered.add(id); const [x0, y0, x1, y1] = d.header.bounds, edge = 8, w = { ms: 0 };
    const theirs = PL.PLACES.filter(q => q.id !== id && q.ward && q.view.own).map(q => q.view.own), but = b => { const v = 2 * d.vertStart[d.ringStart[b]]; return theirs.some(([x, y]) => Math.hypot(d.xy[v] - x, d.xy[v + 1] - y) < OWN_LIGHT); };
    await fillCover(d, [x0, y0, x1, y1], placeTime, but);
    const n = Math.min(occN, Math.ceil(Math.max(x1 - x0, y1 - y0) / occPx) + 2 * edge), at = (v, c) => Math.max(0, Math.min(occN - n, Math.floor((v - c) / occPx) - edge)), i0 = at(x0, cx0), j0 = at(y0, cy0), g = occGrid(n, occPx, cx0 + i0 * occPx, cy0 + j0 * occPx);
    await runSteps(occSplatSteps(g, d, but), w, placeTime); await runSteps(occPackSteps(g, phone ? 2 : 4), w, placeTime); laid.push({ i0, j0, n, data: g.data }); const part = lay(laid.at(-1));
    if (patch) patch({ data: part, width: n, height: n }, occTex, i0, j0); else occTex.needsUpdate = true; if (wayOcc) wayOcc.on = -1;
  }
  let wayOcc = null; const WAY_STEPS = 6;
  async function coverWay(list) {
    const lo = [0, 1].map(i => Math.min(...list.map(d => d.header.bounds[i]))), hi = [2, 3].map(i => Math.max(...list.map(d => d.header.bounds[i]))), edge = 8, w = { ms: 0 }; for (const d of list) await fillCover(d, [...lo, ...hi], placeTime, null, true);
    const n = Math.min(occN, Math.ceil(Math.max(hi[0] - lo[0], hi[1] - lo[1]) / occPx) + 2 * edge), at = (v, c) => Math.max(0, Math.min(occN - n, Math.floor((v - c) / occPx) - edge)), i0 = at(lo[0], cx0), j0 = at(lo[1], cy0), g = occGrid(n, occPx, cx0 + i0 * occPx, cy0 + j0 * occPx);
    for (const d of list) await runSteps(occSplatSteps(g, d), w, placeTime); await runSteps(occPackSteps(g, 4), w, placeTime); wayOcc = { i0, j0, n, data: g.data, on: 0 };
  }
  function setWay(k, there = 1) {
    U.uWay.value = k; U.uLow.value = k > 0 ? 1 - there : 0; if (deckFall) deckFall.visible = k > 0.01 && U.uShadow.value > 0.5; if (!wayOcc) return; const s = Math.round(k * there * WAY_STEPS); if (s === wayOcc.on) return; wayOcc.on = s; const { i0, j0, n, data } = wayOcc, part = new Uint8Array(n * n * 4);
    for (let j = 0; j < n; j++) for (let i = 0, a = 4 * n * j, b = 4 * (occN * (j0 + j) + i0); i < 4 * n; i++, a++, b++) part[a] = data[a] > occData[b] ? occData[b] + ((data[a] - occData[b]) * s) / WAY_STEPS : occData[b];
    if (patch) return patch({ data: part, width: n, height: n }, occTex, i0, j0); const all = occData.slice(); for (let j = 0; j < n; j++) all.set(part.subarray(4 * n * j, 4 * n * (j + 1)), 4 * (occN * (j0 + j) + i0)); occTex.image.data = all; occTex.needsUpdate = true;
  }

  const opaque = { depthWrite: true, depthTest: true, side: THREE.DoubleSide }, FULL = `uniform vec4 uLens; uniform vec2 uRes; void main(){ gl_Position = vec4((uLens.xy + position.xy * (uLens.z + 3.0)) / uRes * 2.0 - 1.0, 1.0, 1.0); }`;
  const groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { ...U, uMasks: { value: masks }, uSoft: { value: softTex }, uBox: { value: new THREE.Vector4(BOXM.x0, BOXM.y0, BOXM.x1, BOXM.y1) }, uWater: { value: waterTex }, uPark: { value: parkTex }, uGBox: { value: new THREE.Vector4(...gBox) } },
    vertexShader: FULL, fragmentShader: FRAG + `const vec4 BEACH = vec4(${[...BEACH.u, ...BEACH.v].map(v => v.toFixed(1)).join(', ')});\n` + MOON_GLSL + RELIT_GROUND, blending: THREE.NoBlending, depthWrite: false, depthTest: true,
  }));
  groundMesh.frustumCulled = false; groundMesh.renderOrder = 5.425;
  root.add(groundMesh);

  const rib = { A: [], B: [], S: [], D: [] };
  const toLens = runs => (base.lens ? runs.map(r => r.flatMap((p, i) => { if (!i) return [p]; const q = r[i - 1], n = cutsFor([cam.pos], q[0], q[1], 0, p[0], p[1], 0); return Array.from({ length: n }, (_, k) => { const u = (k + 1) / n; return p.map((v, d) => (d < q.length ? q[d] + (v - q[d]) * u : v)); }); })) : runs);
  const overBridge = r => (isBridgeRun(r) ? cutRun(r, 40).map(p => (onBridge(...p) ? [...p, deckAt(...p) * VEX + 2] : p)) : r);
  const offDeck = p => !(Math.hypot(p[0] + 1225, p[1] + 2380) < 40 || Math.hypot(p[0] + 95, p[1] + 2790) < 20);
  const wetAt = (x, y) => { const n = GR.header.water.n, u = Math.floor((x - gBox[0]) / (gBox[2] - gBox[0]) * n), v = Math.floor((gBox[3] - y) / (gBox[3] - gBox[1]) * n); return u >= 0 && v >= 0 && u < n && v < n && GR.water[v * n + u] < 128; };
  const overWater = r => (!r.some(p => Math.hypot(p[0] - cam.pos[0], p[1] - cam.pos[1]) < 9000) ? r : (isBridgeRun(r) ? r : cutRun(r, 90)).map(p => (p.length < 3 && Math.hypot(p[0] - cam.pos[0], p[1] - cam.pos[1]) < 7000 && wetAt(...p) ? [...p, WAY * VEX + 2] : p)));
  ribbonArrays(toLens(layerRuns('motorway').map(r => (isBridgeRun(r) ? r : rounded(r, 60))).map(overBridge).map(overWater)), 14, [0.9, 9], 0.15, rib);
  ribbonArrays(toLens(layerRuns('trunk')), 1, [0.7, 7], 0.14, rib);
  ribbonArrays(toLens(layerRuns('primary')), 1, [0.6, 6], 0.11, rib);
  const rails = [], deep = []; { const R = layerRuns('lines'); for (const L of TOKYO_LINES) for (let r = L.runs[0]; r < L.runs[0] + L.runs[1]; r++) { const run = R[r], u = r === L.runs[0] ? UNDER[L.id] : null; if (!onSurface(L)) { deep.push(run); continue; } if (!u) { rails.push(run); continue; }
    const cum = cumulative(run), k = cum.at(-1) / (L.runM[0] || cum.at(-1)), [a, b] = u.map(v => Math.max(0, Math.min(cum.at(-1), v * k))), part = (s, e) => (e - s < 30 ? null : [pointAt(run, cum, s), ...run.filter((_, i) => cum[i] > s + 1 && cum[i] < e - 1), pointAt(run, cum, e)]);
    for (const [s, e, to] of [[0, a, rails], [a, b, deep], [b, cum.at(-1), rails]]) { const p = part(s, e); if (p) to.push(p); } } }
  const onMap = l => toLens(l.map(r => r.filter(offDeck)).filter(r => r.length > 1).map(r => rounded(r, 45))); ribbonArrays(onMap(rails), 10, [0.6, 5], 0.07, rib); ribbonArrays(onMap(deep), 10, [0.6, 5], -0.07, rib);
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.Float32BufferAttribute(rib.A, 3));
  rg.setAttribute('aB', new THREE.Float32BufferAttribute(rib.B, 3));
  rg.setAttribute('aS', new THREE.Float32BufferAttribute(rib.S, 4));
  rg.setAttribute('aD', new THREE.Float32BufferAttribute(rib.D, 2));
  const RIBBON = GLSL + `
      attribute vec3 aB; attribute vec4 aS; attribute vec2 aD; varying float vK, vT, vEdge, vHalf, vAl, vW, vTo, vNear, vPx, vDeck, vHigh; varying vec2 vG;
      void main(){
        vDeck = step(14.3, position.z); vHigh = step(13.0, position.z); vec3 A = position, B = aB;   // over the water, on a deck; an expressway up on its own
        #ifdef FALL
        if (vHigh * uWay * uSunK < 0.01 || uSun.z < 0.05) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } vec2 off = -uSun.xy / max(uSun.z, 0.12) / ${VEX.toFixed(2)}; A = vec3(A.xy + off * A.z, 0.4); B = vec3(B.xy + off * B.z, 0.4);   // its shadow on the ground
        #endif
        vG = mix(A.xy, B.xy, aS.x);   // where on the ground
        vec3 ca = camOf(A), cb = camOf(B);
        if (ca.z < NEAR_M || cb.z < NEAR_M) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        vec2 da = devOf(ca), db = devOf(cb), dir = db - da;
        float L = length(dir); dir = L > 1e-4 ? dir / L : vec2(1.0, 0.0);
        vec3 c = mix(ca, cb, aS.x); vec2 dv = mix(da, db, aS.x);
        float worldPx = aS.w * 2.5 * lensScale(c) * uLens.z, wTrue = max(worldPx, aS.z * uDpr);
        /* stage 3: never under LINE_FLOOR css px wide (a thinner line shimmered as the camera turned): the excess
           width is taken out in its light, so the line fades rather than narrows; the edge anti-aliased below */
        float line = 1.0 - step(5.5, aS.w); vNear = (1.0 - smoothstep(1300.0, 2300.0, c.z)) * max(1.0 - line, line * uWay) * (1.0 - step(20.0, position.z)); vPx = lensScale(c) * uLens.z;   // near the eye a main road lies there as wide as it is, and on a way a railway line too
        float wpx = clamp(wTrue, ${LINE_FLOOR.toFixed(2)} * uDpr, mix(7.0, 60.0, vNear) * uDpr);
        float hw = 0.5 * wpx + 0.75 * uDpr;
        dv += vec2(-dir.y, dir.x) * aS.y * hw;
        vAl = aD.x + aS.x * length(B.xy - A.xy); vW = aS.w; vK = aD.y > 0.0 ? aD.y : -aD.y * (1.0 - uWay); if (aD.y < 0.0) vNear = 0.0;   // (under the ground: not on a way)
        vT = length(c); vEdge = aS.y * hw; vHalf = 0.5 * wpx;   // the distance from the line's middle in device px, and its half width
        vK *= min(1.0, wTrue / wpx);                             // a line thinner than the floor fades instead
        /* far out a road that runs across the view lies edge on, a tenth as wide as it is long to the eye: its light goes down with
           it, or the plain's roads add up to one white line along the horizon */
        vec2 rw = normalize(B.xy - A.xy + 1e-4); vec3 pm = mix(A, B, aS.x) + vec3(-rw.y, rw.x, 0.0) * aS.w * 2.5;
        vTo = dot(rw, normalize(uCamPos.xy - pm.xy));   // how far the way along the run comes toward the eye (1), across the view (0), away (-1)
        vK *= mix(0.10, 1.0, smoothstep(0.05, 0.9, abs(dot(devOf(camOf(pm)) - mix(da, db, aS.x), vec2(-dir.y, dir.x))) / (aS.z * uDpr)));
        vK *= max(mix(0.0, 1.0, smoothstep(260.0, 1100.0, c.z)) + step(20.0, position.z), vNear * 0.8);   // up close a road is the ground's own street (the bridge keeps its own)
        vK *= mix(1.0, smoothstep(0.004, 0.02, occAt(pm.xy).z), smoothstep(uBare - 200.0, uBare + 1300.0, c.z));   // none on the bare plain past the wards' blocks (as the trains)
        vK *= 1.0 - laidAt(pm.xy) * vNear * max(step(position.z, 5.0), line);   // where streets are laid by rule the map's line lies beside the real one (an expressway is up on its own deck)
        vK *= limbCut(mix(A, B, aS.x)) * uLineK;         // round 2: none past the bent horizon (T7 dive: the lines come as the view comes down)
        gl_Position = clipAs(dv, c * (1.0 - 2.0 / c.z));
      }`;
  const ribbonMesh = new THREE.Mesh(rg, new THREE.ShaderMaterial({ uniforms: U, vertexShader: RIBBON, fragmentShader: FRAG + RELIT_ROAD, depthWrite: false, depthTest: true, ...premul }));
  ribbonMesh.frustumCulled = false; ribbonMesh.renderOrder = 5.43;
  root.add(ribbonMesh);
  const deckFall = phone ? null : new THREE.Mesh(rg, new THREE.ShaderMaterial({ uniforms: U, vertexShader: WAYS + '#define FALL 1\n' + RIBBON, fragmentShader: LATE.FRAG + SHADE + `varying float vK, vT, vEdge, vHalf, vNear, vPx; varying vec2 vG;
      void main(){ float soft = max(0.5 * uDpr, 0.8 * vPx), k = vNear * uWay * step(0.004, vK) * (1.0 - smoothstep(vHalf - soft, vHalf + soft, abs(vEdge))); if (k < 0.01) discard; gl_FragColor = vec4(mix(vec3(1.0), mix(shadeOf(vec3(vG, 0.4), 0.92, 0.0), vec3(1.0), airK(vT, 0.0)), k), 1.0); }`, ...shading(THREE) }));
  if (deckFall) { deckFall.frustumCulled = false; deckFall.renderOrder = 5.4257; deckFall.visible = false; }

  const bMat = new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: GLSL + `
      attribute vec4 aAux; attribute vec3 aUse; attribute float aHid;
      varying vec4 vB; varying vec2 vN; varying float vT; varying vec3 vP; varying vec3 vU; varying float vHid;
      const float FAM[16] = float[16](${FAMILY.map(v => v.toFixed(1)).join(', ')});
      void main(){
        /* r4 l2: a block a detailed model replaces: dissolved during the swap (the fragment), gone once it is over */
        vHid = aHid;
        if (aHid > 0.5 && (aHid < 1.5 ? uL2Fade > 0.999 : aHid < 2.5 ? uTwin > 0.999 : aHid > 3.5 || uTwin < 0.001)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        vec3 pw = vec3(position.xy * ${PACK.xy.toFixed(3)}, position.z * ${PACK.z.toFixed(3)});   // the 16-bit vertex (PACK)
        vec3 c = camOf(pw);
        float nq = aAux.w + 32768.0, nxq = floor(nq / 256.0 + 0.001);
        vN = vec2(nxq - 127.0, nq - nxq * 256.0 - 127.0) / 127.0;
        vB = vec4(aAux.x * ${PACK.u.toFixed(3)}, aAux.y * ${PACK.g.toFixed(3)}, (aAux.z + 32768.0) / 65536.0, dot(vN, vN) < 0.25 ? 1.0 : 0.0);
        vU = vec3(FAM[int(aUse.x + 0.5) & 15], 0.0, aUse.z * 2.0);   // z: the block's top (m above its ground)
        vU.y = aUse.y > 0.5 ? 2.4 + 0.25 * aUse.y : 0.0;          // the storey height (m), 0 when not given
        vT = length(c); vP = pw;
        gl_Position = clipOf(c);
      }`,
    fragmentShader: FRAG + CITY_GLSL + RELIT_CITY + L2_DITHER + `
      varying vec4 vB; varying vec2 vN; varying float vT; varying vec3 vP; varying vec3 vU; varying float vHid;
      /* round 4 c2: the blocks call the shared building light (CITY_GLSL): their wall coordinate is baked (vB.x) */
      void main(){
        if (l2Gone(vHid)) discard;   // r4 l2: the swap: each pixel this block's or its model's, never both
        if (limbCut(vP) < 0.5) discard;   // round 2: the planet's curve hides what lies past the horizon
        float h = vP.z / ${VEX.toFixed(3)} - vB.y;
        /* only the walls that face the level's standing eyes are built. A flight that looks at a house from the other side sees the inside of its far walls, and in place of nothing those are drawn, lit as the near ones would be */
        vec3 n3 = vB.w > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(gl_FrontFacing ? vN : -vN, 0.0);
        vec3 col, emit;
        cityShade(vP, n3, h, vB.z, vU.x, vU.z, vU.y, vB.x, col, emit);
        gl_FragColor = vec4(houseAir(relitSurface(vP, n3, h, vB.z, vU.z, col, emit), vP, vT), 1.0);
      }`,
    ...opaque,
  });
  const LIT = WAYS + bMat.fragmentShader;
  const depthTwin = (mat, frag) => new THREE.ShaderMaterial({ uniforms: mat.uniforms, vertexShader: mat.vertexShader, fragmentShader: FRAG + L2_DITHER + frag, colorWrite: false, ...opaque, side: mat.side, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });
  const bPre = depthTwin(bMat, 'varying vec3 vP; varying float vHid; void main(){ if (l2Gone(vHid) || limbCut(vP) < 0.5) discard; gl_FragColor = vec4(0.0); }');
  let tiled = null; const byTile = function (r) { if (tiled === null) { const gl = r.getContext(); let n = String(gl.getParameter(gl.RENDERER) || ''); if (/^webkit webgl$/i.test(n)) { const x = gl.getExtension('WEBGL_debug_renderer_info'); if (x) n = String(gl.getParameter(x.UNMASKED_RENDERER_WEBGL) || ''); } tiled = /\bapple\b/i.test(n) && !/software/i.test(n); } if (tiled) this.material.visible = false; };
  const twin = (mesh, mat) => { const t = new THREE.Mesh(mesh.geometry, mat); t.frustumCulled = false; t.renderOrder = 5.405; if (tiled) mat.visible = false; else t.onBeforeRender = byTile; mesh.add(t); };
  const avP = []; let avCount = 0;
  const avGeo = new THREE.BufferGeometry();
  const avMat = new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: GLSL + `
      attribute float aPh; varying float vA;
      void main(){
        vec3 c = camOf(position);
        float blink = uStill > 0.5 ? 1.0 : smoothstep(0.25, 0.75, 0.5 + 0.5 * sin(uClock * 2.4 + aPh * 6.2832));
        vA = blink * (1.0 - uDay) * (1.0 - fogOf(length(c)) * 0.85) * drawK(${v2(DRAW.windows)}) * limbCut(position);
        gl_PointSize = (c.z > NEAR_M && vA > 0.01) ? uDpr * clamp(12000.0 / c.z, 1.3, 2.6) * lensSwell(c) * RING_K : 0.0; vA *= mix(0.45, 1.0, (RING_K - 0.65) / 0.35);   // a small ring has as many towers: smaller and dimmer, or the skyline turns red
        gl_Position = clipOf(c * 0.995);
      }`,
    fragmentShader: FRAG + `
      varying float vA;
      void main(){
        vec2 p = gl_PointCoord * 2.0 - 1.0; float r2 = dot(p, p);
        float k = (exp(-r2 * 6.0) + 0.25 * exp(-r2 * 1.8)) * vA;
        if (k < 0.003) discard;
        gl_FragColor = vec4(vec3(1.0, 0.03, 0.015) * k * 3.2, 0.0);
      }`,
    depthWrite: false, depthTest: true, ...additive,
  });
  const avMesh = new THREE.Points(avGeo, avMat);
  avMesh.frustumCulled = false; avMesh.renderOrder = 5.445;
  root.add(avMesh);
  function aviationMesh(list) {
    const g = new THREE.BufferGeometry(), n = list.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(list, 3)); g.setAttribute('aPh', new THREE.Float32BufferAttribute(Array.from({ length: n }, (_, i) => ((i * 2654435761) % 1000) / 1000), 1));
    const m = new THREE.Points(g, avMat); m.frustumCulled = false; m.renderOrder = 5.445; return m;
  }
  function blockGeometry(BA, hid = new THREE.BufferAttribute(new Uint8Array(BA.P.length / 3), 1)) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(BA.P, 3)); g.setAttribute('aAux', new THREE.BufferAttribute(BA.X, 4)); g.setAttribute('aUse', new THREE.BufferAttribute(BA.U, 3)); g.setAttribute('aHid', hid);
    g.setIndex(new THREE.BufferAttribute(BA.I, 1)); return g;
  }
  function blockMesh(BA, made) {
    const hid = new THREE.BufferAttribute(new Uint8Array(BA.P.length / 3), 1), mesh = made(new THREE.Mesh(blockGeometry(BA, hid), bMat)), of = []; mesh.renderOrder = 5.41; twin(mesh, bPre); for (let b = 0; b < BA.vr0.length; b++) if (BA.vr1[b] > BA.vr0[b]) of.push(b);
    const part = { hid, of: Uint32Array.from(of), from: Uint32Array.from(of, b => BA.vr0[b]), to: Uint32Array.from(of, b => BA.vr1[b]), P: BA.P, X: BA.X, now: [] };
    return { mesh, part, bytes: BA.P.byteLength + BA.X.byteLength + BA.U.byteLength + BA.I.byteLength + BA.P.length / 3 + 12 * of.length, count: BA.stats.buildings, walls: BA.stats.walls, lamps: BA.aviation.length ? aviationMesh(BA.aviation) : null };
  }
  const openingOnly = [];
  function addAviation(list) {
    for (const v of list) avP.push(v);
    const n = avP.length / 3, ph = new Float32Array(n);
    for (let i = 0; i < n; i++) ph[i] = ((i * 2654435761) % 1000) / 1000;
    avGeo.setAttribute('position', new THREE.Float32BufferAttribute(avP, 3));
    avGeo.setAttribute('aPh', new THREE.Float32BufferAttribute(ph, 1));
    avGeo.computeBoundingSphere?.();
    avCount = n;
  }
  const parts = { a: { state: 'building', buildings: 0, vertices: 0 }, b: { state: phone ? 'skipped' : 'waiting', buildings: 0, vertices: 0 } };
  const blockParts = [null, null], swap = { sets: [], a: null, b: null };
  let l2Hide = null;
  function hideBlocks(p) {
    const bp = blockParts[p];
    if (!bp || !l2Hide || bp.done) return;
    const a = bp.hid.array;
    let k = 0;
    for (const bi of l2Hide[p]) if (bi < bp.vr0.length && bp.vr1[bi] > bp.vr0[bi]) { a.fill(1, bp.vr0[bi], bp.vr1[bi]); k++; }
    bp.hid.needsUpdate = true; bp.done = true;
    (l2S.hidden || (l2S.hidden = [0, 0]))[p] = k;
  }
  const addPart = (BA, key) => {
    const hid = new THREE.BufferAttribute(new Uint8Array(BA.P.length / 3), 1), g = blockGeometry(BA, hid);
    blockParts[key === 'a' ? 0 : 1] = { hid, vr0: BA.vr0, vr1: BA.vr1, now: [] };
    if (l2Hide) hideBlocks(key === 'a' ? 0 : 1);
    if (swap.sets.length) swapModels(swap.sets, swap.a, swap.b);
    addAviation(BA.aviation);
    const mesh = new THREE.Mesh(g, bMat);
    mesh.frustumCulled = false; mesh.renderOrder = 5.41; twin(mesh, bPre); openingOnly.push(mesh); mesh.visible = stand.id === 'bay' || !!fly;
    if (key === 'b' && prime) prime(mesh).then(() => { root.add(mesh); lateDrawn(); });
    else { root.add(mesh); if (key === 'b') lateDrawn(); }
    const s = BA.stats;
    Object.assign(parts[key], { state: 'landed', buildings: s.buildings, outView: s.outView, small: s.small, backWalls: s.backWalls, towers: s.towers, cut: s.cut, vertices: BA.P.length / 3, triangles: BA.I.length / 3, bytes: BA.P.byteLength + BA.X.byteLength + BA.I.byteLength });
  };
  const opening = base === OPENING, cams = opening ? reachCams(base, ...CULL.walk, REACH) : reachCams(base), size = opening ? (phone ? CULL.phoneLens : CULL.deskLens) : phone ? CULL.phone : CULL.desk;
  for (const c of cams) { c.bk = U.uBendK.value; c.fo = base.target; }
  const isTower = (d, b) => d.peak[b] > d.height[b] * TOWER.ratio && d.peak[b] > TOWER.min, topsOf = d => { const t = new Float32Array(d.n); for (let b = 0; b < d.n; b++) t[b] = isTower(d, b) ? d.peak[b] : d.height[b]; return t; };
  const eyes = cams.slice(0, 5).map(c => c.pos), fall = (x, y) => ((x - base.target[0]) ** 2 + (y - base.target[1]) ** 2) * bendK0 + ((x - eyes[0][0]) ** 2 + (y - eyes[0][1]) ** 2) / (2 * R_EARTH);
  async function inSight(d, keep, among = []) {
    const tops = topsOf(d), can = new Uint8Array(d.n), w = { ms: 0 };
    for (let b = 0, t0 = performance.now(); b < d.n; b++) { if ((b & 255) === 255 && performance.now() - t0 > budgetOf(timing)) { await yieldTo(timing); t0 = performance.now(); } if (keep(b) && buildingSeen(d, b, tops[b], cams, size) === 1) can[b] = 1; }
    const mine = blocksOf(d, tops, b => can[b] === 1); if (!base.lens) return { can, part: mine };
    const seen = (await runSteps(seenSteps(eyes, [...among, mine], { vex: VEX, fall }), w)).at(-1); (timing.seenMs || (timing.seenMs = [])).push(Math.round(w.ms));
    return { can: seen, part: mine };
  }
  const sightA = await inSight(A, b => !patched.drop.has(b)), bayHas = [sightA.can, null]; mark('sightA');
  addPart(await buildingArrays(THREE, A, b => sightA.can[b] === 1, timing, cams, size, true, undefined, ROUND), 'a');
  mark('buildA');

  const kit = makeKit();
  tokyoTower(kit); await pause();
  skytree(kit, { violet: Math.floor((Date.now() / 3600000 + 9) / 24) % 2 === 1 }); rainbowBridge(kit, { seven: cal.lamps ? sevenAt : null });
  fujiTV(kit); await pause();
  const roofs = opening ? await runSteps(rooftops(kit, A, b => sightA.can[b] === 1 && !isTower(A, b), cam.pos, phone ? { least: 2.4e-3 } : {}), { ms: 0 }) : 0;
  const groundAt = (name, x, y, out) => { const n = GR.header[name].n, u = Math.floor((x - gBox[0]) / (gBox[2] - gBox[0]) * n), v = Math.floor((gBox[3] - y) / (gBox[3] - gBox[1]) * n); return u < 0 || v < 0 || u >= n || v >= n ? out : GR[name][v * n + u]; };
  const shoreAt = (x, y, out = 0) => (groundAt('water', x, y, out) - 128) * 0.5;
  if (!phone) crossings(kit, (x, y) => shoreAt(x, y, 255), cam.pos);
  const kitCounts = kit.counts(); await pause();
  for (const m of kitMeshes(kit, { THREE, U, premul, FRAG, GLSL, VEX })) root.add(m);
  let trees = 0;
  if (cam.pos[2] < 1500) {
    const e = cam.pos, k = Math.min(1, 520 / Math.hypot(base.target[0] - e[0], base.target[1] - e[1])), spot = [e[0] + (base.target[0] - e[0]) * k, e[1] + (base.target[1] - e[1]) * k, 640];
    const near = [];
    for (let b = 0; b < A.n; b++) { const v0 = A.vertStart[A.ringStart[b]], v1 = A.vertStart[A.ringStart[b] + 1]; if (Math.hypot(A.xy[2 * v0] - spot[0], A.xy[2 * v0 + 1] - spot[1]) < 1750) near.push([v0, v1]); }
    const inside = (x, y) => near.some(([v0, v1]) => { let on = false; for (let v = v0, w = v1 - 1; v < v1; w = v++) { const ay = A.xy[2 * v + 1], by = A.xy[2 * w + 1]; if ((ay > y) !== (by > y) && x < ((A.xy[2 * w] - A.xy[2 * v]) * (y - ay)) / (by - ay) + A.xy[2 * v]) on = !on; } return on; });
    const list = treeSpots({ parkAt: (x, y) => (onBeach(x, y, shoreAt(x, y)) ? 0 : groundAt('park', x, y, 0) / 255), landAt: shoreAt, builtAt: inside }, spot);
    list.push(...roadTrees([...layerRuns('motorway'), ...layerRuns('trunk'), ...layerRuns('primary')], [spot[0], spot[1], phone ? 700 : 1500], (x, y) => shoreAt(x, y) > 6 && !inside(x, y)));
    trees = list.length / 5; if (trees) { const m = treeMesh(list, { THREE, U, premul, FRAG, GLSL, VEX }); openingOnly.push(m); root.add(m); }
  }

  const M3 = await (async () => {
    const it = buildMovers3({ phone });
    let t0 = performance.now(), r = it.next();
    while (!r.done) { if (performance.now() - t0 > budgetOf(timing)) { await yieldTo(timing); t0 = performance.now(); } r = it.next(); }
    return r.value;
  })();
  const path3 = new THREE.DataTexture(M3.tex, 1024, Math.max(1, M3.texRows), THREE.RGBAFormat, THREE.FloatType);
  Object.assign(path3, { flipY: false, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  path3.needsUpdate = true;
  const strip = new THREE.InstancedBufferGeometry();
  { const v = []; for (let j = 0; j < NC_MAX; j++) for (const [e, q] of [[0, -1], [1, -1], [1, 1], [0, -1], [1, 1], [0, 1]]) v.push(j, e, q); strip.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); }
  const ib3 = new THREE.InstancedInterleavedBuffer(M3.inst, INST_FLOATS);
  ['aI0', 'aI1', 'aI2', 'aI3'].forEach((k, i) => strip.setAttribute(k, new THREE.InterleavedBufferAttribute(ib3, 4, 4 * i)));
  strip.instanceCount = M3.inst.length / INST_FLOATS;
  const LIGHT_OF = `vec3 lightOf(){ return uAmb * 0.75 + uSunCol * uSunK * (max(uSun.z, 0.0) * 0.9 + 0.25); }`;
  const trainMesh = new THREE.Mesh(strip, new THREE.ShaderMaterial({
    uniforms: { ...U, uPath3: { value: path3 } },
    vertexShader: GLSL + `
      attribute vec4 aI0, aI1, aI2, aI3;   // [row, way, phase, still phase] [period, loop, cars, a car's share of the run] [rgb, 1 a colour of its own, 2 the Shinkansen] [width m, z (999: the path's own), least half width css px, hash]
      uniform sampler2D uPath3;
      varying vec4 vK, vI; varying vec3 vBody, vP; varying float vA, vT;
      const float N = 1024.0, ROWS = ${Math.max(1, M3.texRows).toFixed(1)};
      vec4 texel(float i, float row){ return texture2D(uPath3, vec2((i + 0.5) / N, (row + 0.5) / ROWS)); }
      vec4 pathAt(float row, float s){ float x = clamp(s, 0.0, 1.0) * (N - 1.0), i = floor(x); return mix(texel(i, row), texel(min(i + 1.0, N - 1.0), row), x - i); }
      vec4 timeAt(float row, float u){ float x = fract(u) * N, i = floor(x); vec4 a = texel(i, row), b = texel(mod(i + 1.0, N), row);
        if (i + 1.0 >= N) b.x += a.x > b.x + 0.5 ? 1.0 : 0.0;
        return mix(a, b, x - i); }
      void main(){
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        float j = position.x, e = position.y, side = position.z, cars = ceil(aI1.z * 0.5);
        if (j > cars - 0.5) return;
        float row = aI0.x, sg = aI0.y > 0.5 ? -1.0 : 1.0, loopL = aI1.y;
        vec4 tm = timeAt(2.0 * row + 1.0, uStill > 0.5 ? aI0.w : fract(aI0.z + sg * uClock / aI1.x));
        float a = tm.y * drawK(${v2(DRAW.movers)}) * uLineK; if (a < 0.003) return;
        vec3 H = pathAt(2.0 * row, loopL > 0.5 ? fract(tm.x) : clamp(tm.x, 0.0, 1.0)).xyz;
        float share = aI1.w * aI1.z / cars * mix(1.0, 1.55, smoothstep(2600.0, 4200.0, length(camOf(H))));
        float sa = tm.x - sg * j * share, sb = tm.x - sg * (j + 0.78) * share;   // a gap between cars
        sa = loopL > 0.5 ? fract(sa) : clamp(sa, 0.0, 1.0); sb = loopL > 0.5 ? fract(sb) : clamp(sb, 0.0, 1.0);
        vec3 A = pathAt(2.0 * row, sa).xyz, B = pathAt(2.0 * row, sb).xyz;
        if (aI3.y < 900.0) { A.z = aI3.y; B.z = aI3.y; } if (uWay > 0.004) { vec2 go = A.xy - B.xy; go /= max(length(go), 1e-3); A = A + vec3(-go.y, go.x, 0.0) * 1.9 * uWay; B = B + vec3(-go.y, go.x, 0.0) * 1.9 * uWay; }   // on a way one sees that each keeps to its own track, the left one. (Written out: with A.xy += the Mac's own OpenGL drew no train at all)
        if (length(A.xy - uOwn.xy) < uOwn.z) return;   // (Shibuya's own trains have bodies: tokyo-shibuya.mjs)
        a *= limbCut(A);
        vec3 ca = camOf(A), cb = camOf(B);
        a *= mix(1.0, smoothstep(0.004, 0.02, occAt(A.xy).z), smoothstep(uBare - 200.0, uBare + 1300.0, length(ca)));   // far off only where there is a city to run through: on the bare plain past the wards' blocks a set was a coloured bar
        if (a < 0.003 || ca.z < 120.0 || cb.z < 120.0) return;
        vec2 da = devOf(ca), db = devOf(cb), dd = db - da; float L = length(dd);
        vec2 dir = L > 1e-3 ? dd / L : vec2(1.0, 0.0), nrm = vec2(-dir.y, dir.x);
        float hw = max(mix(aI3.x, 3.0, uWay) * 0.5 * lensScale(ca) * uLens.z, aI3.z * uDpr * RING_K * mix(1.0, lensSwell(ca), 0.5)), pad = 0.75 * uDpr;
        vec2 dv = mix(da - dir * pad, db + dir * pad, e) + nrm * side * (hw + pad);
        vK = vec4(mix(-pad, L + pad, e), side * (hw + pad), hw, L);
        vI = vec4(j, cars, aI2.w, 0.0); vBody = aI2.rgb;
        vec3 c = mix(ca, cb, e);
        vT = length(c); vP = mix(A, B, e); vA = a * mix(1.0 - 0.9 * smoothstep(6000.0, 10500.0, vT), 1.0, uWin.w);   // by day a set ten kilometres off is not to be seen: drawn at its least width it would be a coloured line on the horizon
        gl_Position = clipAs(dv, c * (mix(0.998, 0.985, step(39.0, uNear)) - mix(2.0, 60.0, step(39.0, uNear)) / c.z));   // tested against a depth pulled forward: only near blocks hide a train; from a place that stands among houses hardly at all, or it shows through the station
      }`,
    fragmentShader: FRAG + LIGHT_OF + `
      varying vec4 vK, vI; varying vec3 vBody, vP; varying float vA, vT;
      void main(){
        float hw = vK.z, L = vK.w;
        float edge = clamp((hw + 0.5 * uDpr - abs(vK.y)) / uDpr, 0.0, 1.0);
        float ends = clamp(min(vK.x, L - vK.x) / uDpr + 0.5, 0.0, 1.0);
        float cov = edge * ends * vA;
        if (cov < 0.003) discard;
        float n = uWin.w, x = clamp(vK.x / max(L, 1e-3), 0.0, 1.0), acr = abs(vK.y) / max(hw, 1e-3);   // x: 0 at this car's front, 1 at its back
        /* by day a body with a band along it (the Shinkansen's blue on white, a line's own colour on steel): from afar the two run together */
        bool jr = vI.z > 1.5; float near = smoothstep(1.5, 3.0, hw / uDpr);
        vec3 body = jr ? mix(vBody, vec3(0.12, 0.30, 0.72), mix(0.18, step(0.3, acr) * step(acr, 0.62), near)) : vI.z > 0.5 ? mix(vec3(0.76, 0.78, 0.81), vBody, mix(0.55, step(acr, 0.55), near)) : vBody;
        if (uWay > 0.004) {   // from above a train is its roofs, pale grey, with the boxes of its coolers; the line's colour is on its sides. (Each car drawn here is two: a dark joint in its middle)
          float cool = step(abs(fract(x * 6.0) - 0.5), 0.27) * step(acr, 0.42) * smoothstep(2.0, 4.0, hw / uDpr), joint = 1.0 - smoothstep(0.004, 0.02, abs(x - 0.5)); vec3 roof = mix(mix(vec3(0.80, 0.81, 0.82), vec3(0.62, 0.63, 0.64), cool), vec3(0.20), joint * near);
          body = mix(body, mix(roof, mix(vBody, vec3(0.70), jr ? 0.6 : 0.0), mix(0.20, step(0.74, acr) * 0.85, near)), uWay); }
        vec3 dayC = body * lightOf() * mix(1.0, 0.5, smoothstep(0.5, 1.0, acr));   // a darker edge: the body reads against pale paving
        // by night: the windows lit along each car (their mean when a car is under 8 px), a white head, a red tail
        float win = mix(0.78, step(0.22, fract(x * 7.0)) * step(acr, 0.7), clamp(L / (8.0 * uDpr), 0.0, 1.0));
        vec3 emit = mix(vec3(1.0, 0.90, 0.74), vBody, vI.z > 0.5 && vI.z < 1.5 ? 0.32 : 0.06) * win * 1.9;
        float head = (1.0 - step(0.5, vI.x)) * (1.0 - smoothstep(0.0, max(0.14, 2.0 * uDpr / max(L, 1e-3)), x));
        float tail = step(vI.y - 1.5, vI.x) * smoothstep(1.0 - max(0.12, 1.6 * uDpr / max(L, 1e-3)), 1.0, x);
        emit = mix(emit, vec3(5.2, 5.0, 4.6), head); emit = mix(emit, vec3(4.6, 0.22, 0.12), tail);
        gl_FragColor = vec4((throughAir(lin(dayC), vP, vT) * (1.0 - n) + asLight(emit) * n * 1.8 * (1.0 - 0.6 * airK(vT, vP.z))) * cov, (1.0 - n) * cov);   // premultiplied: the body over the city by day, its light added by night (alpha 0 adds)
      }`,
    depthWrite: false, depthTest: true, side: THREE.DoubleSide, ...premul,
  }));
  trainMesh.frustumCulled = false; trainMesh.renderOrder = 5.44;

  const pcc = [0, 0, 0], paceFrom = eye => (x, y) => { const t = Math.min(1, Math.max(0, (Math.hypot(x - eye[0], y - eye[1]) - 2600) / 3600)); return NEAR_LAPSE + (TIME_K3 - NEAR_LAPSE) * t * t * (3 - 2 * t); }, pace = paceFrom([...cam.pos]);
  const carData = buildCars3({
    phone, pace, lift: (name, pts) => name === 'motorway' && isBridgeRun(pts), onLift: onBridge,
    keep: (x, y) => cams.some(c => { project(c, x, y, -((x - c.fo[0]) ** 2 + (y - c.fo[1]) ** 2) * c.bk, pcc); return pcc[2] > NEAR && pcc[2] < 30000 && Math.hypot(pcc[0], pcc[1]) < 1.04; }),
  });
  const carGeometry = data => {
    const g = new THREE.BufferGeometry(), b = new THREE.InterleavedBuffer(data, CAR_FLOATS); g.setAttribute('position', new THREE.InterleavedBufferAttribute(b, 3, 0));
    ['aSeg', 'aCar', 'aCar2'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(b, 4, 4 * i))); return g;
  };
  const carMesh = new THREE.Points(carGeometry(carData), new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: GLSL + LIGHT_OF + BRIDGE_GLSL + `
      attribute vec4 aSeg, aCar, aCar2;   // [a, b] [speed, phase, z, hash] [kind, length, 1 on the bridge]
      varying vec3 vC, vLamp; varying float vA, vN; varying vec2 vDir;
      void main(){
        gl_PointSize = 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        float kind = aCar2.x, Ls = aCar2.y, u = uStill > 0.5 ? aCar.y : fract(aCar.y + uClock * aCar.x);
        if (aCar.w > uTraffic * (kind < 0.5 ? 1.0 : kind < 1.5 ? 0.8 : 0.62)) return;
        vec2 along = normalize(aSeg.zw - aSeg.xy); vec3 P = vec3(mix(aSeg.xy, aSeg.zw, u), aCar.z); if (length(P.xy - uOwn.xy) < uOwn.z) return; if (aCar2.z > 0.5) P.z = bridgeZ(P.xy);
        if (kind > 0.5 && laidAt(P.xy) * (1.0 - smoothstep(1300.0, 2300.0, length(camOf(P)))) > aCar.w) return;   // (there the streets have their own: tokyo-streets.mjs)
        P.xy += vec2(-along.y, along.x) * (kind < 0.5 ? 17.0 : 12.0) * smoothstep(2600.0, 4600.0, length(camOf(P)));   // far off the two ways of a road lie a pixel apart: drawn wider, white and red stay two streams
        float a = smoothstep(0.0, 30.0, min(u, 1.0 - u) * Ls) * drawK(${v2(DRAW.movers)}) * uLineK; if (a < 0.01) return;
        a *= limbCut(P); vec3 c = camOf(P); a *= mix(1.0, smoothstep(0.004, 0.02, occAt(P.xy).z), smoothstep(uBare - 200.0, uBare + 1300.0, length(c))); if (a < 0.01 || c.z < 120.0) return;
        float h = fract(aCar.w * 7.13), T = length(c), away = step(0.0, dot(along, uCamF.xy));
        vec3 paint = h < 0.30 ? vec3(0.93) : h < 0.52 ? vec3(0.70, 0.72, 0.74) : h < 0.70 ? vec3(0.10, 0.10, 0.11) : h < 0.80 ? vec3(0.45) : h < 0.87 ? vec3(0.78, 0.12, 0.10) : h < 0.94 ? vec3(0.15, 0.27, 0.60) : vec3(0.95, 0.75, 0.15);
        vC = paint * lightOf(); vN = uWin.w;
        vLamp = away > 0.5 ? vec3(1.7, 0.10, 0.05) : vec3(1.9, 1.9, 2.0) * (kind < 0.5 ? 1.0 : 0.85);
        vLamp = mix(vLamp, vec3(1.8, 1.3, 0.8), uFall * uAmber);   // high in a fall by night white and red lie on one point and add up to the road's amber (looking straight down every car had counted as driving away, and the avenues came in red)
        vA = a * (1.0 - fogOf(T) * 0.85) * mix(1.0 - smoothstep(4500.0, 9000.0, T), 0.6, vN);
        vec2 at = devOf(c), dd = devOf(camOf(P + vec3(along * 16.0, 0.0))) - at; vDir = length(dd) > 1e-3 ? normalize(dd) : vec2(1.0, 0.0);
        gl_PointSize = uDpr * mix(4.6, mix(7.0, 3.6, aCar2.z), vN) * clamp(5200.0 / T, 0.72, 1.25) * RING_K * mix(1.0, lensSwell(c), 0.5);   // on the bridge by night no longer than its lamps are apart
        gl_PointSize = mix(gl_PointSize, clamp(9.0 * lensScale(c) * uLens.z, 1.9 * uDpr, max(gl_PointSize, 1.9 * uDpr)), uWay * (1.0 - 0.7 * vN));   // on a way hardly longer than a car is, or from two kilometres up each was as long as a house
        gl_Position = clipOf(c * (1.0 - 15.0 / c.z));
      }`,
    fragmentShader: FRAG + `
      varying vec3 vC, vLamp; varying float vA, vN; varying vec2 vDir;
      void main(){
        vec2 q = (gl_PointCoord - 0.5) * vec2(2.0, -2.0); float al = dot(q, vDir), ac = abs(dot(q, vec2(-vDir.y, vDir.x))), l = length(vec2(max(abs(al) - 0.38, 0.0), ac));
        float body = 1.0 - smoothstep(0.20, 0.34, l), rim = 1.0 - smoothstep(0.30, 0.46, l);   // a darker rim: a pale car still reads on pale paving
        float lamp = exp(-ac * ac * 30.0) * smoothstep(-0.98, 0.30, al) * (1.0 - smoothstep(0.42, 0.72, al));
        if (max(rim * (1.0 - vN), lamp * vN) * vA < 0.003) discard;
        gl_FragColor = vec4((mix(lin(vC) * 0.22, lin(vC), body) * rim * (1.0 - vN) + asLight(vLamp) * lamp * vN * 1.15) * vA, rim * (1.0 - vN) * vA);
      }`,
    depthWrite: false, depthTest: true, ...premul,
  }));
  carMesh.frustumCulled = false; carMesh.renderOrder = 5.435;
  root.add(carMesh); root.add(trainMesh); openingOnly.push(carMesh, avMesh);
  await pause();
  const boats = createBoats({ THREE, U, premul, FRAG, GLSL, VEX, phone }), sky = createSky({ THREE, U, premul, additive, FRAG, GLSL, phone });
  for (const m of [...boats.meshes, ...sky.meshes]) root.add(m);
  const rainMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: FULL.replace('1.0, 1.0); }', '-0.98, 1.0); }'),
    fragmentShader: FRAG + `
      uniform float uRain;
      void main(){
        vec2 q = (gl_FragCoord.xy - uLens.xy) / uDpr;
        float tt = uStill > 0.5 ? 0.0 : uClock;
        float r = 0.0;
        for (int k = 0; k < 2; k++) {
          float sc = k == 0 ? 1.0 : 1.9, sp = k == 0 ? 520.0 : 340.0;
          vec2 p = vec2(q.x * sc + q.y * 0.10 * sc, q.y * sc + tt * sp);
          float col = floor(p.x / 3.0), fx = fract(p.x / 3.0);
          float y = p.y / 46.0 + h2(vec2(col, float(k))) * 9.0, fy = fract(y);
          float on = step(1.0 - 0.20 * uRain, h2(vec2(col, floor(y) + float(k) * 7.0)));
          r += on * (1.0 - smoothstep(0.0, 0.22, abs(fx - 0.5))) * smoothstep(0.0, 0.25, fy) * (1.0 - smoothstep(0.55, 1.0, fy)) * (k == 0 ? 0.5 : 0.3);
        }
        vec3 rc = mix(uHor * 0.9, vec3(0.85, 0.9, 1.0), 0.5) * mix(0.5, 1.0, uDay) + vec3(0.12, 0.11, 0.10) * uWin.w * 0.6;   // round 3: a neutral mist (it had warmed the whole night deck)
        float mist = 0.05 * smoothstep(-0.2, 0.4, (gl_FragCoord.y - uLens.y) / uLens.z) * uRain;
        gl_FragColor = vec4(lin(rc) * (r * mix(0.62, 0.26, uDay) + mist * 0.8), mist * 0.6);   // against the night a drop needs more light to be seen at all
      }`,
    depthWrite: false, depthTest: true, ...premul,
  }));
  rainMesh.frustumCulled = false; rainMesh.renderOrder = 5.46;
  const snowMesh = new THREE.Mesh(rainMesh.geometry, new THREE.ShaderMaterial({
    uniforms: U, vertexShader: rainMesh.material.vertexShader,
    fragmentShader: FRAG + `
      void main(){
        vec2 q = (gl_FragCoord.xy - uLens.xy) / uDpr; float tt = uStill > 0.5 ? 0.0 : uClock, s = 0.0;
        for (int k = 0; k < 5; k++) {
          float fk = float(k), sc = 1.0 + fk * 0.55, cell = 46.0 / sc; vec2 p = q + vec2(sin(tt * 0.35 + fk * 1.7) * 14.0 + tt * (9.0 - fk), tt * (58.0 - fk * 8.0));
          vec2 id = floor(p / cell), f = (fract(p / cell) - 0.5) * cell, o = (vec2(h2(id + fk * 7.1), h2(id + 3.7 + fk * 3.3)) - 0.5) * cell * 0.8; float R = mix(2.3, 0.9, fk / 4.0);
          s += step(1.0 - 0.62 * uSnow, h2(id + 11.3 + fk)) * (1.0 - smoothstep(R * 0.4, R, length(f - o))) * mix(0.95, 0.5, fk / 4.0);
        }
        float a = min(s, 1.0) * mix(0.62, 0.85, uDay); if (a < 0.004) discard;
        gl_FragColor = vec4(lin(mix(vec3(0.62, 0.68, 0.80), vec3(0.96, 0.97, 1.0), uDay)) * a, a);
      }`,
    depthWrite: false, depthTest: true, ...premul,
  }));
  snowMesh.frustumCulled = false; snowMesh.renderOrder = 5.46; snowMesh.visible = false; root.add(snowMesh);
  rainMesh.visible = false;
  root.add(rainMesh);
  mark('scene');

  const labelsRoot = document.createElement('div');
  labelsRoot.className = 'scene-city-labels';
  labelsRoot.setAttribute('aria-hidden', 'true');
  Object.assign(labelsRoot.style, { position: 'fixed', inset: '0', pointerEvents: 'none', zIndex: 'var(--z-content)', overflow: 'hidden' });
  const sceneRoot = document.getElementById('scene-root');
  (sceneRoot?.parentNode || document.body).insertBefore(labelsRoot, sceneRoot ? sceneRoot.nextSibling : null);
  const mk = (tag, css) => { const e = document.createElement(tag); Object.assign(e.style, { position: 'absolute', left: '0', top: '0', opacity: '0', visibility: 'hidden', willChange: 'transform, opacity', pointerEvents: 'none', ...css }); labelsRoot.appendChild(e); return e; };
  const blocksBy = (x, y, r = 450) => { let k = 0; for (let b = 0; b < A.n; b++) { const v = 2 * A.vertStart[A.ringStart[b]]; if (Math.abs(A.xy[v] - x) < r && Math.abs(A.xy[v + 1] - y) < r) k++; } return k; };
  const names = C.names.filter(n => n.name !== 'HANEDA' && blocksBy(n.x, n.y) > 40);
  const labels = names.map(n => {
    const lead = mk('span', { width: '1px', height: '1px', background: '#dff6ff', transformOrigin: '0 50%' });
    const el = mk('div', {
      whiteSpace: 'nowrap', fontFamily: 'var(--font-display)', fontSize: 'var(--label-map)', lineHeight: '1', letterSpacing: '0.01em',
      fontVariantLigatures: 'none', color: '#e9f7ff', textShadow: '0 0 2px #02040a, 0 0 3px #02040a, 0 0 6px rgba(2, 4, 10, 0.9)',
    });
    el.dataset.cityLabel = n.name.toLowerCase();
    el.textContent = n.name.toLowerCase().replace(/(^|[ -])([a-z])/g, (m, a, b) => a + b.toUpperCase());
    return { ...n, el, lead, w: 0, h: 0, shown: false, box: null, leader: null, tx: '', ltx: '', op: '' };
  });
  const items = labels.map(() => ({ x: 0, y: 0, w: 0, h: 0, ok: true }));
  const groundY = labels.map(() => 0), NAME_LIFT = 250 * VEX;
  const lp = [0, 0, 0];
  let labelK = still ? 1 : 0, placedKey = '';
  const moonSize = at => {
    const m = U.uMoon.value, d = [m.x, m.y, m.z + U.uDipZ.value], on = v => v[0] * d[0] + v[1] * d[1] + v[2] * d[2], v = [on(cam.R), on(cam.U), on(cam.F)], l = Math.hypot(v[0], v[1]) || 1, w = m.w;
    return [[-v[1] / l, v[0] / l, 0], [-v[0] * v[2] / l, -v[1] * v[2] / l, l]].map(t => { const q = toRing(cam.f, cam.k || 0, v[0] + w * t[0], v[1] + w * t[1], v[2] + w * t[2], [0, 0, 0]); return Math.hypot(q[0] - at[0], q[1] - at[1]); });
  };
  const moonOn = () => { const m = U.uMoon.value, d = [m.x, m.y, m.z + U.uDipZ.value], on = v => v[0] * d[0] + v[1] * d[1] + v[2] * d[2]; return on(cam.F) < 0.05 ? null : toRing(cam.f, cam.k || 0, on(cam.R), on(cam.U), on(cam.F), [0, 0, 0]).slice(0, 2); };
  function placeLabels() {
    const L = globe.layout, k = fadeK * labelK * (dive ? dive.labels : fly ? fly.labels : stand.labels);
    if (k < 0.01) { for (const l of labels) if (l.op !== '0') { l.op = '0'; l.el.style.opacity = '0'; l.el.style.visibility = 'hidden'; l.lead.style.opacity = '0'; l.lead.style.visibility = 'hidden'; l.shown = false; } placedKey = ''; return; }
    const m = U.uMoonL.value.w > 0.02 ? moonOn() : null, mr = (STAND.radius * 1.25) * L.r, moonBox = m ? { x: L.cx + m[0] * L.r - mr, y: L.cy - m[1] * L.r - mr, w: 2 * mr, h: 2 * mr } : null;
    const key = `${m ? 'm' : ''}${L.cx.toFixed(1)},${L.cy.toFixed(1)},${L.r.toFixed(1)},${cam.F[0].toFixed(6)},${cam.F[1].toFixed(6)},${cam.F[2].toFixed(6)}`;
    if (key !== placedKey) {
      placedKey = key;
      for (const l of labels) if (!l.w) { l.w = l.el.offsetWidth; l.h = l.el.offsetHeight; }
      labels.forEach((l, i) => {
        { const ex = l.x - U.uFocus.value.x, ey = l.y - U.uFocus.value.y; project(cam, l.x, l.y, 30 - (ex * ex + ey * ey) * U.uBendK.value, lp); }
        const it = items[i];
        it.x = L.cx + lp[0] * L.r; it.y = L.cy - lp[1] * L.r; it.w = l.w; it.h = l.h;
        it.ok = placeSeen(cam.pos, l.x, l.y, U.uFocus.value, U.uBendK.value) && lp[2] > 0 && Math.hypot(lp[0], lp[1]) < 0.9 && (!phone || i < PHONE_NAMES);
        groundY[i] = it.y;
        { const ex2 = l.x - U.uFocus.value.x, ey2 = l.y - U.uFocus.value.y; project(cam, l.x, l.y, NAME_LIFT - (ex2 * ex2 + ey2 * ey2) * U.uBendK.value, lp); }
        if (lp[2] > 0) it.y = Math.min(it.y, L.cy - lp[1] * L.r);
      });
      const res = placeNames(items, { cx: L.cx, cy: L.cy, r: L.r }, { clear: moonBox ? [moonBox] : [] });
      labels.forEach((l, i) => { l.box = res[i]?.box || null; l.leader = res[i]?.leader || null; if (l.leader) l.leader.y0 = groundY[i] - 2; });
    }
    for (const l of labels) {
      const show = !!l.box;
      l.shown = show;
      const op = show ? String(+(0.82 * k).toFixed(3)) : '0';
      if (op !== l.op) {
        l.op = op; const vis = show ? 'visible' : 'hidden';
        l.el.style.opacity = op; l.el.style.visibility = vis;
        l.lead.style.opacity = show ? String(+(0.5 * k).toFixed(3)) : '0'; l.lead.style.visibility = vis;
      }
      if (!show) continue;
      const tx = `translate(${l.box.x.toFixed(1)}px, ${l.box.y.toFixed(1)}px)`;
      if (tx !== l.tx) { l.tx = tx; l.el.style.transform = tx; }
      const ld = l.leader, lx1 = ld.x1 ?? ld.lx, ang = (Math.atan2(ld.y1 - ld.y0, lx1 - ld.lx) * 180) / Math.PI, len = Math.max(1, Math.hypot(lx1 - ld.lx, ld.y1 - ld.y0));
      const s = `translate(${ld.lx.toFixed(1)}px, ${(ld.y0 - 0.5).toFixed(1)}px) rotate(${ang.toFixed(2)}deg) scaleX(${len.toFixed(1)})`;
      if (s !== l.ltx) { l.ltx = s; l.lead.style.transform = s; }
    }
  }

  let lowNow = null, lowCame = null, lowAsked = false; const lowComes = new Promise(go => { lowCame = go; }), readLow = (by = timing) => (lowAsked = true, loadCityAsync(URL_B, { slice: () => budgetOf(by), pause: () => { lowCame(); return yieldTo(by); } }).finally(() => lowCame()));
  const loadB = async () => {
    parts.b.state = 'loading';
    try {
      const Bd = await (lowNow = rawBP.then(raw => decodeCityAsync(raw, { slice: () => budgetOf(timing), pause: () => yieldTo(timing) })));
      rawBP = null; Bd.ground.fill(0);
      parts.b.state = 'building';
      while (dive && !quiet()) await new Promise(r => setTimeout(r, 150));
      await fillCover(Bd);
      await waitQuiet();
      timing.rest = waitQuiet;
      await makeOcc(Bd, true);
      const keep = b => { const v = Bd.vertStart[Bd.ringStart[b]]; return keepLow(Bd.xy[2 * v], Bd.xy[2 * v + 1], camBase, LOW.far); };
      const canB = (await inSight(Bd, keep, base.lens ? [sightA.part] : [])).can, BA = await buildingArrays(THREE, Bd, b => canB[b] === 1, timing, cams, size, true, undefined, ROUND); bayHas[1] = canB;
      timing.rest = null;
      await waitQuiet();
      parts.b.primedQuiet = quiet();
      addPart(BA, 'b');
      parts.b.file = Bd.n;
    } catch (e) { parts.b.state = 'failed'; parts.b.error = String(e).slice(0, 200); occRelease(occ); }
    finally { lowNow = null; }
  };
  const camBase = makeCamera(base);

  let l2Fade = 0, l2Meshes = [];
  const l2Mat = new THREE.ShaderMaterial({
    uniforms: { ...U, uL2D: { value: null } },
    vertexShader: GLSL + `
      attribute vec2 aBi;   // which building; its wall's own number (wallCounts)
      uniform highp sampler2D uL2D;
      flat out vec4 vD; flat out vec3 vG;
      varying vec3 vP, vL; varying float vT;
      void main(){
        int i = int(aBi.x + 0.5) * 2;
        if (uL2Fade < 0.001) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }   // the plain ones stand
        vec4 a = texelFetch(uL2D, ivec2(i % ${L2.texW}, i / ${L2.texW}), 0);
        vD = texelFetch(uL2D, ivec2((i + 1) % ${L2.texW}, (i + 1) / ${L2.texW}), 0);
        vec3 l = position * ${0.1.toFixed(3)};   // header.q steps about the building's centre and ground
        float zt = a.z + l.z;
        vec3 pw = vec3(a.xy + l.xy, position.z < 3.5 ? 0.0 : zt * ${VEX.toFixed(3)});
        vec3 c = camOf(pw);
        vG = vec3(a.zw, aBi.y / ${COUNT.steps.toFixed(1)} - ${COUNT.from.toFixed(1)}); vT = length(c); vP = pw; vL = vec3(l.xy, zt);
        gl_Position = clipOf(c);
      }`,
    fragmentShader: FRAG + CITY_GLSL + RELIT_CITY + L2_DITHER + `
      flat in vec4 vD; flat in vec3 vG;
      varying vec3 vP, vL; varying float vT;
      void main(){
        // the face's normal first (derivatives before any discard): true metres for the light, its side from the eye
        vec3 dE = bend(vP) - uCamPos; dE.z -= dot(dE.xy, dE.xy) / ${(2 * R_EARTH).toFixed(1)};
        vec3 nE = cross(dFdx(dE), dFdy(dE));
        vec3 n = normalize(cross(dFdx(vL), dFdy(vL)) + vec3(0.0, 0.0, 1e-9));
        if (dot(nE, dE) > 0.0) n = -n;
        if (l2Dither() >= uL2Fade) discard;   // the swap (see the blocks)
        if (limbCut(vP) < 0.5) discard;
        float h = vP.z / ${VEX.toFixed(3)} - vG.x;
        vec3 col, emit;
        gEave = abs(vG.y); gFront = vG.y < 0.0 ? gEave : 1e4;   // r4 c3: the model's main roof (rooftop structures over it; its crown under it)
        float along = cityWallU(vL, n); gSign = vG.z + along;   // along the wall from the building's own middle, and for its signs from the city's (wallCounts)
        cityShade(vP, n, h, vD.x, vD.y, vD.w, vD.z, along, col, emit);
        gl_FragColor = vec4(houseAir(relitSurface(vP, n, h, vD.x, vD.w, col, emit), vP, vT), 1.0);
      }`,
    ...opaque, side: THREE.FrontSide,
  });
  const l2Pre = depthTwin(l2Mat, 'varying vec3 vP; void main(){ if (l2Dither() >= uL2Fade || limbCut(vP) < 0.5) discard; gl_FragColor = vec4(0.0); }');
  if (lod2) {
    const g0 = new THREE.BufferGeometry();
    g0.setAttribute('position', new THREE.BufferAttribute(new Int16Array(3), 3));
    g0.setAttribute('aBi', new THREE.BufferAttribute(new Uint16Array(2), 2));
    g0.setDrawRange(0, 0);
    const m0 = new THREE.Mesh(g0, l2Mat); m0.frustumCulled = false; m0.renderOrder = 5.41;
    root.add(m0);
  }
  let l2Ready = null; if ((lod2 && !still) || (oneKind && !phone)) { l2Mat.vertexShader = WAYS + l2Mat.vertexShader; l2Mat.fragmentShader = WAYS + l2Mat.fragmentShader; }
  const readyL2 = () => (l2Ready ??= (async () => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Int16Array(9), 3)); g.setAttribute('aBi', new THREE.BufferAttribute(new Uint16Array(6), 2));
    for (const mat of tiled ? [l2Mat] : [l2Mat, l2Pre]) { const m = new THREE.Mesh(g, mat); m.frustumCulled = false; if (compile) await compile(m); if (prime) await prime(m); }
  })().catch(() => {}));
  const loadL2 = async () => {
    try {
      let raw = await l2RawP;
      l2RawP = null;
      await waitQuiet();
      l2S.state = 'decoding';
      const tm0 = performance.now(), sl = { maxSlice: 0, slices: 0 };
      let t0 = performance.now();
      const L = await decodeLod2Async(raw, { welded: true, slice: () => Math.min(L2.slice, budgetOf(timing)), pause: async () => { const dt = performance.now() - t0; sl.maxSlice = Math.max(sl.maxSlice, dt); sl.slices++; await yieldTo(timing); t0 = performance.now(); } });
      sl.maxSlice = Math.max(sl.maxSlice, performance.now() - t0);
      { const q = L.header.q; for (let b = 0; b < L.n; b++) { const g = L.ground[b], gq = Math.round(g / q); for (let v = L.posStart[b]; v < L.posStart[b + 1]; v++) L.W[3 * v + 2] -= gq; L.top[b] -= g; L.ground[b] = 0; } }
      raw = null; l2S.rawHeld = false;
      l2S.decodeMs = Math.round(performance.now() - tm0); l2S.decodeMaxStep = +sl.maxSlice.toFixed(1); l2S.decodeSlices = sl.slices;
      l2S.state = 'building';
      const tb0 = performance.now();
      const R = await buildLod2(L, A, timing, cams, size);
      l2S.buildMs = Math.round(performance.now() - tb0); l2S.buildWorkMs = R.workMs; l2S.buildMaxStep = R.maxStep;
      const tex = new THREE.DataTexture(R.data, L2.texW, R.rows, THREE.RGBAFormat, THREE.FloatType);
      Object.assign(tex, { flipY: false, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
      tex.needsUpdate = true;
      l2Mat.uniforms.uL2D.value = tex;
      let bytes = R.data.byteLength;
      for (const ch of R.chunks) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(ch.P, 3));
        g.setAttribute('aBi', new THREE.BufferAttribute(ch.Bi, 2));
        g.setIndex(new THREE.BufferAttribute(ch.I, 1));
        const mesh = new THREE.Mesh(g, l2Mat);
        mesh.frustumCulled = false; mesh.renderOrder = 5.41; twin(mesh, l2Pre);
        l2Meshes.push(mesh);
        bytes += ch.P.byteLength + ch.Bi.byteLength + ch.I.byteLength;
      }
      Object.assign(l2S, { buildings: R.stats.buildings, outView: R.stats.outView, small: R.stats.small, triangles: R.stats.triangles, backTris: R.stats.backTris, flipped: R.stats.flipped, eaved: R.stats.eaved, vertices: R.stats.vertices, chunks: R.chunks.length, gpuBytes: bytes, file: { buildings: L.n, triangles: L.nt } });
      if (prime) for (const m of l2Meshes) { await waitQuiet(); l2S.primedQuiet = l2S.primedQuiet !== false && quiet(); await prime(m); }
      l2Hide = R.hide;
      hideBlocks(0); hideBlocks(1);
      l2S.blockHideBytes = (parts.a.vertices || 0) + (parts.b.vertices || 0);
      for (const m of l2Meshes) root.add(m);
      U.uL2Fade.value = l2Fade = still || fadeK < 0.002 ? 1 : 0;
      l2S.state = 'ready'; l2S.readyMs = Math.round(performance.now() - l2T0);
      lateDrawn();
    } catch (e) {
      l2S.state = 'failed'; l2S.error = String(e).slice(0, 200);
      for (const m of l2Meshes) root.remove(m);
      l2Meshes = []; l2Fade = 0; U.uL2Fade.value = 0;
    }
  };

  const turn = { yaw: 0, pitch: 0 }, want = { yaw: 0, pitch: 0 }, sYaw = spring(0), sPitch = spring(0), aim = [0, 0], held = { on: false, d: [0, 0, 1], q: [0, 0] };
  const TURN_W = 7;
  const clampTo = ([a, b], v) => Math.min(b, Math.max(a, v));
  function turnFor(d, qx, qy) {
    aimAt(d, cam.f, cam.k, qx, qy, aim);
    want.yaw = clampTo(stand.reach.yaw, ((aim[0] - stand.view.heading - lastYaw + 540) % 360) - 180); want.pitch = clampTo(stand.reach.pitch, aim[1] - stand.view.tilt - lastPitch);
  }
  let lastYaw = 0, lastPitch = 0;
  const setCam = () => { U.uCamPos.value.fromArray(cam.pos); U.uCamF.value.fromArray(cam.F); U.uCamR.value.fromArray(cam.R); U.uCamU.value.fromArray(cam.U); };
  setCam();
  let clock = 0, nightK = 1, drawT = still ? 1e4 : 0, drawing = false, drawn = still, draws = 0;
  let idle = false, worked = 0;
  const lightWas = { x: NaN, y: NaN, z: NaN, hour: NaN, weather: '' };
  let lightRuns = 0, moon = null;
  function applyLight() {
    const s = globe.sun, live = look.time == null, hour = live ? hourJST(Date.now()) : look.time;
    const hourKey = live ? Math.floor(hour * 60) : -1 - hour;
    const sunOk = s && Number.isFinite(s.x);
    const W = lightWas;
    if (sunOk && s.x === W.x && s.y === W.y && s.z === W.z && hourKey === W.hour && look.weather === W.weather) return;
    W.x = sunOk ? s.x : NaN; W.y = sunOk ? s.y : NaN; W.z = sunOk ? s.z : NaN; W.hour = hourKey; W.weather = look.weather;
    lightRuns++;
    if (sunOk) sunLocal(s, sunV);
    else { sunV[0] = 0; sunV[1] = 0; sunV[2] = globe.tokyoIsNight() ? -0.5 : 0.5; }
    U.uSun.value.set(sunV[0], sunV[1], sunV[2]);
    relitLook(lightState(sunV, hour, look.weather, LS));
    U.uSunCol.value.fromArray(LS.sunCol); U.uZen.value.fromArray(LS.zen); U.uMid.value.fromArray(LS.mid); U.uHor.value.fromArray(LS.hor); U.uAmb.value.fromArray(LS.amb);
    U.uSunSide.value.fromArray(LS.sunside); U.uLimb.value.fromArray(LS.limb); U.uCloudLit.value.fromArray(LS.cloudLit);
    U.uCloud.value = LS.cloud; U.uCloudH.value = LS.cloudH; U.uCloudA.value = LS.cloudA; U.uDawn.value = LS.dawn;
    { const F = LS.cloudForm; U.uCloudM.value.set(F.m); U.uCloudTh.value = LS.cloudTh; U.uCloudS.value.set(F.soft, F.lean, ...F.top); }
    U.uWin.value.set(LS.win[0], LS.win[1], LS.win[2], LS.lamps);
    U.uLit.value.set(LS.pools, LS.winVis, 0, 0);
    U.uSunK.value = LS.sunK; U.uDay.value = LS.day; U.uTwi.value = LS.twi; U.uHazeK.value = LS.hazeK; U.uWet.value = LS.wet;
    U.uGlitter.value = LS.glitter; U.uOver.value = LS.over; U.uCityGlow.value = LS.cityGlow; U.uAmber.value = LS.amber; U.uTraffic.value = LS.traffic;
    nightK = LS.dark;
    { const m = look.moonDay === 'off' ? null : moonLook(momentOf(live ? null : hour, Date.now(), look.moonDay || null), LS); if (m) { U.uMoonL.value.set(...m.light, m.k); U.uMoonN.value.set(...m.north); U.uMoonC.value.set(...m.color); } else U.uMoonL.value.w = 0; moon = m; }
  }
  const freshLight = () => { if (idle || !LS.amb) applyLight(); };
  const skyAt = [0, 0, 0];
  function horizonY(turned = 0) {
    const { F, R, U: up } = cam, l = Math.hypot(F[0], F[1]) || 1, z = U.uDipZ.value, c = Math.sqrt(Math.max(0, 1 - z * z)), ct = Math.cos(turned), st = Math.sin(turned), x = (F[0] * ct + F[1] * st) / l * c, y = (F[1] * ct - F[0] * st) / l * c, ahead = x * F[0] + y * F[1] + z * F[2];
    return ahead < 0.1 ? 9 : toRing(cam.f, cam.k || 0, x * R[0] + y * R[1] + z * R[2], x * up[0] + y * up[1] + z * up[2], ahead, skyAt)[1];
  }
  function horizonBow() { const mid = horizonY(); if (mid > 2) return 0; const side = horizonY(0.6); return side > 2 ? 0 : (mid - side) / Math.max(skyAt[0] * skyAt[0], 0.01); }
  const sample = { s: 0, a: 1, dwell: false };
  const stats = {
    lines: TOKYO_LINES.length, trains: M3.stats.trains, cars: carData.length / CAR_FLOATS, landmarks: LANDMARKS, primary: C.stats.primary, kit: { ...kitCounts, roofs }, trees, patched: patched.out, timing, parts,
  };
  timing.firstMs = Math.round(Object.values(timing.steps).reduce((s, v) => s + v, 0));
  if (!phone) loadB();
  if (l2RawP) loadL2();
  const eyeOf = () => { const v = fly || stand.view, bendNow = () => (fly || stand).bendK; return { tilt: v.tilt, heading: v.heading, dist: v.dist, target: v.target, raise: v.raise || 0, half: v.half ?? Math.atan(1 / v.focal) * 180 / Math.PI, lens: v.lens || 0, bendK: bendNow(), bend: bendNow() > 0 ? 1 / (2 * bendNow()) : Infinity, near: v.near, own: v.own, bare: v.bare, rise: v.rise }; };
  const bayView = { ...base, raise: 0, half: base.half ?? Math.atan(1 / base.focal) * 180 / Math.PI, bend: 1 / (2 * bendK0) };
  const pairs = []; let placesP = null, tries = 0, stands = null, PL = null, placesFailed = false, standReach = { yaw: [0, 0], pitch: [0, 0] };
  const modules = n => Promise.all(n ? ['stand', 'places', 'fuji', 'whole', 'streets', 'shade'].map(m => import(`./tokyo-${m}.mjs?v=1&again=${n}`)) : [import('./tokyo-stand.mjs?v=1'), import('./tokyo-places.mjs?v=1'), import('./tokyo-fuji.mjs?v=2'), import('./tokyo-whole.mjs?v=1'), import('./tokyo-streets.mjs?v=1'), import('./tokyo-shade.mjs?v=1')]);
  const places = () => (placesP ??= modules(tries++).then(([S, P, F, H, R, D]) => {
    PL = P; WH = H; ST = R; SH = D; standReach = S.REACH; const own = m => { m.frustumCulled = false; return m; };
    stands = S.createStands({
      THREE, U, phone, A, GR, VEX, NEAR, TOWER, atBay: b => sightA.can[b] === 1, views: () => [bayView, ...PL.PLACES.map(p => p.view).filter(Boolean)], root, premul, ...LATE, patched: patched.drop, reachCams, keepLow, buildingSeen, topsOf, groundAt, shoreAt, walk: CULL.walk, budget: () => budgetOf(placeTime), run: async (it, set) => { const r = await runSteps(it, { ms: 0 }, placeTime); set.check(); return r; }, rest: async set => { await yieldTo(placeTime); set.check(); },
      loadLow: () => lowNow || readLow(placeTime),
      loadModels: async id => { const L = await decodeLod2Async(await byLine(fetchLod2Raw(URL_M[id][phone ? 1 : 0], 'high')), { welded: true, slice: () => Math.min(L2.slice, budgetOf(placeTime)), pause: () => yieldTo(placeTime) }); const q = L.header.q; for (let b = 0; b < L.n; b++) { const g = L.ground[b], gq = Math.round(g / q); for (let v = L.posStart[b]; v < L.posStart[b + 1]; v++) L.W[3 * v + 2] -= gq; L.top[b] -= g; L.ground[b] = 0; } return L; },
      loadWard: id => byLine(loadCityAsync(URL_W[id][phone ? 1 : 0], { slice: () => budgetOf(placeTime), pause: () => yieldTo(placeTime) })).then(d => { d.ground.fill(0); return d; }), cover: coverMore,
      async blocks(d, keep, eyes, size, set) {
        const BA = await buildingArrays(THREE, d, keep, placeTime, eyes, size, true, eyes); set.check(); return blockMesh(BA, own);
      },
      async wayWalls(d, file, has, eyes, ways, skip, set) {
        const bay = bayHas[file], round = (x, y) => Math.hypot(x - ROUND[0], y - ROUND[1]) < ROUND[2], bayEyes = cams.slice(0, 5), X = d.xy, eyesOn = new Map(), K = VEX / (WAY_WALL * Math.PI);
        const near = b => {
          const v0 = d.vertStart[d.ringStart[b]], v1 = d.vertStart[d.ringStart[b] + 1], x = X[2 * v0], y = X[2 * v0 + 1]; let r = 0; for (let v = v0 + 1; v < v1; v++) r = Math.max(r, (X[2 * v] - x) ** 2 + (X[2 * v + 1] - y) ** 2); r = Math.sqrt(r);
          let on = null; const a = 2 * r * Math.max(d.height[b], d.peak[b]) * K; for (const c of ways) { if (c.u > 0.5 && bay?.[b]) continue; const far = r + Math.sqrt(a) * c.f, dx = c.pos[0] - x, dy = c.pos[1] - y; if (dx * dx + dy * dy < far * far) (on ||= []).push(c); } if (on) eyesOn.set(b, on); return !!on;
        };
        const missing = (nx, ny, x, y, l, h, b) => {
          for (const c of eyesOn.get(b)) {
            const dx = c.pos[0] - x, dy = c.pos[1] - y, side = nx * dx + ny * dy; if (side <= 0) continue; const dz = c.pos[2] - h * VEX / 2, D = dx * dx + dy * dy + dz * dz, r = Math.sqrt(D); if (l * h * K * c.f * c.f * side < D * r) continue;
            const { R, U: u, F } = c, z = -(F[0] * dx + F[1] * dy + F[2] * dz); if (z <= 0 || c.f * Math.hypot(R[0] * dx + R[1] * dy + R[2] * dz, u[0] * dx + u[1] * dy + u[2] * dz) > 1.4 * (z + (r - z) * (c.k || 0))) continue;
            return !((has?.[b] && wallFaces(eyes, nx, ny, x, y)) || (bay?.[b] && (round(x, y) || wallFaces(bayEyes, nx, ny, x, y))));
          }
          return false;
        };
        const BA = await buildingArrays(THREE, d, b => (has?.[b] === 1 || bay?.[b] === 1) && !skip.some(s => s?.has(b)) && near(b), placeTime, eyes, size, true, eyes, null, missing); set.check(); return BA.I.length ? blockMesh(BA, own) : null;
      },
      async buildModels(L, eyes, size, set, more) {
        const R = await buildLod2(L, A, placeTime, eyes, size, more); set.check(); const tex = new THREE.DataTexture(R.data, L2.texW, R.rows, THREE.RGBAFormat, THREE.FloatType); Object.assign(tex, { flipY: false, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, needsUpdate: true });
        const pair = pairs.pop() || (() => { const mat = l2Mat.clone(), pre = l2Pre.clone(); mat.uniforms = pre.uniforms = { ...l2Mat.uniforms, uL2D: { value: null } }; return { mat, pre }; })(), { mat, pre } = pair; mat.uniforms.uL2D.value = tex; let bytes = R.data.byteLength;
        const meshes = R.chunks.map((ch, i) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(ch.P, 3)); g.setAttribute('aBi', new THREE.BufferAttribute(ch.Bi, 2)); g.setIndex(new THREE.BufferAttribute(ch.I, 1)); const m = own(new THREE.Mesh(g, mat)); m.renderOrder = 5.41; twin(m, pre); if (!i) Object.assign(m.userData, { textures: [tex], back: () => pairs.push(pair) }); bytes += ch.P.byteLength + ch.Bi.byteLength + ch.I.byteLength; return m; });
        return { meshes, bytes, hide: R.hide, stats: R.stats };
      },
      cars({ keep, eye }) { const data = buildCars3({ phone, keep, pace: paceFrom(eye), lift: (name, pts) => name === 'motorway' && isBridgeRun(pts), onLift: onBridge }); if (!data.length) return null; const m = own(new THREE.Points(carGeometry(data), carMesh.material)); m.renderOrder = 5.435; return { mesh: m, bytes: data.byteLength }; },
      fuji: () => F.fujiMesh({ THREE, U, premul, ...LATE, VEX, white: cal.fuji }), prime: prime || (async () => {}), compile,
      changed(s) { if (s?.state === 'ready') whole?.learn(standing([s])); late++; if (typeof redraw === 'function') { try { redraw(); } catch {  } } },
    });
    return stands;
  }));
  let heavy = 1, atWork = 0, away = false; const HEAVY = 4;
  function keepUp(dt, on) { const now = performance.now(), real = (now - atWork) / 1000; atWork = now; if (on && !away) heavy = Math.max(1, heavy * 0.8); away = on; if (on && dt > 1 / 46 && real > 0.7 * dt && real < 0.4 && (real < 1.3 * dt || dt > 0.049)) heavy = Math.min(HEAVY, heavy * 1.07); }
  const kinds = { p: null, on: false, done: false, since: 0, second: false, twins: [], text: new Map() }, SET_OUT = 2500, REST_S = 0.35, seenAt = [0, 0]; let restS = 0, movedAt = -1e9, patience = 8000, asked = false, told = false; globalThis.addEventListener?.('pointermove', () => { movedAt = performance.now(); }, { passive: true });
  const turning = () => [...[groundMesh, ribbonMesh, trainMesh, carMesh].map(m => m.material), bMat, ...['solid', 'strokes', 'trees'].map(k => kindOf(U, k)).filter(Boolean)];
  const atRest = async () => { while ((held.on || ((restS < REST_S || performance.now() - movedAt < 1000 * REST_S) && patience > 0)) && !asked && !fly) { if (!held.on) patience -= 50; await new Promise(r => setTimeout(r, 50)); } };
  const gently = async o => { await atRest(); if (!prime) return; if (asked && !told) { told = true; for (let i = 0, n = worked; i < 20 && worked - n < 3; i++) await new Promise(r => setTimeout(r, 10)); } const t0 = performance.now(), n = worked; await prime(o); if (performance.now() - t0 > 40) for (let i = 0; i < 60 && worked - n < 4 && !asked; i++) await new Promise(r => setTimeout(r, 20)); };
  const other = t => { let o = kinds.text.get(t); if (o === undefined) { o = t.startsWith(WAYS) ? t.slice(WAYS.length) : WAYS + t; kinds.text.set(t, o); kinds.text.set(o, t); } return o; };
  function drawsWay(second) { if (oneKind) second = true; if (kinds.second === second) return; kinds.second = second; for (const m of turning()) { m.vertexShader = other(m.vertexShader); m.fragmentShader = other(m.fragmentShader); m.needsUpdate = true; } }
  const secondKind = () => (kinds.p ??= (async () => {
    const all = turning(), of = new Map(); root.traverse(o => { if (all.includes(o.material) && !of.has(o.material)) of.set(o.material, o); });
    for (const [m, o] of of) {
      const u = m.uniforms; m.uniforms = {}; const t = m.clone(); t.uniforms = m.uniforms = u; t.vertexShader = other(m.vertexShader); t.fragmentShader = other(m.fragmentShader);
      const q = o.isPoints ? new THREE.Points(o.geometry, t) : new THREE.Mesh(o.geometry, t); q.frustumCulled = false; kinds.twins.push(q);
    }
    if (compile) await Promise.all(kinds.twins.map(q => compile(q)));
    for (const q of kinds.twins.sort((a, b) => a.material.fragmentShader.length - b.material.fragmentShader.length)) { await waitQuiet(); await gently(q); }
    if (l2Ready) await l2Ready; await waitQuiet(); kinds.on = true;
  })().catch(() => {}).finally(() => { kinds.done = true; comeLater(); }));
  const offstage = new Set(), hang = m => { if (offstage.delete(m)) root.add(m); };
  const comeLater = async () => { for (const m of [...offstage]) { if (compile) await compile(m); for (let i = 0; i < 600 && offstage.has(m) && (fly || dive || held.on || restS < REST_S || performance.now() - movedAt < 1000 * REST_S); i++) await new Promise(r => setTimeout(r, 100)); if (offstage.has(m)) { await prime?.(m); hang(m); } } };
  if (!phone && !still && !oneKind && prime) { freshLight(); for (const m of [...(/rain|snow/.test(look.weather) ? [] : [rainMesh, snowMesh]), ...(U.uDay.value > 0.995 ? [avMesh] : [])]) { root.remove(m); offstage.add(m); } }
  if (oneKind) { drawsWay(true); kinds.on = kinds.done = true; kinds.p = Promise.resolve(); }
  const AHEAD_S = 1.2, COME_S = 0.9, comes = { whole: { k: 1 }, streets: { k: 1 } }; let ahead = false, calm = 0;
  const bayIn = () => /landed|failed/.test(parts.b?.state) && /off|ready|failed/.test(l2S.state), spare = () => { const c = globalThis.navigator?.connection; return U.uShadow.value < 0.5 || Boolean(c && (c.saveData || /2g/.test(c.effectiveType || ''))); };
  function getAhead(dt) {
    if (ahead || phone || still || fly || dive || !drawn) return; calm += Math.min(dt, 0.1); if (!spare()) secondKind();
    if (calm < AHEAD_S || !bayIn()) return; ahead = true; if (spare()) comeLater(); else places().then(wholeCity, () => { placesP = null; });
  }
  function coming(o, there, going, dt) { if (there && !o.there) o.k = going && o.going ? 0 : 1; else o.k = Math.min(1, o.k + dt / COME_S); o.there = there; o.going = going; return o.k * o.k * (3 - 2 * o.k); }
  const stood = [...makeCamera(base).pos]; let whole = null, WH = null, streets = null, ST = null, shade = null, SH = null, files = null; const wardAt = new Map(), wardKey = (d, b) => { const v = 2 * d.vertStart[d.ringStart[b]]; return `${d.xy[v]},${d.xy[v + 1]},${d.height[b]}`; };
  Object.defineProperty(timing, 'way', { enumerable: true, get: () => ({ whole: whole?.debug() ?? null, streets: streets?.debug() ?? null, shade: shade?.debug() ?? null, heavy: +heavy.toFixed(2) }) });
  function wholeCity() {
    if (phone || still || !stands) return; if (!whole) { whole = WH.createWhole({ THREE, U, ...LATE, VEX, PACK, TOWER, FAMILY, lit: LIT, root, run: it => runSteps(it, { ms: 0 }, placeTime), rest: () => yieldTo(placeTime), prime: gently, compile, wet: (x, y) => wetAt(x, y), ways: [...layerRuns('motorway'), ...layerRuns('trunk'), ...layerRuns('primary')], tracks: rails, maps: { uMasks: { value: masks }, uBox: { value: new THREE.Vector4(BOXM.x0, BOXM.y0, BOXM.x1, BOXM.y1) }, uWater: { value: waterTex }, uPark: { value: parkTex }, uGBox: { value: new THREE.Vector4(...gBox) } } }); }
    streets ??= ST.createStreets({ THREE, U, ...LATE, VEX, premul, root, prime: gently, compile, rest: () => yieldTo(placeTime), park: parkTex, water: waterTex, box: gBox, places: PL.PLACES }); streets.want(() => lineFree().then(() => fetchLod2Raw(URL_STREETS, 'auto')));
    const all = () => (files ??= (async () => {
      await lineFree(); const ward = u => loadCityAsync(u, { slice: () => budgetOf(placeTime), pause: () => yieldTo(placeTime) }).then(d => { d.ground.fill(0); return d; }), [B, W, R] = await Promise.all([stands.low(), ward(URL_W.shibuya[0]), ward(URL_REST)]);
      for (const [f, d] of [[2, W], [3, R]]) for (let b = 0; b < d.n; b++) { if ((b & 4095) === 4095) await yieldTo(placeTime); wardAt.set(wardKey(d, b), [f, b]); }
      if (!wayOcc) await coverWay([W, R]);
      return [{ d: A }, { d: B, low: true }, { d: W }, { d: R }];
    })().catch(e => { files = null; throw e; }));
    if (!whole.ready()) whole.mark(() => standing(swap.sets)); const first = !files, city = whole.want(all); shade ??= SH.createShade({ THREE, U, VEX: 1, TOWER, areas: ST.AREAS, run: it => runSteps(it, { ms: 0 }, placeTime) });
    const shaded = city.then(async () => { if (!deckFall || deckFall.userData.warm) return; deckFall.userData.warm = true; if (compile) await compile(deckFall); await gently(deckFall); root.add(deckFall); }).then(() => shade.want(all));
    if (first) shaded.then(() => { files = null; }, () => { files = null; });
  }
  const bayFaces = (nx, ny, x, y) => Math.hypot(x - ROUND[0], y - ROUND[1]) < ROUND[2] || wallFaces(bayEyes, nx, ny, x, y), bayEyes = cams.slice(0, 5);
  function standing(sets) {
    const l = [[0, patched.drop, WH.STANDS]]; bayHas.forEach((h, f) => { if (h) l.push([f, h, bayFaces]); });
    for (const s of sets) {
      if (s.hide) l.push([0, s.hide[0], WH.MODEL], [1, s.hide[1], WH.MODEL]); l.push([0, s.under, WH.STANDS]); const faces = s.faces ??= (nx, ny, x, y) => wallFaces(s.eyes, nx, ny, x, y); for (const p of s.parts) if (p.file < 2) l.push([p.file, p.of, faces]);
      if (s.ward) { s.wardOf ??= (() => { const o = [[], []]; for (const k of s.ward.keys()) { const at = wardAt.get(k); if (at) o[at[0] - 2].push(at[1]); } return o; })(); l.push([2, s.wardOf[0], faces], [3, s.wardOf[1], faces]); }
    }
    return l;
  }
  function showSets(ids, a = null, b = null) {
    const way = ids.includes('bay'), sets = ids.map(id => stands?.get(id)).filter(s => s?.state === 'ready'), of = id => sets.find(s => s.id === id && s.ward) || null; for (const m of openingOnly) m.visible = way;
    if (stands) for (const s of PL.PLACES.map(p => stands.get(p.id))) if (s) { s.group.visible = sets.includes(s); for (const m of s.way) m.visible = way; } swapModels(sets, of(a), b !== a ? of(b) : null); if (way) { whole?.mark(() => standing(sets)); streets?.keep(sets.map(s => s.id)); }
  }
  const shared = (s, other) => { let l = s.shared.get(other); if (!l) { l = Object.assign([], { twin: [], both: new Map() }); for (const [k, h] of s.ward) if (other.ward.has(k)) { l.push(h); l.twin.push(other.ward.get(k)); } s.shared.set(other, l); } return l; };
  const bothHave = (l, p, other) => {
    let out = l.both.get(p); if (out) return out; l.both.set(p, out = []); const Q = [], D = [], theirs = other.parts.filter(o => o.file > 1);
    const outBy = (a, i, q) => { const n = q + 32768, nx = Math.floor(n / 256) - 127; return (nx * a.P[3 * i] + (n - (nx + 127) * 256 - 127) * a.P[3 * i + 1]) / 127; }, known = (q, d, by) => { for (let w = 0; w < Q.length; w++) if (Q[w] === q && Math.abs(D[w] - d) < by) return true; return false; };
    for (let k = 0; k < l.length; k++) {
      const r = rangeOf(p, l[k]); if (!r) continue; Q.length = D.length = 0; let first = -1;
      for (const o of theirs) { const t = rangeOf(o, l.twin[k]); if (t) for (let i = t[0]; i < t[1]; i++) { const q = o.X[4 * i + 3], d = outBy(o, i, q); if (!known(q, d, 2)) { Q.push(q); D.push(d); } } }
      for (let i = r[0]; i <= r[1]; i++) { const on = i < r[1] && known(p.X[4 * i + 3], outBy(p, i, p.X[4 * i + 3]), 3); if (on && first < 0) first = i; else if (!on && first >= 0) { out.push(first, i); first = -1; } }
    }
    return out;
  };
  const rangeOf = (p, h) => { if (p.vr0) return h < p.vr0.length && p.vr1[h] > p.vr0[h] ? [p.vr0[h], p.vr1[h]] : null; let i = 0, j = p.of.length; while (i < j) { const m = (i + j) >> 1; if (p.of[m] < h) i = m + 1; else j = m; } return p.of[i] === h ? [p.from[i], p.to[i]] : null; };
  function swapModels(sets, a = null, b = null) {
    Object.assign(swap, { sets, a, b }); const shown = sets.filter(s => s.hide);
    const twins = s => (s === a ? (b ? [[shared(a, b), 2, b]] : []) : s === b ? (a ? [[shared(b, a), 3, a]] : []) : s.ward ? [a, b].filter(Boolean).map(o => [shared(s, o), 4, o]) : []);
    for (const [file, part, own] of [...blockParts.map((p, f) => [f, p, null]), ...sets.flatMap(s => s.parts.map(p => [p.file, p, s]))]) {
      if (!part) continue; const now = file < 2 ? shown.filter(s => s !== own).map(s => [s.hide[file], 1]) : twins(own); if (now.length === part.now.length && now.every(([l, v], i) => l === part.now[i][0] && v === part.now[i][1])) continue;
      const put = (l, v, o) => { if (o) { const c = bothHave(l, part, o); for (let i = 0; i < c.length; i += 2) part.hid.array.fill(v, c[i], c[i + 1]); } else for (const h of l) { const r = rangeOf(part, h); if (r) part.hid.array.fill(v, r[0], r[1]); } }; for (const [l] of part.now) put(l, 0); for (const [l, v, o] of now) put(l, v, o); part.now = now; part.hid.needsUpdate = true;
    }
    U.uL2Fade.value = shown.length ? 1 : 0;
  }
  const followAt = id => { const v = id === 'bay' ? null : PL?.placeOf(id)?.view; return v ? Math.min(1, 700 / v.dist + 0.25) : 1; };
  return {
    mesh: root, stats, camera: base, labelsRoot, parts: () => parts,
    setFade(a) { fadeK = a; root.visible = a > 0.002; if (!root.visible) this.letGo(true); },
    fade: () => fadeK,
    setScale() {}, scale: () => 1,
    update(dt) {
      const shown = fadeK > 0.002;
      const waits = typeof holdDraw === 'function' && holdDraw();
      if (!drawn && !drawing && !waits && fadeK > 0.05) { drawing = true; draws++; }
      if (drawing) { drawT += dt; if (drawT >= DRAW_S) { drawing = false; drawn = true; drawT = 1e4; } }
      U.uDraw.value = drawT;
      if (l2Meshes.length) {
        l2Fade = still || !shown ? 1 : Math.min(1, l2Fade + dt / L2.fade);
        U.uL2Fade.value = l2Fade * l2Fade * (3 - 2 * l2Fade);
      }
      if (drawn && !still) labelK = Math.min(1, labelK + dt / 0.6);
      if (!shown && !dive) {
        if (!idle) { idle = true; placeLabels(); }
        return;
      }
      idle = false; worked++;
      const fk = dive ? dive.follow : fly ? fly.follow : stand.follow;
      const yaw = follow ? follow.outYaw * FOLLOW_K[0] * fk : 0, pitch = follow ? -follow.outPitch * FOLLOW_K[1] * fk : 0;
      lastYaw = yaw; lastPitch = pitch;
      if (held.on) { turnFor(held.d, held.q[0], held.q[1]); springSet(sYaw, want.yaw); springSet(sPitch, want.pitch); }
      else if (still || !dt) { springSet(sYaw, want.yaw); springSet(sPitch, want.pitch); }
      else { springStep(sYaw, want.yaw, TURN_W, dt); springLand(sYaw, want.yaw, 1e-3, TURN_W); springStep(sPitch, want.pitch, TURN_W, dt); springLand(sPitch, want.pitch, 1e-3, TURN_W); }
      turn.yaw = sYaw.x * fk; turn.pitch = sPitch.x * fk;
      makeCamera(eyeView(), yaw, pitch, cam, turn); setCam();
      U.uFocal.value = cam.f; U.uLensK.value = cam.k; U.uMoon.value.w = STAND.radius / cam.f; 
      { const v = fly || stand.view, off = dive ? Math.min(1, Math.max(0, (dive.dist / v.dist - 1) / 4)) : 0, o = v.own; U.uNear.value = (v.near || NEAR) + (NEAR - (v.near || NEAR)) * off; U.uBare.value = (v.bare || BARE) + (BARE - (v.bare || BARE)) * off; U.uOwn.value.set(o ? o[0] : 0, o ? o[1] : 0, o ? o[2] : -1); }
      U.uFocus.value.set(eyeView().target[0], eyeView().target[1]); U.uBendK.value = bendNow();
      if (!fly && !dive) for (let i = 0; i < 3; i++) stood[i] = cam.pos[i]; if (whole) keepUp(dt, Boolean(fly || dive));
      if (follow) { restS = Math.abs(follow.outYaw - seenAt[0]) + Math.abs(follow.outPitch - seenAt[1]) > 2e-4 ? 0 : restS + dt; seenAt[0] = follow.outYaw; seenAt[1] = follow.outPitch; } else restS += dt;
      getAhead(dt); const going = Boolean(fly || dive) && kinds.on, cw = coming(comes.whole, Boolean(whole?.ready()), going, dt), cs = coming(comes.streets, Boolean(streets?.ready()), going, dt);
      if (stands) { const on = going && Boolean(whole?.ready()) && cw > 0.98; for (const s of stands.all()) for (const m of s.far) m.visible = on; }
      {
        const k = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, off = Math.hypot(cam.pos[0] - stood[0], cam.pos[1] - stood[1], cam.pos[2] - stood[2]);
        const high = dive && (stand.id !== 'bay' || whole?.ready()) ? k(15000, 7000, cam.pos[2]) : 0;
        const e = !going ? 0 : fly ? Math.min(k(0, 0.1, fly.u), k(1, 0.9, fly.u)) : high * k(0, Math.min(420, 0.5 * stand.view.dist), off), paint = !going ? 0 : fly ? Math.min(k(0, 0.36, fly.u), k(1, 0.64, fly.u)) : high * k(0, 2400, off);
        drawsWay(e > 0 || paint > 0); U.uPaint.value = paint; U.uPale.value = paint * U.uAmber.value; setWay(e, whole?.ready() ? cw : 0); streets?.show(e * cs); shade?.look(sunV, e, going); const r = whole?.aim(cam, going, { bk: bendNow(), fo: eyeView().target, px: WH.WHOLE.pxAt + (WH.WHOLE.px * heavy - WH.WHOLE.pxAt) * e }, cw); U.uWhole.value.set(r ? r[0] : -2, r ? r[1] : -1); U.uBare.value += (Math.max(U.uBare.value, 9000) - U.uBare.value) * U.uWay.value;
      }
      if (!still && shown) { clock += dt; U.uClock.value = clock; }
      applyLight();
      U.uDipZ.value = horizonDipZ(cam.pos, cam.F, U.uFocus.value, U.uBendK.value);
      boats.update({ cam, clock, still }); sky.update({ cam, clock, still, dt: !still && shown ? dt : 0 });
      placeLabels();
    },
    finish() {
      drawing = false; drawn = true; drawT = 1e4; U.uDraw.value = drawT; labelK = 1;
      if (l2Meshes.length) { l2Fade = 1; U.uL2Fade.value = 1; }
    },
    diveTones() {
      freshLight();
      if (!LS.amb) return null;
      const { land, roof, sea } = relitTones(LS, sunV[2]), day = LS.day;
      const airK = (0.55 + 0.45 * day) * (1 - 0.5 * LS.over);
      return { land, roof, sea, air: LS.limb.map(v => v * airK), sun: [sunV[0], sunV[1], sunV[2], day], lamps: [LS.lamps * (1 - 0.55 * day), 1 - day, relitGrade(LS).film], amber: LS.amber ?? 0 };
    },
    setDive(d) {
      if (!dive !== !d && !fly && stand.id !== 'bay') showSets(d ? [stand.id, 'bay'] : [stand.id]);
      const v = fly || stand.view; dive = d ? { ...(PL && (fly || stand.id !== 'bay') ? PL.climb(v, d) : d), focal: fitLens(d.half, d.lens) } : null;
      if (d) { U.uDiveMask.value.set(d.mask[0], d.mask[1], d.mask[2], d.mask[3]); U.uFogT.value = d.fogT; U.uRoofK.value = U.uFall.value = d.roofK; U.uLineK.value = d.lineK ?? 1; U.uDiveBall.value = d.ball ?? 0; U.uDiveOpen.value = d.open ?? 0; }
      else { U.uDiveMask.value.set(0, 0, 1e9, 2e9); U.uFogT.value = 1e9; U.uRoofK.value = U.uFall.value = 0; U.uLineK.value = 1; U.uDiveBall.value = 0; U.uDiveOpen.value = 0; }
    },
    dive: () => (dive ? { lens: +(dive.lens ?? 0).toFixed(3), tilt: +dive.tilt.toFixed(2), heading: +dive.heading.toFixed(2), dist: Math.round(dive.dist), focal: +dive.focal.toFixed(3), bendR: Math.round(1 / (2 * dive.bendK + 1 / R_EARTH)), mask: dive.mask.map(v => Math.round(v)), roofK: +dive.roofK.toFixed(3) } : null),
    diveBase: () => { const v = eyeOf(); return { ...v, target: v.target.slice(), centre: [(gBox[0] + gBox[2]) / 2, (gBox[1] + gBox[3]) / 2] }; },
    listOpened() { if (!still) secondKind(); if (!lod2 && !still) readyL2(); places().then(wholeCity, () => {}); },
    want(id, also = null) {
      const ask = S => { const p = PL.placeOf(id); if (p?.view) S.want(p, [stand.id, fly?.to, fly?.from, ...(fly?.along || []), also]); }; placesFailed = false; if (!still) { asked = true; secondKind(); }
      if (stands) { ask(stands); wholeCity(); }
      else places().then(S => { ask(S); wholeCity(); }, () => { placesP = null; placesFailed = true; lateDrawn(); });
    },
    setsOut: () => still || kinds.done || performance.now() - (kinds.since ||= performance.now()) > SET_OUT,
    wayReady: () => phone || still || placesFailed || Boolean(whole?.settled() && streets?.settled()),
    ready: id => (id === 'bay' ? true : placesFailed ? null : (s => (!s ? false : s.state === 'ready' ? true : s.state === 'failed' ? null : false))(stands?.get(id))),
    viewOf: id => (id !== 'bay' && PL?.placeOf(id)?.view) || bayView,
    eye: () => eyeOf(),
    setFly(v, { u, to }) {
      const from = fly?.from ?? stand.id, lab = id => (id === 'bay' || id === 'city' ? 1 : 0), sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
      const shown = this.ready(to) === true; if (!fly) { held.on = false; want.yaw = want.pitch = 0; }
      if (stands) for (const p of PL.PLACES) { const s = stands.get(p.id); if (s?.early) s.early.visible = p.id === to && !shown; }
      if (!fly || fly.to !== to || fly.shown !== shown) {
        const on = fly && fly.to === to, was = !fly ? { follow: stand.follow, labels: lab(stand.id), roofs: 0, models: U.uL2Fade.value, along: [] } : on ? fly.was : { follow: fly.follow, labels: fly.labels, roofs: U.uRoofK.value / 0.85, models: U.uL2Fade.value, along: fly.shown ? [fly.to] : fly.along };
        const first = !fly ? from : !on && fly.shown && U.uTwin.value > 0.5 ? fly.to : fly.first;
        showSets([from, ...was.along, ...(shown ? [to] : []), 'bay'], first, to); fly = { shown, first, was, along: was.along };
      }
      Object.assign(fly, v, { from, to, u, follow: fly.was.follow * sm(0.35, 0, u) + followAt(to) * sm(0.8, 1, u), labels: Math.max(fly.was.labels * sm(0.22, 0, u), lab(to) * sm(0.86, 1, u)) });
      { const near = PL?.placeOf(to)?.models ? 1 : 0; U.uL2Fade.value = fly.was.models + (near - fly.was.models) * (near ? sm(0.15, 0.4, u) : sm(0.6, 0.85, u)); U.uTwin.value = sm(0.35, 0.65, u); }
      if (!dive) U.uRoofK.value = 0.85 * Math.max(fly.was.roofs, sm(0.10, 0.34, u)) * sm(0.92, 0.66, u);
    },
    land(id) {
      const v = this.viewOf(id); fly = null; this.letGo(true); U.uRoofK.value = U.uTwin.value = 0;
      stand = id === 'bay' ? { id, view: base, bendK: bendK0, reach: base === OPENING ? REACH : { yaw: [0, 0], pitch: [0, 0] }, labels: 1, follow: 1 } : { id, view: v, bendK: Number.isFinite(v.bend) ? 1 / (2 * v.bend) : 0, reach: standReach, labels: id === 'city' ? 1 : 0, follow: followAt(id) };
      showSets(id === 'bay' ? ['bay'] : [id]); stands?.keepOnly([id]);
    },
    stand: () => stand.id, flying: () => (fly ? { from: fly.from, to: fly.to, u: +fly.u.toFixed(3), shown: fly.shown } : null), sets: () => stands?.debug() ?? [],
    forgetPlaces() { if (stand.id !== 'bay' || fly) this.land('bay'); stands?.forget(); whole?.forget(); streets?.forget(); shade?.forget(); files = null; ahead = false; calm = 0; U.uPaint.value = 0; setWay(0); U.uWhole.value.set(-2, -1); },
    streets: () => streets?.debug() ?? null, shade: () => shade?.debug() ?? null, heavy: () => heavy, whole: () => whole?.debug() ?? null, wholeLook: () => whole?.look() ?? null,
    grab(qx, qy) { if (fly) return true;
      held.on = true; held.q[0] = qx; held.q[1] = qy; rayOf(cam, qx, qy, held.d); return stand.reach.yaw[1] > 0; },
    drag(qx, qy) { if (!held.on) return this.grab(qx, qy); held.q[0] = qx; held.q[1] = qy; return true; },
    push(dx, dy) { if (fly) return true; const c = makeCamera(stand.view, lastYaw, lastPitch, undefined, want); turnFor([c.F[0], c.F[1], c.F[2]], dx, dy); return stand.reach.yaw[1] > 0; },
    look(qx, qy) { if (fly) return true; turnFor(rayOf(cam, qx, qy), 0, 0); return stand.reach.yaw[1] > 0; },
    letGo(home = false) { if (held.on && !home) turnFor(held.d, held.q[0], held.q[1]); held.on = false; if (home) { want.yaw = want.pitch = turn.yaw = turn.pitch = 0; springSet(sYaw, 0); springSet(sPitch, 0); } },
    turned: () => ({ yaw: +turn.yaw.toFixed(3), pitch: +turn.pitch.toFixed(3), held: held.on }),
    pick(qx, qy) {
      const d = rayOf(cam, qx, qy), t = bentHit(cam.pos, d, U.uFocus.value, U.uBendK.value);
      return Number.isFinite(t) ? { lat: ORIGIN.lat + (cam.pos[1] + d[1] * t) / MY, lon: ORIGIN.lon + (cam.pos[0] + d[0] * t) / MX } : null;
    },
    spot(lon, lat, z, out) { const [x, y] = ground(lon, lat), F = U.uFocus.value; project(cam, x, y, z * VEX - ((x - F.x) ** 2 + (y - F.y) ** 2) * U.uBendK.value, out); out[3] = placeSeen(cam.pos, x, y, F, U.uBendK.value) ? 1 : 0; return out; },
    stamp: () => `${lightRuns}.${late}.${U.uL2Fade.value.toFixed(2)}.${drawn}`,
    setPlain(v) { U.uShadow.value = v || phone ? 0 : 1; },
    grade: () => { freshLight(); const at = U.uMoonL.value.w > 0.02 ? moonOn() : null; return Object.assign(relitGrade(LS), { horizon: horizonY(), bow: horizonBow(), moon: at && [at[0], at[1], ...moonSize(at)], moonK: at ? Math.min(1, U.uMoonL.value.w * 4) : 0 }); }, raining: () => LS.wet > 0 || U.uRain.value > 0 || U.uSnow.value > 0,
    setRain(k) { U.uRain.value = k; rainMesh.visible = k > 0.002; if (rainMesh.visible) hang(rainMesh); },
    calendar: cal, weathers: now => weathersOf(cal, now),
    setSnow(k) { U.uSnow.value = k; snowMesh.visible = k > 0.002; if (snowMesh.visible) hang(snowMesh); },
    viewKey() { const r = U.uLens.value.z * cam.f, k = r / 1800; return [...cam.F.map(v => v * r), ...cam.U.map(v => v * r), ...cam.pos.map(v => v * k), cam.f * 500, cam.k * 500]; },
    setLook({ time = null, weather = look.weather } = {}) { look.time = time; look.weather = weather; },
    progress: () => (drawn ? 1 : Math.min(1, drawT / DRAW_S)),
    drawing: () => drawing, draws: () => draws, clock: () => U.uClock.value,
    trains(n = 6) {
      const out = [], I = M3.inst;
      for (let o = 0; o < I.length && out.length < n; o += INST_FLOATS) {
        const row = M3.rows[I[o]], dir = I[o + 1], ph = I[o + 2], su = I[o + 3];
        const u = U.uStill.value > 0.5 ? su : (((ph + (dir > 0.5 ? -1 : 1) * U.uClock.value / row.period) % 1) + 1) % 1;
        trainAt(row.tt, u * row.period, sample);
        out.push({ line: row.id, dir, s: +sample.s.toFixed(1), dwell: !!sample.dwell, cars: I[o + 6] });
      }
      return out;
    },
    movers: () => ({ trains: M3.stats.trains, ...boats.counts, ...sky.counts, cars: stats.cars, lines: M3.stats.lines, timeK: TIME_K3, traffic: +U.uTraffic.value.toFixed(3), moving: !still && U.uClock.value > 0 }),
    light: () => (freshLight(), { el: +(LS.el ?? 0).toFixed(2), day: +(LS.day ?? 0).toFixed(3), dark: +(LS.dark ?? 0).toFixed(3), twi: +(LS.twi ?? 0).toFixed(3), over: LS.over ?? 0, wet: LS.wet ?? 0, snow: U.uSnow.value, lamps: +(LS.lamps ?? 0).toFixed(3), rainMesh: rainMesh.visible, shadows: U.uShadow.value > 0.5, win: (LS.win || []).map(v => +v.toFixed(3)), bendK: U.uBendK.value, updates: worked, runs: lightRuns }),
    labels: () => labels.map(l => ({ name: l.name, shown: l.shown, box: l.shown ? [Math.round(l.box.x), Math.round(l.box.y), Math.round(l.box.w), Math.round(l.box.h)] : null, at: l.shown ? [+l.leader.lx.toFixed(1), +l.leader.y0.toFixed(1), +(l.leader.x1 ?? l.leader.lx).toFixed(1), +l.leader.y1.toFixed(1)] : null })),
    phone: () => phone,
    night: () => (freshLight(), +nightK.toFixed(3)),
    moon: () => (freshLight(), moon && { at: moonOn()?.map(v => +v.toFixed(3)) ?? null, lit: +moon.lit.toFixed(3), alt: +moon.alt.toFixed(1), k: +moon.k.toFixed(3), stand: [U.uMoon.value.x, U.uMoon.value.y, U.uMoon.value.z].map(v => +v.toFixed(4)) }),
    lod2: () => ({ ...l2S, fade: +U.uL2Fade.value.toFixed(3), blockHideBytes: l2S.state === 'off' ? 0 : (parts.a.vertices || 0) + (parts.b.vertices || 0) }),
  };
}
