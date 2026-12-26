/* The TOKYO level: the city itself inside the ring, seen from over Odaiba with the Rainbow Bridge in front, through a true
 * fisheye lens 90 degrees across (the owner's pick of 2026-12-24; tokyo-lens.mjs, OPENING below), on the designed gentle bend
 * (the ground falls away about a little planet of 60 km: one uniform, uBendK; tokyo-light.mjs BENDS). The debug views are in
 * CAMS3D, the level's view until then among them (`city`), each with its own fitted camera.
 *
 * What it draws: the true ground and water (data/tokyo-ground.bin.gz, tools/build-tokyo-ground.mjs: OpenStreetMap's
 * water outlines and coast as a signed distance; open land in the city green); the buildings, Project PLATEAU's LOD1
 * solids for eight wards baked by tools/build-tokyo-city.mjs into two files (data/tokyo-city-a.bin.gz: every block of
 * 14 m and over, first and alone on a phone; data/tokyo-city-b.bin.gz: the rest, on the desktop, after), coloured by
 * their use with a window grid from their storeys, shadows marched over their height field toward the Sun (desktop),
 * red aviation lights on the tallest roofs; for a view that stands near them (MODELS_NEAR) the detailed models about Tokyo
 * Station (data/tokyo-lod2.bin.gz), swapped in with a dissolve;
 * 出典：国土交通省 PLATEAUウェブサイト（https://www.mlit.go.jp/plateau/）を加工して作成 (SOURCES.md).
 * By hand: Tokyo Tower, the Skytree and the Rainbow Bridge (tokyo-landmarks.mjs, tokyo-kit.mjs), and the trees near the eye.
 * The light is one (time, weather) state (tokyo-light.mjs; the Sun is the globe's), worked out in linear light
 * (tokyo-relight.mjs) on the level's own film (tokyo-film.mjs), with clouds on the curved sky. What moves: trains and cars
 * (tokyo-movers.mjs), boats (tokyo-boats.mjs), what flies (tokyo-sky.mjs); the time control's state comes in through setLook.
 * From tokyo.mjs it takes the flat map's pure parts: the camera maths, the runs of data/tokyo-map.mjs (OpenStreetMap,
 * ODbL), the ground's masks and the names' anchors (buildCitySteps), the names' placement.
 *
 * Frames: the level's flat map (metres, x east, y north, z up), the ground falling away with the Earth's curve,
 * heights drawn VEX times their true size so the skyline reads at a ring of 560 px. Everything writes and tests the film's
 * own depth. What should glow is authored above 1.0 (linear): the film's bloom lifts it.
 *
 * Built in slices (no main-thread task over about 15 ms of this module's own work, measured in stats.timing; larger
 * slices only on a software rasteriser, sliceBudget); the picture comes up from its lights once a page load (DRAW_S);
 * under reduced motion it is simply there and the trains stand at stations. No allocation per frame, except the
 * names' placement when the camera has turned (throttled). */
import {
  makeCamera, lookFrom, fitFocal, project, layerRuns, buildCitySteps, hexRGB, R_EARTH, FOLLOW_K, BOXM, ground, PHONE_NAMES, trainAt, placeNames, aimAt, MX, MY, ORIGIN,
} from './tokyo.mjs?v=3';
import { spring, springStep, springLand, springSet } from './spring.mjs?v=1';
import { LENS_GLSL, LENS_CUT, cutsFor, fitLens, rayOf, toRing } from './tokyo-lens.mjs?v=1';
import { RELIT, RELIT_CITY, RELIT_GROUND, RELIT_ROAD, relitLook, relitGrade, relitTones } from './tokyo-relight.mjs?v=2';
import { patchCity, tokyoTower, skytree, rainbowBridge, crossings, BRIDGE_GLSL, WAY, deckAt, onBridge, cutRun, isBridgeRun } from './tokyo-landmarks.mjs?v=2';
import { makeKit, kitMeshes, treeSpots, treeMesh } from './tokyo-kit.mjs?v=2';
import { blocksOf, seenSteps } from './tokyo-seen.mjs?v=1';
import { BEACH, fujiTV, onBeach, rooftops, roadTrees } from './tokyo-near.mjs?v=2';
import { createBoats } from './tokyo-boats.mjs?v=1';
import { createSky } from './tokyo-sky.mjs?v=2';
import { TOKYO_LINES } from './data/tokyo-map.mjs?v=1';
import { decodeCityAsync, loadCityAsync } from './data/tokyo-city.mjs?v=2';
import { TOKYO, latLonToXYZ } from './data/places.mjs?v=2';
import { lightState, hourJST, BENDS, BEND } from './tokyo-light.mjs?v=4';
import { buildMovers3, buildCars3, INST_FLOATS, NC_MAX, CAR_FLOATS, TIME_K3 } from './tokyo-movers.mjs?v=4';
import { decodeLod2Async } from './data/tokyo-lod2.mjs?v=1';

export const URL_G = new URL('./data/tokyo-ground.bin.gz?v=1', import.meta.url).href;
/* r4 l2: PLATEAU's DETAILED models (LOD2) for 1,800 m about Tokyo Station (data/tokyo-lod2.mjs; tools/build-tokyo-lod2.mjs),
   on the desktop only, and only for a view that stands near them: fetched beside the first file, decoded and built in slices
   once the level has landed, then swapped in for the blocks they replace (see buildLod2 and l2Mat). The opening view does not
   ask for them: from Odaiba they are 5 to 8 km off, where a set-back is a pixel (measured, 2026-12-24: 0.04 % of the ring's pixels differ at noon,
   0.10 % at night). */
export const URL_L2 = new URL('./data/tokyo-lod2.bin.gz?v=1', import.meta.url).href;
/** How near an eye has to stand to them (m, from Tokyo Station) for the detailed models to be fetched. */
export const MODELS_NEAR = 5200;
/** L2: the swap's cross-fade (s), the data texture's width (texels; two a building), the facing cull's margin (cos). */
export const L2 = { fade: 0.45, texW: 2048, faceMargin: 0.14, slice: 9 };   // slice: ms of work between pauses (the level's own budget when smaller)
/** The detailed models' file, or the low buildings', fetched and gunzipped (the decode is the level's, in slices): the raw bytes. */
export async function fetchLod2Raw(url = URL_L2) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`tokyo-lod2: ${res.status}`);
  return new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
/** The ground file (tools/build-tokyo-ground.mjs): { header, water (n x n bytes), park (n x n bytes) }. */
export async function loadGround(url = URL_G) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`tokyo-ground: ${res.status}`);
  const raw = new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  if (String.fromCharCode(raw[0], raw[1], raw[2], raw[3]) !== 'TKG1') throw new Error('tokyo-ground: bad magic');
  const hl = raw[4] | (raw[5] << 8) | (raw[6] << 16) | (raw[7] << 24);
  const header = JSON.parse(new TextDecoder().decode(raw.subarray(8, 8 + hl))), body = 8 + hl, s = header.streams;
  return { header, water: raw.subarray(body + s.water[0], body + s.water[0] + s.water[1]), park: raw.subarray(body + s.park[0], body + s.park[0] + s.park[1]) };
}
/** The facade families by use (the city files' USES): 0 unknown, 1 office, 2 shops and commercial, 3 housing,
    4 public (government, schools and hospitals), 5 works (transport, warehouses, factories, utilities). */
export const FAMILY = [0, 1, 2, 2, 2, 3, 3, 2, 2, 3, 4, 4, 5, 5, 5, 0];
export const AVIATION_M = 120;   // round 2: only the tallest roofs carry a red light (was 60 m: too many)
export const GLASS_M = 60;
/** The ray from p toward direction (dx, dy, dz) against the bent ground: [t of the first hit or Infinity]. */
export function bentHit(p, d, focus, k) {
  const ex = p[0] - focus.x, ey = p[1] - focus.y;
  const A = (d[0] * d[0] + d[1] * d[1]) * (k + 1 / (2 * R_EARTH)), B = 2 * k * (ex * d[0] + ey * d[1]) + d[2], C = k * (ex * ex + ey * ey) + p[2];
  const D = B * B - 4 * A * C;
  return B < 0 && D > 0 ? 2 * C / (-B + Math.sqrt(D)) : Infinity;
}
/** sin of the bent horizon's elevation seen from p looking along the heading of F (negative: under the horizontal). */
const dipRay = [0, 0, 0];   // inspection T8: the search's ray, one array (it had made 30 a frame)
export function horizonDipZ(p, F, focus, k) {
  const l = Math.hypot(F[0], F[1]) || 1, fx = F[0] / l, fy = F[1] / l, d = dipRay;
  let lo = -Math.PI / 2 + 0.01, hi = 0.2;   // lo hits the ground, hi misses
  for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; d[0] = fx * Math.cos(m); d[1] = fy * Math.cos(m); d[2] = Math.sin(m); if (bentHit(p, d, focus, k) < Infinity) lo = m; else hi = m; }
  return Math.sin(hi);
}        // round 2: only blocks over this are glass towers; below, warm concrete, cream, brick, stone
/** How high over the ground (drawn metres) something at a place may stand and still count as the place itself: two storeys. */
export const PLACE_SEEN = 12;
/** Is a place on the plain at (x, y) seen from p over the bent ground? It is when what stands two storeys high there would be. By height and not
    by the metres of ground in front of it: near the horizon the line of sight grazes the ground, and 600 m of it hide less than a metre. Ueno and
    Shinjuku stand just there, ten kilometres off: by the metres of ground their names came and went as the eye followed the pointer. */
export function placeSeen(p, x, y, focus, k) {
  const dx = x - p[0], dy = y - p[1], dz = PLACE_SEEN - ((x - focus.x) ** 2 + (y - focus.y) ** 2) * k - (dx * dx + dy * dy) / (2 * R_EARTH) - p[2], l = Math.hypot(dx, dy, dz);
  return bentHit(p, [dx / l, dy / l, dz / l], focus, k) >= l - 12;
}
/** The designed bend's constant 1 / (2 Rb) for a name (tokyo-light.mjs BENDS; the level's is gentle); 0 = flat. One
    uniform (uBendK), so the Japan level can animate it later. */
export const BEND_K = name => { const R = BENDS[name] ?? BENDS[BEND]; return R > 0 ? 1 / (2 * R) : 0; };
/** The commercial hubs (lon, lat): signs larger and more coloured around them. */
export const HUBS = [[139.7006, 35.6900], [139.7016, 35.6580], [139.7650, 35.6717], [139.7100, 35.7295], [139.7731, 35.6984]];   // Shinjuku, Shibuya, Ginza, Ikebukuro, Akihabara

/** The sun at Tokyo from the globe's sun (object space, as globe.tokyoIsNight reads it): [east, north, up] of a unit
    vector in the level's frame (x east, y north, z up), into out. */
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
/** Daylight from the sun's height: 0 below 6 degrees under the horizon (civil dusk), 1 from 12 degrees up. */
export const daylight = sinEl => { const a = Math.sin(-6 * Math.PI / 180), b = Math.sin(12 * Math.PI / 180), t = Math.min(1, Math.max(0, (sinEl - a) / (b - a))); return t * t * (3 - 2 * t); };

export const URL_A = new URL('./data/tokyo-city-a.bin.gz?v=2', import.meta.url).href;
export const URL_B = new URL('./data/tokyo-city-b.bin.gz?v=2', import.meta.url).href;
const DEG = Math.PI / 180;
const T0 = ground(139.7671, 35.6812);   // Tokyo Station
/* THE OPENING VIEW (the owner's pick, 2026-12-24): from over Odaiba, 560 m up, looking north-north-west over the Rainbow Bridge
   to Tokyo Tower and the towers of Marunouchi, through a fisheye 90 degrees across the ring. */
/** The footprint an irregular pattern (lit rooms, roofs, streets, ripples) is drawn for, in pixels of the ring: the film averages
    sixteen frames a fraction of a pixel apart, so it may be finer than one frame could show. A regular one (the day's panes) may
    not: it would beat with the pixels. */
const FINE = 0.6;
export const VEX = 1.35;                       // the heights' exaggeration
export const OPENING = Object.freeze(lookFrom({ name: 'odaiba', eye: [139.7800, 35.6225, 560], at: [139.7590, 35.6520], half: 45, lens: 1, vex: VEX }));
/** How far the visitor's hand turns the opening view (degrees of heading and of tilt from its rest): the city is built this
    far round. Further left the wards are not in the data (Shinagawa), further right the Skytree and the river come in. */
export const REACH = { yaw: [-8, 18], pitch: [-7, 6] };
/* The other views, for renders and tests (?sceneDebug=1&tokyoCam=...). bay: from over the bay off Odaiba (about 35.61N 139.80E,
   2.5 km up), looking north-north-west: Tokyo Tower at the left, Shinjuku's towers behind it, the Marunouchi wall and the
   palace in the middle, the Skytree at the right. */
const CAMS0 = {
  bay: { name: 'bay', tilt: 76, heading: 339, dist: 9800, horizon: 0.42, target: [T0[0] - 400, T0[1] + 700] },
  near: { name: 'near', tilt: 74, heading: 296, dist: 4300, horizon: 0.64, target: [T0[0] - 500, T0[1] + 300] },
  /* from over Toyosu (about 35.64N 139.80E), west-north-west: Tokyo Tower at the left, Shinjuku's towers behind the
     middle, Marunouchi and the palace at the right; the Skytree stands outside the ring at its true bearing (the bay
     camera has it) */
  skyline: { name: 'skyline', tilt: 74, heading: 310, dist: 5720, horizon: 0.52, target: [T0[0] - 1013, T0[1] - 1065] },
};
export const CAMS3D = Object.fromEntries(Object.entries(CAMS0).map(([k, c]) => [k, Object.freeze({ ...c, focal: fitFocal(c) })]));
/** The focal that puts the BENT horizon (bend constant k about c.target), straight ahead, at c.horizon ring radii. */
export function fitFocalBent(c, k) {
  const cam = makeCamera({ ...c, focal: 1 }), focus = { x: c.target[0], y: c.target[1] };
  const up = y => { const d = [0, 1, 2].map(i => cam.F[i] + cam.U[i] * y); const l = Math.hypot(d[0], d[1], d[2]); return [d[0] / l, d[1] / l, d[2] / l]; };
  let lo = -4, hi = 4;   // y = tan of the angle over the view's axis, at focal 1
  for (let i = 0; i < 48; i++) { const m = (lo + hi) / 2; if (bentHit(cam.pos, up(m), focus, k) < Infinity) lo = m; else hi = m; }
  return c.horizon / hi;
}
/* CITY: the level's view from 29 November to December 2026, over Toyosu looking west-north-west (66 degrees, 6 km out), its own
   bend of 40 km and its focal fitted to the bent horizon (at 0.44, falling about 0.06 to the sides). Kept whole, for the line
   of places. */
const CITY0 = { ...CAMS0.skyline, name: 'city', tilt: 66, dist: 6000, horizon: 0.44, bend: 40000 };
CAMS3D.city = Object.freeze({ ...CITY0, focal: fitFocalBent(CITY0, 1 / (2 * CITY0.bend)) });
/* r4 l2: THE PROOF's camera (?sceneDebug=1&tokyoCam=proof), the reference's view (jeantimex/tokyo): from the south-east
   of Tokyo Station looking north-west over Marunouchi to the Imperial Palace, about 20 degrees down, the gentle bend's
   horizon high in the ring (the sky its top fifth). Fitted like the bend cameras. Not the level's default. Tried
   against the reference's noon still (SP/r4/l2/cam1, cam2): 3 km along the view, 1.1 km up, 2.4 km over the ground
   from the station (25 degrees down to it), aimed 500 m past it toward Otemachi, so the station sits left of the
   middle, the palace upper left and the Marunouchi and Otemachi towers in the middle, as the reference frames them. */
const PROOF0 = { name: 'proof', tilt: 68, heading: 315, dist: 3000, horizon: 0.6, bend: 40000, target: [T0[0] - 70, T0[1] + 500] };
CAMS3D.proof = Object.freeze({ ...PROOF0, focal: fitFocalBent(PROOF0, 1 / (2 * PROOF0.bend)) });
export const NEAR = 40, FAR = 220000;
export const TOWER = { ratio: 1.3, min: 60, inset: 0.55 };   // a measured peak this far over the block: a tower on it
export const LOW = { far: 9000, wedge: 66 };   // the low buildings (file b): within LOW.far m of the camera, LOW.wedge degrees of its heading
export const DRAW_S = 1.6, DRAW = { windows: [0, 0.8], streets: [0.4, 1.1], movers: [0.9, 1.6] };
/** The buildings' cover (where they stand, drawn on the ground) in px a side, by tier. */
export const COVER_PX = { desk: 2048, phone: 1024 };
/** Road and rail lines: never drawn thinner than this (css px); a thinner line keeps its light by fading instead. */
export const LINE_FLOOR = 1.25;
/** The time-lapse of the cars near the eye (times life; far off they run at TIME_K3): on the bridge a stream one can follow. */
export const NEAR_LAPSE = 6;
export const SLICE_MS = 8;   // checked every few dozen buildings: a slice overshoots by a few ms at most
export const LANDMARKS = ['Tokyo Tower', 'Skytree', 'Rainbow Bridge', 'Fuji TV Building'];   // by hand (tokyo-landmarks.mjs)
/** Is a low building at (x, y) kept on the desktop: near enough the camera and inside its view's wedge. */
export function keepLow(x, y, cam, far = LOW.far, wedge = LOW.wedge) {
  const dx = x - cam.pos[0], dy = y - cam.pos[1], d2 = dx * dx + dy * dy;
  if (d2 > far * far) return false;
  const h = Math.hypot(cam.F[0], cam.F[1]), c = (dx * cam.F[0] + dy * cam.F[1]) / (Math.sqrt(d2) * h || 1);
  return c >= Math.cos(wedge * DEG);
}
const glslV3 = hex => { const [r, g, b] = hexRGB(hex); return `vec3(${r.toFixed(4)}, ${g.toFixed(4)}, ${b.toFixed(4)})`; };
/* T7: the light's uniforms (tokyo-light.mjs lightState, set in update) and what every material derives from them:
   the designed bend, the sky in a direction (with its clouds), the haze, the shadows over the blocks' height field.
   THE BEND (round 2): every point is lowered by d * d * uBendK (uBendK = 1 / (2 Rb), d its ground distance from
   uFocus, where the camera looks), in camOf, so the ground's ray cast, the blocks, roads, trains, lamps and lights all
   take the same curve; one uniform, which a later stage can animate. */
