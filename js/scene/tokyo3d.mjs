/* The TOKYO level (TOKYO 3D, stage 2): the city itself at night, seen from over the bay at a high slant, inside the
 * ring. Its buildings are Project PLATEAU's LOD1 solids for eight wards (Chiyoda, Chuo, Minato, Shinjuku, Koto, Taito,
 * Sumida, Bunkyo), baked by tools/build-tokyo-city.mjs into two files (data/tokyo-city-a.bin.gz: every block of 14 m
 * and over, loaded first and alone on a phone; data/tokyo-city-b.bin.gz: the rest, on the desktop, after);
 * 出典：国土交通省 PLATEAUウェブサイト（https://www.mlit.go.jp/plateau/）を加工して作成 (SOURCES.md). The streets,
 * water, rail lines, trains and names come from data/tokyo-map.mjs (OpenStreetMap, ODbL) through tokyo.mjs, whose
 * pure parts (camera, timetables, trains' paths, name placement) this module reuses; its old diagram picture
 * (createTokyoMap) is no longer drawn.
 *
 * Frames: the level's flat map (metres, x east, y north, z up), the ground falling away with the Earth's curve,
 * heights drawn VEX times their true size so the skyline reads at a ring of 560 px. Everything writes and tests the
 * city's own depth (cleared when the city starts drawing). What should glow is authored above 1.0 (linear): the glow
 * pass of another track lifts it; without it the picture stands as it is.
 *
 * Built in slices (no main-thread task over about 15 ms of this module's own work, measured in stats.timing); the
 * picture comes up from its lights once a page load (windows, then streets, then trains: DRAW_S); under reduced
 * motion it is simply there and the trains stand at stations. No allocation per frame, except the names' placement
 * when the camera has turned (throttled). */
import {
  makeCamera, fitFocal, project, layerRuns, buildCitySteps, hexRGB, R_EARTH, FOLLOW_K, HAZE, HAZE_DAY, GROUND, WATER, CITY_GLOW, ICE,
  WARM, BOXM, ground, TOWERS, HILLS, HILL_K, FUJI, PHONE_NAMES, MOVER_FLOATS, MOVER, TRAIL_S, trainAt, placeNames, PALACE,
} from './tokyo.mjs?v=1';
import { TOKYO_LINES } from './data/tokyo-map.mjs?v=1';
import { loadCityAsync } from './data/tokyo-city.mjs?v=1';
import { TOKYO, latLonToXYZ } from './data/places.mjs?v=2';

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

export const URL_A = new URL('./data/tokyo-city-a.bin.gz', import.meta.url).href;
export const URL_B = new URL('./data/tokyo-city-b.bin.gz', import.meta.url).href;
const DEG = Math.PI / 180;
const T0 = ground(139.7671, 35.6812);   // Tokyo Station
/* The view: from over the bay off Odaiba (about 35.61N 139.80E, 2.5 km up), looking north-north-west: Tokyo Tower at
   the left, Shinjuku's towers behind it, the Marunouchi wall and the palace in the middle, the Skytree at the right. */
const CAMS0 = {
  bay: { name: 'bay', tilt: 76, heading: 339, dist: 9800, horizon: 0.42, target: [T0[0] - 400, T0[1] + 700] },
  near: { name: 'near', tilt: 74, heading: 296, dist: 4300, horizon: 0.64, target: [T0[0] - 500, T0[1] + 300] },
  /* from over Toyosu (about 35.64N 139.80E), west-north-west: Tokyo Tower at the left, Shinjuku's towers behind the
     middle, Marunouchi and the palace at the right; the Skytree stands outside the ring at its true bearing (the bay
     camera has it) */
  skyline: { name: 'skyline', tilt: 74, heading: 310, dist: 5720, horizon: 0.52, target: [T0[0] - 1013, T0[1] - 1065] },
};
export const CAMS3D = Object.fromEntries(Object.entries(CAMS0).map(([k, c]) => [k, Object.freeze({ ...c, focal: fitFocal(c) })]));
export const NEAR = 40, FAR = 220000;
export const VEX = 1.35;                       // the heights' exaggeration
export const FLOOR_M = 3.7, BAY_M = 3.4;
export const TOWER = { ratio: 1.3, min: 60, inset: 0.55 };   // a measured peak this far over the block: a tower on it
export const LOW = { far: 9000, wedge: 44 };   // the low buildings (file b): within LOW.far m of the camera, LOW.wedge degrees of its heading
export const DRAW_S = 1.6, DRAW = { windows: [0, 0.8], streets: [0.4, 1.1], movers: [0.9, 1.6] };
/* The western hills: from this camera only their northern end reaches the ring, a lone mound at the left horizon
   that read as a fault (stage 3); Fuji lies outside the view. Off: the horizon is the haze's. */
export const HILLS_DRAWN = false;
/** The buildings' cover (where they stand, drawn on the ground) in px a side, by tier. */
export const COVER_PX = { desk: 2048, phone: 1024 };
/** Road and rail lines: never drawn thinner than this (css px); a thinner line keeps its light by fading instead. */
export const LINE_FLOOR = 1.25;
/** The Yamanote's trains: the line one can follow, larger than the rest and in their own clear green (stage 3). */
export const YAMANOTE_SIZE = 1.6;
export const SLICE_MS = 8;   // checked every few dozen buildings: a slice overshoots by a few ms at most
export const LANDMARKS = [
  { name: 'Tokyo Tower', lat: 35.6586, lon: 139.7454, h: 333, sides: 4, r0: 62, r1: 4, colour: '#c8372d', decks: [150, 250], k: 2.1 },   // the plate's seal vermilion
  { name: 'Skytree', lat: 35.7101, lon: 139.8107, h: 634, sides: 12, r0: 40, r1: 5, colour: '#cdf3ff', decks: [350, 450], k: 1.35 },
];
/** A metro line (Tokyo Metro, Toei): its OpenStreetMap ref is one letter; its trains run dimmer (mostly underground). */
export const isUnderground = L => /^[A-Z]$/.test(L?.ref || '');
/** Is a low building at (x, y) kept on the desktop: near enough the camera and inside its view's wedge. */
export function keepLow(x, y, cam, far = LOW.far, wedge = LOW.wedge) {
  const dx = x - cam.pos[0], dy = y - cam.pos[1], d2 = dx * dx + dy * dy;
  if (d2 > far * far) return false;
  const h = Math.hypot(cam.F[0], cam.F[1]), c = (dx * cam.F[0] + dy * cam.F[1]) / (Math.sqrt(d2) * h || 1);
  return c >= Math.cos(wedge * DEG);
}
/** A tapered prism (sides, radius r0 at z0 to r1 at z1, n storeys of rings): positions and a height fraction. */
export function taperedPrism(sides, r0, r1, z0, z1, n = 12, bow = 0.55) {
  const P = [], F = [];
  for (let s = 0; s < sides; s++) {
    for (let i = 0; i < n; i++) {
      const f0 = i / n, f1 = (i + 1) / n, ra = r0 + (r1 - r0) * f0 ** bow, rb = r0 + (r1 - r0) * f1 ** bow;
      const a0 = (s / sides) * 2 * Math.PI + Math.PI / sides, a1 = ((s + 1) / sides) * 2 * Math.PI + Math.PI / sides;
      const za = z0 + (z1 - z0) * f0, zb = z0 + (z1 - z0) * f1;
      const q = [[Math.cos(a0) * ra, Math.sin(a0) * ra, za, f0], [Math.cos(a1) * ra, Math.sin(a1) * ra, za, f0], [Math.cos(a1) * rb, Math.sin(a1) * rb, zb, f1], [Math.cos(a0) * rb, Math.sin(a0) * rb, zb, f1]];
      for (const k of [0, 1, 2, 0, 2, 3]) { P.push(q[k][0], q[k][1], q[k][2]); F.push(q[k][3]); }
    }
  }
  return { P, F };
}

const glslV3 = hex => { const [r, g, b] = hexRGB(hex); return `vec3(${r.toFixed(4)}, ${g.toFixed(4)}, ${b.toFixed(4)})`; };
/* THE PRINT (stage 3, the orchestrator's art direction): the level in the palette and manner of the Japan plate
   (js/scene/japan.mjs CREAM, GOLD, SEAL, PAPER_CENTRE/RIM; tools/build-japan-plate.mjs SEA_TONES, LAND, SHADE_INK), a
   woodblock print, not realism. Day: a graded sky (bokashi) from indigo through paper-blue to cream; blocks in three
   flat tones by the way a face looks; the far wards a pale silhouette; Prussian water. Night: indigo, gold. These are
   display colours (written as they are: no linear step here, as the rest of this level). */