const GLSL = /* glsl */`
  #define NEAR_M ${NEAR.toFixed(1)}
  #define RING_K clamp(uLens.z / (280.0 * uDpr), 0.65, 1.0)
  uniform vec4 uLens; uniform vec2 uRes; uniform float uDpr, uDraw, uClock, uStill;
  ${LENS_GLSL}
  uniform vec3 uCamPos, uCamF, uCamR, uCamU, uSun;
  uniform vec3 uSunCol, uZen, uMid, uHor, uSunSide, uAmb, uLimb, uCloudLit; uniform vec4 uWin;   // uWin: work, home, shop, lamps
  uniform float uSunK, uDay, uTwi, uHazeK, uWet, uGlitter, uOver, uCityGlow, uShadow, uCloud, uCloudH, uCloudA, uDawn;
  uniform mat2 uCloudM; uniform float uCloudTh; uniform vec4 uCloudS;   // the clouds' form (tokyo-light.mjs cloudsAt): the ground to the noise's cells; its threshold; edge, lean (m), the sines between which they end
  uniform vec2 uFocus; uniform float uBendK, uDipZ, uTraffic;
  uniform sampler2D uCov; uniform vec4 uCity;
  uniform sampler2D uOcc; uniform vec4 uLit;   // round 4 c2: the city's openness (made at load); uLit: lamp pools, windows' show, 0, 0
  uniform float uL2Fade;   // r4 l2: the detailed models' swap (0..1)
  #define FINE ${FINE.toFixed(2)}
  /* T7 dive (setDive): uDiveMask the city's disc while the Japan map is still round it (x, y its centre, z..w the
     ground distance over which it gives way to the map); uFogT the haze's path length cap (from high above the haze is
     the air under the eye, not a horizontal path); uRoofK the unbuilt blocks' roofs laid flat on the ground */
  uniform vec4 uDiveMask; uniform float uFogT, uRoofK, uLineK;   // uLineK: the streets' and rails' lines and what moves on them (from high above a web: they come as the view comes down)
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
  vec4 clipOfDev(vec2 dev, float z){ return vec4((dev / uRes * 2.0 - 1.0) * z, (z * ${((FAR + NEAR) / (FAR - NEAR)).toFixed(6)} - ${((2 * FAR * NEAR) / (FAR - NEAR)).toFixed(3)}), z); }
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
    s += ${glslV3('#6e3f44')} * (1.0 - uDay) * uCityGlow * mix(1.0, 0.35, uOver) * (0.30 * exp(-e * 14.0) + mix(0.05, 0.0, uOver) * exp(-e * 3.0));   // round 3: under an overcast only low down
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
    return texture2D(uCov, cu).r * 382.5 * ${VEX.toFixed(2)}; }   // the canvas texture is flipped on upload: row 0 is the south
  /* the sun's light at p (unbent drawn metres): a march toward the sun over the height field, twelve steps out to
     about 1.2 km (the golden hour's long shadows) */
  float sunShadow(vec3 p){
    if (uShadow < 0.5 || uSunK < 0.01 || uSun.z < -0.02) return 1.0;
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
    return lit;
  }
  /* the clouds' shadows on the ground by day */
  float cloudShade(vec2 g){ if (uCloud < 0.01 || uSun.z < 0.02) return 1.0; return 1.0 - 0.55 * cloudSoft(g + uSun.xy / max(uSun.z, 0.15) * uCloudH) * (1.0 - uOver) * uSunK; }   // round 4 c2: 0.42 -> 0.55, so they read at noon
  /* round 4 c2: the city's openness (uOcc, made once at load) at a ground point g (metres): x the cover near, y the
     cover near weighted by sqrt(height / 150 m), z the same wide, w the mean height (m) of what stands near */
  vec4 occAt(vec2 g){
    vec2 c = (g - uCity.xy) / (uCity.zw - uCity.xy);
    if (c.x < 0.0 || c.y < 0.0 || c.x > 1.0 || c.y > 1.0) return vec4(0.0);
    vec4 o = texture2D(uOcc, c); o.w *= 510.0; return o;
  }
  /* how much of the sky the ground at g sees: 1 on open land, down to 0.3 deep in a narrow street among towers */
  float groundOpen(vec2 g){ vec4 o = occAt(g); return 1.0 - clamp(o.y * 2.2 + o.z * 1.2, 0.0, 0.75); }
`;
const v2 = a => `vec2(${a[0].toFixed(2)}, ${a[1].toFixed(2)})`;
/** The fragments' head: the level's helpers and the light (tokyo-relight.mjs). The film masks the ring and fades the level, no shader here does. */
const FRAG = GLSL + `
#define DRAW_W ${v2(DRAW.windows)}
#define DRAW_S ${v2(DRAW.streets)}
` + RELIT;

/* ---- ROUND 4 c2: THE BUILDINGS' SHARED LIGHT. Every building material (the blocks here; the detailed models next)
   includes FRAG + CITY_GLSL and calls cityShade(), so all are lit and windowed alike. The arguments, all in the
   level's frame (x east, y north, z up; xy metres, z DRAWN metres, i.e. true metres x VEX, as the vertex shaders
   place them before the bend):
     p     the fragment's drawn position (unbent: the vertex shader's world point, not camOf's)
     n     the unit surface normal in 3D (a block's wall: (nx, ny, 0); its roof: (0, 0, 1); a sloped roof as it is).
           n.z > 0.5 is lit and textured as a roof, anything steeper as a wall
     h     true metres above the building's own ground (p.z / VEX - ground)
     seed  the building's hash in 0..1 (stable per building: habits, colours, accents)
     fam   the use family 0..5 (FAMILY: 0 unknown, 1 offices, 2 shops, 3 homes, 4 public, 5 works)
     top   the building's height over its ground, true metres (its tallest part: towers by their peak)
     fh0   the storey height in true metres when the data gives it, 0 when not (a usual one by use is taken)
     wallU metres along the wall (the window grid's x). The blocks bake it per wall; a model without one passes
           cityWallU(p, n) (from the position and the normal: continuous along a flat wall, restarting per face)
   cityShade writes the surface's lit colour (col) and its own light (emit: lit windows, signs, crowns), both before
   the windows' daylight visibility (x uLit.y), the draw-in (kW) and the fog, which the material applies.
   The parts: cityHub (nearness of the commercial hubs), citySkyView (how much sky a surface sees, from the city's
   openness), cityShadow (the sun's share: the march over the height field, the clouds' shadow), cityLight (sun, sky,
   the low sun's warm sky, bounce), cityShare (the lit share of a use at this hour), cityRoof, cityFacade. */
export const CITY_GLSL = /* glsl */`
  uniform vec2 uHubs[5];
  /* round 2: the city warm, its towers cool. Below GLASS_M: warm light concrete, cream, brick and pale stone by use;
     over it: steel and glass */
  /* r4 c3: the low city pale grey-white (it had read beige-brown beside the reference): light concretes and tiles,
     a little warm or cool by building; brick rarer and duller; the towers' frames and spandrels pale metal */
  vec3 famWall(float f, float s, float top){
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
     a tower's crown sits under it, not on them */
  float gEave = 1e4;
  vec3 accent(float r){ return r < 0.25 ? vec3(1.0, 0.28, 0.30) : r < 0.5 ? vec3(1.0, 0.70, 0.22) : r < 0.75 ? vec3(0.25, 0.85, 1.0) : vec3(1.0, 0.36, 0.78); }
  float cityHub(vec2 xy){ float hub = 0.0; for (int i = 0; i < 5; i++) { vec2 dh = xy - uHubs[i]; hub = max(hub, exp(-dot(dh, dh) / (650.0 * 650.0))); } return hub; }
  float cityWallU(vec3 p, vec3 n){ vec2 t = normalize(vec2(-n.y, n.x) + vec2(1e-6, 0.0)); return dot(p.xy, t); }
  /* how much of the sky a surface sees (0..1), from the openness in front of it: the mean height standing near over
     this point, against the width of the streets there (a dense ward: narrow). Low walls in narrow streets see little,
     a tower's upper floors all of it; roofs mostly all. */
  float citySkyView(vec3 p, vec3 n, float h){
    vec4 o = occAt(p.xy + n.xy * 14.0);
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
    emit += vec3(1.0, 0.82, 0.60) * share * 0.10 * (1.0 + 0.6 * hub) * (1.0 - smoothstep(18.0, 35.0, top)) * uWin.w * mix(1.0, 0.5, uWet);
  }
  void cityFacade(vec3 p, vec3 n3, float h, float seed, float fam, float top, float fh0, float wallU, vec3 base, vec3 light, float sh, float sh0, float hub, inout vec3 col, inout vec3 emit){
    // r4 c3: a detailed model's rooftop structures and parapets (over its main roof): plain wall, no windows, dark by night
    if (h > gEave - 1.0) { col = base * light * 0.9; return; }   // (gEave is z + 0.5 for a roof in z +- 0.5: so from the roof up, all parapet)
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
    float wd = 1.0 - smoothstep(0.24, 0.78, max(fw.x, fw.y));       // far: the panes fade to their mean
    float wdR = 1.0 - smoothstep(0.45, 1.1, fw.y);                  // r4 c3: the floor bands hold further than the bays
    float above = step(1.0, id.y) * step(h, 1e4);
    float ground = 1.0 - step(1.0, id.y);
    // homes and the unknown: some bays plain wall (re-implemented from jeantimex/tokyo's idea)
    float plainBay = (fam < 0.5 || (fam > 2.5 && fam < 3.5)) && tall < 0.5 ? step(h1(vec3(id, seed * 31.0)), 0.2) : 0.0;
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
    gTint *= tall > 0.5 ? (0.93 + 0.12 * h1(vec3(id.y, seed * 2.9, 3.0))) * mix(1.0, 0.95 + 0.10 * h1(vec3(id, seed * 1.9)), wd) : 1.0;   // storey by storey, pane by pane
    float lowS = 1.0 - smoothstep(0.05, 0.35, uSun.z);
    float awayS = 1.0 - smoothstep(-0.1, 0.4, dot(n3.xy, normalize(uSun.xy + vec2(1e-5, 0.0))));
    vec3 glass = gTint * (light * (1.0 - mir) * 0.9 + skyR * mir * 1.12 * mix(1.0, 0.5, lowS * awayS * uSunK));   // the golden hour's shaded glass darker (the reference's)
    glass += uSunCol * uSunK * sh * pow(max(dot(rv, uSun), 0.0), mix(40.0, 9.0, lowS)) * mix(0.8, 1.7, lowS) * mir;   // r4 c3: the low Sun's mirror broad and strong
    glass += uSunCol * uSunK * sh * max(dot(n3, uSun), 0.0) * lowS * 0.55 * mir;   // and its gold over the whole sunlit face (glass is never quite flat)
    /* round 4 c2: by night a tower's dark glass is not black: a dim cool sheen of the night sky, the city's warm glow
       mirrored where the glass looks down onto the streets, a little different storey by storey and pane by pane; the
       frames between the panes stay darker, so the grid shows faintly */
    float nGl = (1.0 - smoothstep(0.25, 0.75, uDay)) * tall;
    vec3 sheen = mix(vec3(0.050, 0.068, 0.098), vec3(0.105, 0.092, 0.088) * mix(1.0, 0.75, uOver) * uCityGlow, smoothstep(0.05, -0.55, rvz));
    sheen *= (0.80 + 0.30 * h1(vec3(id.y, seed * 2.3, 5.0))) * mix(1.0, 0.85 + 0.30 * h1(vec3(id, seed * 4.7)), wd);
    glass = mix(glass, max(glass, sheen * 2.1), nGl);
    col = mix(base * light, glass, pane);
    /* r4 c3: the low and mid-rise walls' detail: a window frame (white or dark metal by building), a floor line on
       offices and public buildings, balconies on some homes (a pale slab and its shadow under it), the ground floor
       darker, shopfronts along it on shops and round the hubs (all fading with distance as the panes do) */
    if (tall < 0.5) {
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
      float shopF = (fam > 1.5 && fam < 2.5 ? 1.0 : 0.0) + step(0.35, hub) * (fam < 1.5 ? 1.0 : 0.0);
      float sfx = fract(wallU / 4.5), sfw = fwidth(wallU / 4.5);
      float sfront = ground * step(0.3, h) * (1.0 - smoothstep(0.78, 0.78 + fw.y, f.y)) * smoothstep(0.04, 0.04 + sfw, sfx) * (1.0 - smoothstep(0.96 - sfw, 0.96, sfx));
      vec3 sfC = mix(vec3(0.16, 0.17, 0.19), vec3(0.30, 0.27, 0.22), h1(vec3(floor(wallU / 4.5), seed, 2.0)));
      col *= 1.0 - 0.25 * ground;
      col = mix(col, sfC * (0.5 + 0.5 * light) + skyR * 0.12, clamp(shopF, 0.0, 1.0) * ground * mix(0.6, sfront, wd) * 0.9);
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
    float rowF = step(h1(vec3(id.y, seed * 13.1, 2.0)), rate0);        // this storey working late
    float bandT = 0.85 + 0.1 * (1.0 - clamp(sh0 / 0.6, 0.0, 1.0));     // round 4 c2: a few more lit storeys (0.9 -> 0.85)
    float band = step(bandT, h1(vec3(id.y, seed * 5.3, 7.0)));
    float rowRate = mix(rate0, mix(0.04, 0.9, rowF), byFloor);
    /* T7 points2: the towers' habits, one per tower (band after band on every tower had read as a repeat): about a
       fifth nearly dark, a sixth with one lit storey, a quarter with scattered rooms (warm and cool mixed), a quarter
       with bands (their spacing their own), the rest busy */
    float hab = fract(seed * 61.37);
    float nF = max(floor(top / fh) - 1.0, 1.0);
    float oneF = step(abs(id.y - 1.0 - floor(fract(seed * 71.9) * nF)), 0.5);
    float bandT2 = mix(0.78, 0.94, fract(seed * 43.1));
    float band2 = step(bandT2, h1(vec3(id.y, seed * 5.3, 7.0)));
    float scat = mix(0.05, 0.22, fract(seed * 37.7));
    float busy = mix(0.28, 0.5, b1);
    float tRow = hab < 0.2 ? 0.012 : hab < 0.36 ? mix(0.01, 0.8, oneF) : hab < 0.62 ? scat : hab < 0.86 ? 0.02 + 0.8 * band2 : busy * (0.6 + 0.8 * band2);
    float tMean = hab < 0.2 ? 0.012 : hab < 0.36 ? 0.01 + 0.8 / nF : hab < 0.62 ? scat : hab < 0.86 ? 0.02 + 0.8 * (1.0 - bandT2) : busy * (0.6 + 0.8 * (1.0 - bandT2));
    float roomsT = towerK * step(0.36, hab) * (1.0 - step(0.62, hab));   // scattered rooms: no storeys to show from afar
    rowRate = clamp(mix(rowRate, tRow, towerK), 0.0, 0.95);
    // the building's mean over its storeys (what the far levels show)
    float bldRate = clamp(mix(mix(rate0, rate0 * 0.9 + (1.0 - rate0) * 0.04, byFloor), tMean, towerK), 0.0, 0.95);
    float litOld = max(step(h1(vec3(id.y, seed * 13.1, 2.0)), share * (fam > 0.5 && fam < 1.5 ? 0.55 : 0.18)), step(h1(vec3(floor(id.x / 2.0), id.y, seed * 91.7)), share * 0.9) * step(h1(vec3(id, seed * 17.3)), 0.82));
    litOld *= mix(1.0, step(h1(vec3(floor(id.x / 3.0), id.y, seed * 41.3)), 0.92), nearB);   // near: here and there a whole room dark among the lit
    vec2 idn = nearB > 0.5 ? vec2(floor(id.x * 0.5) + 0.25, id.y) : id;                      // near: a room is two bays wide
    float lit = mix(litOld, step(h1(vec3(idn, seed * 17.3)), rowRate), nW);
    float glowB = mix(0.65, 1.25, b3);
    float bright = mix(mix(0.55, 1.15, h1(vec3(id * 1.7, seed))), mix(0.3, 1.35, h1(vec3(idn * 1.7, seed))) * glowB, nW) * mix(1.0, 0.80, nW * nearB);   // (at the golden hour the near windows shine as in the picture the owner picked)
    // colours: the old (golden hour) by use, the night's by room or by building
    vec3 wcOld = fam > 0.5 && fam < 1.5 ? vec3(1.0, 0.82, 0.58) : fam > 1.5 && fam < 2.5 ? vec3(1.0, 0.80, 0.54) : vec3(1.0, 0.70, 0.40);
    float tint = h1(vec3(id, seed * 3.3));
    vec3 warmC = mix(vec3(1.0, 0.62, 0.32), vec3(1.0, 0.82, 0.60), step(0.5, h1(vec3(id, seed * 6.1))));
    vec3 coolC = mix(vec3(1.0, 0.95, 0.86), vec3(0.80, 0.90, 1.0), office > 0.5 ? b1 : h1(vec3(id, seed * 8.9)));
    float homeCool = mix(0.22, 0.12, lowK);
    float coolShare = office > 0.5 ? (b2 > 0.25 ? 0.95 : 0.1) : homeCool;
    float pickC = office > 0.5 ? b3 : tint;
    // T7 points2: a tower of scattered rooms or a busy one mixes warm and cool room by room (one tube a building elsewhere)
    float mixT = towerK * step(0.36, hab);
    coolShare = mix(coolShare, mix(0.35, 0.7, b2), mixT); pickC = mix(pickC, tint, mixT);
    vec3 wc = mix(warmC, coolC, step(1.0 - coolShare, pickC));
    wc = mix(wc, vec3(0.32, 0.55, 1.0), step(0.94, tint) * (1.0 - office));   // a television's blue
    // the building's mean colour (far): homes the two warm tones and their share of cool; an office its tube
    vec3 wcB = office > 0.5 ? (b2 > 0.25 ? mix(vec3(1.0, 0.95, 0.86), vec3(0.80, 0.90, 1.0), b1) : vec3(1.0, 0.72, 0.46)) : mix(vec3(1.0, 0.72, 0.46), vec3(0.92, 0.92, 0.92), homeCool);
    /* a few towers lit in one colour: blue, golden yellow, now and then cyan or violet. round 4 c2: about one tower in
       five, and findable: the colour's faint wash over all its glass, its lit storeys and a crown in it */
    float hue = fract(seed * 47.3);
    float acc = towerK * step(0.80, fract(seed * 31.7));
    vec3 accC = hue < 0.42 ? vec3(0.22, 0.45, 1.0) : hue < 0.76 ? vec3(1.0, 0.74, 0.22) : hue < 0.89 ? vec3(0.2, 0.85, 1.0) : vec3(0.72, 0.36, 1.0);
    wc = mix(wc, accC, acc * 0.45); wcB = mix(wcB, accC, acc * 0.45);
    wc = mix(wcOld, wc, nW); wcB = mix(wcOld, wcB, nW);
    float meanB = mix(0.85, 0.825 * glowB, nW);   // the rooms' mean brightness
    /* with distance (round 4): panes -> storeys (the floors still resolved, the bays averaged, so a tower's bands
       still read) -> the building's mean. Every level carries the mean light of what is lit: never a checker of
       blocks, never a big white square */
    /* the far level: the mean, dimmed a little, and over it single lit rooms as points a pixel or two wide (a cell
       of 1, 2, 4 ... rooms by the pixel's footprint, one in a few lit), carrying the rest of the mean: a sparkle
       that never grows into a square */
    vec2 fn = fw * FINE; float fwm = max(fn.x, fn.y), wdn = 1.0 - smoothstep(0.35, 0.9, fwm);
    float wxn = smoothstep(rect.x - fn.x, rect.x + fn.x, f.x) * (1.0 - smoothstep(rect.y - fn.x, rect.y + fn.x, f.x)), wyn = smoothstep(rect.z - fn.y, rect.z + fn.y, f.y) * (1.0 - smoothstep(rect.w - fn.y, rect.w + fn.y, f.y));
    float Ls = exp2(clamp(ceil(log2(max(fwm * 1.6, 1.0))), 0.0, 5.0));
    vec2 sc2 = cell / Ls, sid2 = floor(sc2), sf2 = fract(sc2);
    float sw = fwm / Ls;
    float dotS = smoothstep(0.2 - sw, 0.2 + sw, sf2.x) * (1.0 - smoothstep(0.8 - sw, 0.8 + sw, sf2.x)) * smoothstep(0.2 - sw, 0.2 + sw, sf2.y) * (1.0 - smoothstep(0.8 - sw, 0.8 + sw, sf2.y));
    dotS = mix(dotS, 0.36, smoothstep(0.45, 0.9, sw));
    float pS = clamp(bldRate * 0.7, 0.0, 1.0);
    float sOn = step(h1(vec3(sid2, seed * 29.1 + Ls)), pS) * mix(0.6, 1.4, h1(vec3(sid2, seed * 3.7 + Ls)));
    float Lfar = area * bldRate * meanB * 0.5 + dotS * sOn * 0.55 * area * meanB / (0.7 * 0.36);
    float wf = (1.0 - smoothstep(0.45, 1.0, fn.y)) * max(byFloor, towerK) * (1.0 - roomsT);   // storeys only where they differ
    float Lrow = mix(Lfar, wyn * (rect.y - rect.x) * rowRate * meanB, wf);
    float Lw = mix(Lrow, wxn * wyn * (1.0 - plainBay) * lit * bright, wdn) * above * (1.0 + 0.5 * hub * (1.0 - wdn)) * (1.0 - order);
    emit += mix(wcB, wc, wdn) * Lw * 1.1;
    emit += accC * acc * 0.022 * pane;   // the accent tower's glass washed in its colour
    // the street level: shopfronts lit along the ground floor (shops, offices' lobbies), signs on the first floors
    float shopK = fam > 1.5 && fam < 2.5 ? 1.0 : fam > 0.5 && fam < 1.5 ? 0.45 : fam < 0.5 ? 0.3 : 0.1;
    emit += vec3(1.0, 0.84, 0.62) * ground * step(0.2, h) * shopK * uWin.z * 0.9 * (0.6 + 0.4 * h1(vec3(floor(wallU / 6.0), seed, 4.0)));
    // T7 points2: a few more signs off the hubs: one low or mid-rise in nine carries a coloured panel or a vertical sign (no words)
    float signy = max(max(fam > 1.5 && fam < 2.5 ? 1.0 : 0.0, step(0.35, hub)), (1.0 - tall) * step(0.89, fract(seed * 13.77)));
    if (signy > 0.5) {
      vec2 sc = vec2(wallU / mix(5.0, 8.0, hub), (h - fh) / (fh * mix(0.9, 2.6, hub)));
      vec2 sid = floor(sc), sf = fract(sc);
      float sgn = step(h1(vec3(sid, seed * 7.7)), mix(0.42, 0.62, hub)) * step(0.0, sc.y) * step(sc.y, mix(1.0, 2.0, hub)) * step(0.12, sf.x) * step(sf.x, 0.88) * step(0.25, sf.y) * step(sf.y, 0.75);
      // a vertical sign at the wall's first corner on taller shops
      float vs = step(0.5, fract(seed * 3.3)) * step(0.4, wallU) * step(wallU, 1.5) * step(fh, h) * step(h, min(fh * 6.0, 24.0));
      float anyS = max(sgn, vs) * (1.0 - smoothstep(0.6, 1.2, max(fw.x, fw.y)));
      vec3 ac = accent(h1(vec3(sid * (1.0 - vs), seed * 5.5)));
      col = mix(col, ac * (0.35 + 0.65 * light), anyS * 0.85);
      emit += ac * anyS * mix(1.6, 2.6, hub) * uWin.z;
    }
    // the towers' crowns: a lit band at the top of some over 100 m (round 4 c2: every accent tower's, in its colour)
    /* r4 c3: FEW crowns (a third of the towers over 120 m, half the accent towers), one thin band (about 2.5 m) on the
       walls of the top storey under the main roof (gEave: a model's, not its penthouse's or its parapet's) */
    float cTop = min(top, gEave);
    float crownOn = max(step(150.0, top) * step(0.80, fract(seed * 11.3)), step(0.5, acc) * step(0.67, fract(seed * 2.9)));
    float crown = crownOn * smoothstep(cTop - 4.2, cTop - 3.6, h) * (1.0 - smoothstep(cTop - 1.6, cTop - 1.1, h));
    // outer walls only: 22 m out from the wall the city is lower (a setback's or a light well's inner wall: not)
    if (crown > 0.0) crown *= step(hAt(p.xy + n3.xy * 22.0), p.z - 6.0);
    vec3 crownC = mix(mix(vec3(1.0, 0.84, 0.62), vec3(0.75, 0.9, 1.1), step(0.75, fract(seed * 4.1))), accC * 1.2, step(0.5, acc));
    emit += crownC * crown * 0.95 * uWin.w;
  }
  /* the whole surface: its base colour by use, its light, then the roof's or the facade's own (see above) */
  void cityShade(vec3 p, vec3 n, float h, float seed, float fam, float top, float fh0, float wallU, out vec3 col, out vec3 emit){
    vec3 base = famWall(fam, fract(seed * 7.31), top);
    float hub = cityHub(p.xy);
    float sh = cityShadow(p, n);
    vec3 light = cityLight(n, h, citySkyView(p, n, h), sh);
    float sh0 = cityShare(fam);
    col = vec3(0.0); emit = vec3(0.0);
    if (n.z > 0.5) cityRoof(p, n.z, seed, top, base, light, sh0 * mix(0.75, 1.2, fract(seed * 5.17)), hub, col, emit);
    else cityFacade(p, n, h, seed, fam, top, fh0, wallU, base, light, sh, sh0, hub, col, emit);
    // a lit window does not show on a wall in the full sun (the golden hour's first lights are in the shade)
    emit *= 1.0 - 0.8 * clamp(max(dot(n, uSun), 0.0) * sh * uSunK * 3.0, 0.0, 1.0) * smoothstep(0.3, 0.8, uDay);
  }
`;