export const PRINT = {
  cream: '#efe6d2', gold: '#e2b55a', seal: '#c8372d',                         // japan.mjs CREAM, GOLD, SEAL
  nightTop: '#0d1638', nightRim: '#060a1a',                                   // japan.mjs PAPER_CENTRE, PAPER_RIM
  skyTop: '#1f2f63', paperBlue: '#a9bfd6',                                    // the day sky's indigo and paper-blue
  sunlit: '#e6dabd', side: '#6f86a0', shade: '#2b3f63', roof: '#e8e8e0',      // the blocks by day
  park: '#3d5a55', land: '#3b4772', landBuilt: '#4d5a80',                     // open ground; the land near the plate's LAND (38, 45, 80), the built land lighter
  prussian: '#123a5e', prussianFar: '#5f7f9e', prussianNight: '#060f20',      // the water
  nightBlock: '#0a1129', nightRimLit: '#1c2b57', nightLand: '#070c1e', nightHaze: '#1d2a58',
};
const P3 = Object.fromEntries(Object.entries(PRINT).map(([k, v]) => [k, glslV3(v)]));
const GLSL = /* glsl */`
  uniform vec4 uLens; uniform vec2 uRes; uniform float uDpr, uFocal, uFade, uNight, uDraw, uClock, uStill;
  uniform vec3 uCamPos, uCamF, uCamR, uCamU, uSun;
  float dayK(){ return 1.0 - uNight; }
  /* the day's horizon tone: cream warmed by the paper-blue; everything far goes to it (aerial perspective) */
  vec3 horizonDay(){ return mix(${P3.cream}, ${P3.paperBlue}, 0.22); }
  vec3 camOf(vec3 p){ vec3 d = p - uCamPos; d.z -= dot(d.xy, d.xy) / ${(2 * R_EARTH).toFixed(1)}; return vec3(dot(d, uCamR), dot(d, uCamU), dot(d, uCamF)); }
  vec2 devOf(vec3 c){ return uLens.xy + uFocal * c.xy / c.z * uLens.z; }
  vec4 clipOfDev(vec2 dev, float z){ return vec4((dev / uRes * 2.0 - 1.0) * z, (z * ${((FAR + NEAR) / (FAR - NEAR)).toFixed(6)} - ${((2 * FAR * NEAR) / (FAR - NEAR)).toFixed(3)}), z); }
  vec3 hazeOf(){ return mix(${P3.paperBlue}, ${P3.nightHaze}, uNight); }
  /* the haze: a slow veil, and three soft bands that compress the distance (the old bird's-eye views of Edo); by day
     stronger, so the far wards are a pale silhouette */
  float fogOf(float t){
    float b = 1.0 - exp(-t / 30000.0);
    b += 0.10 * smoothstep(4500.0, 8000.0, t) + 0.12 * smoothstep(12000.0, 17000.0, t) + 0.16 * smoothstep(24000.0, 38000.0, t);
    float fd = clamp(1.0 - exp(-t / 17000.0), 0.0, 0.94) * smoothstep(1500.0, 6000.0, t);   // the near city keeps its tones
    return mix(clamp(b * 0.92, 0.0, 0.95), fd, dayK());
  }
  /* the haze's colour: indigo at night, the gold of the city's light in it far off; by day the horizon's pale tone */
  vec3 fogCol(float t){ float s = smoothstep(8000.0, 30000.0, t); return mix(${P3.nightHaze} * (0.55 + 0.35 * s) + ${P3.gold} * 0.05 * s, horizonDay() * mix(0.92, 1.0, s), dayK()); }
  float drawK(vec2 w){ return uStill > 0.5 ? 1.0 : smoothstep(w.x, w.y, uDraw); }
`;
const FRAG = GLSL + /* glsl */`
  float ringK(){ float d = length(gl_FragCoord.xy - uLens.xy); return 1.0 - smoothstep(uLens.z - 1.5 * uDpr, uLens.z + 0.5 * uDpr, d); }
  float h1(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vn2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
`;
const v2 = a => `vec2(${a[0].toFixed(2)}, ${a[1].toFixed(2)})`;

const pause = () => new Promise(r => setTimeout(r, 0));
/* A pause between slices that reads how long the browser was away (its frames ran meanwhile): when frames are slow
   (a software rasteriser, a weak machine), the next slice grows to a quarter of that time, at most SLICE_MAX ms, so
   the build keeps its share of the time instead of stretching to minutes; at 60 frames a second it stays SLICE_MS
   (stage 3: on a software rasteriser the city had taken over two minutes to land). */
export const SLICE_MAX = 250;
export const sliceBudget = away => Math.min(SLICE_MAX, Math.max(SLICE_MS, away * 0.25));
async function yieldTo(timing) {
  const t = performance.now();
  await pause();
  timing.budget = sliceBudget(performance.now() - t);
  timing.budgetMax = Math.max(timing.budgetMax || SLICE_MS, timing.budget);
}
const budgetOf = timing => timing.budget || SLICE_MS;

/* What is built (TOKYO 3D, stage 3: the level made light). The camera is fixed but for the follow's small turn
   (FOLLOW_K times the follow's 10.5 / zoom degrees: at most about 2.5 degrees of yaw and 1.1 of pitch at Tokyo,
   measured), so what no reachable camera can see is never built: a building outside the ring for every camera
   of reachCams, a building whose drawn height stands under CULL px at the ring's reference radius (the far low city
   stays as the ground's light scatter and cover), and a wall facing away from every one of them (its building's
   other walls and roof hide it). Positions and attributes are 16-bit (packed in vert below). */
export const CULL = { yaw: 3.5, pitch: 2, ring: 1.08, desk: { r: 280, px: 0.5 }, phone: { r: 150, px: 1.2 } };
/** The cameras the follow can reach: the base and the four corners of its turn. */
export function reachCams(base, yaw = CULL.yaw, pitch = CULL.pitch) {
  return [[0, 0], [-yaw, -pitch], [-yaw, pitch], [yaw, -pitch], [yaw, pitch]].map(([y, p]) => makeCamera(base, y, p));
}
const pc = [0, 0, 0];
/** Is building b (top: its drawn top, metres) in some reachable camera's ring, and tall enough there to draw? */
export function buildingSeen(d, b, top, cams, size) {
  let inView = false, minW = Infinity;
  const r0 = d.ringStart[b];
  for (let v = d.vertStart[r0]; v < d.vertStart[r0 + 1]; v++) {
    const x = d.xy[2 * v], y = d.xy[2 * v + 1];
    for (const c of cams) {
      for (let k = 0; k < 2; k++) {
        project(c, x, y, k ? top * VEX : 0, pc);
        if (pc[2] > NEAR) { if (pc[2] < minW) minW = pc[2]; if (!inView && pc[0] * pc[0] + pc[1] * pc[1] < CULL.ring * CULL.ring) inView = true; }
      }
    }
  }
  if (!inView) return 0;
  return (VEX * (top - d.ground[b]) * cams[0].f * size.r) / minW >= size.px ? 1 : 2;
}
/** Does a wall (outward normal nx, ny; middle mx, my) face some reachable camera? */
export const wallFaces = (cams, nx, ny, mx, my) => cams.some(c => nx * (c.pos[0] - mx) + ny * (c.pos[1] - my) > 0);
/** The packed vertex (16-bit): position [x, y in 0.5 m, z in 0.1 m (heights times VEX)]; aux [u along the wall in
    0.25 m (wrapping at 8 km), ground in 0.1 m, the building's seed (16 bits), the wall's normal as two bytes
    ((nx * 127 + 127) * 256 + ny * 127 + 127 - 32768; a roof is the normal 0, 0)]. */
export const PACK = { xy: 0.5, z: 0.1, u: 0.25, g: 0.1 };
export const packNormal = (nx, ny) => (Math.round(nx * 127) + 127) * 256 + (Math.round(ny * 127) + 127) - 32768;

/** The buildings of one file as mesh arrays (walls: 4 vertices an edge; roofs: earcut), towers on podiums, in slices. */
async function buildingArrays(THREE, d, keep, timing, cams, size) {
  let nv = 0, ni = 0, kept = 0, outView = 0, small = 0, backWalls = 0;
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
      if (wallFaces(cams, dy / L, -dx / L, ax + dx / 2, ay + dy / 2)) k++;
    }
    return k;
  };
  for (let b = 0; b < d.n; b++) {
    if ((b & 31) === 31) await lap();
    if (!keep(b)) continue;
    const tower = isTower(b), seen = buildingSeen(d, b, d.ground[b] + (tower ? d.peak[b] : d.height[b]), cams, size);
    if (seen !== 1) { if (seen) small++; else outView++; continue; }
    on[b] = 1; kept++;
    for (let r = d.ringStart[b]; r < d.ringStart[b + 1]; r++) {
      const c = d.vertStart[r + 1] - d.vertStart[r], w = facing(r, 1, 0, 0);
      nv += 4 * w + c; ni += 6 * w + 3 * c;
      if (tower && r === d.ringStart[b]) { nv += 4 * c + c; ni += 6 * c + 3 * c; }   // the inset tower (all its walls at most)
    }
  }
  const P = new Int16Array(nv * 3), X = new Int16Array(nv * 4), I = new Uint32Array(ni);
  let pv = 0, pi = 0;
  const stats = { buildings: kept, outView, small, walls: 0, backWalls: 0, roofTris: 0, towers: 0 };
  let seed16 = 0;
  const vert = (x, y, z, u, g, nq) => {
    P[3 * pv] = Math.round(x / PACK.xy); P[3 * pv + 1] = Math.round(y / PACK.xy); P[3 * pv + 2] = Math.round((z * VEX) / PACK.z);
    X[4 * pv] = Math.round(u / PACK.u) % 32768; X[4 * pv + 1] = Math.round(g / PACK.g); X[4 * pv + 2] = seed16; X[4 * pv + 3] = nq;
    return pv++;
  };
  const ROOF = packNormal(0, 0);
  const wall = (ring, z0, z1, g) => {
    let u = 0;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
      if (L < 0.01) continue;
      const nx = dy / L, ny = -dx / L;
      if (!wallFaces(cams, nx, ny, a[0] + dx / 2, a[1] + dy / 2)) { u += L; stats.backWalls++; continue; }
      const nq = packNormal(nx, ny);
      const a0 = vert(a[0], a[1], z0, u, g, nq), b0 = vert(b[0], b[1], z0, u + L, g, nq);
      const b1 = vert(b[0], b[1], z1, u + L, g, nq), a1 = vert(a[0], a[1], z1, u, g, nq);
      I[pi++] = a0; I[pi++] = b0; I[pi++] = b1; I[pi++] = a0; I[pi++] = b1; I[pi++] = a1;
      u += L; stats.walls++;
    }
  };
  const v2s = [];
  const roof = (outer, holes, z, g) => {
    let k = 0;
    const vec = (p) => { const v = v2s[k] || (v2s[k] = new THREE.Vector2()); k++; return v.set(p[0], p[1]); };
    const c = outer.map(vec), h = holes.map(r => r.map(vec));
    const tris = THREE.ShapeUtils.triangulateShape(c, h), v0 = pv;
    for (const p of outer) vert(p[0], p[1], z, 0, g, ROOF);
    for (const r of holes) for (const p of r) vert(p[0], p[1], z, 0, g, ROOF);
    for (const t of tris) for (const j of t) I[pi++] = v0 + j;
    stats.roofTris += tris.length;
  };
  const area = r => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]); return a / 2; };
  for (let b = 0; b < d.n; b++) {
    if ((b & 63) === 63) await lap();
    if (!on[b]) continue;
    const g = d.ground[b], top = g + d.height[b], seed = ((b * 2654435761 + (d.header.part === 'low' ? 7919 : 0)) % 4294967296) / 4294967296;
    seed16 = Math.floor(seed * 65536) - 32768;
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
  }
  await lap();
  if (pv > nv || pi > ni) throw new Error(`tokyo3d: counted ${nv}/${ni}, built ${pv}/${pi}`);
  return { P: P.slice(0, pv * 3), X: X.slice(0, pv * 4), I: I.slice(0, pi), stats };
}

/** Ribbons (a screen-space width, or the world width when wider) for runs of [x, y] at height z. */
function ribbonArrays(runs, z, width, rgb, k, out) {
  for (const pts of runs) {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      for (const [end, side] of [[0, -1], [1, -1], [1, 1], [0, -1], [1, 1], [0, 1]]) {
        out.A.push(a[0], a[1], z); out.B.push(b[0], b[1], z); out.S.push(end, side, width[0], width[1]); out.C.push(rgb[0], rgb[1], rgb[2], k);
      }
    }
  }
}

export async function createTokyoCity({ THREE, globe, still = false, follow = null, phone = false, holdDraw = null, cam: camIn = null }) {
  const timing = { maxSlice: 0, slices: 0, steps: {} };
  let tm = performance.now();
  const mark = k => { const n = performance.now(); timing.steps[k] = Math.round(n - tm); tm = n; };
  const base = camIn || CAMS3D.skyline;
  const cam = makeCamera(base);
  const v3 = () => new THREE.Vector3();
  const U = {
    uLens: globe.U.uLens, uRes: globe.U.uRes, uDpr: globe.U.uDpr,
    uFocal: { value: cam.f }, uFade: { value: 0 }, uNight: { value: 1 }, uClock: { value: 0 }, uStill: { value: still ? 1 : 0 },
    uDraw: { value: still ? 1e4 : 0 },
    uCamPos: { value: v3() }, uCamF: { value: v3() }, uCamR: { value: v3() }, uCamU: { value: v3() }, uSun: { value: new THREE.Vector3(-0.3, -0.6, 0.74) },
  };
  const sunV = [0, 0, 1];
  const root = new THREE.Group();
  root.visible = false;
  const premul = { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
  const additive = { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };

  // ---- the first file (every block of 14 m and over), fetched and decoded in slices
  const A = await loadCityAsync(URL_A, { slice: () => budgetOf(timing), pause: () => yieldTo(timing) });
  timing.fetchA = A.fetchMs; mark('a');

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
  const soft = document.createElement('canvas'); soft.width = 384; soft.height = 384;
  const wide = document.createElement('canvas'); wide.width = 48; wide.height = 48;
  const s2 = soft.getContext('2d'), w2 = wide.getContext('2d');
  const covTex = new THREE.CanvasTexture(cov), softTex = new THREE.CanvasTexture(soft), wideTex = new THREE.CanvasTexture(wide);
  for (const t of [covTex, softTex, wideTex]) Object.assign(t, { generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, colorSpace: THREE.NoColorSpace });
  async function fillCover(d) {
    let t0 = performance.now();
    for (let b = 0; b < d.n; b++) {
      if ((b & 1023) === 1023) { const dt = performance.now() - t0; if (dt > budgetOf(timing)) { timing.maxSlice = Math.max(timing.maxSlice, dt); timing.slices++; await yieldTo(timing); t0 = performance.now(); } }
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

  // ---- the ground, the water and the sky: one quad over the ring, each pixel casting its ray onto the curved ground
  const RN = HILLS.length + 1;
  const ridgePts = [...HILLS.map(([lon, lat, h]) => [lon, lat, h]), [FUJI.lon, FUJI.lat, FUJI.h]];   // true heights
  const ridgeV = Array.from({ length: RN }, () => new THREE.Vector3(9, -9, 0)), ridgeTmp = ridgePts.map(() => [0, 0, 0]);
  const pp = [0, 0, 0];
  const updateRidge = () => {
    ridgePts.forEach(([lon, lat, h], i) => {
      const [x, y] = ground(lon, lat);
      project(cam, x, y, h, pp);
      const r = ridgeTmp[i]; r[0] = pp[2] > 0 ? pp[0] : 9; r[1] = pp[1]; r[2] = Math.hypot(x - cam.pos[0], y - cam.pos[1]) - 4000;
    });
    ridgeTmp.sort((a, b) => a[0] - b[0]);
    ridgeTmp.forEach((r, i) => ridgeV[i].set(r[0], r[1], r[2]));
  };
  const DOME = [T0[0] - 2500, T0[1] + 1500, 1800];
  const groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { ...U, uMasks: { value: masks }, uCov: { value: covTex }, uSoft: { value: softTex }, uWide: { value: wideTex }, uBox: { value: new THREE.Vector4(BOXM.x0, BOXM.y0, BOXM.x1, BOXM.y1) }, uCity: { value: uCity }, uRidge: { value: ridgeV }, uDome: { value: new THREE.Vector3(...DOME) } },
    vertexShader: /* glsl */`uniform vec4 uLens; uniform vec2 uRes; void main(){ gl_Position = vec4((uLens.xy + position.xy * (uLens.z + 3.0)) / uRes * 2.0 - 1.0, 0.0, 1.0); }`,
    fragmentShader: FRAG + /* glsl */`
      uniform sampler2D uMasks, uCov, uSoft, uWide; uniform vec4 uBox, uCity; uniform vec3 uRidge[${RN}]; uniform vec3 uDome;
      vec2 cityUV(vec2 g){ return (g - uCity.xy) / (uCity.zw - uCity.xy); }
      void main(){
        float m = ringK() * uFade;
        if (m < 0.004) discard;
        vec2 q = (gl_FragCoord.xy - uLens.xy) / uLens.z;
        vec3 rd = normalize(uCamF + (q.x * uCamR + q.y * uCamU) / uFocal);
        vec3 haze = hazeOf();
        float kS = drawK(${v2(DRAW.streets)}), kW = drawK(${v2(DRAW.windows)});
        float a = dot(rd.xy, rd.xy) / ${(2 * R_EARTH).toFixed(1)}, b = rd.z, c = uCamPos.z, D = b * b - 4.0 * a * c;
        bool onGround = b < 0.0 && D > 0.0;
        float t = onGround ? 2.0 * c / (-b + sqrt(D)) : 1e9;
        // the western hills (and Fuji, at its true bearing): the ridge's height in the ring at this x
        float ry = -9.0, rdist = 1e9, x0 = 9.0, x1 = -9.0;
        for (int i = 0; i < ${RN - 1}; i++) {
          vec3 A = uRidge[i], B = uRidge[i + 1];
          if (B.x < 8.0) { x0 = min(x0, A.x); x1 = max(x1, B.x); }
          if (q.x >= A.x && q.x <= B.x && B.x < 8.0) { float f = (q.x - A.x) / max(B.x - A.x, 1e-5); f = f * f * (3.0 - 2.0 * f); ry = mix(A.y, B.y, f); rdist = mix(A.z, B.z, f); }
        }
        // the range sinks under the horizon at its two ends, and its crest is rough, never a ruled line
        float wEnd = smoothstep(0.0, 0.06, q.x - x0) * smoothstep(0.0, 0.06, x1 - q.x);
        ry += (vn2(vec2(q.x * 70.0, 3.0)) - 0.5) * 0.008 * wEnd - (1.0 - wEnd) * 0.1;
        float dip = sqrt(2.0 * c / ${R_EARTH.toFixed(1)});
        float el = asin(clamp(rd.z, -1.0, 1.0)) + dip;
        vec3 col; float alpha = 1.0;
        float day = dayK();
        vec3 sunC = vec3(1.0, 0.92, 0.80);
        vec2 dd = normalize(uDome.xy - uCamPos.xy), rr = normalize(rd.xy);
        float ang = acos(clamp(dot(rr, dd), -1.0, 1.0));
        vec3 sky; {
          float e = max(el, 0.0);
          /* night: the plate's indigo paper, a little lighter low down, the deepest at the top; a low band of the city's
             gold on the horizon, strongest behind the dense wards, and its dome faint above them */
          vec3 sn = mix(mix(${P3.nightHaze} * 0.85, ${P3.nightTop}, smoothstep(0.0, 0.12, e)), ${P3.nightRim}, smoothstep(0.12, 0.5, e));
          sn += ${P3.gold} * (0.11 * exp(-e / 0.025) * (0.35 + 0.65 * exp(-ang * ang / 0.5)) + 0.02 * exp(-e * 10.0));
          sn += ${P3.gold} * 0.05 * exp(-ang * ang / 0.35) * exp(-e * 6.0);
          /* day: a print's graded sky (bokashi), cream at the horizon through paper-blue to indigo at the ring's top */
          float sd0 = max(dot(rd, uSun), 0.0);
          vec3 sd = mix(horizonDay(), ${P3.paperBlue}, smoothstep(0.0, 0.07, e));
          sd = mix(sd, ${P3.skyTop}, smoothstep(0.07, 0.26, e));   // the ring's top is about 0.24 rad over the horizon
          sd += ${P3.cream} * 0.12 * pow(sd0, 6.0);
          sky = mix(sn, sd, day);
          /* dusk and dawn: a vermilion-to-gold band low on the horizon in the sun's quarter only, while it is near the
             horizon (the sun sets about 65 degrees left of this view's heading in late autumn: then it barely shows) */
          float tw = exp(-pow((uSun.z + 0.03) / 0.09, 2.0));
          float az = pow(max(dot(normalize(rd.xy + vec2(1e-5, 0.0)), normalize(uSun.xy + vec2(1e-5, 0.0))), 0.0), 3.0);
          sky += mix(${P3.seal}, ${P3.gold}, smoothstep(0.0, 0.06, e)) * 0.35 * tw * az * exp(-e * 12.0);
        }
        vec3 skyR = mix(${P3.nightHaze} * 0.5 + ${P3.gold} * 0.02, mix(${P3.paperBlue}, ${P3.cream}, 0.3), day);   // the sky as the water mirrors it
        if (${HILLS_DRAWN ? 'true' : 'false'} && q.y < ry && t > rdist && ry > -8.0) {
          // a hill: a dark shape against the lit haze, a little lighter toward its foot
          col = mix(haze * 0.07, haze * 0.15, smoothstep(ry - 0.05, ry - 0.25, q.y)) + ${glslV3(CITY_GLOW)} * 0.02;
        } else if (onGround) {
          vec2 g = uCamPos.xy + rd.xy * t;
          vec2 uv = vec2((g.x - uBox.x) / (uBox.z - uBox.x), (uBox.w - g.y) / (uBox.w - uBox.y));
          vec2 inB = step(vec2(0.0), uv) * step(uv, vec2(1.0));
          float inside = inB.x * inB.y;
          vec4 mk = texture2D(uMasks, clamp(uv, 0.0, 1.0));
          float water = mk.r * inside, glow = mk.g * inside, quiet = mk.a * inside;   // past the map's box: land (its clamped edge texels had painted a band of water under the horizon)
          vec2 cu = cityUV(g);
          vec2 inC = step(vec2(0.0), cu) * step(cu, vec2(1.0));
          float inCity = inC.x * inC.y;
          float covr = texture2D(uCov, cu).r * inCity, softr = texture2D(uSoft, cu).r * inCity, wider = texture2D(uWide, cu).r * inCity;
          float built = smoothstep(0.01, 0.08, wider);                            // land the baked wards cover
          float street = smoothstep(0.22, 0.7, softr) * (1.0 - covr);
          // past the wards: the street glow carried on, and a low scatter of lights out to the haze
          float far = length(g - uCamPos.xy) / 1000.0;
          float plain = (vn2(g / 4200.0) * 0.6 + vn2(g / 1500.0 + 5.0) * 0.4) * (1.0 - smoothstep(45.0, 90.0, far));
          float dens = clamp(plain * 0.75 + glow * 0.8, 0.0, 1.0) * (1.0 - water) * (1.0 - quiet) * (1.0 - built);
          vec2 gw = fwidth(g); float pxm = max(gw.x, gw.y);
          /* the scatter: two lattices of different pitch, each turned and its points thrown anywhere in their cell,
             so no rows read (stage 3); each carries half the lit share */
          float rad = max(3.5, pxm * 0.9);
          vec2 ga = mat2(0.8253, 0.5646, -0.5646, 0.8253) * g, gb = mat2(0.2675, -0.9636, 0.9636, 0.2675) * g + 17.0;
          vec2 ca = floor(ga / 46.0), fa = ga - (ca + 0.5) * 46.0, cb = floor(gb / 59.0), fb = gb - (cb + 0.5) * 59.0;
          vec2 oa = (vec2(h2(ca + 7.1), h2(ca + 3.3)) - 0.5) * (46.0 - 2.0 * rad), ob = (vec2(h2(cb + 5.7), h2(cb + 2.9)) - 0.5) * (59.0 - 2.0 * rad);
          float la = step(h2(ca), dens * 0.65 * 0.5), lb = step(h2(cb + 11.3), dens * 0.65 * 0.5 * (59.0 * 59.0) / (46.0 * 46.0));
          float ka = mix(0.55, 1.0, h2(ca + 4.4)), kb = mix(0.55, 1.0, h2(cb + 8.8));
          float spot = (la * ka * exp(-dot(fa - oa, fa - oa) / (rad * rad)) + lb * kb * exp(-dot(fb - ob, fb - ob) / (rad * rad))) * (3.5 / rad) * (3.5 / rad);
          float avg = dens * 0.65 * 0.78 * 3.14 * 12.25 / (46.0 * 46.0);
          float pts = mix(spot, avg, smoothstep(6.0, 24.0, pxm));                // steady: points blur into their mean, no levels
          vec3 ptc = mix(${P3.gold}, mix(${P3.gold}, ${P3.cream}, 0.6), step(0.7, h2(ca + cb + 1.9)));   // the scatter in the plate's gold
          float night = 1.0 - day, sunUp = max(uSun.z, 0.0);
          // night: near-black indigo land, the streets' light gold threads
          col = ${P3.nightLand} * (1.0 - 0.5 * quiet);
          col += (${P3.gold} * (street * 0.62 * kS + (dens * 0.12 + glow * 0.15 * (1.0 - built)) * kS) + ptc * pts * 1.9 * kW) * night;
          // by day: the land a flat indigo-grey, the built wards a little lighter, the palace's grounds and parks green-indigo
          vec3 gd = mix(${P3.land}, ${P3.landBuilt}, built) * (0.8 + 0.2 * sunUp);
          gd = mix(gd, ${P3.park}, quiet);
          col = mix(col, gd, day);
          // the water: Prussian blue, deepest near the viewer and paler toward the horizon, the sky's light on it
          float graze = pow(clamp(1.0 + rd.z * 1.6, 0.0, 1.0), 5.0);
          vec2 fw2 = normalize(rd.xy), side = vec2(-fw2.y, fw2.x);
          float shore = texture2D(uSoft, cityUV(g + fw2 * 420.0)).r + texture2D(uSoft, cityUV(g + fw2 * 900.0)).r * 0.6;
          float streak = 0.45 + 0.55 * vn2(vec2(dot(g, side) / 9.0, dot(g, fw2) / 140.0 + uClock * 0.15));
          vec3 wcN = ${P3.prussianNight} + skyR * (0.16 + 0.45 * graze) + ${P3.gold} * shore * streak * 0.15 * kW;
          vec3 rf = reflect(rd, vec3(0.0, 0.0, 1.0));
          /* by day: the glint a soft pale band (a print's, not a spot) */
          vec3 wcD = mix(${P3.prussian}, ${P3.prussianFar}, pow(graze, 0.6)) + skyR * 0.08 + ${P3.cream} * 0.22 * pow(max(dot(rf, uSun), 0.0), 6.0) * (0.7 + 0.3 * streak);
          vec3 wc = mix(wcN, wcD, day);
          col = mix(col, wc, water * (1.0 - covr));
          col = mix(col, fogCol(t), fogOf(t));
          // the far land dissolves into the horizon's own sky: no edge, no end to the ground inside the ring
          col = mix(col, sky, max(smoothstep(0.16, 0.8, t / sqrt(2.0 * c * ${R_EARTH.toFixed(1)})), exp(el / 0.03)));   // by distance, and in the last degrees under the horizon whatever the distance
        } else {
          col = sky;
          alpha = mix(1.0 - 0.92 * smoothstep(0.01, 0.20, el), 1.0, day);       // the scene's own stars through the upper sky at night
        }
        gl_FragColor = vec4(col * m * alpha, m * alpha);
      }`,
    depthWrite: false, depthTest: false, ...premul,
  }));
  groundMesh.frustumCulled = false; groundMesh.renderOrder = 5.40;
  groundMesh.onBeforeRender = renderer => renderer.clearDepth();
  root.add(groundMesh);

  // ---- streets (amber; the motorways brighter), the palace's moat line, the rail lines (faint ice: colour is the trains')
  const rib = { A: [], B: [], S: [], C: [] };
  const warm = hexRGB(PRINT.gold), ice = hexRGB(PRINT.cream);   // the print: gold threads by night (the day's pale paper is the shader's)
  ribbonArrays(layerRuns('motorway'), 14, [0.9, 9], warm, 0.36, rib);   // stage 3: the motorways at the roads' weight
  ribbonArrays(layerRuns('trunk'), 1, [0.7, 7], warm, 0.30, rib);
  ribbonArrays(layerRuns('primary'), 1, [0.6, 6], warm, 0.20, rib);
  const palace = PALACE.map(([lon, lat]) => ground(lon, lat));
  ribbonArrays([[...palace, palace[0]]], 2, [0.8, 6], ice, 0.32, rib);
  ribbonArrays(layerRuns('lines'), 10, [0.6, 5], ice.map((v, i) => (v + warm[i]) / 2), 0.07, rib);   // stage 3: the rail lines warm-neutral, under the roads (a near one through the bay had read as the brightest stroke)
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.Float32BufferAttribute(rib.A, 3));
  rg.setAttribute('aB', new THREE.Float32BufferAttribute(rib.B, 3));
  rg.setAttribute('aS', new THREE.Float32BufferAttribute(rib.S, 4));
  rg.setAttribute('aC', new THREE.Float32BufferAttribute(rib.C, 4));
  const ribbonMesh = new THREE.Mesh(rg, new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: GLSL + /* glsl */`
      attribute vec3 aB; attribute vec4 aS, aC; varying vec4 vC; varying float vT, vEdge, vHalf;
      void main(){
        vec3 ca = camOf(position), cb = camOf(aB);
        if (ca.z < ${NEAR.toFixed(1)} || cb.z < ${NEAR.toFixed(1)}) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        vec2 da = devOf(ca), db = devOf(cb), dir = db - da;
        float L = length(dir); dir = L > 1e-4 ? dir / L : vec2(1.0, 0.0);
        vec3 c = mix(ca, cb, aS.x); vec2 dv = mix(da, db, aS.x);
        /* the world width, never under the line's own css px nor over 2 css px: near the camera a road stays a line of
           light, its weight the same as the far ones' (stage 3: a near motorway had become the picture's widest stroke) */
        float worldPx = aS.w * uFocal * uLens.z / c.z, wTrue = max(worldPx, aS.z * uDpr);
        /* stage 3: never under LINE_FLOOR css px wide (a thinner line shimmered as the camera turned): the excess
           width is taken out in its light, so the line fades rather than narrows; the edge anti-aliased below */
        float wpx = clamp(wTrue, ${LINE_FLOOR.toFixed(2)} * uDpr, 2.0 * uDpr);
        float hw = 0.5 * wpx + 0.75 * uDpr;
        dv += vec2(-dir.y, dir.x) * aS.y * hw;
        vC = aC; vT = c.z; vEdge = aS.y * hw; vHalf = 0.5 * wpx;   // the distance from the line's middle in device px, and its half width
        vC.a *= min(1.0, wTrue / wpx);                             // a line thinner than the floor fades instead
        gl_Position = clipOfDev(dv, c.z - 2.0);
      }`,
    fragmentShader: FRAG + /* glsl */`
      varying vec4 vC; varying float vT, vEdge, vHalf;
      void main(){
        float m = ringK() * uFade * drawK(${v2(DRAW.streets)});
        float e = 1.0 - smoothstep(vHalf - 0.5 * uDpr, vHalf + 0.5 * uDpr, abs(vEdge));   // a one-pixel anti-aliased edge
        float k = vC.a * e * (1.0 - fogOf(vT) * 0.9) * m * (1.0 - 0.45 * dayK());   // by day a fainter pale line
        if (k < 0.002) discard;
        /* by day thin pale-paper lines (the rail, cooler and darker in its own colour, a shade under the roads) */
        float lum = dot(vC.rgb, vec3(0.333));
        vec3 rc = mix(vC.rgb, ${P3.cream} * (0.62 + 0.38 * lum), dayK());
        gl_FragColor = vec4(rc * k, 0.0);
      }`,
    depthWrite: false, depthTest: true, ...premul,
  }));
  ribbonMesh.frustumCulled = false; ribbonMesh.renderOrder = 5.43;
  root.add(ribbonMesh);

  // ---- the buildings: one material for both files
  const bMat = new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: GLSL + /* glsl */`
      attribute vec4 aAux;
      varying vec4 vB; varying vec2 vN; varying float vT; varying vec3 vP;
      void main(){
        vec3 pw = vec3(position.xy * ${PACK.xy.toFixed(3)}, position.z * ${PACK.z.toFixed(3)});   // the 16-bit vertex (PACK)
        vec3 c = camOf(pw);
        float nq = aAux.w + 32768.0, nxq = floor(nq / 256.0 + 0.001);
        vN = vec2(nxq - 127.0, nq - nxq * 256.0 - 127.0) / 127.0;
        vB = vec4(aAux.x * ${PACK.u.toFixed(3)}, aAux.y * ${PACK.g.toFixed(3)}, (aAux.z + 32768.0) / 65536.0, dot(vN, vN) < 0.25 ? 1.0 : 0.0);
        vT = c.z; vP = pw;
        gl_Position = clipOfDev(devOf(c), c.z);
      }`,
    fragmentShader: FRAG + /* glsl */`
      varying vec4 vB; varying vec2 vN; varying float vT; varying vec3 vP;
      void main(){
        float m = ringK() * uFade;
        if (m < 0.004) discard;
        float h = vP.z / ${VEX.toFixed(3)} - vB.y, seed = vB.z;
        float kW = drawK(${v2(DRAW.windows)});
        vec3 col; float pane = 0.0;
        if (vB.w > 0.5) {
          col = ${P3.nightBlock} * 1.2;
        } else {
          // night: near-black indigo, a faint cool rim on the faces toward the sky (north)
          float face = 0.5 + 0.5 * dot(vN, normalize(vec2(-0.35, 0.94)));
          col = mix(${P3.nightBlock}, ${P3.nightRimLit}, face * face);
          col += ${P3.gold} * 0.08 * exp(-max(h, 0.0) / 14.0) * kW;       // the street's light on the low walls
          // windows: bays along the wall, floors up it; lit in clusters of three bays, a share of floors dark
          vec2 cell = vec2(vB.x / ${BAY_M.toFixed(2)}, h / ${FLOOR_M.toFixed(2)});
          vec2 id = floor(cell), f = fract(cell), fw = fwidth(cell) + vec2(0.07);   // soft-edged panes (stage 3)
          float wx = smoothstep(0.18 - fw.x, 0.18 + fw.x, f.x) * (1.0 - smoothstep(0.82 - fw.x, 0.82 + fw.x, f.x));
          float wy = smoothstep(0.28 - fw.y, 0.28 + fw.y, f.y) * (1.0 - smoothstep(0.84 - fw.y, 0.84 + fw.y, f.y));
          fw -= vec2(0.07);
          float share = mix(0.08, 0.32, fract(seed * 7.13));
          float floorOn = step(0.28, h1(vec3(id.y, seed * 13.1, 2.0)));
          float lit = step(h1(vec3(floor(id.x / 3.0), id.y, seed * 91.7)), share * 1.5) * step(h1(vec3(id, seed * 17.3)), 0.8) * floorOn;
          float warmB = fract(seed * 3.71);
          float warmW = step(mix(0.55, 0.08, warmB), h1(vec3(floor(id.x / 3.0), id.y, seed * 5.3)));
          /* warm mostly; the cool panes a pale neutral, never blue-white; most panes low, one in ten at full (above
             1.0: the glow pass lifts those) */
          float lv = h1(vec3(id * 1.7, seed));
          vec3 wc = mix(mix(${P3.gold}, ${P3.cream}, 0.55), ${P3.gold}, warmW) * (lv > 0.9 ? 1.45 : mix(0.30, 0.72, lv / 0.9));   // the plate's gold
          /* with distance, the detail fades to each floor's mean and then to the building's: smooth in the pixel's size,
             no switching, so a moving camera sees no sparkle come and go */
          float wd = 1.0 - smoothstep(0.30, 0.80, max(fw.x, fw.y));
          /* the middle distance: the same lit share as blocks of three bays by two floors (each block about 10 x 7 m),
             which stay a pixel or more much further away; their mean equals the windows' (p * 0.64 = 0.432 * share) */
          vec2 bc = vec2(cell.x / 3.0, cell.y / 2.0), bid = floor(bc), bf = fract(bc), bw = fw / vec2(3.0, 2.0);
          float bx = smoothstep(0.10 - bw.x, 0.10 + bw.x, bf.x) * (1.0 - smoothstep(0.90 - bw.x, 0.90 + bw.x, bf.x));
          float by = smoothstep(0.10 - bw.y, 0.10 + bw.y, bf.y) * (1.0 - smoothstep(0.90 - bw.y, 0.90 + bw.y, bf.y));
          float blit = step(h1(vec3(bid, seed * 41.3)), share * 0.675);
          float wb = 1.0 - smoothstep(0.35, 0.95, max(bw.x, bw.y));
          float mean = share * 0.432;
          float L = mix(mix(mean * 0.45, bx * by * blit, wb), wx * wy * lit, wd);
          vec3 avgC = mix(mix(${P3.gold}, ${P3.cream}, 0.55), ${P3.gold}, mix(0.45, 0.92, warmB)) * 0.6;   // the panes' mean level (0.1 x 1.45 + 0.9 x 0.51)
          col += mix(avgC, wc, max(wd, wb * 0.6)) * L * 2.1 * kW * step(${FLOOR_M.toFixed(2)}, h);
          col += ${P3.gold} * (1.0 - smoothstep(2.6, 3.4, h)) * step(0.2, h) * mix(0.12, 0.38, share) * kW;   // shopfronts
          pane = mix(0.35, wx * wy, wd) * step(${FLOOR_M.toFixed(2)}, h);
        }
        /* by day, a block print: three flat tones by the way a face looks (toward the sun warm paper, across it a mid
           indigo-grey, away from it deep indigo), the roofs the lightest and a little cool; each block darker toward
           its foot so the streets read as depth; the floors a faint hatching; no window light. At dusk the faces
           toward the sun take its vermilion. */
        {
          vec2 sxy = normalize(uSun.xy + vec2(1e-5, 0.0));
          float lamF = dot(vN, sxy);
          vec3 tone = mix(${P3.shade}, ${P3.side}, smoothstep(-0.25, -0.13, lamF));
          tone = mix(tone, ${P3.sunlit}, smoothstep(0.62, 0.74, lamF));
          tone = vB.w > 0.5 ? ${P3.roof} : tone;
          tone *= mix(0.58, 1.0, smoothstep(0.0, 45.0, h));
          tone = mix(tone, tone * 0.85, pane * 0.45 * (1.0 - vB.w));
          float tw = exp(-pow((uSun.z + 0.02) / 0.10, 2.0));
          tone = mix(tone, ${P3.seal}, 0.35 * tw * max(lamF, 0.0) * (1.0 - vB.w));
          col = mix(col, tone, dayK());
        }
        col = mix(col, fogCol(vT), fogOf(vT));
        gl_FragColor = vec4(col * m, m);
      }`,
    depthWrite: true, depthTest: true, ...premul,
  });
  const parts = { a: { state: 'building', buildings: 0, vertices: 0 }, b: { state: phone ? 'skipped' : 'waiting', buildings: 0, vertices: 0 } };
  const addPart = (BA, key) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(BA.P, 3));
    g.setAttribute('aAux', new THREE.BufferAttribute(BA.X, 4));
    g.setIndex(new THREE.BufferAttribute(BA.I, 1));
    const mesh = new THREE.Mesh(g, bMat);
    mesh.frustumCulled = false; mesh.renderOrder = 5.41;
    root.add(mesh);
    const s = BA.stats;
    Object.assign(parts[key], { state: 'landed', buildings: s.buildings, outView: s.outView, small: s.small, backWalls: s.backWalls, towers: s.towers, vertices: BA.P.length / 3, triangles: BA.I.length / 3, bytes: BA.P.byteLength + BA.X.byteLength + BA.I.byteLength });
  };
  const cams = reachCams(base), size = phone ? CULL.phone : CULL.desk;
  addPart(await buildingArrays(THREE, A, () => true, timing, cams, size), 'a');
  mark('buildA');

  // ---- the landmarks: Tokyo Tower (warm orange-red) and the Skytree (pale ice), lit, with their decks and beacons
  const LP = [], LF = [], LK = [];
  for (const [i, t] of LANDMARKS.entries()) {
    const [x, y] = ground(t.lon, t.lat);
    const pr = taperedPrism(t.sides, t.r0, t.r1, 0, t.h * VEX, 24, i === 0 ? 0.45 : 0.8);
    for (let k = 0; k < pr.P.length; k += 3) LP.push(pr.P[k] + x, pr.P[k + 1] + y, pr.P[k + 2]);
    LF.push(...pr.F); for (let k = 0; k < pr.F.length; k++) LK.push(i);
  }
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(LP, 3));
  lg.setAttribute('aF', new THREE.Float32BufferAttribute(LF, 1));
  lg.setAttribute('aK', new THREE.Float32BufferAttribute(LK, 1));
  const lmMesh = new THREE.Mesh(lg, new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: GLSL + /* glsl */`
      attribute float aF, aK; varying float vF, vK, vT;
      void main(){ vec3 c = camOf(position); vF = aF; vK = aK; vT = c.z; gl_Position = clipOfDev(devOf(c), c.z); }`,
    fragmentShader: FRAG + /* glsl */`
      varying float vF, vK, vT;
      void main(){
        float m = ringK() * uFade * drawK(${v2(DRAW.windows)});
        if (m < 0.004) discard;
        vec3 col;
        float blink = uStill > 0.5 ? 1.0 : 0.25 + 0.75 * step(0.5, fract(uClock * 0.5));
        if (vK < 0.5) {
          float hz = vF * ${LANDMARKS[0].h.toFixed(1)};
          float lattice = 0.62 + 0.38 * step(0.5, fract(hz / 9.0));
          col = ${glslV3(LANDMARKS[0].colour)} * ${LANDMARKS[0].k.toFixed(2)} * lattice * (0.75 + 0.25 * vF);
          col = mix(col, vec3(1.6, 1.45, 1.25), step(abs(hz - 150.0), 6.0) + step(abs(hz - 250.0), 4.0));
          col = mix(col, vec3(1.8, 0.5, 0.25) * blink, step(0.965, vF));
        } else {
          float hz = vF * ${LANDMARKS[1].h.toFixed(1)};
          col = ${glslV3(LANDMARKS[1].colour)} * ${LANDMARKS[1].k.toFixed(2)} * (0.55 + 0.45 * vF);
          col = mix(col, vec3(1.7, 1.85, 1.95), step(abs(hz - 350.0), 9.0) + step(abs(hz - 450.0), 6.0));
          col = mix(col, vec3(1.9, 1.9, 2.0) * blink, step(0.975, vF));
        }
        col *= mix(1.0, 0.5, dayK());   // by day unlit: the tower the seal's flat vermilion, the Skytree pale
        col = mix(col, fogCol(vT), fogOf(vT) * 0.55);
        gl_FragColor = vec4(col * m, m);
      }`,
    depthWrite: true, depthTest: true, ...premul,
  }));
  lmMesh.frustumCulled = false; lmMesh.renderOrder = 5.42;
  root.add(lmMesh);

  // ---- life: the trains on the 38 lines (each in its line's colour; the metros dimmer; the Yamanote brightest), the
  //      motorways' traffic and the Haneda approach, all positioned in the vertex shader from one clock
  const rowLine = C.rows.map(r => TOKYO_LINES.find(L => L.id === r.id));
  const keepKinds = new Set([MOVER.train, MOVER.car, MOVER.plane]);
  const mv = [], perRow = new Map();
  for (let i = 0; i < C.movers.length; i += MOVER_FLOATS) {
    const kind = C.movers[i + 11];
    if (!keepKinds.has(kind)) continue;
    const rec = Array.from(C.movers.subarray(i, i + MOVER_FLOATS));
    if (kind === MOVER.train) {
      const L = rowLine[rec[0]];
      /* stage 3: every second train on the other lines (their capsules read as noise at the ring's size); the
         Yamanote keeps all of its own */
      const k = (perRow.get(rec[0]) || 0) + 1; perRow.set(rec[0], k);
      if (L?.id !== 'yamanote' && k % 2 === 0) continue;
      rec[7] = (L?.id === 'yamanote' ? YAMANOTE_SIZE : 1.0) * (isUnderground(L) ? -1 : 1);
    }
    mv.push(...rec);
  }
  const movers = Float32Array.from(mv);
  const pathTex = new THREE.DataTexture(C.tex, 1024, Math.max(1, C.texRows), THREE.RGBAFormat, THREE.FloatType);
  Object.assign(pathTex, { flipY: false, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  pathTex.needsUpdate = true;
  const quad = new THREE.InstancedBufferGeometry();
  quad.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, -1, 0, 1, 1, 0, 0, 1, 0], 3));
  const mb = new THREE.InstancedInterleavedBuffer(movers, MOVER_FLOATS);
  quad.setAttribute('aM', new THREE.InterleavedBufferAttribute(mb, 4, 0));
  quad.setAttribute('aN', new THREE.InterleavedBufferAttribute(mb, 4, 4));
  quad.setAttribute('aC', new THREE.InterleavedBufferAttribute(mb, 4, 8));
  quad.instanceCount = movers.length / MOVER_FLOATS;
  const moverMesh = new THREE.Mesh(quad, new THREE.ShaderMaterial({
    uniforms: { ...U, uPath: { value: pathTex } },
    vertexShader: GLSL + /* glsl */`
      attribute vec4 aM, aN, aC;
      uniform sampler2D uPath;
      varying vec2 vQ; varying float vA, vTrain, vHead; varying vec3 vCol; varying vec4 vCap;
      const float N = 1024.0, ROWS = ${Math.max(1, C.texRows).toFixed(1)};
      vec4 texel(float i, float row){ return texture2D(uPath, vec2((i + 0.5) / N, (row + 0.5) / ROWS)); }
      vec4 pathAt(float row, float s){ float x = clamp(s, 0.0, 1.0) * (N - 1.0), i = floor(x); return mix(texel(i, row), texel(min(i + 1.0, N - 1.0), row), x - i); }
      vec4 timeAt(float row, float u){ float x = fract(u) * N, i = floor(x); vec4 a = texel(i, row), b = texel(mod(i + 1.0, N), row);
        if (i + 1.0 >= N) b.x += a.x > b.x + 0.5 ? 1.0 : 0.0;
        return mix(a, b, x - i); }
      void main(){
        int kind = int(aC.w + 0.5);
        vec3 P, Q; float a = 1.0, size = 1.0, train = 0.0;
        vec2 tan2 = vec2(1.0, 0.0);   // a train's track direction (world)
        float clk = uClock;
        if (kind == 0) {
          float row = aM.x, loopL = aN.y;
          float u = uStill > 0.5 ? aM.w : fract(aM.z + (aM.y > 0.5 ? -1.0 : 1.0) * clk / aN.x);
          vec4 tm = timeAt(2.0 * row + 1.0, u);
          float s = loopL > 0.5 ? fract(tm.x) : clamp(tm.x, 0.0, 1.0);
          a = tm.y;
          vec4 p = pathAt(2.0 * row, s);
          float ut = uStill > 0.5 ? u : u - (aM.y > 0.5 ? -1.0 : 1.0) * ${(TRAIL_S * 1.4).toFixed(2)} / aN.x;
          vec4 tt = timeAt(2.0 * row + 1.0, ut);
          vec4 p2 = pathAt(2.0 * row, loopL > 0.5 ? fract(tt.x) : clamp(tt.x, 0.0, 1.0));
          P = vec3(p.xy, 12.0 * ${VEX.toFixed(2)}); Q = vec3(p2.xy, 12.0 * ${VEX.toFixed(2)});
          float s0 = loopL > 0.5 ? fract(s - 0.002) : clamp(s - 0.002, 0.0, 1.0), s1 = loopL > 0.5 ? fract(s + 0.002) : clamp(s + 0.002, 0.0, 1.0);
          tan2 = pathAt(2.0 * row, s1).xy - pathAt(2.0 * row, s0).xy;
          size = 3.0 * abs(aN.w); a *= aN.w < 0.0 ? 0.45 : 1.0; train = 1.0;
        } else if (kind == 1) {
          float u = uStill > 0.5 ? aN.z : fract(aN.z + clk * aN.y);
          if (aN.w > 0.5) u = 1.0 - u;
          vec2 p = mix(aM.xy, aM.zw, u), dd = (aM.zw - aM.xy) * (aN.w > 0.5 ? -1.0 : 1.0);
          P = vec3(p, 16.0); Q = vec3(p + normalize(dd) * 50.0, 16.0);
          size = 0.75; a = 0.55;
        } else {
          float u = uStill > 0.5 ? aN.w : mod(clk, aN.y) / aN.z;
          vec2 p = mix(aM.xy, aM.zw, min(u, 1.0));
          P = vec3(p, aN.x * (1.0 - min(u, 1.0)) + 20.0); Q = P + vec3(aM.zw - aM.xy, -aN.x) * 0.01;
          a = smoothstep(0.0, 0.06, u) * (1.0 - smoothstep(1.0, 1.08, u));
          size = 1.8 + 1.0 * (uStill > 0.5 ? 0.0 : step(0.86, fract(clk * 0.9)));
        }
        a *= drawK(${v2(DRAW.movers)});
        vec3 cp = camOf(P), cq = camOf(Q);
        if (cp.z < 120.0 || a < 0.002) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        float px = size * uDpr * clamp(9000.0 / cp.z, 0.6, 1.5) * 1.6;
        vec2 sp = devOf(cp), sq = cq.z > 120.0 ? devOf(cq) : sp;
        vCap = vec4(0.0);
        if (train > 0.5) {
          /* stage 3: a train is a small crisp capsule of light on its track, about 2.5 css px thick and 10 long at the
             ring's size (a little larger near), oriented along the track, its head leading, a short tail fading
             behind it (at most two lengths); the Yamanote's a little larger */
          bool yam = abs(aN.w) > 1.3;
          float kk = clamp(9000.0 / cp.z, 0.55, 1.15) * (yam ? 1.2 : 1.0) * mix(0.67, 0.8, dayK());   // the print: two thirds of their stage-3 size at night
          a *= 1.0 - 0.65 * smoothstep(11000.0, 24000.0, cp.z);   // the far trains smaller and into the haze: no field of dashes
          float R = 1.2 * uDpr * kk, Lb = 7.0 * uDpr * kk;
          vec3 ct = camOf(P + vec3(normalize(tan2 + vec2(1e-6, 0.0)) * 25.0, 0.0));
          vec2 fw = ct.z > 120.0 ? devOf(ct) - sp : vec2(1.0, 0.0);
          fw = length(fw) > 1e-3 ? normalize(fw) : vec2(1.0, 0.0);
          vec2 back = sq - sp; float tl = length(back);
          if (tl > 0.5 && dot(back, fw) > 0.0) fw = -fw;   // the head leads: the trail lies behind it
          float T = min(tl, 2.0 * Lb);
          vec2 nr = vec2(fw.y, -fw.x);   // the perpendicular of -fw: the quad keeps its winding (a mirrored one is culled)
          float aa = mix(-R - uDpr, Lb + T + R + uDpr, position.x), bb = position.y * (R + uDpr);
          vCap = vec4(aa, bb, Lb, T); vHead = R; vTrain = yam ? 2.0 : 1.0; vQ = vec2(0.0);
          vA = a * (1.0 - fogOf(cp.z) * 0.8);
          vCol = aC.rgb;
          gl_Position = clipOfDev(sp - fw * aa + nr * bb, cp.z * 0.97 - 60.0);
          return;
        }
        vec2 dv = sq - sp; float l = length(dv);
        vec2 dir = l > 1e-3 ? dv / l : vec2(1.0, 0.0), nrm = vec2(-dir.y, dir.x);
        vQ = position.xy * vec2(2.0, 1.0) - vec2(1.0, 0.0);
        vTrain = train > 0.5 && abs(aN.w) > 1.3 ? 2.0 : train; vHead = 1.0;   // 2: a Yamanote train
        /* a train: a dash stretched back along its way by its speed (its trail: where it was a moment ago), brightest
           at the head; a car a short dash; the plane a point */
        float lk = train > 0.5 ? max(1.0, 0.5 * l / px + 0.6) : (kind == 1 ? 1.5 : 1.0);
        vHead = lk;
        vec2 c = dir * (vQ.x * lk + lk - 1.0) * px + nrm * vQ.y * px * (train > 0.5 ? 0.7 : 1.0);
        vA = a * (1.0 - fogOf(cp.z) * 0.8);
        vCol = aC.rgb;
        gl_Position = clipOfDev(sp + c, cp.z * 0.97 - 60.0);   // tested against a depth pulled forward: only near blocks hide a train
      }`,
    fragmentShader: FRAG + /* glsl */`
      varying vec2 vQ; varying float vA, vTrain, vHead; varying vec3 vCol; varying vec4 vCap;
      void main(){
        if (vTrain > 0.5) {
          // the capsule: its body from the head (0) back to Lb, R wide, crisp-edged; the tail a thinner fading line
          float ca = vCap.x, cb = vCap.y, Lb = vCap.z, T = vCap.w, R = vHead;
          float d = length(vec2(max(0.0, max(-ca, ca - Lb)), cb));
          float body = 1.0 - smoothstep(R - 0.6 * uDpr, R + 0.6 * uDpr, d);
          float tt = clamp((ca - Lb) / max(T, 1e-3), 0.0, 1.0);
          float tail = ca > Lb && T > 0.5 ? (1.0 - tt) * (1.0 - tt) * 0.5 * (1.0 - smoothstep(R * 0.55 - 0.5 * uDpr, R * 0.55 + 0.5 * uDpr, abs(cb))) : 0.0;
          float Ic = max(body, tail) * vA * ringK() * uFade * mix(0.67, 0.45, dayK());   // two thirds of their brightness at night; by day paler still
          if (Ic < 0.003) discard;
          bool yam = vTrain > 1.5;
          vec3 white = mix(vec3(1.0, 0.93, 0.82), ${P3.cream}, dayK());   // by day the plate's cream: pale capsules
          /* mostly warm white tinted by the line (the Yamanote the one clearly green line); the head brightest, authored
             above 1.0 so the glow pass blooms it */
          vec3 cc = (yam ? mix(white, vCol, 0.8) * 1.25 : mix(white, vCol, mix(0.3, 0.15, dayK())) * 1.1) * mix(1.0, 1.35, body * (1.0 - smoothstep(0.0, Lb * 0.4, ca)));
          gl_FragColor = vec4(cc * Ic, 0.0);
          return;
        }
        float r2 = dot(vQ, vQ);
        float core = exp(-r2 * 11.0), halo = exp(-r2 * 3.2) * 0.38;
        if (vTrain > 0.5) {
          // vQ.x -1 at the head, +1 at the tail's end; the head a bright point, the trail fading back in the line's colour
          float hx = (vQ.x + 1.0) * vHead - 1.0;                 // the head's distance in head radii
          core = exp(-(hx * hx * 1.6 + vQ.y * vQ.y * 6.0));
          halo = (1.0 - smoothstep(-1.0, 1.0, vQ.x)) * exp(-vQ.y * vQ.y * 5.0) * (vTrain > 1.5 ? 0.75 : 0.55);
          core = vTrain > 1.5 ? exp(-(hx * hx * 2.2 + vQ.y * vQ.y * 9.0)) : core;   // a tighter head: a train, not a blot
        }
        bool yam = vTrain > 1.5;
        /* the Yamanote in its own green, its head barely whitened; the other lines quieter (restraint in colour) */
        float I = max(core, halo) * vA * ringK() * uFade * (vTrain > 0.5 && !yam ? 0.7 : 1.0);
        if (I < 0.003) discard;
        vec3 c = mix(vCol * (yam ? 1.05 : 1.15), vec3(1.7), core * (yam ? 0.12 : vTrain > 0.5 ? 0.45 : 0.5));   // authored above 1.0: the glow pass lifts it
        gl_FragColor = vec4(c * I, 0.0);
      }`,
    depthWrite: false, depthTest: true, ...additive,
  }));
  moverMesh.frustumCulled = false; moverMesh.renderOrder = 5.44;
  root.add(moverMesh);
  mark('scene');

  // ---- the names: small tags beside the great stations, short leaders; three on the phone
  const labelsRoot = document.createElement('div');
  labelsRoot.className = 'scene-city-labels';
  labelsRoot.setAttribute('aria-hidden', 'true');
  Object.assign(labelsRoot.style, { position: 'fixed', inset: '0', pointerEvents: 'none', zIndex: 'var(--z-content)', overflow: 'hidden' });
  const sceneRoot = document.getElementById('scene-root');
  (sceneRoot?.parentNode || document.body).insertBefore(labelsRoot, sceneRoot ? sceneRoot.nextSibling : null);
  const mk = (tag, css) => { const e = document.createElement(tag); Object.assign(e.style, { position: 'absolute', left: '0', top: '0', opacity: '0', visibility: 'hidden', willChange: 'transform, opacity', pointerEvents: 'none', ...css }); labelsRoot.appendChild(e); return e; };
  const names = C.names.filter(n => n.name !== 'HANEDA');
  const labels = names.map(n => {
    const lead = mk('span', { width: '1px', height: '1px', background: '#dff6ff', transformOrigin: '0 50%' });
    const el = mk('div', {
      whiteSpace: 'nowrap', fontFamily: 'var(--font-mono)', fontSize: '10px', lineHeight: '1', letterSpacing: 'var(--track-label)',
      textTransform: 'uppercase', fontVariantLigatures: 'none', color: '#e9f7ff', textShadow: '0 0 2px #02040a, 0 0 3px #02040a, 0 0 6px rgba(2, 4, 10, 0.9)',
    });
    el.dataset.cityLabel = n.name.toLowerCase();
    el.textContent = n.name;
    return { ...n, el, lead, w: 0, h: 0, shown: false, box: null, leader: null, tx: '', ltx: '', op: '' };
  });
  const items = labels.map(() => ({ x: 0, y: 0, w: 0, h: 0, ok: true }));
  const lp = [0, 0, 0];
  let labelK = still ? 1 : 0, placedKey = '';
  /* stage 3: placed again on every frame the camera has turned (a handful of names: cheap), so they glide with the
     city instead of stepping every 250 ms; when the camera is still the key holds and nothing is written */
  function placeLabels() {
    const L = globe.layout, k = U.uFade.value * labelK;
    if (k < 0.01) { for (const l of labels) if (l.op !== '0') { l.op = '0'; l.el.style.opacity = '0'; l.el.style.visibility = 'hidden'; l.lead.style.opacity = '0'; l.lead.style.visibility = 'hidden'; l.shown = false; } placedKey = ''; return; }
    const key = `${L.cx.toFixed(1)},${L.cy.toFixed(1)},${L.r.toFixed(1)},${cam.F[0].toFixed(6)},${cam.F[1].toFixed(6)},${cam.F[2].toFixed(6)}`;
    if (key !== placedKey) {
      placedKey = key;
      labels.forEach((l, i) => {
        if (!l.w) { l.el.style.visibility = 'visible'; l.w = l.el.offsetWidth; l.h = l.el.offsetHeight; l.el.style.visibility = 'hidden'; }
        project(cam, l.x, l.y, 30, lp);
        const it = items[i];
        it.x = L.cx + lp[0] * L.r; it.y = L.cy - lp[1] * L.r; it.w = l.w; it.h = l.h;
        it.ok = lp[2] > 0 && Math.hypot(lp[0], lp[1]) < 0.9 && (!phone || i < PHONE_NAMES);
      });
      const res = placeNames(items, { cx: L.cx, cy: L.cy, r: L.r });
      labels.forEach((l, i) => { l.box = res[i]?.box || null; l.leader = res[i]?.leader || null; });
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
      const Bd = await loadCityAsync(URL_B, { slice: () => budgetOf(timing), pause: () => yieldTo(timing) });
      timing.fetchB = Bd.fetchMs;
      await fillCover(Bd);
      const keep = b => { const v = Bd.vertStart[Bd.ringStart[b]]; return keepLow(Bd.xy[2 * v], Bd.xy[2 * v + 1], camBase); };
      addPart(await buildingArrays(THREE, Bd, keep, timing, cams, size), 'b');
      parts.b.file = Bd.n;
    } catch (e) { parts.b.state = 'failed'; parts.b.error = String(e).slice(0, 200); }
  };
  const camBase = makeCamera(base);

  // ---- per frame
  const setCam = () => { U.uCamPos.value.fromArray(cam.pos); U.uCamF.value.fromArray(cam.F); U.uCamR.value.fromArray(cam.R); U.uCamU.value.fromArray(cam.U); };
  setCam(); updateRidge();
  let clock = 0, nightK = 1, drawT = still ? 1e4 : 0, drawing = false, drawn = still, draws = 0;
  const sample = { s: 0, a: 1, dwell: false };
  const stats = {
    lines: TOKYO_LINES.length, trains: 0, cars: 0, towers: LANDMARKS.length, bridges: 0, ships: 0, riverLights: 0, primary: C.stats.primary,
    segments: { flat: 0, lift: 0 }, landmarks: LANDMARKS.map(l => l.name), timing, parts,
  };
  for (let i = 0; i < movers.length; i += MOVER_FLOATS) { if (movers[i + 11] === MOVER.train) stats.trains++; else if (movers[i + 11] === MOVER.car) stats.cars++; }
  timing.firstMs = Math.round(Object.values(timing.steps).reduce((s, v) => s + v, 0));
  if (!phone) loadB();
  return {
    mesh: root, stats, camera: base, labelsRoot, parts: () => parts,
    setFade(a) { U.uFade.value = a; root.visible = a > 0.002; },
    fade: () => U.uFade.value,
    setScale() {}, scale: () => 1,
    update(dt) {
      const yaw = follow ? follow.outYaw * FOLLOW_K[0] : 0, pitch = follow ? -follow.outPitch * FOLLOW_K[1] : 0;
      makeCamera(base, yaw, pitch, cam); setCam(); updateRidge();
      const shown = U.uFade.value > 0.002;
      const held = typeof holdDraw === 'function' && holdDraw();
      if (!drawn && !drawing && !held && U.uFade.value > 0.05) { drawing = true; draws++; }
      if (drawing) { drawT += dt; if (drawT >= DRAW_S) { drawing = false; drawn = true; drawT = 1e4; } }
      U.uDraw.value = drawT;
      if (!still && shown) { clock += dt; U.uClock.value = clock; }
      /* stage 3: night from the sun's true height at Tokyo (day, dusk and night in between), its direction for the
         blocks' shading; the globe's yes/no is the fallback */
      let night = globe.tokyoIsNight() ? 1 : 0;
      if (globe.sun && Number.isFinite(globe.sun.x)) { sunLocal(globe.sun, sunV); U.uSun.value.set(sunV[0], sunV[1], sunV[2]); night = 1 - daylight(sunV[2]); }
      nightK = still ? night : nightK + (night - nightK) * Math.min(1, dt * 1.5);
      U.uNight.value = nightK;
      if (drawn && !still) labelK = Math.min(1, labelK + dt / 0.6);
      placeLabels();
    },
    finish() { drawing = false; drawn = true; drawT = 1e4; U.uDraw.value = drawT; labelK = 1; },
    progress: () => (drawn ? 1 : Math.min(1, drawT / DRAW_S)),
    drawing: () => drawing, draws: () => draws, clock: () => U.uClock.value,
    /** The first n trains' places (metres along their runs) as the shader puts them, for tests. */
    trains(n = 6) {
      const out = [];
      for (let i = 0; i < movers.length / MOVER_FLOATS && out.length < n; i++) {
        const o = i * MOVER_FLOATS;
        if (movers[o + 11] !== MOVER.train) continue;
        const row = C.rows[movers[o]], dir = movers[o + 1], ph = movers[o + 2], su = movers[o + 3];
        const u = U.uStill.value > 0.5 ? su : (((ph + (dir > 0.5 ? -1 : 1) * U.uClock.value / row.period) % 1) + 1) % 1;
        trainAt(row.tt, u * row.period, sample);
        const s = sample.s, dwell = sample.dwell;
        const sT = U.uStill.value > 0.5 ? s : trainAt(row.tt, u * row.period - (dir > 0.5 ? -1 : 1) * TRAIL_S * 1.4, sample).s;
        out.push({ line: row.id, dir, s: +s.toFixed(1), dwell, trail: +Math.abs(((s - sT) % row.len + row.len * 1.5) % row.len - row.len * 0.5).toFixed(1) });
      }
      return out;
    },
    labels: () => labels.map(l => ({ name: l.name, shown: l.shown, box: l.shown ? [Math.round(l.box.x), Math.round(l.box.y), Math.round(l.box.w), Math.round(l.box.h)] : null, at: l.shown ? [+l.leader.lx.toFixed(1), +l.leader.y0.toFixed(1), +(l.leader.x1 ?? l.leader.lx).toFixed(1), +l.leader.y1.toFixed(1)] : null })),
    phone: () => phone,
    night: () => +nightK.toFixed(3),
  };
}