/* r4 l2: the swap's dissolve: one value a screen pixel (interleaved gradient noise, an even spread at any fraction), the
   same for the block and its model, so a pixel shows the block where it is under uL2Fade's share and the model where
   it is over: never both surfaces in one place (no fighting depths), no hole */
const L2_DITHER = /* glsl */`
  /* T7 points2: the pattern moves every frame (the noise's own frame step, by the city's clock at 60 a second), so the
     eye takes the share as a soft cross-fade instead of a fixed grain; still complementary: in any one frame a pixel
     is the block's or the model's, never both, never neither */
  float l2Dither(){ vec2 f = gl_FragCoord.xy + 5.588238 * mod(floor(uClock * 60.0), 64.0); return fract(52.9829189 * fract(dot(f, vec2(0.06711056, 0.00583715)))); }
`;

const pause = () => new Promise(r => setTimeout(r, 0));
/* A pause between slices that reads how long the browser was away (its frames ran meanwhile): when frames are slow
   on a software rasteriser, the next slice grows to a quarter of that time, at most SLICE_MAX ms, so
   the build keeps its share of the time instead of stretching to minutes; at 60 frames a second it stays SLICE_MS
   (stage 3: on a software rasteriser the city had taken over two minutes to land). */
/* Z1 (inspection T9): only on a software rasteriser (softGL: next.mjs reads the renderer's name). On a real GPU a slow
   frame is most often the build's own slice, so growing the slice with it fed itself (556 ms tasks at 4x CPU); there
   the slices stay SLICE_MS. Time the page spent hidden is not slowness either (hidden: the slice stays SLICE_MS). */
export const SLICE_MAX = 250;
export const sliceBudget = (away, { soft = false, hidden = false } = {}) => (soft && !hidden ? Math.min(SLICE_MAX, Math.max(SLICE_MS, away * 0.25)) : SLICE_MS);
let hiddenFlips = 0;   // visibility changes seen (a pause that spans one was partly hidden)
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { hiddenFlips++; });
async function yieldTo(timing) {
  const t = performance.now(), f = hiddenFlips;
  await pause();
  const hidden = f !== hiddenFlips || (typeof document !== 'undefined' && document.hidden);
  timing.budget = sliceBudget(performance.now() - t, { soft: timing.soft, hidden });
  timing.budgetMax = Math.max(timing.budgetMax || SLICE_MS, timing.budget);
  await timing.rest?.();   // what must not run now goes on later (loadB)
}
const budgetOf = timing => timing.budget || SLICE_MS;

/* Z2 (inspection T10): THE CITY'S OPENNESS (createTokyoCity makeOcc) as steps. A generator yields after a few buildings,
   rows, columns or cells, and the level gives the frame back whenever its slice is spent (runSteps there), so no part of
   it runs whole between two yields (at 4x CPU makeOcc had run 391 ms and blur2 386 ms in one piece). The arithmetic and
   its order are the unsliced code's, so the map's bytes are the same (tests/unit/tokyo3d-weight.test.mjs compares them
   for the shipped files). The grid: occD the cover, occH the cover weighted by sqrt(height / 150 m), occM the cover
   times the height; tmpA, tmpB, nD, nX the blur's scratch; data the texture's RGBA bytes. */
export const OCC_STEP = { buildings: 256, lines: 16, cells: 1 << 15 };
export function occGrid(occN, occPx, cx0, cy0) {
  const occNN = occN * occN, f = () => new Float32Array(occNN);   // allocated zeroed: no fill
  return { occN, occNN, occPx, cx0, cy0, occD: f(), occH: f(), occM: f(), tmpA: f(), tmpB: f(), nD: f(), nX: f(), data: new Uint8Array(occNN * 4) };
}
/** Inspection T12: once the last file is in, the grid's float layers and the blur's scratch (seven of N x N floats: 28 MB
    on the desktop) are let go; the texture's bytes (data) stay, so a lost context uploads them again. */
export function occRelease(g) {
  g.occD = g.occH = g.occM = g.tmpA = g.tmpB = g.nD = g.nX = null;
  return g;
}
/** every building's footprint area laid flat onto the grid with its height (adds to what is there) */
export function* occSplatSteps(g, d) {
  const { occN, occPx, cx0, cy0, occD, occH, occM } = g, S = OCC_STEP.buildings;
  for (let b = 0; b < d.n; b++) {
    if (b && b % S === 0) yield;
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
/* a box blur of radius r along x then y, twice (outside the grid counts as open land); yields every OCC_STEP.lines rows
   or columns */
function* blur2Steps(g, src, dst, r) {
  const N = g.occN, inv = 1 / (2 * r + 1), L = OCC_STEP.lines;
  let a = src, b = g.tmpA;
  for (let it = 0; it < 2; it++) {
    for (let j = 0; j < N; j++) {   // along x
      if (j && j % L === 0) yield;
      const o = j * N; let s = 0;
      for (let i = 0; i <= r; i++) s += a[o + i];
      for (let i = 0; i < N; i++) { b[o + i] = s * inv; const ia = i + r + 1, ir = i - r; if (ia < N) s += a[o + ia]; if (ir >= 0) s -= a[o + ir]; }
    }
    yield;
    const c = it === 1 ? dst : g.tmpB;
    for (let i = 0; i < N; i++) {   // along y
      if (i && i % L === 0) yield;
      let s = 0;
      for (let j = 0; j <= r; j++) s += b[j * N + i];
      for (let j = 0; j < N; j++) { c[j * N + i] = s * inv; const ja = j + r + 1, jr = j - r; if (ja < N) s += b[ja * N + i]; if (jr >= 0) s -= b[jr * N + i]; }
    }
    yield;
    a = c;
  }
}
/** the grid blurred into the texture's bytes. R: the cover near; G: the weighted cover near; B: the weighted cover wide
    (radius rW); A: the mean height of what stands near (m / 2) */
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

/* What is built (TOKYO 3D, stage 3: the level made light). The camera is fixed but for the follow's small turn
   (FOLLOW_K times the follow's 10.5 / zoom degrees: at most 2.53 degrees of yaw and 1.12 of pitch at Tokyo: CULL.walk,
   for the opening view; the other views keep a wider margin) and for the hand's (REACH), so what no reachable camera can see is never built: a building outside the ring for every camera
   of reachCams, a building whose drawn height stands under CULL px at the ring's reference radius (the far low city
   stays as the ground's light scatter and cover), and a wall facing away from every one of them (its building's
   other walls and roof hide it). Positions and attributes are 16-bit (packed in vert below). */
export const CULL = { yaw: 3.5, pitch: 2, ring: 1.08, lens: 1.03, walk: [2.6, 1.15], desk: { r: 280, px: 0.5 }, phone: { r: 150, px: 1.2 }, deskLens: { r: 280, px: 0.8 }, phoneLens: { r: 117, px: 0.8 } };
/** The cameras a visitor can reach: the base and the four corners of the follow's turn; with a reach ({ yaw, pitch }: degrees, from
    and to) the hand's as well, in steps small enough that nothing falls between two of them. The first is the base. */
export function reachCams(base, yaw = CULL.yaw, pitch = CULL.pitch, reach = null) {
  const corners = [[0, 0], [-yaw, -pitch], [-yaw, pitch], [yaw, -pitch], [yaw, pitch]].map(([y, p]) => makeCamera(base, y, p));
  if (!reach) return corners;
  const steps = ([a, b], most) => { const n = Math.max(1, Math.ceil((b - a) / most)); return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n); };
  for (const y of steps([reach.yaw[0] - yaw, reach.yaw[1] + yaw], 12)) for (const p of steps([reach.pitch[0] - pitch, reach.pitch[1] + pitch], 9)) corners.push(makeCamera(base, 0, 0, undefined, { yaw: y, pitch: p }));
  return corners;
}
const pc = [0, 0, 0];
/** Is building b (top: its drawn top, metres) in some reachable camera's ring, and tall enough there to draw? */
export function buildingSeen(d, b, top, cams, size) {
  if (cams[0].k) return seenThroughLens(d, b, top, cams, size);
  let inView = false, minW = Infinity;
  const r0 = d.ringStart[b];
  for (let v = d.vertStart[r0]; v < d.vertStart[r0 + 1]; v++) {
    const x = d.xy[2 * v], y = d.xy[2 * v + 1];
    for (const c of cams) {
      for (let k = 0; k < 2; k++) {
        project(c, x, y, (k ? top * VEX : 0) - (c.bk ? c.bk * ((x - c.fo[0]) ** 2 + (y - c.fo[1]) ** 2) : 0), pc);   // round 2: on the bent ground
        if (pc[2] > NEAR) { if (pc[2] < minW) minW = pc[2]; if (!inView && pc[0] * pc[0] + pc[1] * pc[1] < CULL.ring * CULL.ring) inView = true; }
      }
    }
  }
  if (!inView) return 0;
  return (VEX * (top - d.ground[b]) * cams[0].f * size.r) / minW >= size.px ? 1 : 2;
}
/* The same through a lens, which a point's own direction settles: one angle a camera, about the building's first corner with its
   whole size as slack. A block the planet's curve hides whole is never seen from here either. */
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
/** Does a wall (outward normal nx, ny; middle mx, my) face some reachable camera? */
export const wallFaces = (eyes, nx, ny, mx, my) => eyes.some(c => nx * (c.pos[0] - mx) + ny * (c.pos[1] - my) > 0);
/** The packed vertex (16-bit): position [x, y in 0.5 m, z in 0.1 m (heights times VEX)]; aux [u along the wall in
    0.25 m (wrapping at 8 km), ground in 0.1 m, the building's seed (16 bits), the wall's normal as two bytes
    ((nx * 127 + 127) * 256 + ny * 127 + 127 - 32768; a roof is the normal 0, 0)]. */
export const PACK = { xy: 0.5, z: 0.1, u: 0.25, g: 0.1 };
export const packNormal = (nx, ny) => (Math.round(nx * 127) + 127) * 256 + (Math.round(ny * 127) + 127) - 32768;

/** The buildings of one file as mesh arrays (walls: 4 vertices an edge; roofs: earcut), towers on podiums, in slices. */
async function buildingArrays(THREE, d, keep, timing, cams, size, sighted = false) {   // sighted: keep has already asked what a camera sees
  const eyes = cams.slice(0, 5);   // the hand turns the eye where it stands: only the follow's corners stand elsewhere
  let nv = 0, ni = 0, kept = 0, outView = 0, small = 0;
  const on = new Uint8Array(d.n);
  let t0 = performance.now();
  const lap = async () => { const dt = performance.now() - t0; if (dt > budgetOf(timing)) { timing.maxSlice = Math.max(timing.maxSlice, dt); timing.slices++; await yieldTo(timing); t0 = performance.now(); } };
  const isTower = b => d.peak[b] > d.height[b] * TOWER.ratio && d.peak[b] > TOWER.min;
  /* the walls of ring r (scaled about cx, cy by s for a tower's inset) that face a camera: their count */
  const facing = (r, s, cx, cy) => {
    const v0 = d.vertStart[r], n = d.vertStart[r + 1] - v0;
    let k = 0;
    for (let i = 0; i < n; i++) {
      const a = v0 + i, e = v0 + ((i + 1) % n);
      const ax = cx + (d.xy[2 * a] - cx) * s, ay = cy + (d.xy[2 * a + 1] - cy) * s, dx = (d.xy[2 * e] - d.xy[2 * a]) * s, dy = (d.xy[2 * e + 1] - d.xy[2 * a + 1]) * s, L = Math.hypot(dx, dy);
      if (L < 0.01) continue;
      if (wallFaces(eyes, dy / L, -dx / L, ax + dx / 2, ay + dy / 2)) k++;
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
      const c = d.vertStart[r + 1] - d.vertStart[r], w = facing(r, 1, 0, 0);
      nv += 4 * w + c; ni += 6 * w + 3 * c;
      if (tower && r === d.ringStart[b]) { nv += 4 * c + c; ni += 6 * c + 3 * c; }   // the inset tower (all its walls at most)
    }
  }
  let P = new Int16Array(nv * 3), X = new Int16Array(nv * 4), I = new Uint32Array(ni), UA = new Uint8Array(nv * 3);
  let useNow = 0, floorNow = 0, topNow = 0;
  const aviation = [];   // [x, y, z (drawn)] on the roofs over AVIATION_M
  let pv = 0, pi = 0;
  const vr0 = new Uint32Array(d.n), vr1 = new Uint32Array(d.n);   // r4 l2: each block's vertex range (empty when not built)
  const stats = { buildings: kept, outView, small, walls: 0, backWalls: 0, roofTris: 0, towers: 0, cut: 0 };
  let seed16 = 0;
  /* what is cut for the lens takes more than was counted: the arrays grow where they are written */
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
  /* THE LENS bends what covers much of the view, and an edge between two vertices stays straight: near the eye a triangle is
     halved across its widest edge until none covers more than LENS_CUT. Whether an edge is halved depends on its own two ends
     alone, so a wall and the roof on it, or two walls at a corner, are cut at the same points and no gap opens between them. */
  const eye = cams[0].k ? cams[0].pos : null;
  let cutting = false, g0 = 0, nq0 = 0;
  const far2 = p => (p[0] - eye[0]) ** 2 + (p[1] - eye[1]) ** 2 + (p[2] * VEX - eye[2]) ** 2;
  const width = (p, q) => ((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + ((p[2] - q[2]) * VEX) ** 2) / Math.min(far2(p), far2(q));   // (the angle) squared
  function cutTri(a, b, c, deep = 0) {   // a, b, c: [x, y, z, u]
    const ab = width(a, b), bc = width(b, c), ca = width(c, a), most = Math.max(ab, bc, ca);
    if (deep < 14 && most > LENS_CUT * LENS_CUT) {
      const [p, q, r] = most === ab ? [a, b, c] : most === bc ? [b, c, a] : [c, a, b], m = [0, 1, 2, 3].map(i => (p[i] + q[i]) / 2);
      cutTri(p, m, r, deep + 1); cutTri(m, q, r, deep + 1); return;
    }
    for (const v of [a, b, c]) ix(vert(v[0], v[1], v[2], v[3], g0, nq0));
    stats.cut++;
  }
  const wall = (ring, z0, z1, g) => {
    let u = 0;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
      if (L < 0.01) continue;
      const nx = dy / L, ny = -dx / L;
      if (!wallFaces(eyes, nx, ny, a[0] + dx / 2, a[1] + dy / 2)) { u += L; stats.backWalls++; continue; }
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
    if (eye) { const v = d.vertStart[d.ringStart[b]], w = d.vertStart[d.ringStart[b] + 1]; let r2 = (Math.max(d.height[b], d.peak[b]) * VEX) ** 2; for (let i = v + 1; i < w; i++) r2 = Math.max(r2, (d.xy[2 * i] - d.xy[2 * v]) ** 2 + (d.xy[2 * i + 1] - d.xy[2 * v + 1]) ** 2); cutting = r2 * 1.4 > LENS_CUT * LENS_CUT * ((d.xy[2 * v] - eye[0]) ** 2 + (d.xy[2 * v + 1] - eye[1]) ** 2 + eye[2] ** 2); }   // large enough from the eye that some edge of it may bend
    vr0[b] = pv;   // r4 l2: this block's vertices start here (a detailed model may hide them)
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
      wall(p.outer, 0, top, g);
      for (const h of p.holes) wall(h, 0, top, g);
      roof(p.outer, p.holes, top, g);
    }
    if (parts.length && isTower(b)) {
      const o = parts[0].outer;
      let cx = 0, cy = 0; for (const p of o) { cx += p[0]; cy += p[1]; } cx /= o.length; cy /= o.length;
      const t = o.map(p => [cx + (p[0] - cx) * TOWER.inset, cy + (p[1] - cy) * TOWER.inset]);
      wall(t, top - 0.5, g + d.peak[b], g);
      roof(t, [], g + d.peak[b], g);
      stats.towers++;
    }
    vr1[b] = pv;
    const hTop = Math.max(d.height[b], isTower(b) ? d.peak[b] : 0);
    if (parts.length && hTop > AVIATION_M) {
      const o = parts[0].outer;
      let cx = 0, cy = 0; for (const p of o) { cx += p[0]; cy += p[1]; } cx /= o.length; cy /= o.length;
      aviation.push(cx, cy, (g + hTop) * VEX + 1.5);
    }
  }
  await lap();
  return { P: P.slice(0, pv * 3), X: X.slice(0, pv * 4), U: UA.slice(0, pv * 3), I: I.slice(0, pi), stats, aviation, vr0, vr1 };
}

/* r4 l2: THE DETAILED MODELS as mesh arrays, in slices. L is the welded decode (data/tokyo-lod2.mjs { welded: true });
   A the first city file's decode (the storey heights of the blocks replaced, so the window grid stays). A model is
   built when some reachable camera sees it and it stands at least the blocks' CULL px tall there (as the blocks), and
   only its triangles facing some reachable camera (L2.faceMargin of slack for the bend). Every position once (welded:
   the flat normals come from the screen derivatives in l2Mat), 16-bit about its building's centre and ground (header.q
   steps: exact), a 16-bit building index; the triangles in chunks of at most 65,536 vertices (16-bit indices, one draw
   each). Per building, a data texture (two RGBA32F texels): [centre x, y, ground, 0], [seed, family, storey height,
   top over ground]. The seed, use and storey height are the replaced block's, so the swap keeps its colours.
   hide[p]: the block indices in city file p (0 a, 1 b) that a built model replaces. */
async function buildLod2(L, A, timing, cams, size) {
  const q = L.header.q, n = L.n, tw = L2.texW;
  const data = new Float32Array(Math.ceil((2 * n) / tw) * tw * 4);
  const on = new Uint8Array(n), hideL = [[], []];
  const t0w = performance.now();
  let t0 = t0w, work = 0, maxStep = 0;
  const lap = async () => { const dt = performance.now() - t0; if (dt > Math.min(L2.slice, budgetOf(timing))) { work += dt; maxStep = Math.max(maxStep, dt); await yieldTo(timing); t0 = performance.now(); } };
  const st = { buildings: 0, outView: 0, small: 0, triangles: 0, backTris: 0, vertices: 0, flipped: 0 };
  // pass 1: which buildings, their data, the positions they need
  let nvAll = 0;
  for (let b = 0; b < n; b++) {
    if ((b & 7) === 7) await lap();
    const p0 = L.posStart[b], p1 = L.posStart[b + 1];
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let v = p0; v < p1; v++) { const x = L.W[3 * v] * q, y = L.W[3 * v + 1] * q; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    let inView = false, minW = Infinity;
    for (let k = 0; k < 8; k++) {
      const x = k & 1 ? x1 : x0, y = k & 2 ? y1 : y0, z = k & 4 ? L.top[b] * VEX : 0;
      for (const c of cams) {
        project(c, x, y, z - (c.bk ? c.bk * ((x - c.fo[0]) ** 2 + (y - c.fo[1]) ** 2) : 0), pc);
        if (pc[2] > NEAR) { if (pc[2] < minW) minW = pc[2]; if (!inView && pc[0] * pc[0] + pc[1] * pc[1] < CULL.ring * CULL.ring) inView = true; }
      }
    }
    if (!inView) { st.outView++; continue; }
    if ((VEX * (L.top[b] - L.ground[b]) * cams[0].f * size.r) / minW < size.px) { st.small++; continue; }
    on[b] = 1; st.buildings++; nvAll += p1 - p0;
    const part = L.lod1Part[b], bi = L.lod1Index[b];
    if (part < 2) hideL[part].push(bi);
    const s32 = part < 2 ? ((bi * 2654435761 + (part === 1 ? 7919 : 0)) % 4294967296) / 4294967296 : L.seed[b] / 4294967296;
    const seed = Math.floor(s32 * 65536) / 65536;
    const ub = part === 0 && A.use ? A.use[bi] : 0, fq = ub >> 4;
    const hTrue = L.top[b] - L.ground[b];
    const fh0 = fq ? 2.4 + 0.25 * fq : L.storeys[b] ? Math.min(6, Math.max(2.6, hTrue / L.storeys[b])) : 0;
    const o = 8 * b;
    data[o] = Math.round(L.centre[2 * b] / q) * q; data[o + 1] = Math.round(L.centre[2 * b + 1] / q) * q; data[o + 2] = Math.round(L.ground[b] / q) * q; data[o + 3] = 0;
    data[o + 4] = seed; data[o + 5] = FAMILY[L.use[b] & 15]; data[o + 6] = fh0; data[o + 7] = hTrue;
  }
  // pass 2: the chunks
  const chunks = [];
  let P = null, Bi = null, I = null, cv = 0, ci = 0;
  const flush = () => { if (P && ci) chunks.push({ P: P.slice(0, 3 * cv), Bi: Bi.slice(0, cv), I: I.slice(0, ci) }); P = null; };
  const CH = 65536;
  const nrm = [0, 0, 0], cen = [0, 0, 0], dz = new Float32Array(3);
  const eb = new Float32Array(514), eaves = [];   // r4 c3: the roofs' areas by height (one building at a time)
  for (let b = 0; b < n; b++) {
    await lap();
    if (!on[b]) continue;
    const p0 = L.posStart[b], np = L.posStart[b + 1] - p0;
    if (!P || cv + np > CH) { flush(); const nvC = Math.min(CH, Math.max(np, nvAll)); P = new Int16Array(3 * nvC); Bi = new Uint16Array(nvC); I = new Uint16Array(3 * 2 * nvC); cv = 0; ci = 0; }
    if (ci + 3 * (L.triStart[b + 1] - L.triStart[b]) > I.length) { const J = new Uint16Array(Math.max(2 * I.length, ci + 3 * (L.triStart[b + 1] - L.triStart[b]))); J.set(I); I = J; }
    const cxq = Math.round(L.centre[2 * b] / q), cyq = Math.round(L.centre[2 * b + 1] / q), gq = Math.round(L.ground[b] / q);
    for (let v = 0; v < np; v++) { const w = 3 * (p0 + v); P[3 * (cv + v)] = L.W[w] - cxq; P[3 * (cv + v) + 1] = L.W[w + 1] - cyq; P[3 * (cv + v) + 2] = L.W[w + 2] - gq; Bi[cv + v] = b; }
    // the solid's sign (about its own centre and ground: the missing floor adds nothing), so an inward one is turned
    let vol = 0;
    const t0b = L.triStart[b], t1b = L.triStart[b + 1];
    for (let t = t0b; t < t1b; t++) {
      const a = 3 * (cv + L.local[3 * t]), c = 3 * (cv + L.local[3 * t + 1]), e = 3 * (cv + L.local[3 * t + 2]);
      vol += P[a] * (P[c + 1] * P[e + 2] - P[c + 2] * P[e + 1]) - P[a + 1] * (P[c] * P[e + 2] - P[c + 2] * P[e]) + P[a + 2] * (P[c] * P[e + 1] - P[c + 1] * P[e]);
    }
    const flip = vol < 0;
    if (flip) st.flipped++;
    /* r4 c3: the main roof's height over the ground (data texel's w, the shader's gEave): the roofs' areas (faces
       within 45 degrees of up) in 1 m bins; from the top down, the first height whose three bins hold 150 m2 or 30 %
       of all roof area (a penthouse, a lift house, a parapet's top hold less). None found, or more than 25 m under the
       top (a slender tower over a podium): 1e4, as the blocks (no rooftop rule) */
    let aTot = 0, zTop = 0;
    for (let t = t0b; t < t1b; t++) {
      const a = 3 * (cv + L.local[3 * t]), c = 3 * (cv + L.local[3 * t + 1]), e = 3 * (cv + L.local[3 * t + 2]);
      const ux = P[c] - P[a], uy = P[c + 1] - P[a + 1], uz = P[c + 2] - P[a + 2], vx = P[e] - P[a], vy = P[e + 1] - P[a + 1], vz = P[e + 2] - P[a + 2];
      const nz = (ux * vy - uy * vx) * (flip ? -1 : 1), nl = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, nz);
      if (!(nl > 0) || nz < 0.7 * nl) continue;
      const ar = 0.5 * nl * q * q, zb = Math.min(510, Math.max(1, Math.round((P[a + 2] + P[c + 2] + P[e + 2]) * q / 3)));
      eb[zb] += ar; aTot += ar; if (zb > zTop) zTop = zb;
    }
    let eave = 1e4;
    if (aTot > 0) {
      // (and 40 % of the largest roof level within 25 m of the top: a big tower's machine floor is not its roof)
      let maxW = 0;
      for (let z = zTop; z >= Math.max(1, zTop - 25); z--) maxW = Math.max(maxW, eb[z - 1] + eb[z] + eb[z + 1]);
      const need = Math.max(Math.min(150, 0.3 * aTot), 0.4 * maxW);
      for (let z = zTop; z >= 1; z--) if (eb[z - 1] + eb[z] + eb[z + 1] >= need) { eave = z + 0.5; break; }
      if (L.top[b] - L.ground[b] - eave > 25) eave = 1e4;
      eb.fill(0, 0, zTop + 2);
    }
    data[8 * b + 3] = eave; eaves.push(eave);
    const cx = cxq * q, cy = cyq * q, g = gq * q;
    for (let t = t0b; t < t1b; t++) {
      let i0 = L.local[3 * t], i1 = L.local[3 * t + 1], i2 = L.local[3 * t + 2];
      if (flip) { const s = i1; i1 = i2; i2 = s; }
      // the face in drawn metres (heights x VEX; the foot drawn down to the plane, as l2Mat's vertex does)
      const a = 3 * (cv + i0), c = 3 * (cv + i1), e = 3 * (cv + i2);
      const za = P[a + 2], zc = P[c + 2], ze = P[e + 2];
      dz[0] = za < 4 ? 0 : (za * q + g) * VEX; dz[1] = zc < 4 ? 0 : (zc * q + g) * VEX; dz[2] = ze < 4 ? 0 : (ze * q + g) * VEX;
      const ux = (P[c] - P[a]) * q, uy = (P[c + 1] - P[a + 1]) * q, uz = dz[1] - dz[0], vx = (P[e] - P[a]) * q, vy = (P[e + 1] - P[a + 1]) * q, vz = dz[2] - dz[0];
      nrm[0] = uy * vz - uz * vy; nrm[1] = uz * vx - ux * vz; nrm[2] = ux * vy - uy * vx;
      const nl = Math.hypot(nrm[0], nrm[1], nrm[2]);
      if (!(nl > 1e-9)) { st.backTris++; continue; }
      cen[0] = cx + (P[a] + P[c] + P[e]) * q / 3; cen[1] = cy + (P[a + 1] + P[c + 1] + P[e + 1]) * q / 3; cen[2] = (dz[0] + dz[1] + dz[2]) / 3;
      let faces = false;
      for (const cm of cams) {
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
  st.eaved = eaves.filter(e => e < 1e4).length;   // r4 c3: models with a main roof found under their top
  work += performance.now() - t0; maxStep = Math.max(maxStep, performance.now() - t0);
  return { chunks, data, rows: Math.ceil((2 * n) / tw), hide: hideL.map(h => Uint32Array.from(h)), stats: st, workMs: Math.round(work), maxStep: +maxStep.toFixed(1) };
}

/** Ribbons (a screen-space width, or the world width when wider) for runs of [x, y] at height z, k strong. */
function ribbonArrays(runs, z, width, k, out) {
  runs.forEach((pts, r) => {
    let s = (r * 1313) % 20000;   // metres along the run, from a place of its own (its traffic: tokyo-relight.mjs RELIT_ROAD)
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      for (const [end, side] of [[0, -1], [1, -1], [1, 1], [0, -1], [1, 1], [0, 1]]) {
        out.A.push(a[0], a[1], a[2] ?? z); out.B.push(b[0], b[1], b[2] ?? z); out.S.push(end, side, width[0], width[1]); out.D.push(s, k);
      }
      s += Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
  });
}

export async function createTokyoCity({ THREE, globe, still = false, follow = null, phone = false, holdDraw = null, cam: camIn = null, look: lookIn = null, lod2: lod2In = false, prime = null, busy = null, softGL = false, redraw = null }) {
  const base = camIn || OPENING, cam = makeCamera(base);
  const lod2 = lod2In && Math.hypot(cam.pos[0] - T0[0], cam.pos[1] - T0[1]) < MODELS_NEAR;   // only a view that stands near them asks for the detailed models
  /* T3 (inspection 2026-11-29): the low buildings and the detailed models land late; under reduced motion or paused no
     frame loop draws them, so each asks for a frame when it is added (next.mjs: settles a paused level, then one frame) */
  let late = 0;   // how many of them have come: part of stamp(), so a scene that is not running draws the film again for each
  const lateDrawn = () => { late++; if (typeof redraw === 'function') { try { redraw(); } catch { /* the next frame shows it */ } } };
  const timing = { maxSlice: 0, slices: 0, steps: {}, soft: !!softGL };   // softGL: a software rasteriser draws (sliceBudget)
  let tm = performance.now();
  const mark = k => { const n = performance.now(); timing.steps[k] = Math.round(n - tm); tm = n; };
  const bend = BENDS[lookIn?.bend] != null ? lookIn.bend : BEND;   // the designed bend (gentle); others only under ?sceneDebug=1 (next.mjs)
  const bendOf = bend === 'none' ? 0 : base.bend ? 1 / (2 * base.bend) : BEND_K(bend);   // a view may bring its own bend; ?bend=none: a flat plain
  const v3 = () => new THREE.Vector3();
  const U = {
    uLens: globe.U.uLens, uRes: globe.U.uRes, uDpr: globe.U.uDpr,
    uFocal: { value: cam.f }, uLensK: { value: cam.k }, uClock: { value: 0 }, uStill: { value: still ? 1 : 0 },
    uDraw: { value: still ? 1e4 : 0 },
    uCamPos: { value: v3() }, uCamF: { value: v3() }, uCamR: { value: v3() }, uCamU: { value: v3() }, uSun: { value: new THREE.Vector3(-0.3, -0.6, 0.74) },
    // T7: the light (tokyo-light.mjs), set in update
    uSunCol: { value: v3() }, uZen: { value: v3() }, uMid: { value: v3() }, uHor: { value: v3() }, uSunSide: { value: v3() }, uAmb: { value: v3() },
    uLimb: { value: v3() }, uCloudLit: { value: v3() }, uCloud: { value: 0 }, uCloudH: { value: 9000 }, uCloudA: { value: 0.7 },
    uCloudM: { value: new Float32Array([1 / 1900, 0, 0, 1 / 1900]) }, uCloudTh: { value: 0.505 }, uCloudS: { value: new THREE.Vector4(0.17, 620, 2, 3) }, uDawn: { value: 0 },
    uFocus: { value: new THREE.Vector2(...base.target) }, uBendK: { value: bendOf }, uDipZ: { value: 0 },
    uWin: { value: new THREE.Vector4() }, uSunK: { value: 0 }, uDay: { value: 0 }, uTwi: { value: 0 }, uHazeK: { value: 1 }, uWet: { value: 0 }, uRain: { value: 0 },
    uGlitter: { value: 0 }, uOver: { value: 0 }, uCityGlow: { value: 1 }, uTraffic: { value: 0.7 }, uShadow: { value: phone ? 0 : 1 },
    uHubs: { value: HUBS.map(([lon, lat]) => new THREE.Vector2(...ground(lon, lat))) },
    uCov: { value: null }, uCity: { value: new THREE.Vector4() },
    uOcc: { value: null }, uLit: { value: new THREE.Vector4(0, 0.12, 0, 0) },
    uL2Fade: { value: 0 },   // r4 l2: the detailed models' share in the swap (0 none, 1 in and their blocks gone)
    uDiveMask: { value: new THREE.Vector4(0, 0, 1e9, 2e9) }, uFogT: { value: 1e9 }, uRoofK: { value: 0 }, uLineK: { value: 1 },   // T7 dive (setDive)
    uDiveBall: { value: 0 }, uDiveOpen: { value: 0 },   // T7 points2: the dive's ball shade on the ground; and the ground's edge along the wards (setDive)
  };
  const bendK0 = U.uBendK.value;
  /** T7 dive: the low buildings and the detailed models are built after a dive in flight, or while one that comes from the Earth still waits over Japan (busy: next.mjs, the story's). */
  const quiet = () => (typeof busy === 'function' ? !busy() : !dive);
  const waitQuiet = async () => { while (!quiet()) await new Promise(r => setTimeout(r, 150)); };
  let dive = null;   // T7 dive: { tilt, heading, dist, target, focal, bendK, mask: [x, y, r0, r1], fogT, roofK, follow, labels }
  const look = { time: lookIn?.time ?? null, weather: lookIn?.weather || 'clear' };
  const LS = {};
  const sunV = [0, 0, 1];
  const root = new THREE.Group();
  root.visible = false;
  let fadeK = 0;   // the level's share of the ring: the film develops it (tokyo-film.mjs setFade), the shaders do not know of it
  const premul = { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
  const additive = { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };

  // ---- the first file (every block of 14 m and over), fetched and decoded in slices
  const groundP = loadGround();   // T7: the true water and the open land, fetched beside the first file
  groundP.catch(() => {});
  /* r4 l2: the detailed models' file (desktop only; next.mjs decides), asked for as soon as the first file is in (asked
     for beside it, its gunzip had slowed the first file by about 20 ms and the landing by 30 to 50): fetched and
     gunzipped while the level builds, decoded and built after it lands */
  const l2S = { state: lod2 ? 'waiting' : 'off', rawHeld: lod2, buildings: 0, triangles: 0, vertices: 0, chunks: 0, gpuBytes: 0, blockHideBytes: 0 };
  const l2T0 = performance.now();
  const A = await loadCityAsync(URL_A, { slice: () => budgetOf(timing), pause: () => yieldTo(timing) });
  timing.fetchA = A.fetchMs; mark('a');
  A.ground.fill(0);   // the level draws no hills, so a building stands on the plain (its walls had run down to the sea)
  const patched = patchCity(A);   // the city's own block under each tower, put right before the heights are read
  let l2RawP = lod2 ? fetchLod2Raw() : null;   // T12: let go once read (the promise had held the unzipped bytes for the page's life)
  if (l2RawP) { l2S.state = 'fetching'; l2RawP.then(r => { l2S.fetchMs = Math.round(performance.now() - l2T0); l2S.rawBytes = r.byteLength; if (l2S.state === 'fetching') l2S.state = 'fetched'; }, () => {}); }
  /* the low buildings' file as well, on the desktop: it is in when the level is made, or soon after. Asked for only then it came 0.4 to 0.7 s later (50 and 100 Mbit/s), and who falls straight from the Earth had to wait for it (loadB) */
  const tB = performance.now(); let rawBP = phone ? null : fetchLod2Raw(URL_B);
  rawBP?.then(() => { timing.fetchB = Math.round(performance.now() - tB); }, () => {});
  const GR = await groundP;
  const tex8 = (data, n) => {
    const t = new THREE.DataTexture(data, n, n, THREE.RedFormat, THREE.UnsignedByteType);
    Object.assign(t, { flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1 });
    t.needsUpdate = true; return t;
  };
  { const n = GR.header.park.n, [x0, y0, x1, y1] = GR.header.box, i = x => Math.floor((x - x0) / (x1 - x0) * n), j = y => Math.floor((y1 - y) / (y1 - y0) * n); for (let r = j(-2560); r <= j(-3560); r++) for (let c = i(-420); c <= i(620); c++) GR.park[r * n + c] = 255; }   // the old gun batteries and the bird island in front of Odaiba are woods
  const waterTex = tex8(GR.water, GR.header.water.n), parkTex = tex8(GR.park, GR.header.park.n);
  const gBox = GR.header.box;   // x0, y0, x1, y1; the textures' row 0 is the north
  mark('ground');

  // ---- the old map's trains, roads, water and names (tokyo.mjs buildCitySteps: in slices, about 45 ms in all)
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

  // ---- the cover: where buildings stand (sharp), the light they spill into the streets (soft), the built land (wide)
  const hb = A.header.bounds, bx = [hb[0] - 1500, hb[1] - 1500, hb[2] + 1500, hb[3] + 1500];   // the wards with a margin
  /* stage 3: the sharp cover 2048 on the desktop, 1024 on the phone (was 3072: 37.7 MB of graphics memory); the soft
     and wide layers keep their sizes (384, 48), so the streets' glow keeps its spread */
  const cw = COVER_PX[phone ? 'phone' : 'desk'], ch = cw, span = Math.max(bx[2] - bx[0], bx[3] - bx[1]);
  const cpx = span / cw, cx0 = bx[0], cy0 = bx[1];
  const cov = document.createElement('canvas'); cov.width = cw; cov.height = ch;
  const g2 = cov.getContext('2d');
  g2.fillStyle = '#000'; g2.fillRect(0, 0, cw, ch); g2.fillStyle = '#fff';
  /* T7: the cover carries each block's height in its red (metres / 1.5) for the shadows; its green is the cover */
  const hStyle = Array.from({ length: 256 }, (_, i) => `rgb(${i},255,0)`);
  const soft = document.createElement('canvas'); soft.width = 384; soft.height = 384;
  const wide = document.createElement('canvas'); wide.width = 48; wide.height = 48;
  const s2 = soft.getContext('2d'), w2 = wide.getContext('2d');
  const covTex = new THREE.CanvasTexture(cov), softTex = new THREE.CanvasTexture(soft), wideTex = new THREE.CanvasTexture(wide);
  for (const t of [covTex, softTex, wideTex]) Object.assign(t, { generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, colorSpace: THREE.NoColorSpace });
  async function fillCover(d) {
    let t0 = performance.now();
    for (let b = 0; b < d.n; b++) {
      /* Z2 (T10): the slice is checked every 64 buildings (every 1024 had run 150 ms between checks at 4x CPU) */
      if ((b & 63) === 63) { const dt = performance.now() - t0; if (dt > budgetOf(timing)) { timing.maxSlice = Math.max(timing.maxSlice, dt); timing.slices++; await yieldTo(timing); t0 = performance.now(); } }
      g2.fillStyle = hStyle[Math.min(255, Math.max(0, Math.round((d.ground[b] + Math.max(d.height[b], d.peak[b] > d.height[b] * TOWER.ratio && d.peak[b] > TOWER.min ? d.peak[b] : 0)) / 1.5)))];   // the drawn top (above sea level, as the walls)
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
    s2.imageSmoothingEnabled = true; s2.imageSmoothingQuality = 'high'; s2.drawImage(cov, 0, 0, soft.width, soft.height);
    w2.imageSmoothingEnabled = true; w2.imageSmoothingQuality = 'high'; w2.drawImage(soft, 0, 0, wide.width, wide.height);
    covTex.needsUpdate = softTex.needsUpdate = wideTex.needsUpdate = true;
  }
  await fillCover(A);
  mark('coverA');
  const uCity = new THREE.Vector4(cx0, cy0, cx0 + cw * cpx, cy0 + ch * cpx);
  U.uCov.value = covTex; U.uCity.value.copy(uCity);
  /* round 4 c2: THE CITY'S OPENNESS, made once at load (and again when the low buildings arrive): every building's
     footprint area laid flat from above onto a grid of about 32 m (64 m on the phone) over the same box as the cover,
     with its height, then blurred (two box blurs a field, about a gaussian), so the light can tell a narrow street among
     tall blocks from an open avenue. One texture, read by the ground and the walls: no draw per frame.
     R: the cover near (sigma about 37 m); G: the cover near, weighted by sqrt(height / 150 m); B: the same weighted
     cover wide (sigma about 120 m); A: the mean height of what stands near (m / 2). (re-implemented from the idea of
     jeantimex/tokyo's contact shadows: a flat mask from above, blurred, darkening the ground) */
  const occN = phone ? 512 : 1024, occPx = (cw * cpx) / occN;
  const occ = occGrid(occN, occPx, cx0, cy0), occData = occ.data;   // Z2 (T10): the grid and its steps at module level
  const occTex = new THREE.DataTexture(occData, occN, occN, THREE.RGBAFormat, THREE.UnsignedByteType);
  Object.assign(occTex, { flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1 });
  /* Z2 (inspection T10): a generator's steps run until the slice is spent, then the frame is given back (yieldTo), as
     the build's other slices; w.ms counts the work */
  async function runSteps(it, w) {
    let t0 = performance.now();
    let r = it.next();
    for (; !r.done; r = it.next()) {
      const dt = performance.now() - t0;
      if (dt > budgetOf(timing)) { w.ms += dt; timing.maxSlice = Math.max(timing.maxSlice, dt); timing.slices++; await yieldTo(timing); t0 = performance.now(); }
    }
    w.ms += performance.now() - t0;
    return r.value;
  }
  async function makeOcc(d, last) {
    const w = { ms: 0 };
    await runSteps(occSplatSteps(occ, d), w);
    await runSteps(occPackSteps(occ, phone ? 2 : 4), w);
    occTex.needsUpdate = true;
    if (last) occRelease(occ);   // the grids and the scratch are not needed once the last file is in (T12)
    (timing.occMs || (timing.occMs = [])).push(Math.round(w.ms));
  }
  await makeOcc(A, phone);
  mark('occ');
  U.uOcc.value = occTex;

  // ---- the ground, the water and the sky: one quad over the ring, each pixel casting its ray onto the curved ground
  /* the ground, the water and the sky (tokyo-relight.mjs RELIT_GROUND): one quad over the ring at the far plane, drawn after
     the buildings, so it is worked out only where it shows */
  const opaque = { depthWrite: true, depthTest: true }, FULL = /* glsl */`uniform vec4 uLens; uniform vec2 uRes; void main(){ gl_Position = vec4((uLens.xy + position.xy * (uLens.z + 3.0)) / uRes * 2.0 - 1.0, 1.0, 1.0); }`;
  const groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { ...U, uMasks: { value: masks }, uSoft: { value: softTex }, uWide: { value: wideTex }, uBox: { value: new THREE.Vector4(BOXM.x0, BOXM.y0, BOXM.x1, BOXM.y1) }, uWater: { value: waterTex }, uPark: { value: parkTex }, uGBox: { value: new THREE.Vector4(...gBox) } },
    vertexShader: FULL, fragmentShader: FRAG + `const vec4 BEACH = vec4(${[...BEACH.u, ...BEACH.v].map(v => v.toFixed(1)).join(', ')});\n` + RELIT_GROUND, blending: THREE.NoBlending, depthWrite: false, depthTest: true,
  }));
  groundMesh.frustumCulled = false; groundMesh.renderOrder = 5.425;
  root.add(groundMesh);

  // ---- the main roads and the rail lines: ribbons a few pixels wide; near the eye cut to the lens
  const rib = { A: [], B: [], S: [], D: [] };
  const toLens = runs => (base.lens ? runs.map(r => r.flatMap((p, i) => { if (!i) return [p]; const q = r[i - 1], n = cutsFor([cam.pos], q[0], q[1], 0, p[0], p[1], 0); return Array.from({ length: n }, (_, k) => { const u = (k + 1) / n; return p.map((v, d) => (d < q.length ? q[d] + (v - q[d]) * u : v)); }); })) : runs);
  const overBridge = r => (isBridgeRun(r) ? cutRun(r, 40).map(p => (onBridge(...p) ? [...p, deckAt(...p) * VEX + 2] : p)) : r);   // the expressway goes up on to the bridge's deck
  const offDeck = p => !(Math.hypot(p[0] + 1225, p[1] + 2380) < 40 || Math.hypot(p[0] + 95, p[1] + 2790) < 20);   // the Yurikamome's two points beside the bridge: its own track is the bridge's lower deck
  /* the other expressways over open water near the eye are marked as decks too: their own height over the plain's 14 (crossings) */
  const wetAt = (x, y) => { const n = GR.header.water.n, u = Math.floor((x - gBox[0]) / (gBox[2] - gBox[0]) * n), v = Math.floor((gBox[3] - y) / (gBox[3] - gBox[1]) * n); return u >= 0 && v >= 0 && u < n && v < n && GR.water[v * n + u] < 128; };
  const overWater = r => (!r.some(p => Math.hypot(p[0] - cam.pos[0], p[1] - cam.pos[1]) < 9000) ? r : (isBridgeRun(r) ? r : cutRun(r, 90)).map(p => (p.length < 3 && Math.hypot(p[0] - cam.pos[0], p[1] - cam.pos[1]) < 7000 && wetAt(...p) ? [...p, WAY * VEX + 2] : p)));   // the bridge's own run goes on over the water past its ways up
  ribbonArrays(toLens(layerRuns('motorway').map(overBridge).map(overWater)), 14, [0.9, 9], 0.15, rib);
  ribbonArrays(toLens(layerRuns('trunk')), 1, [0.7, 7], 0.14, rib);
  ribbonArrays(toLens(layerRuns('primary')), 1, [0.6, 6], 0.11, rib);
  ribbonArrays(toLens(layerRuns('lines').map(r => r.filter(offDeck)).filter(r => r.length > 1)), 10, [0.6, 5], 0.07, rib);
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.Float32BufferAttribute(rib.A, 3));
  rg.setAttribute('aB', new THREE.Float32BufferAttribute(rib.B, 3));
  rg.setAttribute('aS', new THREE.Float32BufferAttribute(rib.S, 4));
  rg.setAttribute('aD', new THREE.Float32BufferAttribute(rib.D, 2));
  const ribbonMesh = new THREE.Mesh(rg, new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: GLSL + /* glsl */`
      attribute vec3 aB; attribute vec4 aS; attribute vec2 aD; varying float vK, vT, vEdge, vHalf, vAl, vW, vTo, vNear, vPx, vDeck;
      void main(){
        vDeck = step(14.3, position.z);   // over the water, on a deck
        vec3 ca = camOf(position), cb = camOf(aB);
        if (ca.z < NEAR_M || cb.z < NEAR_M) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        vec2 da = devOf(ca), db = devOf(cb), dir = db - da;
        float L = length(dir); dir = L > 1e-4 ? dir / L : vec2(1.0, 0.0);
        vec3 c = mix(ca, cb, aS.x); vec2 dv = mix(da, db, aS.x);
        float worldPx = aS.w * 2.5 * lensScale(c) * uLens.z, wTrue = max(worldPx, aS.z * uDpr);
        /* stage 3: never under LINE_FLOOR css px wide (a thinner line shimmered as the camera turned): the excess
           width is taken out in its light, so the line fades rather than narrows; the edge anti-aliased below */
        vNear = (1.0 - smoothstep(1300.0, 2300.0, c.z)) * step(5.5, aS.w) * (1.0 - step(20.0, position.z)); vPx = lensScale(c) * uLens.z;   // near the eye a main road lies there as wide as it is
        float wpx = clamp(wTrue, ${LINE_FLOOR.toFixed(2)} * uDpr, mix(7.0, 60.0, vNear) * uDpr);
        float hw = 0.5 * wpx + 0.75 * uDpr;
        dv += vec2(-dir.y, dir.x) * aS.y * hw;
        vAl = aD.x + aS.x * length(aB.xy - position.xy); vW = aS.w; vK = aD.y;
        vT = length(c); vEdge = aS.y * hw; vHalf = 0.5 * wpx;   // the distance from the line's middle in device px, and its half width
        vK *= min(1.0, wTrue / wpx);                             // a line thinner than the floor fades instead
        /* far out a road that runs across the view lies edge on, a tenth as wide as it is long to the eye: its light goes down with
           it, or the plain's roads add up to one white line along the horizon */
        vec2 rw = normalize(aB.xy - position.xy + 1e-4); vec3 pm = mix(position, aB, aS.x) + vec3(-rw.y, rw.x, 0.0) * aS.w * 2.5;
        vTo = dot(rw, normalize(uCamPos.xy - pm.xy));   // how far the way along the run comes toward the eye (1), across the view (0), away (-1)
        vK *= mix(0.10, 1.0, smoothstep(0.05, 0.9, abs(dot(devOf(camOf(pm)) - mix(da, db, aS.x), vec2(-dir.y, dir.x))) / (aS.z * uDpr)));
        vK *= max(mix(0.0, 1.0, smoothstep(260.0, 1100.0, c.z)) + step(20.0, position.z), vNear * 0.8);   // up close a road is the ground's own street (the bridge keeps its own)
        vK *= mix(1.0, smoothstep(0.004, 0.02, occAt(pm.xy).z), smoothstep(5000.0, 6500.0, c.z));   // none on the bare plain past the wards' blocks (as the trains)
        vK *= limbCut(mix(position, aB, aS.x)) * uLineK;         // round 2: none past the bent horizon (T7 dive: the lines come as the view comes down)
        gl_Position = clipOfDev(dv, c.z - 2.0);
      }`,
    fragmentShader: FRAG + RELIT_ROAD,
    depthWrite: false, depthTest: true, ...premul,
  }));
  ribbonMesh.frustumCulled = false; ribbonMesh.renderOrder = 5.43;
  root.add(ribbonMesh);

  /* T7: the buildings. Each building's use (FAMILY) picks its facade from a small family of colours; its storeys (or
     its height over a usual storey) and bays of about 3 m make a window grid drawn in the wall's shader: by day glass
     against the wall, the sky mirrored in the offices' curtain walls; by night each pane lit or dark by a stable hash
     against the lit share of its use at this hour (tokyo-light.mjs). Shops carry small sign patches in a few accent
     colours on their lowest floors (no words). Roofs lighter than walls, with plant on them. Shadows from the blocks'
     height field (desktop). */
  const bMat = new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: GLSL + /* glsl */`
      attribute vec4 aAux; attribute vec3 aUse; attribute float aHid;
      varying vec4 vB; varying vec2 vN; varying float vT; varying vec3 vP; varying vec3 vU; varying float vHid;
      const float FAM[16] = float[16](${FAMILY.map(v => v.toFixed(1)).join(', ')});
      void main(){
        /* r4 l2: a block a detailed model replaces: dissolved during the swap (the fragment), gone once it is over */
        vHid = aHid;
        if (aHid > 0.5 && uL2Fade > 0.999) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        vec3 pw = vec3(position.xy * ${PACK.xy.toFixed(3)}, position.z * ${PACK.z.toFixed(3)});   // the 16-bit vertex (PACK)
        vec3 c = camOf(pw);
        float nq = aAux.w + 32768.0, nxq = floor(nq / 256.0 + 0.001);
        vN = vec2(nxq - 127.0, nq - nxq * 256.0 - 127.0) / 127.0;
        vB = vec4(aAux.x * ${PACK.u.toFixed(3)}, aAux.y * ${PACK.g.toFixed(3)}, (aAux.z + 32768.0) / 65536.0, dot(vN, vN) < 0.25 ? 1.0 : 0.0);
        vU = vec3(FAM[int(aUse.x + 0.5) & 15], 0.0, aUse.z * 2.0);   // z: the block's top (m above its ground)
        vU.y = aUse.y > 0.5 ? 2.4 + 0.25 * aUse.y : 0.0;          // the storey height (m), 0 when not given
        vT = length(c); vP = pw;
        gl_Position = clipOfDev(devOf(c), c.z);
      }`,
    fragmentShader: FRAG + CITY_GLSL + RELIT_CITY + L2_DITHER + /* glsl */`
      varying vec4 vB; varying vec2 vN; varying float vT; varying vec3 vP; varying vec3 vU; varying float vHid;
      /* round 4 c2: the blocks call the shared building light (CITY_GLSL): their wall coordinate is baked (vB.x) */
      void main(){
        if (vHid > 0.5 && l2Dither() < uL2Fade) discard;   // r4 l2: the swap: each pixel this block's or its model's, never both
        if (limbCut(vP) < 0.5) discard;   // round 2: the planet's curve hides what lies past the horizon
        float h = vP.z / ${VEX.toFixed(3)} - vB.y;
        vec3 n3 = vB.w > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(vN, 0.0);
        vec3 col, emit;
        cityShade(vP, n3, h, vB.z, vU.x, vU.z, vU.y, vB.x, col, emit);
        gl_FragColor = vec4(throughAir(relitSurface(vP, n3, h, vB.z, vU.z, col, emit), vP, vT), 1.0);
      }`,
    ...opaque,
  });
  /* the buildings' depth first, with almost nothing in the fragment, so each pixel's wall is lit once and not once for every
     wall behind it. Pushed a hair away, so the lit pass always finds itself in front. */
  const depthTwin = (mat, frag) => new THREE.ShaderMaterial({ uniforms: mat.uniforms, vertexShader: mat.vertexShader, fragmentShader: FRAG + L2_DITHER + frag, colorWrite: false, ...opaque, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });
  const bPre = depthTwin(bMat, 'varying vec3 vP; varying float vHid; void main(){ if ((vHid > 0.5 && l2Dither() < uL2Fade) || limbCut(vP) < 0.5) discard; gl_FragColor = vec4(0.0); }');
  const twin = (mesh, mat) => { const t = new THREE.Mesh(mesh.geometry, mat); t.frustumCulled = false; t.renderOrder = 5.405; mesh.add(t); };
  /* T7: the red aviation lights on the roofs over AVIATION_M, blinking slowly by night (points) */
  const avP = []; let avCount = 0;
  const avGeo = new THREE.BufferGeometry();
  const avMat = new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: GLSL + /* glsl */`
      attribute float aPh; varying float vA;
      void main(){
        vec3 c = camOf(position);
        float blink = uStill > 0.5 ? 1.0 : smoothstep(0.25, 0.75, 0.5 + 0.5 * sin(uClock * 2.4 + aPh * 6.2832));
        vA = blink * (1.0 - uDay) * (1.0 - fogOf(length(c)) * 0.85) * drawK(${v2(DRAW.windows)}) * limbCut(position);
        gl_PointSize = (c.z > NEAR_M && vA > 0.01) ? uDpr * clamp(12000.0 / c.z, 1.3, 2.6) * lensSwell(c) * RING_K : 0.0; vA *= mix(0.45, 1.0, (RING_K - 0.65) / 0.35);   // a small ring has as many towers: smaller and dimmer, or the skyline turns red
        gl_Position = clipOfDev(devOf(c), c.z * 0.995);
      }`,
    fragmentShader: FRAG + /* glsl */`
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
  /* r4 l2: the blocks the detailed models replace: per city file its hide attribute and block vertex ranges; l2Hide the
     models' list per file once they are built. Either order: whichever comes second applies it. */
  const blockParts = [null, null];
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
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(BA.P, 3));
    g.setAttribute('aAux', new THREE.BufferAttribute(BA.X, 4));
    g.setAttribute('aUse', new THREE.BufferAttribute(BA.U, 3));
    /* r4 l2: a byte a vertex, 1 where a detailed model replaces the block (written when the models are built, or here
       when this file comes after them) */
    const hid = new THREE.BufferAttribute(new Uint8Array(BA.P.length / 3), 1);
    g.setAttribute('aHid', hid);
    blockParts[key === 'a' ? 0 : 1] = { hid, vr0: BA.vr0, vr1: BA.vr1 };
    if (l2Hide) hideBlocks(key === 'a' ? 0 : 1);
    addAviation(BA.aviation);
    g.setIndex(new THREE.BufferAttribute(BA.I, 1));
    const mesh = new THREE.Mesh(g, bMat);
    mesh.frustumCulled = false; mesh.renderOrder = 5.41; twin(mesh, bPre);
    if (key === 'b' && prime) prime(mesh).then(() => { root.add(mesh); lateDrawn(); });   // T7 points: on the GPU a frame before it is drawn
    else { root.add(mesh); if (key === 'b') lateDrawn(); }   // T3
    const s = BA.stats;
    Object.assign(parts[key], { state: 'landed', buildings: s.buildings, outView: s.outView, small: s.small, backWalls: s.backWalls, towers: s.towers, cut: s.cut, vertices: BA.P.length / 3, triangles: BA.I.length / 3, bytes: BA.P.byteLength + BA.X.byteLength + BA.I.byteLength });
  };
  const opening = base === OPENING, cams = opening ? reachCams(base, ...CULL.walk, REACH) : reachCams(base), size = opening ? (phone ? CULL.phoneLens : CULL.deskLens) : phone ? CULL.phone : CULL.desk;
  for (const c of cams) { c.bk = U.uBendK.value; c.fo = base.target; }   // round 2: the cull sees the bent ground
  /* what no eye here can see is not built (tokyo-seen.mjs): the blocks that pass the view's own cull, walked outward from the
     eye. More than half of them stand wholly behind something nearer. The tall ones first; the low ones, when they come, are
     walked with the tall ones among them. */
  const isTower = (d, b) => d.peak[b] > d.height[b] * TOWER.ratio && d.peak[b] > TOWER.min, topsOf = d => Float32Array.from({ length: d.n }, (_, b) => (isTower(d, b) ? d.peak[b] : d.height[b]));
  const eyes = cams.slice(0, 5).map(c => c.pos), fall = (x, y) => ((x - base.target[0]) ** 2 + (y - base.target[1]) ** 2) * bendK0 + ((x - eyes[0][0]) ** 2 + (y - eyes[0][1]) ** 2) / (2 * R_EARTH);   // the level's own bend and eye, not the live ones: the low ones may be built while a fall waits over Japan
  async function inSight(d, keep, among = []) {
    const tops = topsOf(d), can = new Uint8Array(d.n), w = { ms: 0 };
    for (let b = 0, t0 = performance.now(); b < d.n; b++) { if ((b & 255) === 255 && performance.now() - t0 > budgetOf(timing)) { await yieldTo(timing); t0 = performance.now(); } if (keep(b) && buildingSeen(d, b, tops[b], cams, size) === 1) can[b] = 1; }
    const mine = blocksOf(d, tops, b => can[b] === 1); if (!base.lens) return { can, part: mine };
    const seen = (await runSteps(seenSteps(eyes, [...among, mine], { vex: VEX, fall }), w)).at(-1); (timing.seenMs || (timing.seenMs = [])).push(Math.round(w.ms));
    return { can: seen, part: mine };
  }
  const sightA = await inSight(A, b => !patched.drop.has(b)); mark('sightA');
  addPart(await buildingArrays(THREE, A, b => sightA.can[b] === 1, timing, cams, size, true), 'a');
  mark('buildA');

  // ---- the landmarks by hand, and the trees near the eye
  const kit = makeKit();
  tokyoTower(kit); await pause();
  skytree(kit, { violet: Math.floor((Date.now() / 3600000 + 9) / 24) % 2 === 1 }); rainbowBridge(kit);   // the Skytree's two dresses take turns, a day each
  fujiTV(kit); await pause();
  const roofs = opening ? await runSteps(rooftops(kit, A, b => sightA.can[b] === 1 && !isTower(A, b), cam.pos, phone ? { least: 2.4e-3 } : {}), { ms: 0 }) : 0;   // what stands on the roofs near the eye
  const groundAt = (name, x, y, out) => { const n = GR.header[name].n, u = Math.floor((x - gBox[0]) / (gBox[2] - gBox[0]) * n), v = Math.floor((gBox[3] - y) / (gBox[3] - gBox[1]) * n); return u < 0 || v < 0 || u >= n || v >= n ? out : GR[name][v * n + u]; };
  const shoreAt = (x, y, out = 0) => (groundAt('water', x, y, out) - 128) * 0.5;   // metres to the shore, under 0 on the water
  if (!phone) crossings(kit, (x, y) => shoreAt(x, y, 255), cam.pos);
  const kitCounts = kit.counts(); await pause();
  for (const m of kitMeshes(kit, { THREE, U, premul, FRAG, GLSL, VEX })) root.add(m);
  let trees = 0;
  if (cam.pos[2] < 1500) {
    const e = cam.pos, k = Math.min(1, 520 / Math.hypot(base.target[0] - e[0], base.target[1] - e[1])), spot = [e[0] + (base.target[0] - e[0]) * k, e[1] + (base.target[1] - e[1]) * k, 640];
    const near = [];   // the blocks round the spot: no tree stands in one
    for (let b = 0; b < A.n; b++) { const v0 = A.vertStart[A.ringStart[b]], v1 = A.vertStart[A.ringStart[b] + 1]; if (Math.hypot(A.xy[2 * v0] - spot[0], A.xy[2 * v0 + 1] - spot[1]) < 1750) near.push([v0, v1]); }
    const inside = (x, y) => near.some(([v0, v1]) => { let on = false; for (let v = v0, w = v1 - 1; v < v1; w = v++) { const ay = A.xy[2 * v + 1], by = A.xy[2 * w + 1]; if ((ay > y) !== (by > y) && x < ((A.xy[2 * w] - A.xy[2 * v]) * (y - ay)) / (by - ay) + A.xy[2 * v]) on = !on; } return on; });
    const list = treeSpots({ parkAt: (x, y) => (onBeach(x, y, shoreAt(x, y)) ? 0 : groundAt('park', x, y, 0) / 255), landAt: shoreAt, builtAt: inside }, spot);
    list.push(...roadTrees([...layerRuns('motorway'), ...layerRuns('trunk'), ...layerRuns('primary')], [spot[0], spot[1], phone ? 700 : 1500], (x, y) => shoreAt(x, y) > 6 && !inside(x, y)));
    trees = list.length / 5; if (trees) root.add(treeMesh(list, { THREE, U, premul, FRAG, GLSL, VEX }));
  }

  /* ---- what moves (tokyo-movers.mjs), all of it placed in the vertex shader from baked paths and one clock; under reduced
     motion (uStill) every train stands at a station, every car where it was put; paused, the clock stops.
     TRAINS: one instanced strip of NC_MAX quads a set, its cars' ends found on the path back from its head. Sized for the
     opening view: far off a set is drawn with half as many cars, each long enough to see, and half as long again. */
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
  const LIGHT_OF = /* glsl */`vec3 lightOf(){ return uAmb * 0.75 + uSunCol * uSunK * (max(uSun.z, 0.0) * 0.9 + 0.25); }`;
  const trainMesh = new THREE.Mesh(strip, new THREE.ShaderMaterial({
    uniforms: { ...U, uPath3: { value: path3 } },
    vertexShader: GLSL + /* glsl */`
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
        if (aI3.y < 900.0) { A.z = aI3.y; B.z = aI3.y; }
        a *= limbCut(A);
        vec3 ca = camOf(A), cb = camOf(B);
        a *= mix(1.0, smoothstep(0.004, 0.02, occAt(A.xy).z), smoothstep(5000.0, 6500.0, length(ca)));   // far off only where there is a city to run through: on the bare plain past the wards' blocks a set was a coloured bar
        if (a < 0.003 || ca.z < 120.0 || cb.z < 120.0) return;
        vec2 da = devOf(ca), db = devOf(cb), dd = db - da; float L = length(dd);
        vec2 dir = L > 1e-3 ? dd / L : vec2(1.0, 0.0), nrm = vec2(-dir.y, dir.x);
        float hw = max(aI3.x * 0.5 * lensScale(ca) * uLens.z, aI3.z * uDpr * RING_K * mix(1.0, lensSwell(ca), 0.5)), pad = 0.75 * uDpr;
        vec2 dv = mix(da - dir * pad, db + dir * pad, e) + nrm * side * (hw + pad);
        vK = vec4(mix(-pad, L + pad, e), side * (hw + pad), hw, L);
        vI = vec4(j, cars, aI2.w, 0.0); vBody = aI2.rgb;
        vec3 c = mix(ca, cb, e);
        vT = length(c); vP = mix(A, B, e); vA = a * mix(1.0 - 0.9 * smoothstep(6000.0, 10500.0, vT), 1.0, uWin.w);   // by day a set ten kilometres off is not to be seen: drawn at its least width it would be a coloured line on the horizon
        gl_Position = clipOfDev(dv, c.z * 0.985 - 60.0);   // tested against a depth pulled forward: only near blocks hide a train
      }`,
    fragmentShader: FRAG + LIGHT_OF + /* glsl */`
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

  /* CARS: a short stroke each along its road, on the roads' straight pieces (tokyo-movers.mjs buildCars3), only the pieces a
     reachable camera sees. By day a car's own paint; from dusk its lamps trail behind it: white toward the eye, red going
     away, so the two ways of a road read as two streams; their number by the hour (uTraffic). On the Rainbow Bridge they
     drive on its deck. Their pace: the level's time-lapse far off, eased to a stream one can follow near the eye. */
  const pcc = [0, 0, 0], eyeXY = cam.pos;
  const pace = (x, y) => { const t = Math.min(1, Math.max(0, (Math.hypot(x - eyeXY[0], y - eyeXY[1]) - 2600) / 3600)); return NEAR_LAPSE + (TIME_K3 - NEAR_LAPSE) * t * t * (3 - 2 * t); };
  const carData = buildCars3({
    phone, pace, lift: (name, pts) => name === 'motorway' && isBridgeRun(pts), onLift: onBridge,
    keep: (x, y) => cams.some(c => { project(c, x, y, -((x - c.fo[0]) ** 2 + (y - c.fo[1]) ** 2) * c.bk, pcc); return pcc[2] > NEAR && pcc[2] < 30000 && Math.hypot(pcc[0], pcc[1]) < 1.04; }),
  });
  const cg = new THREE.BufferGeometry();
  const cb3 = new THREE.InterleavedBuffer(carData, CAR_FLOATS);
  cg.setAttribute('position', new THREE.InterleavedBufferAttribute(cb3, 3, 0));   // (unused by the shader; three wants a position)
  ['aSeg', 'aCar', 'aCar2'].forEach((k, i) => cg.setAttribute(k, new THREE.InterleavedBufferAttribute(cb3, 4, 4 * i)));
  const carMesh = new THREE.Points(cg, new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: GLSL + LIGHT_OF + BRIDGE_GLSL + /* glsl */`
      attribute vec4 aSeg, aCar, aCar2;   // [a, b] [speed, phase, z, hash] [kind, length, 1 on the bridge]
      varying vec3 vC, vLamp; varying float vA, vN; varying vec2 vDir;
      void main(){
        gl_PointSize = 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        float kind = aCar2.x, Ls = aCar2.y, u = uStill > 0.5 ? aCar.y : fract(aCar.y + uClock * aCar.x);
        if (aCar.w > uTraffic * (kind < 0.5 ? 1.0 : kind < 1.5 ? 0.8 : 0.62)) return;
        vec2 along = normalize(aSeg.zw - aSeg.xy); vec3 P = vec3(mix(aSeg.xy, aSeg.zw, u), aCar.z); if (aCar2.z > 0.5) P.z = bridgeZ(P.xy);
        P.xy += vec2(-along.y, along.x) * (kind < 0.5 ? 17.0 : 12.0) * smoothstep(2600.0, 4600.0, length(camOf(P)));   // far off the two ways of a road lie a pixel apart: drawn wider, white and red stay two streams
        float a = smoothstep(0.0, 30.0, min(u, 1.0 - u) * Ls) * drawK(${v2(DRAW.movers)}) * uLineK; if (a < 0.01) return;
        a *= limbCut(P); vec3 c = camOf(P); a *= mix(1.0, smoothstep(0.004, 0.02, occAt(P.xy).z), smoothstep(5000.0, 6500.0, length(c))); if (a < 0.01 || c.z < 120.0) return;
        float h = fract(aCar.w * 7.13), T = length(c), away = step(0.0, dot(along, uCamF.xy));
        vec3 paint = h < 0.30 ? vec3(0.93) : h < 0.52 ? vec3(0.70, 0.72, 0.74) : h < 0.70 ? vec3(0.10, 0.10, 0.11) : h < 0.80 ? vec3(0.45) : h < 0.87 ? vec3(0.78, 0.12, 0.10) : h < 0.94 ? vec3(0.15, 0.27, 0.60) : vec3(0.95, 0.75, 0.15);
        vC = paint * lightOf(); vN = uWin.w;
        vLamp = away > 0.5 ? vec3(1.7, 0.10, 0.05) : vec3(1.9, 1.9, 2.0) * (kind < 0.5 ? 1.0 : 0.85);
        vA = a * (1.0 - fogOf(T) * 0.85) * mix(1.0 - smoothstep(4500.0, 9000.0, T), 0.6, vN);
        vec2 at = devOf(c), dd = devOf(camOf(P + vec3(along * 16.0, 0.0))) - at; vDir = length(dd) > 1e-3 ? normalize(dd) : vec2(1.0, 0.0);
        gl_PointSize = uDpr * mix(4.6, mix(7.0, 3.6, aCar2.z), vN) * clamp(5200.0 / T, 0.72, 1.25) * RING_K * mix(1.0, lensSwell(c), 0.5);   // on the bridge by night no longer than its lamps are apart
        gl_Position = clipOfDev(at, c.z - 15.0);
      }`,
    fragmentShader: FRAG + /* glsl */`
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
  root.add(carMesh); root.add(trainMesh);
  await pause();
  const boats = createBoats({ THREE, U, premul, FRAG, GLSL, VEX, phone }), sky = createSky({ THREE, U, premul, additive, FRAG, GLSL, phone });
  for (const m of [...boats.meshes, ...sky.meshes]) root.add(m);
  /* THE RAIN, the only one there is (the owner, 24 December 2026: "Yes, one rain"): fine and straight, light enough that the bridge and the city stay readable.
     uRain (setRain): its drops come one by one and go one by one. The wet streets and the low sky are the weather's own light (uWet, uOver). */
  const rainMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: FULL.replace('1.0, 1.0); }', '-0.98, 1.0); }'),   // in front of everything but the ring's rim
    fragmentShader: FRAG + /* glsl */`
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
  rainMesh.visible = false;   // drawn only while it rains (setRain): dry, it covered the ring to discard every pixel
  root.add(rainMesh);
  mark('scene');

  // ---- the names: small tags beside the great stations, short leaders; three on the phone
  const labelsRoot = document.createElement('div');
  labelsRoot.className = 'scene-city-labels';
  labelsRoot.setAttribute('aria-hidden', 'true');
  Object.assign(labelsRoot.style, { position: 'fixed', inset: '0', pointerEvents: 'none', zIndex: 'var(--z-content)', overflow: 'hidden' });
  const sceneRoot = document.getElementById('scene-root');
  (sceneRoot?.parentNode || document.body).insertBefore(labelsRoot, sceneRoot ? sceneRoot.nextSibling : null);
  const mk = (tag, css) => { const e = document.createElement(tag); Object.assign(e.style, { position: 'absolute', left: '0', top: '0', opacity: '0', visibility: 'hidden', willChange: 'transform, opacity', pointerEvents: 'none', ...css }); labelsRoot.appendChild(e); return e; };
  /* a name needs its place: only where the wards' blocks stand (Shibuya's are not among them: its name had pointed at bare ground) */
  const blocksBy = (x, y, r = 450) => { let k = 0; for (let b = 0; b < A.n; b++) { const v = 2 * A.vertStart[A.ringStart[b]]; if (Math.abs(A.xy[v] - x) < r && Math.abs(A.xy[v + 1] - y) < r) k++; } return k; };
  const names = C.names.filter(n => n.name !== 'HANEDA' && blocksBy(n.x, n.y) > 40);
  const labels = names.map(n => {
    const lead = mk('span', { width: '1px', height: '1px', background: '#dff6ff', transformOrigin: '0 50%' });
    const el = mk('div', {
      whiteSpace: 'nowrap', fontFamily: 'var(--font-display)', fontSize: 'var(--label-map)', lineHeight: '1', letterSpacing: '0.01em',
      fontVariantLigatures: 'none', color: '#e9f7ff', textShadow: '0 0 2px #02040a, 0 0 3px #02040a, 0 0 6px rgba(2, 4, 10, 0.9)',
    });
    el.dataset.cityLabel = n.name.toLowerCase();
    el.textContent = n.name.toLowerCase().replace(/(^|[ -])([a-z])/g, (m, a, b) => a + b.toUpperCase());   // the table keeps its keys in capitals
    return { ...n, el, lead, w: 0, h: 0, shown: false, box: null, leader: null, tx: '', ltx: '', op: '' };
  });
  const items = labels.map(() => ({ x: 0, y: 0, w: 0, h: 0, ok: true }));
  const groundY = labels.map(() => 0), NAME_LIFT = 250 * VEX;   // T7 points2: names over the skyline (Shinjuku's towers ~240 m)
  const lp = [0, 0, 0];
  let labelK = still ? 1 : 0, placedKey = '';
  /* stage 3: placed again on every frame the camera has turned (a handful of names: cheap), so they glide with the
     city instead of stepping every 250 ms; when the camera is still the key holds and nothing is written */
  function placeLabels() {
    const L = globe.layout, k = fadeK * labelK * (dive ? dive.labels : 1);   // T7 dive: the names come with the landing
    if (k < 0.01) { for (const l of labels) if (l.op !== '0') { l.op = '0'; l.el.style.opacity = '0'; l.el.style.visibility = 'hidden'; l.lead.style.opacity = '0'; l.lead.style.visibility = 'hidden'; l.shown = false; } placedKey = ''; return; }
    const key = `${L.cx.toFixed(1)},${L.cy.toFixed(1)},${L.r.toFixed(1)},${cam.F[0].toFixed(6)},${cam.F[1].toFixed(6)},${cam.F[2].toFixed(6)}`;
    if (key !== placedKey) {
      placedKey = key;
      /* inspection E9 (the Japan map's, the same here): the names measured in one pass of reads, no style toggled between
         them (a hidden name is laid out: its size reads as shown) */
      for (const l of labels) if (!l.w) { l.w = l.el.offsetWidth; l.h = l.el.offsetHeight; }
      labels.forEach((l, i) => {
        { const ex = l.x - U.uFocus.value.x, ey = l.y - U.uFocus.value.y; project(cam, l.x, l.y, 30 - (ex * ex + ey * ey) * U.uBendK.value, lp); }
        const it = items[i];
        it.x = L.cx + lp[0] * L.r; it.y = L.cy - lp[1] * L.r; it.w = l.w; it.h = l.h;
        /* a name shows only when its place is seen over the bent ground (placeSeen): one behind the curved horizon has no name
           floating over the ground in front of it */
        it.ok = placeSeen(cam.pos, l.x, l.y, U.uFocus.value, U.uBendK.value) && lp[2] > 0 && Math.hypot(lp[0], lp[1]) < 0.9 && (!phone || i < PHONE_NAMES);
        /* T7 points2: a name is set over the skyline of its place (the point NAME_LIFT drawn metres up), its leader still
           down to the ground: no name sits on the towers it would hide */
        groundY[i] = it.y;
        { const ex2 = l.x - U.uFocus.value.x, ey2 = l.y - U.uFocus.value.y; project(cam, l.x, l.y, NAME_LIFT - (ex2 * ex2 + ey2 * ey2) * U.uBendK.value, lp); }
        if (lp[2] > 0) it.y = Math.min(it.y, L.cy - lp[1] * L.r);
      });
      const res = placeNames(items, { cx: L.cx, cy: L.cy, r: L.r });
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

  // ---- the second file (the low buildings) on the desktop: fetched, decoded and built in slices after the first lands
  const loadB = async () => {
    parts.b.state = 'loading';
    try {
      const Bd = await decodeCityAsync(await rawBP, { slice: () => budgetOf(timing), pause: () => yieldTo(timing) });
      rawBP = null; Bd.ground.fill(0);
      parts.b.state = 'building';   // their file is in: a fall that waits over Japan waits for them too (story.mjs lowWait)
      while (dive && !quiet()) await new Promise(r => setTimeout(r, 150));   // T7 points: never mid-dive (the cover's upload cost a first dive 92 ms)
      await fillCover(Bd);   // T7 dive: their cover during a dive too (seen from high above their roofs are drawn flat from it)
      await waitQuiet();     // T7 dive: built once the dive has landed, or while one waits (built during it they cost frames of 60 to 90 ms)
      timing.rest = waitQuiet;   // and should it go on without them, the building rests between two slices until it has landed
      await makeOcc(Bd, true);   // round 4 c2: the openness with the low buildings in it
      const keep = b => { const v = Bd.vertStart[Bd.ringStart[b]]; return keepLow(Bd.xy[2 * v], Bd.xy[2 * v + 1], camBase, LOW.far); };
      const BA = await buildingArrays(THREE, Bd, (can => b => can[b] === 1)((await inSight(Bd, keep, base.lens ? [sightA.part] : [])).can), timing, cams, size, true);
      timing.rest = null;
      await waitQuiet();   // inspection T5: asked again before its upload and priming (the build ran slices since)
      parts.b.primedQuiet = quiet();
      addPart(BA, 'b');
      parts.b.file = Bd.n;
    } catch (e) { parts.b.state = 'failed'; parts.b.error = String(e).slice(0, 200); occRelease(occ); }   // T12: no later file needs the grids
  };
  const camBase = makeCamera(base);

  /* ---- r4 l2: THE DETAILED MODELS (desktop). The material: the blocks' (the bend, the limb cut, the ring's fade, the
     fog, the draw-in) around the shared cityShade, with the model's own 3D normal (flat, from the screen derivatives of
     its true-metre position, turned toward the eye, so a sloped or stepped roof shades as a roof by its own slope and
     any inward face lights as seen), its height over its own ground, its building's seed, family, top and storey height
     (one data texture read in the vertex shader, passed flat), and cityWallU for the window grid. The foot of a model
     is drawn down to the plane, as a block's is. */
  let l2Fade = 0, l2Meshes = [];
  const l2Mat = new THREE.ShaderMaterial({
    uniforms: { ...U, uL2D: { value: null } },
    vertexShader: GLSL + /* glsl */`
      attribute float aBi;
      uniform highp sampler2D uL2D;
      flat out vec4 vD; flat out vec2 vG;
      varying vec3 vP, vL; varying float vT;
      void main(){
        int i = int(aBi + 0.5) * 2;
        vec4 a = texelFetch(uL2D, ivec2(i % ${L2.texW}, i / ${L2.texW}), 0);
        vD = texelFetch(uL2D, ivec2((i + 1) % ${L2.texW}, (i + 1) / ${L2.texW}), 0);
        vec3 l = position * ${0.1.toFixed(3)};   // header.q steps about the building's centre and ground
        float zt = a.z + l.z;
        vec3 pw = vec3(a.xy + l.xy, position.z < 3.5 ? 0.0 : zt * ${VEX.toFixed(3)});
        vec3 c = camOf(pw);
        vG = a.zw; vT = length(c); vP = pw; vL = vec3(l.xy, zt);
        gl_Position = clipOfDev(devOf(c), c.z);
      }`,
    fragmentShader: FRAG + CITY_GLSL + RELIT_CITY + L2_DITHER + /* glsl */`
      flat in vec4 vD; flat in vec2 vG;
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
        gEave = vG.y;   // r4 c3: the model's main roof (rooftop structures over it; its crown under it)
        cityShade(vP, n, h, vD.x, vD.y, vD.w, vD.z, cityWallU(vP, n), col, emit);
        gl_FragColor = vec4(throughAir(relitSurface(vP, n, h, vD.x, vD.w, col, emit), vP, vT), 1.0);
      }`,
    ...opaque,
  });
  const l2Pre = depthTwin(l2Mat, 'varying vec3 vP; void main(){ if (l2Dither() >= uL2Fade || limbCut(vP) < 0.5) discard; gl_FragColor = vec4(0.0); }');
  if (lod2) {   // an empty stand-in, so the level's compile at landing (next.mjs compileAsync) builds this program too
    const g0 = new THREE.BufferGeometry();
    g0.setAttribute('position', new THREE.BufferAttribute(new Int16Array(3), 3));
    g0.setAttribute('aBi', new THREE.BufferAttribute(new Uint16Array(1), 1));
    g0.setDrawRange(0, 0);
    const m0 = new THREE.Mesh(g0, l2Mat); m0.frustumCulled = false; m0.renderOrder = 5.41;
    root.add(m0);
  }
  const loadL2 = async () => {
    try {
      let raw = await l2RawP;
      l2RawP = null;
      await waitQuiet();   // T7 dive: decoded and built once the dive has landed
      l2S.state = 'decoding';
      const tm0 = performance.now(), sl = { maxSlice: 0, slices: 0 };
      let t0 = performance.now();
      const L = await decodeLod2Async(raw, { welded: true, slice: () => Math.min(L2.slice, budgetOf(timing)), pause: async () => { const dt = performance.now() - t0; sl.maxSlice = Math.max(sl.maxSlice, dt); sl.slices++; await yieldTo(timing); t0 = performance.now(); } });
      sl.maxSlice = Math.max(sl.maxSlice, performance.now() - t0);
      { const q = L.header.q; for (let b = 0; b < L.n; b++) { const g = L.ground[b], gq = Math.round(g / q); for (let v = L.posStart[b]; v < L.posStart[b + 1]; v++) L.W[3 * v + 2] -= gq; L.top[b] -= g; L.ground[b] = 0; } }   // on the plain, as the blocks
      raw = null; l2S.rawHeld = false;   // T12: the decode's views die with L at the end of this function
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
        g.setAttribute('aBi', new THREE.BufferAttribute(ch.Bi, 1));
        g.setIndex(new THREE.BufferAttribute(ch.I, 1));
        const mesh = new THREE.Mesh(g, l2Mat);
        mesh.frustumCulled = false; mesh.renderOrder = 5.41; twin(mesh, l2Pre);
        l2Meshes.push(mesh);
        bytes += ch.P.byteLength + ch.Bi.byteLength + ch.I.byteLength;
      }
      Object.assign(l2S, { buildings: R.stats.buildings, outView: R.stats.outView, small: R.stats.small, triangles: R.stats.triangles, backTris: R.stats.backTris, flipped: R.stats.flipped, eaved: R.stats.eaved, vertices: R.stats.vertices, chunks: R.chunks.length, gpuBytes: bytes, file: { buildings: L.n, triangles: L.nt } });
      /* T7 points: a chunk a frame on the GPU before the swap. Inspection T5: quiet is asked again before each chunk (it
         was asked once, before the decode: a visitor who had left Tokyo since got the priming in the move back out) */
      if (prime) for (const m of l2Meshes) { await waitQuiet(); l2S.primedQuiet = l2S.primedQuiet !== false && quiet(); await prime(m); }
      l2Hide = R.hide;
      hideBlocks(0); hideBlocks(1);
      l2S.blockHideBytes = (parts.a.vertices || 0) + (parts.b.vertices || 0);
      for (const m of l2Meshes) root.add(m);
      U.uL2Fade.value = l2Fade = still || fadeK < 0.002 ? 1 : 0;   // (both: it had run on while the chunks were primed, and for a moment the swap read as over)
      l2S.state = 'ready'; l2S.readyMs = Math.round(performance.now() - l2T0);
      lateDrawn();   // T3
    } catch (e) {
      l2S.state = 'failed'; l2S.error = String(e).slice(0, 200);
      for (const m of l2Meshes) root.remove(m);
      l2Meshes = []; l2Fade = 0; U.uL2Fade.value = 0;
    }
  };

  // ---- per frame
  /* THE HAND on the ring (a drag, the arrow keys, a double click): it turns the eye where it stands, within REACH. While it holds,
     the direction it took hold of stays under it, whatever the lens does there. */
  const turn = { yaw: 0, pitch: 0 }, want = { yaw: 0, pitch: 0 }, sYaw = spring(0), sPitch = spring(0), aim = [0, 0], held = { on: false, d: [0, 0, 1], q: [0, 0] };
  const reach = base === OPENING ? REACH : { yaw: [0, 0], pitch: [0, 0] }, TURN_W = 7;
  const clampTo = ([a, b], v) => Math.min(b, Math.max(a, v));
  /** The turn that brings direction d to the place q of the ring, from the follow's own yaw and pitch now. */
  function turnFor(d, qx, qy) {
    aimAt(d, cam.f, cam.k, qx, qy, aim);
    want.yaw = clampTo(reach.yaw, ((aim[0] - base.heading - lastYaw + 540) % 360) - 180); want.pitch = clampTo(reach.pitch, aim[1] - base.tilt - lastPitch);
  }
  let lastYaw = 0, lastPitch = 0;
  const setCam = () => { U.uCamPos.value.fromArray(cam.pos); U.uCamF.value.fromArray(cam.F); U.uCamR.value.fromArray(cam.R); U.uCamU.value.fromArray(cam.U); };
  setCam();
  let clock = 0, nightK = 1, drawT = still ? 1e4 : 0, drawing = false, drawn = still, draws = 0;
  let idle = false, worked = 0;   // inspection T6: the update's early return (idle) and the frames it did its work (tests)
  /* stage 3: night from the sun's true height at Tokyo (day, dusk and night in between), its direction for the
     blocks' shading; the globe's yes/no is the fallback. T7: the whole light from one state: the globe's sun, Tokyo's
     hour (pinned by ?time=, else now), the weather. */
  /* inspection T8: the light is worked out again only when what it is made of changes: the globe's sun (moved every 30
     to 60 s), Tokyo's minute (or the pinned hour) and the weather. Between, the uniforms keep their values and nothing
     is allocated (the light state's colour mixes and the sun's turn had made dozens of arrays a frame). */
  const lightWas = { x: NaN, y: NaN, z: NaN, hour: NaN, weather: '' };
  let lightRuns = 0;
  function applyLight() {
    const s = globe.sun, live = look.time == null, hour = live ? hourJST(Date.now()) : look.time;
    const hourKey = live ? Math.floor(hour * 60) : -1 - hour;   // live: the minute; pinned (negative): the hour itself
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
    U.uGlitter.value = LS.glitter; U.uOver.value = LS.over; U.uCityGlow.value = LS.cityGlow; U.uTraffic.value = LS.traffic;
    nightK = LS.dark;
  }
  /** T6: what reads the light while the update rests (the dive's first frame asks diveTones before the update runs)
      gets it as of now, as when the update ran every frame. */
  const freshLight = () => { if (idle || !LS.amb) applyLight(); };
  /** Where the horizon stands in the ring straight ahead (ring radii from the middle, y up); far over the ring while the view looks down on the city (the fall). */
  const skyAt = [0, 0, 0];
  function horizonY(turned = 0) {   // turned: radians to the right of straight ahead (skyAt: its place there)
    const { F, R, U: up } = cam, l = Math.hypot(F[0], F[1]) || 1, z = U.uDipZ.value, c = Math.sqrt(Math.max(0, 1 - z * z)), ct = Math.cos(turned), st = Math.sin(turned), x = (F[0] * ct + F[1] * st) / l * c, y = (F[1] * ct - F[0] * st) / l * c, ahead = x * F[0] + y * F[1] + z * F[2];
    return ahead < 0.1 ? 9 : toRing(cam.f, cam.k || 0, x * R[0] + y * R[1] + z * R[2], x * up[0] + y * up[1] + z * up[2], ahead, skyAt)[1];
  }
  /** How far the horizon falls toward the ring's sides (at x, by this times x x), from its place 34 degrees to the right. */
  function horizonBow() { const mid = horizonY(); if (mid > 2) return 0; const side = horizonY(0.6); return side > 2 ? 0 : (mid - side) / Math.max(skyAt[0] * skyAt[0], 0.01); }
  const sample = { s: 0, a: 1, dwell: false };
  const stats = {
    lines: TOKYO_LINES.length, trains: M3.stats.trains, cars: carData.length / CAR_FLOATS, landmarks: LANDMARKS, primary: C.stats.primary, kit: { ...kitCounts, roofs }, trees, patched: patched.out, timing, parts,
  };
  timing.firstMs = Math.round(Object.values(timing.steps).reduce((s, v) => s + v, 0));
  if (!phone) loadB();
  if (l2RawP) loadL2();   // r4 l2: after the level lands, beside the low buildings (both in slices)
  return {
    mesh: root, stats, camera: base, labelsRoot, parts: () => parts,
    setFade(a) { fadeK = a; root.visible = a > 0.002; if (!root.visible) this.letGo(true); },
    fade: () => fadeK,
    setScale() {}, scale: () => 1,
    update(dt) {
      /* the draw-in's, the swap's and the names' timers run as before at every level (a few numbers) */
      const shown = fadeK > 0.002;
      const waits = typeof holdDraw === 'function' && holdDraw();
      if (!drawn && !drawing && !waits && fadeK > 0.05) { drawing = true; draws++; }
      if (drawing) { drawT += dt; if (drawT >= DRAW_S) { drawing = false; drawn = true; drawT = 1e4; } }
      U.uDraw.value = drawT;
      /* r4 l2: the swap's dissolve, L2.fade seconds once the models are in (at once when unseen or under reduced
         motion) */
      if (l2Meshes.length) {
        l2Fade = still || !shown ? 1 : Math.min(1, l2Fade + dt / L2.fade);
        U.uL2Fade.value = l2Fade * l2Fade * (3 - 2 * l2Fade);   // T7 points2: eased in and out
      }
      if (drawn && !still) labelK = Math.min(1, labelK + dt / 0.6);
      /* inspection T6: not shown and no dive set, the camera, the horizon, the light and the names are not worked out
         (they ran every frame at every level once loaded). next.mjs sets the fade (applyDraw) and the dive (the story)
         before this call, so on the frame the city becomes visible or a dive starts the whole update runs before the
         draw; the warm-up's unseen draws discard at fade 0, whatever the uniforms. The names are hidden once on the way
         out; diveTones, light and night bring the light up to date when read while idle (freshLight). */
      if (!shown && !dive) {
        if (!idle) { idle = true; placeLabels(); }
        return;
      }
      idle = false; worked++;
      const fk = dive ? dive.follow : 1;
      const yaw = follow ? follow.outYaw * FOLLOW_K[0] * fk : 0, pitch = follow ? -follow.outPitch * FOLLOW_K[1] * fk : 0;
      lastYaw = yaw; lastPitch = pitch;
      if (held.on) { turnFor(held.d, held.q[0], held.q[1]); springSet(sYaw, want.yaw); springSet(sPitch, want.pitch); }
      else if (still || !dt) { springSet(sYaw, want.yaw); springSet(sPitch, want.pitch); }
      else { springStep(sYaw, want.yaw, TURN_W, dt); springLand(sYaw, want.yaw, 1e-3, TURN_W); springStep(sPitch, want.pitch, TURN_W, dt); springLand(sPitch, want.pitch, 1e-3, TURN_W); }
      turn.yaw = sYaw.x * fk; turn.pitch = sPitch.x * fk;   // the fall and the climb take it away with the follow
      makeCamera(dive || base, yaw, pitch, cam, turn); setCam();
      U.uFocal.value = cam.f; U.uLensK.value = cam.k;
      if (dive) U.uFocus.value.set(dive.target[0], dive.target[1]); else U.uFocus.value.set(base.target[0], base.target[1]);
      U.uBendK.value = dive ? dive.bendK : bendK0;
      if (!still && shown) { clock += dt; U.uClock.value = clock; }
      applyLight();
      U.uDipZ.value = horizonDipZ(cam.pos, cam.F, U.uFocus.value, U.uBendK.value);
      boats.update({ cam, clock, still }); sky.update({ cam, clock, still, dt: !still && shown ? dt : 0 });
      placeLabels();
    },
    finish() {
      drawing = false; drawn = true; drawT = 1e4; U.uDraw.value = drawT; labelK = 1;
      if (l2Meshes.length) { l2Fade = 1; U.uL2Fade.value = 1; }   // T3: the models' swap too
    },
    /** T7 points: the city's ground as the dive sees it from high above (tokyo-relight.mjs relitTones), for the Japan map to take on
        round the city's rim, with the ball's air and the Sun, and what the lamps give (tokyo-plain.mjs): { land, roof, sea, air, sun, lamps }. */
    diveTones() {
      freshLight();
      if (!LS.amb) return null;
      const { land, roof, sea } = relitTones(LS, sunV[2]), day = LS.day;
      // T7 points2: the ball's air (the rim's colour, as diveBall in the ground shader takes it) and the sun over Tokyo
      const airK = (0.55 + 0.45 * day) * (1 - 0.5 * LS.over);
      return { land, roof, sea, air: LS.limb.map(v => v * airK), sun: [sunV[0], sunV[1], sunV[2], day], lamps: [LS.lamps * (1 - 0.55 * day), 1 - day, relitGrade(LS).film] };
    },
    /** T7, the dive from the Japan level (next.mjs): null is the level's own view; else a camera ({ tilt, heading, dist,
        target, half, lens }: tokyo.mjs makeCamera, its focal fitted here) with its bend (bendK, about target), the disc the city keeps while the map
        is round it (mask: centre x, y and the ground distances r0..r1 over which it goes), the haze's path cap (fogT, m),
        the flat roofs' share (roofK), whether the plain lies under it (open), the follow's share and the names' share. Applied on the next update. */
    setDive(d) {
      dive = d ? { ...d, focal: fitLens(d.half, d.lens) } : null;
      if (d) { U.uDiveMask.value.set(d.mask[0], d.mask[1], d.mask[2], d.mask[3]); U.uFogT.value = d.fogT; U.uRoofK.value = d.roofK; U.uLineK.value = d.lineK ?? 1; U.uDiveBall.value = d.ball ?? 0; U.uDiveOpen.value = d.open ?? 0; }
      else { U.uDiveMask.value.set(0, 0, 1e9, 2e9); U.uFogT.value = 1e9; U.uRoofK.value = 0; U.uLineK.value = 1; U.uDiveBall.value = 0; U.uDiveOpen.value = 0; }
    },
    dive: () => (dive ? { lens: +(dive.lens ?? 0).toFixed(3), tilt: +dive.tilt.toFixed(2), heading: +dive.heading.toFixed(2), dist: Math.round(dive.dist), focal: +dive.focal.toFixed(3), bendR: Math.round(1 / (2 * dive.bendK + 1 / R_EARTH)), mask: dive.mask.map(v => Math.round(v)), roofK: +dive.roofK.toFixed(3) } : null),
    /** T7 dive: the default camera (the dive lands on it exactly) and the ground's centre (where the dive aims). */
    diveBase: () => ({ tilt: base.tilt, heading: base.heading, dist: base.dist, target: base.target.slice(), half: base.half ?? Math.atan(1 / base.focal) * 180 / Math.PI, lens: base.lens || 0, bendK: bendK0, centre: [(gBox[0] + gBox[2]) / 2, (gBox[1] + gBox[3]) / 2] }),
    /** THE HAND. q: places in the ring (ring radii, y up). grab: it takes hold of what stands at q; drag: that is now to stand at q;
        push: as if a hand had moved what is in the middle by (dx, dy), eased (the arrow keys); look: the place at q comes to the
        middle, eased (a double click); letGo: the hand is off, and the view goes on to where it last was, also when no frame was drawn since (home: back to its rest, at once). Each answers
        whether the view can turn at all. */
    grab(qx, qy) { held.on = true; held.q[0] = qx; held.q[1] = qy; rayOf(cam, qx, qy, held.d); return reach.yaw[1] > 0; },
    drag(qx, qy) { if (!held.on) return this.grab(qx, qy); held.q[0] = qx; held.q[1] = qy; return true; },
    push(dx, dy) { const c = makeCamera(base, lastYaw, lastPitch, undefined, want); turnFor([c.F[0], c.F[1], c.F[2]], dx, dy); return reach.yaw[1] > 0; },
    look(qx, qy) { turnFor(rayOf(cam, qx, qy), 0, 0); return reach.yaw[1] > 0; },
    letGo(home = false) { if (held.on && !home) turnFor(held.d, held.q[0], held.q[1]); held.on = false; if (home) { want.yaw = want.pitch = turn.yaw = turn.pitch = 0; springSet(sYaw, 0); springSet(sPitch, 0); } },
    turned: () => ({ yaw: +turn.yaw.toFixed(3), pitch: +turn.pitch.toFixed(3), held: held.on }),
    /** The ground at a place in the ring: { lat, lon }, or null where it shows the sky. */
    pick(qx, qy) {
      const d = rayOf(cam, qx, qy), t = bentHit(cam.pos, d, U.uFocus.value, U.uBendK.value);
      return Number.isFinite(t) ? { lat: ORIGIN.lat + (cam.pos[1] + d[1] * t) / MY, lon: ORIGIN.lon + (cam.pos[0] + d[0] * t) / MX } : null;
    },
    /** A word for what the level draws while its clock stands: the light, what has landed, its state. */
    stamp: () => `${lightRuns}.${late}.${U.uL2Fade.value.toFixed(2)}.${drawn}`,
    /** The speed governor's step for a slow machine: no shadows (a tenth of a frame by day; a phone never has them). */
    setPlain(v) { U.uShadow.value = v || phone ? 0 : 1; },
    /** The film's: the grade for this hour and weather with the horizon's height in the ring (its smoke lies under it), the view in pixels, and whether it rains. */
    grade: () => (freshLight(), Object.assign(relitGrade(LS), { horizon: horizonY(), bow: horizonBow() })), raining: () => LS.wet > 0 || U.uRain.value > 0,
    /** How hard it rains, 0..1 (next.mjs: with a beginning and an end, and only while Tokyo is what the ring holds). */
    setRain(k) { U.uRain.value = k; rainMesh.visible = k > 0.002; },
    viewKey() { const r = U.uLens.value.z * cam.f, k = r / 1800; return [...cam.F.map(v => v * r), ...cam.U.map(v => v * r), ...cam.pos.map(v => v * k), cam.f * 500, cam.k * 500]; },
    /** Round 3: the time control: a Tokyo hour (null: now) and the weather; applied on the next update. */
    setLook({ time = null, weather = look.weather } = {}) { look.time = time; look.weather = weather; },
    progress: () => (drawn ? 1 : Math.min(1, drawT / DRAW_S)),
    drawing: () => drawing, draws: () => draws, clock: () => U.uClock.value,
    /** The first n trains' places (their heads, metres along their runs) as the shader puts them, for tests; cars: the
        set's length in cars. */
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
    /** What moves: how many of each, the time-lapse, the share of the cars' pool driving now. */
    movers: () => ({ trains: M3.stats.trains, ...boats.counts, ...sky.counts, cars: stats.cars, lines: M3.stats.lines, timeK: TIME_K3, traffic: +U.uTraffic.value.toFixed(3), moving: !still && U.uClock.value > 0 }),
    /** The light state as last applied (tokyo-light.mjs): the Sun's height, day/dark, overcast, wet, lamps. */
    light: () => (freshLight(), { el: +(LS.el ?? 0).toFixed(2), day: +(LS.day ?? 0).toFixed(3), dark: +(LS.dark ?? 0).toFixed(3), twi: +(LS.twi ?? 0).toFixed(3), over: LS.over ?? 0, wet: LS.wet ?? 0, lamps: +(LS.lamps ?? 0).toFixed(3), rainMesh: rainMesh.visible, shadows: U.uShadow.value > 0.5, win: (LS.win || []).map(v => +v.toFixed(3)), bendK: U.uBendK.value, updates: worked, runs: lightRuns }),
    labels: () => labels.map(l => ({ name: l.name, shown: l.shown, box: l.shown ? [Math.round(l.box.x), Math.round(l.box.y), Math.round(l.box.w), Math.round(l.box.h)] : null, at: l.shown ? [+l.leader.lx.toFixed(1), +l.leader.y0.toFixed(1), +(l.leader.x1 ?? l.leader.lx).toFixed(1), +l.leader.y1.toFixed(1)] : null })),
    phone: () => phone,
    night: () => (freshLight(), +nightK.toFixed(3)),
    /** r4 l2: the detailed models: state (off, fetching, fetched, decoding, building, ready, failed), what was built,
        the times (fetchMs from the ask; decodeMs, buildMs wall clock; their longest single step), the swap's share and
        the GPU bytes (the models' buffers and data texture; blockHideBytes the blocks' hide bytes). */
    lod2: () => ({ ...l2S, fade: +U.uL2Fade.value.toFixed(3), blockHideBytes: l2S.state === 'off' ? 0 : (parts.a.vertices || 0) + (parts.b.vertices || 0) }),
  };
}
