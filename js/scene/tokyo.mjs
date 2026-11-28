/* The Tokyo level (LV2, 2026-11-28): inside the ring, a city of light seen at a slant. The viewer stands high over
   Tokyo Bay looking north-west across the city toward a horizon: the bay and Haneda near and large, the Yamanote loop
   in the middle ground, the lines closing toward the skyline, haze at the horizon, Mount Fuji's outline beyond it at
   its true bearing, Tokyo Tower and the Skytree as needles of light, the scene's real stars above.

   The picture is its own small world, not drawn on the Earth: a ground plane in metres (east, north, up) about
   ORIGIN, made from the baked OpenStreetMap table (data/tokyo-map.mjs), seen by its own camera (CAM) and drawn through
   the ring as the hologram is (globe.U.uLens: the ring's centre and radius in device px). The ground falls away with
   the Earth's curve (R_EARTH), so the horizon is the true one and Fuji stands only as high above it as it would.

   Draw calls when shown (five): the ground (one quad over the ring: the night ground, the city's glow, the water's
   sheen, the haze, the horizon's light, an open sky above for the stars); the flat layer (rivers, the coast, the
   roads, the other tracks: one instanced mesh); the lifted lines' shadows (the same instances as the lines, laid on
   the ground, darkening what is under them: the dark gap); the lifted lines (the 38 chosen lines, the station ticks,
   the two towers, Fuji's outline); the movers (trains, traffic, the plane into Haneda, a boat, the towers' beacons).
   Lines and lights are blended with MAX: where they overlap the brightest wins, never their sum.

   Movement is one clock uniform (uClock): every train reads its place from a float texture (each run's path sampled
   by distance, and its timetable as distance against time, both baked here), every car its place along its
   carriageway segment, the plane its approach; nothing is allocated per frame. Under reduced motion the clock stands
   and every train stands at a station (stillU), the cars and the plane where they were placed.

   Everything above createTokyoMap() is pure (no DOM, no three.js): tests/unit/tokyo-level.test.mjs runs it in Node. */
import { TOKYO_LINES, TOKYO_STATIONS, TOKYO_LAYERS, TOKYO_M_PER_DEG, TOKYO_BOX, decodeTokyoLayer } from './data/tokyo-map.mjs?v=1';

const DEG = Math.PI / 180;
export const R_EARTH = 6371000;
/** The ground's origin (metres are measured from here, east and north). */
export const ORIGIN = { lat: 35.66, lon: 139.77 };
export const MX = TOKYO_M_PER_DEG.lon, MY = TOKYO_M_PER_DEG.lat;
export const ground = (lon, lat) => [(lon - ORIGIN.lon) * MX, (lat - ORIGIN.lat) * MY];
/** The box in ground metres. */
export const BOXM = (() => { const [x0, y0] = ground(TOKYO_BOX.west, TOKYO_BOX.south), [x1, y1] = ground(TOKYO_BOX.east, TOKYO_BOX.north); return { x0, y0, x1, y1 }; })();
/* Widths and marks are for the desktop disc (1440 x 900: 279 css px of radius); setScale scales them by the disc. */
export const REF_R = 279;
export const PHONE_R = 160;

/* ---------------------------------------------------------------- the camera
   heading: the compass bearing it looks along; tilt: degrees from straight down; dist: metres from the target (the
   ground point at the ring's centre) back along the view; focal: the ring's radius is atan(1 / focal) off the axis. */
/* horizon: where the true horizon crosses the ring's vertical (ring radii); the focal is fitted to it (fitFocal). */
const CAMS0 = {
  a: { name: 'a', tilt: 35, heading: 290, dist: 20000, horizon: 0.68, target: [-8000, 2000] },
  b: { name: 'b', tilt: 50, heading: 290, dist: 18000, horizon: 0.64, target: [-4000, -1000] },
  c: { name: 'c', tilt: 62, heading: 290, dist: 24000, horizon: 0.52, target: [-7000, -1000] },
  /* the one chosen (round 1): b's slant, turned a little further west so Fuji stands inside the ring at the left of the
     horizon, the loop's long side across the view, Haneda at the lower left over the bay */
  d: { name: 'd', tilt: 50, heading: 286, dist: 16500, horizon: 0.58, target: [-4500, -1500] },
};
/** How far the cursor follow turns the view (degrees of heading and of tilt for one degree of the Earth's follow). */
export const FOLLOW_K = [1.3, 0.8];

/** A camera: its position and axes (forward F, right R, up U) for a view, turned by the follow (degrees). */
export function makeCamera(c, yaw = 0, pitch = 0, out = { pos: [0, 0, 0], F: [0, 0, 0], R: [0, 0, 0], U: [0, 0, 0], f: 1, dist: 0 }) {
  const th = (c.heading + yaw) * DEG, al = (c.tilt + pitch) * DEG;
  const sa = Math.sin(al), ca = Math.cos(al), st = Math.sin(th), ct = Math.cos(th);
  out.F[0] = sa * st; out.F[1] = sa * ct; out.F[2] = -ca;
  out.R[0] = ct; out.R[1] = -st; out.R[2] = 0;
  // U = R x F
  out.U[0] = out.R[1] * out.F[2] - out.R[2] * out.F[1];
  out.U[1] = out.R[2] * out.F[0] - out.R[0] * out.F[2];
  out.U[2] = out.R[0] * out.F[1] - out.R[1] * out.F[0];
  out.pos[0] = c.target[0] - out.F[0] * c.dist; out.pos[1] = c.target[1] - out.F[1] * c.dist; out.pos[2] = -out.F[2] * c.dist;
  out.f = c.focal; out.dist = c.dist;
  return out;
}
/** A ground point (metres; z up) in the ring: [x, y] in ring radii from its centre (y up) and the depth w (metres
    along the view; <= 0 behind the eye). The ground falls away with the Earth's curve. */
export function project(cam, x, y, z, out = [0, 0, 0]) {
  const dx = x - cam.pos[0], dy = y - cam.pos[1], dz = z - (dx * dx + dy * dy) / (2 * R_EARTH) - cam.pos[2];
  const w = dx * cam.F[0] + dy * cam.F[1] + dz * cam.F[2];
  out[0] = (cam.f * (dx * cam.R[0] + dy * cam.R[1] + dz * cam.R[2])) / w;
  out[1] = (cam.f * (dx * cam.U[0] + dy * cam.U[1] + dz * cam.U[2])) / w;
  out[2] = w;
  return out;
}
/** Where the true horizon crosses the ring's vertical (ring radii), straight ahead. */
export function horizonY(cam) {
  const h = cam.pos[2], d = Math.sqrt(2 * h * R_EARTH);
  const hx = cam.F[0], hy = cam.F[1], n = Math.hypot(hx, hy);
  return project(cam, cam.pos[0] + (hx / n) * d, cam.pos[1] + (hy / n) * d, 0)[1];
}
/** The focal that puts the horizon at c.horizon. */
export const fitFocal = c => c.horizon / horizonY(makeCamera({ ...c, focal: 1 }));
export const CAMS = Object.fromEntries(Object.entries(CAMS0).map(([k, c]) => [k, Object.freeze({ ...c, focal: fitFocal(c) })]));
export const CAM = CAMS.d;

/* ---------------------------------------------------------------- places */
export const HANEDA = { lat: 35.5494, lon: 139.7798 };
export const FUJI = { lat: 35.3606, lon: 138.7274, h: 3776 };
/** The towers: true height, and the height drawn (exaggerated so they read as needles). */
export const TOWERS = [
  { name: 'Tokyo Tower', lat: 35.6586, lon: 139.7454, h: 333, drawn: 2900, colour: '#ff5a26', top: '#ffd2a8', w: 3.2 },
  { name: 'Skytree', lat: 35.7101, lon: 139.8107, h: 634, drawn: 3600, colour: '#cdf3ff', top: '#e6f8ff', w: 2.6 },
];
/** LV2b: the western hills, a typed silhouette (summits and saddles, [lon, lat, height m], south to north): Tanzawa
    (Oyama, To-no-dake, Hiru-ga-take, Hinokiboramaru), the Sagami gap, Takao and Jinba, Okutama (Mitake, Odake,
    Kumotori). HILL_K exaggerates them a little so they read; they stay well under Fuji. */
export const HILLS = [
  [139.30, 35.40, 300], [139.2433, 35.4406, 1252], [139.1797, 35.4528, 1491], [139.1617, 35.4747, 1673], [139.1306, 35.4911, 1601],
  [139.16, 35.57, 520], [139.2436, 35.6253, 599], [139.1667, 35.6519, 855], [139.1458, 35.7813, 929], [139.1072, 35.7703, 1266],
  [138.9436, 35.8553, 2017], [139.02, 35.90, 1300],
];
export const HILL_K = 1.6;
export const RIDGE_N = HILLS.length;
/** The ridge in the ring for a camera: [x, y, distance m] per summit, sorted by x, into out (RIDGE_N * 3). */
export function ridgeRing(cam, out = new Float64Array(RIDGE_N * 3)) {
  const p = [0, 0, 0], rows = HILLS.map(([lon, lat, h]) => {
    const [x, y] = ground(lon, lat);
    project(cam, x, y, h * HILL_K, p);
    return [p[0], p[1], Math.hypot(x - cam.pos[0], y - cam.pos[1]) - 4000];   // along the ground, a little short of the crest: the ground beyond is hidden
  });
  rows.sort((a, b) => a[0] - b[0]);
  rows.forEach((r, i) => { out[3 * i] = r[0]; out[3 * i + 1] = r[1]; out[3 * i + 2] = r[2]; });
  return out;
}
/** The glow dome: the haze lit over the city's centre (the loop's middle, 1.6 km up). */
export const DOME = [-3300, 3300, 1600];
/** The great stations named (desktop), in order of priority; the phone names the first three. */
export const NAMES = [
  { name: 'TOKYO', station: 'Tokyo' }, { name: 'SHINJUKU', station: 'Shinjuku' }, { name: 'SHIBUYA', station: 'Shibuya' },
  { name: 'IKEBUKURO', station: 'Ikebukuro' }, { name: 'UENO', station: 'Ueno' }, { name: 'SHINAGAWA', station: 'Shinagawa' },
  { name: 'AKIHABARA', station: 'Akihabara' }, { name: 'HANEDA', lat: HANEDA.lat, lon: HANEDA.lon },
];
export const PHONE_NAMES = 3;

/* ---------------------------------------------------------------- the lines */
export const ICE = '#e8f4ff';                 // the Shinkansen (no colour of their own): pale ice white
export const CYAN = '#39f0ff', AMBER = '#ff9e2c', RED = '#ff4a3a', WARM = '#ffe2b0';
/** Strength by kind: the Yamanote alone at full, the other chosen lines lower, the Shinkansen pale. */
export const STRENGTH = { yamanote: 1, line: 0.7, shinkansen: 0.55, other: 0.2, river: 0.3, coast: 0.3, motorway: 0.2, trunk: 0.12, primary: 0.13, moat: 0.28 };
/** How high each kind stands (metres): the lines a little above the ground so they pass over each other. */
export const LIFT = { yamanote: 330, line: [150, 280], shinkansen: 360, motorway: 40, tick: 420 };
/** Line widths (css px at the reference disc, at the target's depth): core half-width, halo reach. */
export const WIDTH = { yamanote: [1.25, 5.5], line: [0.85, 3.6], shinkansen: [0.75, 3.0], other: [0.55, 0], river: [0.7, 2.4], coast: [0.7, 2.4], motorway: [0.7, 2.6], trunk: [0.55, 0], primary: [0.45, 1.5], moat: [0.6, 1.8] };
export const KIND = { line: 0, river: 1, road: 2, tower: 3, fuji: 4, other: 5, tick: 6 };
export const FLOATS = 18;

export function hexRGB(hex) { const n = parseInt(hex.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; }
const isShinkansen = L => /shinkansen/.test(L.id);
const lineKind = L => (L.id === 'yamanote' ? 'yamanote' : isShinkansen(L) ? 'shinkansen' : 'line');
/** The colour a line is drawn in: its own (lifted where too dark), the Shinkansen ice. */
export const lineColour = L => (L.glow || L.colour || ICE);

/** Each run of a layer as an array of [x, y] ground metres. */
export function layerRuns(name) {
  const { coords, offsets } = decodeTokyoLayer(name);
  const runs = [];
  for (let k = 0; k + 1 < offsets.length; k++) {
    const r = [];
    for (let p = offsets[k]; p < offsets[k + 1]; p++) r.push(ground(coords[2 * p], coords[2 * p + 1]));
    runs.push(r);
  }
  return runs;
}
export const runLength = pts => { let t = 0; for (let i = 1; i < pts.length; i++) t += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return t; };
/** A point at s metres along a polyline (clamped), with cumulative lengths cum. */
export function pointAt(pts, cum, s) {
  if (s <= 0) return pts[0];
  if (s >= cum[cum.length - 1]) return pts[pts.length - 1];
  let lo = 0, hi = cum.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
  const t = (s - cum[lo]) / Math.max(1e-9, cum[hi] - cum[lo]);
  return [pts[lo][0] + (pts[hi][0] - pts[lo][0]) * t, pts[lo][1] + (pts[hi][1] - pts[lo][1]) * t];
}
export function cumulative(pts) { const c = [0]; for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return c; }

/* ---------------------------------------------------------------- the timetable
   A time-lapse, not a live feed: trains run TIME_K times faster than life, at an average LIFE_KMH between stations
   (easing out of one and into the next), stand DWELL_S of life at each, and on a line with two ends stand TERMINUS_S
   (scene seconds) at each end, fading out there and in at the start again. Both ways on every line: the way back is
   the same timetable run backwards in time. */
export const TIME_K = 30;
export const LIFE_KMH = 38;
export const SPEED = (LIFE_KMH / 3.6) * TIME_K;      // metres a scene second, between stations on average
export const DWELL = 24 / TIME_K;                     // scene seconds at a station
export const TERMINUS_S = 1.6;
export const SPACING = { yamanote: 2100, line: 3300, shinkansen: 9000 };   // metres between trains each way
export const STOP_MERGE = 180;                        // stops closer than this are one stop

/** A run's timetable: legs [t0, t1, s0, s1] (a dwell has s0 = s1), its period, and the stops it was made from. */
export function timetable(stops, { loop = false, len = 0, speed = SPEED, dwell = DWELL, terminus = TERMINUS_S } = {}) {
  const st = [];
  for (const s of [...stops].sort((a, b) => a - b)) if (!st.length || s - st[st.length - 1] >= STOP_MERGE) st.push(s);
  if (loop && st.length > 1 && st[0] + len - st[st.length - 1] < STOP_MERGE) st.pop();
  const legs = [];
  let t = 0;
  for (let i = 0; i < st.length; i++) {
    const end = !loop && (i === 0 || i === st.length - 1);
    const dw = end ? terminus : dwell;
    legs.push([t, t + dw, st[i], st[i]]); t += dw;
    const next = i < st.length - 1 ? st[i + 1] : loop ? st[0] + len : null;
    if (next === null) break;
    const T = Math.max(0.4, (next - st[i]) / speed);
    legs.push([t, t + T, st[i], next]); t += T;
  }
  return { legs, period: t, loop, len, stops: st };
}
const ease = x => x * x * (3 - 2 * x);
/** A train's place s (metres along its run; unwrapped on a loop, so it may pass len) and its strength a (0 at a
    terminus between runs) at time t (any real; the timetable repeats). */
export function trainAt(tt, t, out = { s: 0, a: 1, dwell: false }) {
  const P = tt.period, u = ((t % P) + P) % P, L = tt.legs;
  let lo = 0, hi = L.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (L[m][1] <= u) lo = m + 1; else hi = m; }
  const [t0, t1, s0, s1] = L[lo];
  const x = Math.min(1, Math.max(0, (u - t0) / Math.max(1e-9, t1 - t0)));
  out.s = s0 + (s1 - s0) * ease(x);
  out.dwell = s0 === s1;
  out.a = 1;
  if (!tt.loop && out.dwell) {
    if (lo === 0) out.a = Math.min(1, x / 0.45);                     // fading in at the first stop
    else if (lo === L.length - 1) out.a = Math.min(1, (1 - x) / 0.45);   // fading out at the last
  }
  return out;
}
/** The way back: the timetable run backwards in time. */
export const trainBackAt = (tt, t, out) => trainAt(tt, -t, out);
/** Reduced motion: the moment nearest phase u (0..1 of the period) at which the train stands at a station (never
    at a terminus, where it fades). */
export function stillPhase(tt, u) {
  const P = tt.period, want = u * P;
  let best = null, bd = Infinity;
  tt.legs.forEach((g, i) => {
    if (g[2] !== g[3]) return;
    if (!tt.loop && (i === 0 || i === tt.legs.length - 1) && tt.legs.length > 3) return;
    const c = (g[0] + g[1]) / 2;
    const d = Math.min(Math.abs(c - want), P - Math.abs(c - want));
    if (d < bd) { bd = d; best = c; }
  });
  return best === null ? u : best / P;
}
/** Phases for n trains each way, spread evenly in time (the way back shifted by half a step). */
export function trainPhases(n) { const f = [], b = []; for (let j = 0; j < n; j++) { f.push(j / n); b.push((j + 0.5) / n); } return { f, b }; }

/* ---------------------------------------------------------------- the movers' texture
   Two rows a run with trains: the path (x, y metres; z its lift) at PATH_N points evenly by distance, then the
   timetable (s / len, unwrapped, and the strength) at PATH_N moments evenly over the period. */
export const PATH_N = 1024;
export function bakeRun(pts, tt, lift) {
  const cum = cumulative(pts), len = cum[cum.length - 1];
  const path = new Float32Array(PATH_N * 4), time = new Float32Array(PATH_N * 4);
  for (let i = 0; i < PATH_N; i++) {
    const p = pointAt(pts, cum, (i / (PATH_N - 1)) * len);
    path[4 * i] = p[0]; path[4 * i + 1] = p[1]; path[4 * i + 2] = lift; path[4 * i + 3] = 0;
  }
  const o = { s: 0, a: 1 };
  for (let i = 0; i < PATH_N; i++) {
    trainAt(tt, (i / PATH_N) * tt.period, o);
    time[4 * i] = o.s / len; time[4 * i + 1] = o.a; time[4 * i + 2] = 0; time[4 * i + 3] = 0;
  }
  return { path, time, len };
}

/* ---------------------------------------------------------------- the ground's two pictures
   R: the water (the bay inside the coast, by a flood from the open bay's corner), G: the city's glow (the lines and
   roads, spread). GRID cells over the box. */
export const GRID = 256;
export function groundMasks(opts) {
  const it = groundMasksSteps(opts);
  let r = it.next();
  while (!r.done) r = it.next();
  return r.value;
}
/** groundMasks as a generator: it yields every few rows of its heavier passes (stage 3: the level's slices). */
export function* groundMasksSteps({ coast, lines, roads, primary = [], rivers = [], stations = [], palace = [] }) {
  const N = GRID, sx = N / (BOXM.x1 - BOXM.x0), sy = N / (BOXM.y1 - BOXM.y0);
  const wall = new Uint8Array(N * N);
  const cell = (x, y) => [Math.floor((x - BOXM.x0) * sx), Math.floor((BOXM.y1 - y) * sy)];   // row 0 = north
  const raster = (pts, fn) => {
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = cell(...pts[i - 1]), [bx, by] = cell(...pts[i]);
      const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay), 1);
      for (let k = 0; k <= n; k++) fn(Math.round(ax + ((bx - ax) * k) / n), Math.round(ay + ((by - ay) * k) / n));
    }
  };
  /* an open coast (the bay's long shore runs from the box's south edge to its east edge) is carried on to the box's
     nearest edge at both ends, so the flood cannot go round it */
  const toEdge = ([x, y]) => {
    const d = [[x - BOXM.x0, [BOXM.x0 - 400, y]], [BOXM.x1 - x, [BOXM.x1 + 400, y]], [y - BOXM.y0, [x, BOXM.y0 - 400]], [BOXM.y1 - y, [x, BOXM.y1 + 400]]];
    d.sort((a, b) => a[0] - b[0]);
    return d[0][1];
  };
  for (const r0 of coast) {
    const a = r0[0], b = r0[r0.length - 1];
    const r = Math.hypot(a[0] - b[0], a[1] - b[1]) > 200 && r0.length > 2 ? [toEdge(a), ...r0, toEdge(b)] : r0;
    raster(r, (x, y) => { if (x >= 0 && y >= 0 && x < N && y < N) wall[y * N + x] = 1; });
  }
  // flood from the open bay (35.52N 139.90E) without crossing the coast (4-connected, so a diagonal line holds)
  const water = new Uint8Array(N * N);
  const [qx, qy] = cell(...ground(139.9, 35.52));
  const stack = [qy * N + qx];
  while (stack.length) {
    const i = stack.pop();
    if (water[i] || wall[i]) continue;
    water[i] = 1;
    const x = i % N, y = (i / N) | 0;
    if (x > 0) stack.push(i - 1); if (x < N - 1) stack.push(i + 1); if (y > 0) stack.push(i - N); if (y < N - 1) stack.push(i + N);
  }
  for (let i = 0; i < N * N; i++) if (wall[i]) water[i] = 0;
  // LV2b: the waterfront (land within PORT cells of the bay) carries the ports' sparse lights, the islands included
  yield 'flood';
  const PORT = 5, port = new Float32Array(N * N);
  for (let y = 0; y < N; y++) {
    if ((y & 15) === 15) yield 'port';
    for (let x = 0; x < N; x++) {
      if (water[y * N + x]) continue;
      let near = 0;
      for (let dy = -PORT; dy <= PORT && !near; dy += 1) for (let dx = -PORT; dx <= PORT; dx += 1) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < N && yy < N && water[yy * N + xx]) { near = 1; break; } }
      port[y * N + x] = near;
    }
  }
  yield 'rivers';
  // the great rivers as water ribbons (one or two cells wide), after the flood: they never let it through
  for (const r of rivers) { const L = runLength(r); if (L < RIVER_RIBBON_M) continue; raster(r, (x, y) => { for (const [dx, dy] of L > 2 * RIVER_RIBBON_M ? [[0, 0], [1, 0], [0, 1]] : [[0, 0]]) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < N && yy < N) water[yy * N + xx] = 1; } }); }
  const glow = new Float32Array(N * N);
  for (const [runs, w] of [[lines, 1], [roads, 0.6], [primary, 0.35]]) for (const r of runs) raster(r, (x, y) => { if (x >= 0 && y >= 0 && x < N && y < N) glow[y * N + x] += w; });
  // the stations' clusters: each station weighs its lines; spread a little
  const st = new Float32Array(N * N);
  for (const [x, y, w] of stations) { const [i, j] = cell(x, y); if (i >= 0 && j >= 0 && i < N && j < N) st[j * N + i] += w; }
  // the Imperial Palace: a quiet dark patch (no lights) inside its moat
  const quiet = new Uint8Array(N * N);
  if (palace.length > 2) {
    const poly = palace.map(p => cell(...p));
    const ys = poly.map(p => p[1]), y0 = Math.min(...ys), y1 = Math.max(...ys);
    for (let y = y0; y <= y1; y++) {
      const xs = [];
      for (let i = 0; i < poly.length; i++) { const [ax, ay] = poly[i], [bx, by] = poly[(i + 1) % poly.length]; if ((ay <= y && by > y) || (by <= y && ay > y)) xs.push(ax + ((y - ay) * (bx - ax)) / (by - ay)); }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.ceil(xs[k]); x <= Math.floor(xs[k + 1]); x++) if (x >= 0 && x < N && y >= 0 && y < N) quiet[y * N + x] = 1;
    }
  }
  const blur = (a, rad) => {
    const t = new Float32Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0; for (let k = -rad; k <= rad; k++) s += a[y * N + Math.min(N - 1, Math.max(0, x + k))]; t[y * N + x] = s / (2 * rad + 1); }
    for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) { let s = 0; for (let k = -rad; k <= rad; k++) s += t[Math.min(N - 1, Math.max(0, y + k)) * N + x]; a[y * N + x] = s / (2 * rad + 1); }
  };
  yield 'blur';
  blur(glow, 4); yield 'blur'; blur(glow, 4);
  yield 'blur';
  blur(st, 2); blur(st, 2);
  yield 'out';
  let mx = 0; for (const v of glow) mx = Math.max(mx, v);
  let ms = 0; for (const v of st) ms = Math.max(ms, v);
  const out = new Uint8Array(N * N * 4);
  const wf = Float32Array.from(water); blur(wf, 1);
  for (let i = 0; i < N * N; i++) {
    const g = Math.min(1, Math.sqrt(glow[i] / (mx * 0.55)));
    out[4 * i] = Math.round(255 * wf[i]);
    out[4 * i + 1] = Math.round(255 * Math.max(g, water[i] ? 0 : port[i] * 0.42));
    out[4 * i + 2] = Math.round(255 * (ms > 0 ? Math.min(1, Math.sqrt(st[i] / (ms * 0.5))) : 0));
    out[4 * i + 3] = quiet[i] ? 255 : 0;
  }
  let wet = 0; for (const v of water) wet += v;
  let calm = 0; for (const v of quiet) calm += v;
  return { data: out, size: N, waterShare: wet / (N * N), quietCells: calm };
}
/** The great rivers drawn as water ribbons (Sumida, Arakawa, Tama, Edo, Naka and the like: every river run at least this long). */
export const RIVER_RIBBON_M = 14000;
/** The Imperial Palace's grounds inside the moat (a typed outline, about 1.5 km by 1.3 km). */
export const PALACE = [[139.7468, 35.6912], [139.7540, 35.6928], [139.7590, 35.6880], [139.7598, 35.6812], [139.7560, 35.6772], [139.7488, 35.6790], [139.7452, 35.6848]];

/* ---------------------------------------------------------------- names
   Each name stands above its station at the end of a thin upright leader; tried straight above at three leader
   lengths, then up and to either side; never over another name, never on another named station, inside the ring. */
export const LEADERS = [16, 26, 38];
export function boxesClash(a, b, gap = 3) { return a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap; }
export function insideRing(b, cx, cy, r, pad = 8) {
  for (const [x, y] of [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]]) if (Math.hypot(x - cx, y - cy) > r - pad) return false;
  return true;
}
export function placeNames(items, ring, { leaders = LEADERS, max = items.length } = {}) {
  const placed = [], out = items.map(() => null);
  const anchors = items.filter(i => i.ok !== false).map(i => ({ x: i.x - 3, y: i.y - 3, w: 6, h: 6 }));
  let shown = 0;
  for (let k = 0; k < items.length && shown < max; k++) {
    const it = items[k];
    if (it.ok === false) continue;
    let ok = null;
    for (const side of [0, -1, 1]) {
      for (const L of leaders) {
        const bx = side === 0 ? it.x - it.w / 2 : side < 0 ? it.x - it.w + 4 : it.x - 4;
        const box = { x: bx, y: it.y - L - it.h, w: it.w, h: it.h };
        if (!insideRing(box, ring.cx, ring.cy, ring.r)) continue;
        if (placed.some(p => boxesClash(p, box))) continue;
        if (anchors.some(a => boxesClash(a, box, 1))) continue;
        ok = { box, leader: { x: it.x, y0: it.y - 2, y1: box.y + box.h + 1, lx: side === 0 ? it.x : side < 0 ? box.x + box.w - 4 : box.x + 4 } };
        break;
      }
      if (ok) break;
    }
    if (!ok) continue;
    placed.push(ok.box); out[k] = ok; shown++;
  }
  return out;
}

/* LV2b: the city's names are lifted out of the tangle into the band between the city and the horizon: one tidy row
   (a second, higher row where the first is taken), each name with a thin leader straight down to its station, so no
   name lies over the lines. Tried at its station's x, then shifted along the row (never so far that the leader leaves
   the name's foot); a leader never passes through another name, nor a name over another's leader. BAND: the rows'
   feet in ring radii above the ring's centre. */
export const BAND = [0.33, 0.43];
const segHitsBox = (a, b, r, pad = 2) => {
  const x0 = r.x - pad, y0 = r.y - pad, x1 = r.x + r.w + pad, y1 = r.y + r.h + pad;
  const inB = p => p[0] > x0 && p[0] < x1 && p[1] > y0 && p[1] < y1;
  if (inB(a) || inB(b)) return true;
  const c = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  return c.some((p, i) => segCross(a, b, p, c[(i + 1) % 4]));
};
/* The names keep the stations' order from left to right, spread along the row just enough not to touch (so their
   straight leaders fan down without crossing); two rows, the names alternating, where one row is too short; the
   lowest in priority left out until every rule holds. */
export function placeBand(items, ring, { rows = BAND, max = items.length, gap = 8 } = {}) {
  const idx = items.map((_, i) => i).filter(i => items[i].ok !== false).slice(0, max);
  const lay = (pick, nr) => {
    const out = items.map(() => null), boxes = [], leaders = [];
    for (let r = 0; r < nr; r++) {
      const mem = pick.filter((_, j) => j % nr === r);
      if (!mem.length) continue;
      const foot = ring.cy - rows[r] * ring.r, h = Math.max(...mem.map(i => items[i].h));
      const yc = foot - h / 2 - ring.cy, half = Math.sqrt(Math.max(0, ring.r * ring.r - yc * yc)) - 12;
      const lo = ring.cx - half, hi = ring.cx + half;
      const xs = mem.map(i => items[i].x - items[i].w / 2);
      for (let j = 1; j < mem.length; j++) xs[j] = Math.max(xs[j], xs[j - 1] + items[mem[j - 1]].w + gap);
      const over = xs[mem.length - 1] + items[mem[mem.length - 1]].w - hi;
      if (over > 0) for (let j = 0; j < xs.length; j++) xs[j] -= over;
      for (let j = mem.length - 2; j >= 0; j--) xs[j] = Math.min(xs[j], xs[j + 1] - items[mem[j]].w - gap);
      if (xs[0] < lo) return null;
      mem.forEach((i, j) => {
        const it = items[i], box = { x: xs[j], y: foot - it.h, w: it.w, h: it.h };
        boxes.push(box);
        out[i] = { box, leader: { x: it.x, lx: it.x, y0: it.y - 3, x1: box.x + box.w / 2, y1: foot + 2 } };
      });
    }
    for (const i of pick) {
      const it = items[i], o = out[i];
      if (it.y < o.leader.y1 + 8) return null;                         // the station must lie below its name
      if (!insideRing(o.box, ring.cx, ring.cy, ring.r)) return null;
      const a = [it.x, it.y - 3], b = [o.leader.x1, o.leader.y1];
      if (boxes.some(p => p !== o.box && segHitsBox(a, b, p))) return null;
      if (leaders.some(([c, d]) => segCross(a, b, c, d))) return null;
      leaders.push([a, b]);
    }
    return out;
  };
  for (let n = idx.length; n > 0; n--) {
    const pick = idx.slice(0, n).sort((a, b) => items[a].x - items[b].x);
    for (const nr of [1, 2]) { const res = lay(pick, nr); if (res) return res; }
  }
  return items.map(() => null);
}

/* ---------------------------------------------------------------- the build
   The instances of the flat layer and of the lifted layer, the movers, the texture rows, the masks, the names'
   anchors; pure, a few tens of ms. */
export const DRAW_S = 1.6;                 // the draw-in: the Yamanote first, then the rest
export const DRAW = { yamanote: [0, 0.7], lines: [0.3, 0.95], flat: [0.5, 1.1], towers: [1.0, 0.6], movers: [1.15, 0.45] };
export const CAR_GAP = 300;                // metres between cars, each way
export const CAR_SPEED = (34 / 3.6) * TIME_K;
export const CAR_SIDE = 16;                // metres left of the way of travel (Japan drives on the left)
export const PLANE = { period: 26, flight: 10.5, from: { bearing: 38, km: 17, alt: 1500 } };
export const MOVER_FLOATS = 12;
/** A train's trail: where it was this long ago (scene seconds). */
export const TRAIL_S = 0.6;
export const MOVER = { train: 0, car: 1, plane: 2, beacon: 3, boat: 4, light: 5 };
/** The bridges (end points [lon, lat]; deck height, its rise at mid-span, the towers' places along it and height; metres,
    the towers drawn about three times their height as the tall towers are). Public facts, read off the map. */
export const BRIDGES = [
  { name: 'Rainbow Bridge', a: [139.7553, 35.6398], b: [139.7728, 35.6327], deck: 50, hump: 20, towers: [0.36, 0.64], tower: 380, colour: '#eaf6ff' },
  { name: 'Tokyo Gate Bridge', a: [139.8078, 35.6062], b: [139.8362, 35.6153], deck: 55, hump: 60, towers: [], tower: 0, colour: '#8fd8f0', k: 0.45 },
];
/** Ships at anchor in the bay: [lon, lat, blink phase]. */
export const SHIPS = [[139.835, 35.572, 0.1], [139.865, 35.592, 0.55], [139.805, 35.566, 0.8]];
/** Where segment ab crosses segment cd (a point), or null. */
export function segCross(a, b, c, d) {
  const r0 = b[0] - a[0], r1 = b[1] - a[1], s0 = d[0] - c[0], s1 = d[1] - c[1], den = r0 * s1 - r1 * s0;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * s1 - (c[1] - a[1]) * s0) / den, u = ((c[0] - a[0]) * r1 - (c[1] - a[1]) * r0) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + r0 * t, a[1] + r1 * t] : null;
}

export function buildCity(opts) {
  const it = buildCitySteps(opts);
  let r = it.next();
  while (!r.done) r = it.next();
  return r.value;
}
/** buildCity as a generator (TOKYO 3D, stage 3): it yields between its parts (after each line, each river crossing
    pass, before and after the ground's masks), so the level can build it in slices of the main thread. */
export function* buildCitySteps({ cam = CAM } = {}) {
  const lineRuns = layerRuns('lines');
  const flat = [], lift = [], movers = [], rows = [];
  const push = (arr, a, b, col, w, k, t, kind) => arr.push(a[0], a[1], a[2], b[0], b[1], b[2], col[0], col[1], col[2], w[0], k, w[1], w[2] ?? 1, t[0], t[1], t[2], t[3], kind);
  const stats = { lines: 0, runs: 0, trainRuns: 0, trains: 0, cars: 0, segments: { flat: 0, lift: 0 }, ticks: 0, towers: 0, fuji: 0, rivers: 0, coast: 0, motorway: 0, trunk: 0, other: 0, primary: 0, moat: 0, bridges: 0, lamps: 0, ships: 0, riverLights: 0, quietCells: 0 };
  const lineInfo = [];
  for (const [li, L] of TOKYO_LINES.entries()) {
    yield li;
    const kind = lineKind(L), col = hexRGB(lineColour(L));
    const z = kind === 'yamanote' ? LIFT.yamanote : kind === 'shinkansen' ? LIFT.shinkansen : LIFT.line[0] + ((li * 37) % 100) / 100 * (LIFT.line[1] - LIFT.line[0]);
    const k = STRENGTH[kind], wd = WIDTH[kind];
    const [d0, dd] = kind === 'yamanote' ? DRAW.yamanote : [DRAW.lines[0] + ((li * 0.13) % 0.35), DRAW.lines[1]];
    let base = 0;
    stats.lines++;
    for (let r = L.runs[0]; r < L.runs[0] + L.runs[1]; r++) {
      const pts = lineRuns[r], cum = cumulative(pts), len = cum[cum.length - 1];
      const dataLen = L.runM[r - L.runs[0]] || len, sk = len / dataLen;
      for (let i = 1; i < pts.length; i++) push(lift, [...pts[i - 1], z], [...pts[i], z], col, wd, k, [d0, dd, cum[i - 1] / len, cum[i] / len], KIND.line);
      stats.runs++;
      // the stops on this run (the line's distances run through its runs one after another)
      const stops = L.stops.filter(([, m]) => m >= base - 1 && m <= base + dataLen + 1).map(([, m]) => (m - base) * sk);
      base += dataLen;
      if (stops.length < 2) continue;
      const tt = timetable(stops, { loop: L.loop, len, speed: kind === 'shinkansen' ? SPEED * 2 : SPEED });
      const span = L.loop ? len : tt.stops[tt.stops.length - 1] - tt.stops[0];
      const n = Math.max(1, Math.round(span / SPACING[kind]));
      const row = rows.length;
      rows.push({ ...bakeRun(pts, tt, z), id: L.id, period: tt.period, loop: L.loop, n, tt });
      const ph = trainPhases(n);
      for (const [dir, list] of [[0, ph.f], [1, ph.b]]) {
        for (const p of list) {
          // reduced motion: a moment at which the timetable stands at a station (the way back reads the same timetable)
          const su = stillPhase(tt, p);
          movers.push(row, dir, p, su, tt.period, L.loop ? 1 : 0, z, kind === 'yamanote' ? 1.25 : 1, ...col, MOVER.train);
          stats.trains++;
        }
      }
      stats.trainRuns++;
    }
    lineInfo.push({ id: L.id, name: L.name, colour: lineColour(L), lift: z, strength: k });
  }
  yield 'ticks';
  // station ticks at the interchanges (three or more chosen lines), and every great station
  const tickCol = hexRGB('#f2fbff');
  for (const s of TOKYO_STATIONS) {
    if (s[3] < 3 && !s[4]) continue;
    const [x, y] = ground(s[1], s[2]);
    push(lift, [x, y, 0], [x, y, LIFT.tick + (s[4] ? 140 : 0)], tickCol, [0.55, 1.6, 0.6], s[4] ? 0.62 : 0.42, [DRAW.towers[0], DRAW.towers[1], 0, 1], KIND.tick);
    stats.ticks++;
  }
  // the towers: needles of light, tapering, a beacon on top
  for (const T of TOWERS) {
    const [x, y] = ground(T.lon, T.lat);
    push(lift, [x, y, 0], [x, y, T.drawn], hexRGB(T.colour), [T.w * 0.55, 4.2, 0.22], 1, [DRAW.towers[0], DRAW.towers[1], 0, 1], KIND.tower);
    movers.push(x, y, T.drawn + 30, stats.towers * 0.37, 0, 0, 0, 2.2, ...hexRGB('#ff3b30'), MOVER.beacon);
    stats.towers++;
  }
  // Fuji: a typed outline at its true place, across the view (facing the camera's base heading)
  {
    const [fx, fy] = ground(FUJI.lon, FUJI.lat);
    const th = cam.heading * DEG, rx = Math.cos(th), ry = -Math.sin(th);
    const prof = x => { const a = Math.abs(x); return a < 350 ? FUJI.h : Math.max(0, FUJI.h - 350 - (FUJI.h - 350) * Math.pow((a - 350) / 17000, 0.62)); };
    let prev = null;
    const col = hexRGB('#cfe6ff');
    for (let i = -24; i <= 24; i++) {
      const xo = (i / 24) * 17500, h = prof(xo), p = [fx + rx * xo, fy + ry * xo, h];
      if (prev) { push(lift, prev, p, col, [1.3, 3.0], 0.75, [DRAW.towers[0], DRAW.towers[1], 0, 1], KIND.fuji); stats.fuji++; }
      prev = p;
    }
  }
  yield 'flat';
  // the flat layer: the other tracks, the roads, the rivers, the coast
  const coastRuns = layerRuns('coast'), riverRuns = layerRuns('rivers'), mwRuns = layerRuns('motorway'), trunkRuns = layerRuns('trunk'), otherRuns = layerRuns('other');
  const flatOf = (runs, colour, kind, wkey, z, kk, key) => {
    const col = hexRGB(colour);
    for (const pts of runs) {
      const cum = cumulative(pts), len = Math.max(1, cum[cum.length - 1]);
      for (let i = 1; i < pts.length; i++) push(flat, [...pts[i - 1], z], [...pts[i], z], col, WIDTH[wkey], STRENGTH[wkey], [DRAW.flat[0], DRAW.flat[1], cum[i - 1] / len, cum[i] / len], kind);
      stats[key]++;
    }
  };
  flatOf(otherRuns, '#7fa6b8', KIND.other, 'other', 0, 0, 'other');
  flatOf(trunkRuns, AMBER, KIND.road, 'trunk', 0, 0, 'trunk');
  flatOf(riverRuns, CYAN, KIND.river, 'river', 0, 0, 'rivers');
  flatOf(coastRuns, CYAN, KIND.river, 'coast', 0, 0, 'coast');
  flatOf(mwRuns, AMBER, KIND.road, 'motorway', LIFT.motorway, 0, 'motorway');
  // LV2b: the city's body: the primary roads as a faint warm street-light network
  const primaryRuns = TOKYO_LAYERS.primary ? layerRuns('primary') : [];
  flatOf(primaryRuns, '#ffc98a', KIND.road, 'primary', 0, 0, 'primary');
  // the Imperial Palace's moat: a quiet cyan line round a dark patch (the patch is the ground's: groundMasks)
  const palace = PALACE.map(([lon, lat]) => ground(lon, lat));
  flatOf([[...palace, palace[0]]], CYAN, KIND.river, 'moat', 0, 0, 'moat');
  yield 'bridges';
  // the bridges: small lit spans over the water, their decks, towers and cables as lines, lamps along the deck
  for (const Br of BRIDGES) {
    const a = ground(...Br.a), b = ground(...Br.b), col = hexRGB(Br.colour);
    const deck = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Br.deck + Br.hump * Math.sin(Math.PI * t)];
    const N = 12;
    for (let i = 0; i < N; i++) push(lift, deck(i / N), deck((i + 1) / N), col, [0.5, 2.2], Br.k ?? 0.7, [DRAW.towers[0], DRAW.towers[1], i / N, (i + 1) / N], KIND.line);
    for (const t of Br.towers || []) {
      const p = deck(t), top = [p[0], p[1], Br.tower];
      push(lift, [p[0], p[1], 0], top, col, [0.6, 2.0, 0.7], 0.8, [DRAW.towers[0], DRAW.towers[1], 0, 1], KIND.tower);
      // the main cables: from each tower top down to the deck's ends and to the middle
      for (const q of [0, 0.5, 1]) if (Math.abs(q - t) > 0.1) push(lift, top, deck(q), col, [0.4, 1.4], 0.5, [DRAW.towers[0], DRAW.towers[1], 0, 1], KIND.line);
    }
    for (let i = 0; i <= 10; i++) { const p = deck(i / 10); movers.push(p[0], p[1], p[2] + 8, 0, 0, 0, 0, 0.9, ...hexRGB('#fff1d6'), MOVER.light); stats.lamps++; }
    stats.bridges++;
  }
  // ships at anchor in the bay: still lights, a slow riding-light blink
  for (const [lon, lat, ph] of SHIPS) { const [x, y] = ground(lon, lat); movers.push(x, y, 25, ph, 1, 0, 0, 1.2, ...hexRGB('#fff4dc'), MOVER.light); stats.ships++; }
  // tiny bridge lights where a chosen line crosses a great river
  const bigRivers = riverRuns.filter(r => runLength(r) >= RIVER_RIBBON_M);
  for (const pts of lineRuns) {
    yield 'crossings';
    for (let i = 1; i < pts.length; i++) {
      for (const rv of bigRivers) {
        for (let j = 1; j < rv.length; j++) {
          const hit = segCross(pts[i - 1], pts[i], rv[j - 1], rv[j]);
          if (hit) { movers.push(hit[0], hit[1], 30, 0, 0, 0, 0, 0.8, ...hexRGB('#ffe9c4'), MOVER.light); stats.riverLights++; }
        }
      }
    }
  }
  // traffic: lights along each motorway segment, both ways (white-amber one way, red the other)
  const head = hexRGB('#ffe7b8'), tail = hexRGB('#ff4636');
  let seed = 1;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (const pts of mwRuns) {
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i], Ls = Math.hypot(bx - ax, by - ay);
      if (Ls < 20) continue;
      const nx = -(by - ay) / Ls, ny = (bx - ax) / Ls;   // left of A -> B
      for (const dir of [0, 1]) {
        const n = Math.max(1, Math.round(Ls / CAR_GAP)), s = dir === 0 ? CAR_SIDE : -CAR_SIDE;
        for (let j = 0; j < n; j++) {
          movers.push(ax + nx * s, ay + ny * s, bx + nx * s, by + ny * s, LIFT.motorway + 4, CAR_SPEED / Ls, (j + rnd() * 0.6) / n, dir, ...(dir === 0 ? head : tail), MOVER.car);
          stats.cars++;
        }
      }
    }
  }
  // the plane into Haneda: from the north-east over the bay, down a long glide to the runway
  {
    const [hx, hy] = ground(HANEDA.lon, HANEDA.lat), b = PLANE.from.bearing * DEG, d = PLANE.from.km * 1000;
    movers.push(hx + Math.sin(b) * d, hy + Math.cos(b) * d, hx + Math.sin(b) * 1200, hy + Math.cos(b) * 1200, PLANE.from.alt, PLANE.period, PLANE.flight, 0.58, 1, 0.96, 0.9, MOVER.plane);
  }
  // one slow boat light across the bay, from the Chiba side toward Shinagawa's piers
  {
    const [ax, ay] = ground(139.905, 35.585), [bx, by] = ground(139.79, 35.6);
    movers.push(ax, ay, bx, by, 150, 0.4, 0, 0, 0.62, 0.95, 1, MOVER.boat);
  }
  yield 'masks';
  const stationW = TOKYO_STATIONS.map(s => [...ground(s[1], s[2]), s[3] + 2 * s[4]]);
  const masks = yield* groundMasksSteps({ coast: coastRuns, lines: lineRuns, roads: mwRuns, primary: primaryRuns, rivers: riverRuns, stations: stationW, palace });
  stats.quietCells = masks.quietCells;
  yield 'names';
  // the names' anchors
  const st = new Map(TOKYO_STATIONS.map(s => [s[0], s]));
  const names = NAMES.map(n => {
    const s = n.station ? st.get(n.station) : null;
    const [x, y] = s ? ground(s[1], s[2]) : ground(n.lon, n.lat);
    return { name: n.name, x, y, z: s ? LIFT.yamanote : 0 };
  });
  // the texture rows: path then time for each run with trains
  const tex = new Float32Array(PATH_N * 4 * rows.length * 2);
  rows.forEach((r, i) => { tex.set(r.path, PATH_N * 4 * (2 * i)); tex.set(r.time, PATH_N * 4 * (2 * i + 1)); });
  stats.segments.flat = flat.length / FLOATS; stats.segments.lift = lift.length / FLOATS;
  return {
    flat: Float32Array.from(flat), lift: Float32Array.from(lift), movers: Float32Array.from(movers),
    tex, texRows: rows.length * 2, rows: rows.map(r => ({ id: r.id, period: r.period, loop: r.loop, n: r.n, len: r.len, tt: r.tt })),
    masks, names, lineInfo, stats,
  };
}

/* ---------------------------------------------------------------- the picture (three.js) */
const GLSL_CAM = /* glsl */`
  uniform vec4 uLens; uniform vec2 uRes; uniform float uDpr, uK, uFocal, uDist, uFade, uNight;
  uniform vec3 uCamPos, uCamF, uCamR, uCamU;
  // camera space (right, up, depth in metres) of a ground point; the ground falls away with the Earth's curve
  vec3 camOf(vec3 p){ vec3 d = p - uCamPos; d.z -= dot(d.xy, d.xy) / ${(2 * R_EARTH).toFixed(1)}; return vec3(dot(d, uCamR), dot(d, uCamU), dot(d, uCamF)); }
  vec2 devOf(vec3 c){ return uLens.xy + uFocal * c.xy / c.z * uLens.z; }
  vec4 clipOf(vec2 dev){ return vec4(dev / uRes * 2.0 - 1.0, 0.0, 1.0); }
`;
const GLSL_RING = /* glsl */`
  float ringK(){ float d = length(gl_FragCoord.xy - uLens.xy); return 1.0 - smoothstep(uLens.z - 1.5 * uDpr, uLens.z + 0.5 * uDpr, d); }
`;
const glslV3 = hex => { const [r, g, b] = hexRGB(hex); return `vec3(${r.toFixed(4)}, ${g.toFixed(4)}, ${b.toFixed(4)})`; };
/** The haze and the horizon's light (night; the day's is warmer and greyer). */
export const HAZE = '#5d8fb0', HAZE_DAY = '#8f8a86', GROUND = '#04070d', CITY_GLOW = '#c98a4c', WATER = '#03101a';
export const LABEL_IN = 0.6, LABEL_K = 0.82;

export function createTokyoMap({ THREE, globe, still = false, built = null, cam: camIn = null, follow = null, holdDraw = null }) {
  const base = camIn || CAM;
  const B = built || buildCity({ cam: base });
  const cam = makeCamera(base);
  const v3 = () => new THREE.Vector3();
  const U = {
    uLens: globe.U.uLens, uRes: globe.U.uRes, uDpr: globe.U.uDpr,
    uK: { value: 1 }, uFocal: { value: cam.f }, uDist: { value: base.dist }, uFade: { value: 0 }, uNight: { value: 1 },
    uCamPos: { value: v3() }, uCamF: { value: v3() }, uCamR: { value: v3() }, uCamU: { value: v3() },
    uDraw: { value: still ? 1e4 : 0 }, uClock: { value: still ? 0 : 0 }, uStill: { value: still ? 1 : 0 }, uMove: { value: still ? 1 : 0 },
    uBox: { value: new THREE.Vector4(BOXM.x0, BOXM.y0, BOXM.x1, BOXM.y1) },
  };
  const masks = new THREE.DataTexture(B.masks.data, B.masks.size, B.masks.size, THREE.RGBAFormat, THREE.UnsignedByteType);
  const ridgeV = Array.from({ length: RIDGE_N }, () => new THREE.Vector3(9, -9, 0)), ridgeA = new Float64Array(RIDGE_N * 3);
  Object.assign(masks, { flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
  masks.needsUpdate = true;
  const pathTex = new THREE.DataTexture(B.tex, PATH_N, Math.max(1, B.texRows), THREE.RGBAFormat, THREE.FloatType);
  Object.assign(pathTex, { flipY: false, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  pathTex.needsUpdate = true;
  const root = new THREE.Group();
  root.visible = false;

  // ---- the ground: one quad over the ring, each pixel casting its ray onto the (curved) ground
  const groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { ...U, uMasks: { value: masks }, uFuji: { value: new THREE.Vector3(...ground(FUJI.lon, FUJI.lat), FUJI.h) }, uDome: { value: new THREE.Vector3(...DOME) }, uRidge: { value: ridgeV } },
    vertexShader: /* glsl */`uniform vec4 uLens; uniform vec2 uRes; void main(){ gl_Position = vec4((uLens.xy + position.xy * (uLens.z + 3.0)) / uRes * 2.0 - 1.0, 0.0, 1.0); }`,
    fragmentShader: GLSL_CAM + /* glsl */`
      uniform sampler2D uMasks; uniform vec4 uBox; uniform vec3 uFuji, uDome; uniform vec3 uRidge[${RIDGE_N}]; uniform float uClock;
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
      void main(){
        float d = length(gl_FragCoord.xy - uLens.xy), e = uLens.z + 1.5 * uDpr;
        float m = (1.0 - smoothstep(e - 1.5 * uDpr, e, d)) * uFade;
        if (m < 0.004) discard;
        vec2 q = (gl_FragCoord.xy - uLens.xy) / uLens.z;
        vec3 rd = normalize(uCamF + (q.x * uCamR + q.y * uCamU) / uFocal);
        vec3 haze = mix(${glslV3(HAZE_DAY)}, ${glslV3(HAZE)}, uNight);
        float a = dot(rd.xy, rd.xy) / ${(2 * R_EARTH).toFixed(1)}, b = rd.z, c = uCamPos.z, D = b * b - 4.0 * a * c;
        vec3 col; float alpha = 1.0;
        float dip = sqrt(2.0 * c / ${R_EARTH.toFixed(1)});
        float el = asin(clamp(rd.z, -1.0, 1.0)) + dip;                 // above the true horizon (radians)
        // Fuji: a cone of the true profile at its place; a ray that passes under its slope ends on the mountain
        vec2 fo = uFuji.xy - uCamPos.xy;
        float rxy = max(dot(rd.xy, rd.xy), 1e-8), tf = dot(fo, rd.xy) / rxy;
        float fr = length(uCamPos.xy + rd.xy * tf - uFuji.xy);
        float fz = uCamPos.z + rd.z * tf + tf * tf * rxy / ${(2 * R_EARTH).toFixed(1)};   // the ray's height there, over the curved ground
        float fh = fr < 350.0 ? ${FUJI.h.toFixed(1)} : ${FUJI.h.toFixed(1)} - 350.0 - ${(FUJI.h - 350).toFixed(1)} * pow((fr - 350.0) / 17000.0, 0.62);
        float onFuji = tf > 0.0 && fr < 17500.0 && fz > -40.0 ? smoothstep(-25.0, 25.0, fh - fz) : 0.0;
        if (b < 0.0 && D > 0.0) {
          float t = 2.0 * c / (-b + sqrt(D));                           // the near root, stable looking down
          vec2 g = uCamPos.xy + rd.xy * t;
          vec2 uv = vec2((g.x - uBox.x) / (uBox.z - uBox.x), (uBox.w - g.y) / (uBox.w - uBox.y));
          vec2 inB = step(vec2(0.0), uv) * step(uv, vec2(1.0));
          float inside = inB.x * inB.y;
          vec4 mk = texture2D(uMasks, clamp(uv, 0.0, 1.0));
          float water = mk.r, glow = mk.g * inside, cluster = mk.b * inside, quiet = mk.a * inside;
          col = ${glslV3(GROUND)} * 0.75 * (1.0 - 0.45 * quiet);
          /* the city goes on past the map to the haze: beyond the box a carpet of light from a broad noise, thinning toward
             the hills (LV2b: carried to about 70 km, so the band before the horizon is lit plain, not empty); within it,
             its own glow, and the palace's grounds quiet */
          float far = length(g) / 1000.0;
          float plain = (vn2(g / 6000.0) * 0.6 + vn2(g / 2300.0 + 5.0) * 0.4) * (1.0 - smoothstep(48.0, 78.0, far));
          float dens = mix(plain * 0.95, max(glow, plain * 0.4), inside) * (1.0 - water) * (1.0 - quiet);
          // the water: darker, with a sheen that grows toward the horizon (the sky's light, laid low) and small ripples
          float graze = pow(clamp(1.0 + rd.z * 1.6, 0.0, 1.0), 5.0);
          float rip = vn2(g / 160.0 + vec2(uClock * 0.07, 0.0)) * 0.6 + vn2(g / 55.0 - vec2(0.0, uClock * 0.11)) * 0.4;
          vec3 wc = ${glslV3(WATER)} + haze * (0.06 + 0.2 * graze) * (0.55 + 0.9 * rip);
          col = mix(col, wc, water);
          // the haze: the far ground sinks into the horizon's light (meeting the sky's own value there)
          float hz = 1.0 - exp(-max(0.0, t - uDist * 0.55) / (uDist * 2.2));
          col = mix(col, haze * 0.42, hz * 0.95);
          float through = 1.0 - 0.6 * hz;                                  // how much of a light gets through the haze
          col += ${glslV3(CITY_GLOW)} * pow(dens, 1.3) * 0.18 * through;   // the city's own light on the ground
          col += ${glslV3(CITY_GLOW)} * cluster * 0.05 * (1.0 - water);    // brighter where the stations cluster
          /* the lights themselves: one in a CELL-metre cell where the city is dense, faded out where a cell is under a few
             px (the far field is the carpet's glow alone there, never a shimmer) */
          vec2 mpp = fwidth(g);
          float CELL = 280.0;
          vec2 ci = floor(g / CELL), cf = g / CELL - ci;
          float hc = h2(ci + 3.7);
          vec2 lp = vec2(0.2 + 0.6 * h2(ci + 1.1), 0.2 + 0.6 * h2(ci + 2.3));
          vec2 dm = (cf - lp) * CELL / max(mpp, vec2(1e-3));             // px from the light
          float cellPx = CELL / max(max(mpp.x, mpp.y), 1e-3);
          float lit = step(hc, dens * 0.8) * smoothstep(2.2, 4.5, cellPx);
          float spark = exp(-dot(dm, dm) / (0.9 * uDpr * uDpr)) * lit;
          col += mix(vec3(1.0, 0.82, 0.55), vec3(0.85, 0.93, 1.0), h2(ci + 9.1)) * spark * 0.42 * through;
          // round the great stations a second, finer set of lights (half the cell) where the clusters are
          vec2 cj = floor(g / (CELL * 0.5)), cg = g / (CELL * 0.5) - cj;
          vec2 dj = (cg - vec2(0.2 + 0.6 * h2(cj + 4.4), 0.2 + 0.6 * h2(cj + 6.1))) * CELL * 0.5 / max(mpp, vec2(1e-3));
          float lit2 = step(h2(cj + 8.8), cluster * 0.85) * smoothstep(2.2, 4.5, cellPx * 0.5) * (1.0 - water) * (1.0 - quiet);
          col += vec3(1.0, 0.9, 0.72) * exp(-dot(dj, dj) / (0.8 * uDpr * uDpr)) * lit2 * 0.38 * through;
        } else {
          // the sky: the horizon's thin light and a soft glow above it; open above, for the scene's own stars
          float line = exp(-max(el, 0.0) / 0.0035) * 0.32 + exp(-max(el, 0.0) / 0.025) * 0.14 + exp(-max(el, 0.0) / 0.12) * 0.04;
          // the city's light on the low sky (warm) over the plain the view looks across
          float sky = exp(-max(el, 0.0) / 0.05) * 0.16;
          col = haze * line + ${glslV3(CITY_GLOW)} * sky;
          alpha = clamp(line * 1.6 + sky + 0.25 * exp(-max(el, 0.0) / 0.2), 0.0, 1.0);
        }
        // Fuji over whatever lies behind it: a dark mass in the haze's light, its upper slopes faintly lit
        vec3 fc = haze * (0.16 + 0.12 * smoothstep(1800.0, 3600.0, fz));
        col = mix(col, fc, onFuji * 0.9); alpha = max(alpha, onFuji);
        /* the western hills (Tanzawa, Okutama): a low dark ridge from typed summits, nearer than Fuji (they hide its foot),
           over whatever ground lies beyond them; a faint rim of the haze's light along the crest */
        float ry = -9.0, rdist = 0.0;
        for (int i = 0; i < ${RIDGE_N - 1}; i++) {
          vec3 ra = uRidge[i], rb = uRidge[i + 1];
          if (q.x >= ra.x && q.x < rb.x) { float k = smoothstep(0.0, 1.0, (q.x - ra.x) / max(rb.x - ra.x, 1e-5)); ry = mix(ra.y, rb.y, k); rdist = mix(ra.z, rb.z, k); }
        }
        float gt = (b < 0.0 && D > 0.0) ? 2.0 * c / (-b + sqrt(D)) : 1e9;
        float onHill = ry > -5.0 ? smoothstep(-0.0012, 0.0012, ry - q.y) * smoothstep(rdist - 9000.0, rdist, gt) * 0.75 : 0.0;   // its foot fades into the plain
        vec3 hc2 = haze * (0.2 + 0.07 * exp(-max(ry - q.y, 0.0) / 0.003)) * (1.0 - 0.25 * smoothstep(0.0, 0.05, ry - q.y));   // (bounded: no Inf where there is no ridge)
        col = mix(col, hc2, onHill * 0.92); alpha = max(alpha, onHill);
        // the glow dome: the city's light held in the haze over its centre
        vec3 dd = normalize(uDome - uCamPos);
        float dang = acos(clamp(dot(rd, dd), -1.0, 1.0));
        float dome = exp(-pow(dang / 0.16, 2.0)) * 0.07 * mix(0.75, 1.0, uNight);
        col += ${glslV3(CITY_GLOW)} * dome; alpha = max(alpha, clamp(dome * 3.0, 0.0, 1.0));
        col += (h2(gl_FragCoord.xy) - 0.5) / 255.0;                    // a dither: no steps in the fall
        gl_FragColor = vec4(col * m, alpha * m);
      }`,
    transparent: true, depthWrite: false, depthTest: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  }));
  groundMesh.frustumCulled = false; groundMesh.renderOrder = 5.4;
  root.add(groundMesh);

  // ---- the lines: one instanced quad a segment, widened on screen, a core and a halo
  const quad = () => {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0], 3));
    g.setIndex([0, 2, 1, 1, 2, 3]);
    return g;
  };
  const lineGeo = arr => {
    const g = quad(), ib = new THREE.InstancedInterleavedBuffer(arr, FLOATS);
    g.setAttribute('aA', new THREE.InterleavedBufferAttribute(ib, 3, 0));
    g.setAttribute('aB', new THREE.InterleavedBufferAttribute(ib, 3, 3));
    g.setAttribute('aC', new THREE.InterleavedBufferAttribute(ib, 3, 6));
    g.setAttribute('aW', new THREE.InterleavedBufferAttribute(ib, 4, 9));
    g.setAttribute('aT', new THREE.InterleavedBufferAttribute(ib, 4, 13));
    g.setAttribute('aKind', new THREE.InterleavedBufferAttribute(ib, 1, 17));
    g.instanceCount = arr.length / FLOATS;
    return g;
  };
  const LINE_VS = GLSL_CAM + /* glsl */`
    attribute vec3 aA, aB, aC; attribute vec4 aW, aT; attribute float aKind;
    uniform float uDraw; uniform vec4 uBox;
    varying vec2 vL; varying float vLen, vCore, vHalo, vK, vTaper, vU0, vU1, vProg, vWhite; varying vec3 vCol;
    void main(){
      int kind = int(aKind + 0.5);
      vec3 A = aA, B = aB;
      #ifdef SHADOW
        if (kind != 0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        A.z = 0.0; B.z = 0.0;
      #endif
      vec3 ca = camOf(A), cb = camOf(B);
      const float NEAR = 80.0;
      if (ca.z < NEAR && cb.z < NEAR) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      float u0 = 0.0, u1 = 1.0;
      if (ca.z < NEAR) { float t = (NEAR - ca.z) / (cb.z - ca.z); ca = mix(ca, cb, t); u0 = t; }
      else if (cb.z < NEAR) { float t = (NEAR - cb.z) / (ca.z - cb.z); cb = mix(cb, ca, t); u1 = 1.0 - t; }
      vec2 sa = devOf(ca), sb = devOf(cb);
      // the towers and the station ticks stand upright on the screen (a wide lens would lean them out from the centre)
      if (kind == 3 || kind == 6) sb = sa + vec2(0.0, length(sb - sa));
      float depth = 0.5 * (ca.z + cb.z);
      float pk = clamp(uDist / depth, 0.42, 1.8);                     // nearer is wider, farther thinner
      float sc = uK * uDpr * pk;
      float core = aW.x * sc;
      #ifdef SHADOW
        core = core * 1.6 + 1.2 * uDpr;
      #endif
      float cov = clamp(core / (0.62 * uDpr), 0.0, 1.0);              // thinner than a pixel: drawn at a pixel, dimmer
      vCore = max(core, 0.62 * uDpr);
      vHalo = aW.z * sc;
      vTaper = aW.w;
      float ext = vCore + vHalo * 1.6 + 1.5;
      vec2 dv = sb - sa; float len = length(dv);
      vec2 dir = len > 1e-4 ? dv / len : vec2(1.0, 0.0), nrm = vec2(-dir.y, dir.x);
      float along = position.x * (len + 2.0 * ext) - ext, acr = position.y * ext;
      vL = vec2(along, acr); vLen = len;
      gl_Position = clipOf(sa + dir * along + nrm * acr);
      // the haze, the box's edge, the draw-in
      float hz = kind == 4 ? 0.3 : smoothstep(uDist * 1.0, uDist * 3.6, depth);   // LV2b: carried farther before it fades
      vec2 mid = 0.5 * (A.xy + B.xy);
      float edge = min(min(mid.x - uBox.x, uBox.z - mid.x), min(mid.y - uBox.y, uBox.w - mid.y));
      float ek = kind == 3 || kind == 4 ? 1.0 : smoothstep(0.0, 2200.0, edge);
      float night = mix(0.86, 1.06, uNight);
      vK = aW.y * cov * ek * (1.0 - 0.72 * hz) * night;
      vec3 c = aC;
      float lum = dot(c, vec3(0.3, 0.55, 0.15));
      vec3 haze = mix(${glslV3(HAZE_DAY)}, ${glslV3(HAZE)}, uNight);
      vCol = mix(c, haze * (0.6 + lum), hz * 0.55);
      vWhite = kind == 0 ? 0.14 : kind == 3 ? 0.55 : 0.12;   // LV2b: the lines keep their colour, so a train's white dash stands out on them
      vU0 = mix(aT.z, aT.w, u0); vU1 = mix(aT.z, aT.w, u1);
      vProg = clamp((uDraw - aT.x) / max(aT.y, 1e-3), 0.0, 1.0);
      if (vProg <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    }`;
  const LINE_FS = GLSL_CAM + GLSL_RING + /* glsl */`
    varying vec2 vL; varying float vLen, vCore, vHalo, vK, vTaper, vU0, vU1, vProg, vWhite; varying vec3 vCol;
    void main(){
      float t = clamp(vL.x / max(vLen, 1e-4), 0.0, 1.0);
      float d = length(vec2(vL.x - clamp(vL.x, 0.0, vLen), vL.y));
      float hw = vCore * mix(1.0, vTaper, t);
      float core = 1.0 - smoothstep(hw - 0.5 * uDpr, hw + 0.5 * uDpr, d);
      float halo = vHalo > 0.0 ? exp(-(d * d) / (vHalo * vHalo)) * 0.42 : 0.0;
      float k = vK * ringK() * uFade;
      if (vProg < 1.0) k *= 1.0 - smoothstep(vProg - 0.012, vProg, mix(vU0, vU1, t));
      #ifdef SHADOW
        float a = core * 0.55 * k;
        if (a < 0.004) discard;
        gl_FragColor = vec4(${glslV3(GROUND)} * 0.5 * a, a);
      #else
        float I = max(core, halo) * k;
        if (I < 0.003) discard;
        vec3 col = mix(vCol, vec3(1.0), core * vWhite);
        gl_FragColor = vec4(col * I, 1.0);
      #endif
    }`;
  const maxMat = (defines = {}) => new THREE.ShaderMaterial({
    uniforms: U, defines, vertexShader: LINE_VS, fragmentShader: LINE_FS,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation,
  });
  const flatMesh = new THREE.Mesh(lineGeo(B.flat), maxMat());
  flatMesh.frustumCulled = false; flatMesh.renderOrder = 5.5;
  const liftGeo = lineGeo(B.lift);
  const shadowMesh = new THREE.Mesh(liftGeo, new THREE.ShaderMaterial({
    uniforms: U, defines: { SHADOW: 1 }, vertexShader: LINE_VS, fragmentShader: LINE_FS,
    transparent: true, depthWrite: false, depthTest: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  }));
  shadowMesh.frustumCulled = false; shadowMesh.renderOrder = 5.6;
  const liftMesh = new THREE.Mesh(liftGeo, maxMat());
  liftMesh.frustumCulled = false; liftMesh.renderOrder = 5.7;
  root.add(flatMesh, shadowMesh, liftMesh);

  // ---- the movers: trains, cars, the plane, the boat, the beacons
  const mg = quad(), mb = new THREE.InstancedInterleavedBuffer(B.movers, MOVER_FLOATS);
  mg.setAttribute('aM', new THREE.InterleavedBufferAttribute(mb, 4, 0));
  mg.setAttribute('aN', new THREE.InterleavedBufferAttribute(mb, 4, 4));
  mg.setAttribute('aC', new THREE.InterleavedBufferAttribute(mb, 4, 8));
  mg.instanceCount = B.movers.length / MOVER_FLOATS;
  const moverMesh = new THREE.Mesh(mg, new THREE.ShaderMaterial({
    uniforms: { ...U, uPath: { value: pathTex } },
    vertexShader: GLSL_CAM + /* glsl */`
      attribute vec4 aM, aN, aC;
      uniform sampler2D uPath; uniform float uClock, uStill, uMove;
      varying vec2 vQ; varying float vA, vLong, vTrain, vHead; varying vec3 vCol;
      const float N = ${PATH_N.toFixed(1)}, ROWS = ${Math.max(1, B.texRows).toFixed(1)};
      vec4 texel(float i, float row){ return texture2D(uPath, vec2((i + 0.5) / N, (row + 0.5) / ROWS)); }
      vec4 pathAt(float row, float s){ float x = clamp(s, 0.0, 1.0) * (N - 1.0), i = floor(x); return mix(texel(i, row), texel(min(i + 1.0, N - 1.0), row), x - i); }
      vec4 timeAt(float row, float u){ float x = fract(u) * N, i = floor(x); vec4 a = texel(i, row), b = texel(mod(i + 1.0, N), row);
        if (i + 1.0 >= N) b.x += a.x > b.x + 0.5 ? 1.0 : 0.0;           // across the period's end on a loop
        return mix(a, b, x - i); }
      void main(){
        int kind = int(aC.w + 0.5);
        vec3 P, Q; float a = 1.0, size = 1.0, longK = 1.0, train = 0.0;
        float clk = uClock;
        if (kind == 0) {                                     // a train: its timetable, then its place on the path
          float row = aM.x, loopL = aN.y;
          float u = uStill > 0.5 ? aM.w : fract(aM.z + (aM.y > 0.5 ? -1.0 : 1.0) * clk / aN.x);
          vec4 tm = timeAt(2.0 * row + 1.0, u);
          float s = loopL > 0.5 ? fract(tm.x) : clamp(tm.x, 0.0, 1.0);
          a = tm.y;
          vec4 p = pathAt(2.0 * row, s);
          /* LV2b: the trail: where the train was TRAIL_S ago (the same timetable a moment earlier), so it is as long as
             the train is fast, and none while it stands at a station or under reduced motion */
          float ut = uStill > 0.5 ? u : u - (aM.y > 0.5 ? -1.0 : 1.0) * ${TRAIL_S.toFixed(2)} / aN.x;
          vec4 tt = timeAt(2.0 * row + 1.0, ut);
          float s2 = loopL > 0.5 ? fract(tt.x) : clamp(tt.x, 0.0, 1.0);
          vec4 p2 = pathAt(2.0 * row, s2);
          P = vec3(p.xy, p.z + 12.0); Q = vec3(p2.xy, p.z + 12.0);
          size = 2.7 * aN.w; longK = 1.0; train = 1.0;
        } else if (kind == 5) {                              // a still light: a bridge lamp, a ship at anchor (a slow riding-light swell)
          P = aM.xyz; Q = P + vec3(10.0, 0.0, 0.0);
          a = aN.x > 0.5 && uStill < 0.5 ? 0.55 + 0.45 * sin(clk * 1.3 + aM.w * 6.28) : 0.85;
          size = aN.w; longK = 1.0;
        } else if (kind == 1) {                              // a car on its carriageway segment
          float u = uStill > 0.5 ? aN.z : fract(aN.z + clk * aN.y);
          if (aN.w > 0.5) u = 1.0 - u;
          vec2 p = mix(aM.xy, aM.zw, u);
          vec2 dd = (aM.zw - aM.xy) * (aN.w > 0.5 ? -1.0 : 1.0);
          P = vec3(p, aN.x); Q = vec3(p + normalize(dd) * 60.0, aN.x);
          size = 0.8; longK = 1.5; a = 0.6;
        } else if (kind == 2) {                              // the plane: down the glide into Haneda, now and then
          float u = uStill > 0.5 ? aN.w : mod(clk, aN.y) / aN.z;
          vec2 p = mix(aM.xy, aM.zw, min(u, 1.0));
          P = vec3(p, aN.x * (1.0 - min(u, 1.0)) + 20.0); Q = P + vec3(aM.zw - aM.xy, -aN.x) * 0.01;
          a = smoothstep(0.0, 0.06, u) * (1.0 - smoothstep(1.0, 1.08, u));
          float strobe = uStill > 0.5 ? 0.0 : step(0.86, fract(clk * 0.9));
          size = 2.1 + 1.2 * strobe; longK = 1.0;
        } else if (kind == 3) {                              // a tower's beacon, slow on and off
          P = aM.xyz; Q = P + vec3(10.0, 0.0, 0.0);
          a = uStill > 0.5 ? 1.0 : 0.3 + 0.7 * smoothstep(0.35, 0.5, abs(fract(clk * 0.45 + aM.w) - 0.5) * 2.0);
          size = aN.w; longK = 1.0;
        } else if (kind == 4) {                              // the boat: slowly across the bay and back
          float u = uStill > 0.5 ? aN.y : 1.0 - abs(2.0 * fract(clk / aN.x) - 1.0);
          vec2 p = mix(aM.xy, aM.zw, u);
          P = vec3(p, 0.0); Q = P + vec3(aM.zw - aM.xy, 0.0) * 0.01;
          size = 1.3; longK = 1.4; a = 0.75;
        } else { P = vec3(0.0); Q = P; a = 0.0; }
        vec3 cp = camOf(P), cq = camOf(Q);
        a *= uMove;
        if (cp.z < 120.0 || a < 0.002) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        float pk = clamp(uDist / cp.z, 0.5, 1.6);
        float px = size * uK * uDpr * pk * 2.4;               // the quad's half-size: room for the glow
        vec2 sp = devOf(cp), sq = cq.z > 120.0 ? devOf(cq) : sp;
        if (train > 0.5) { vec2 tv = sq - sp; float tl = length(tv), cap = 16.0 * uK * uDpr; if (tl > cap) sq = sp + tv * (cap / tl); }   // a trail never longer than this on screen
        if (train > 0.5) { vec2 tv = sq - sp; float tl = length(tv), cap = 16.0 * uK * uDpr; if (tl > cap) sq = sp + tv * (cap / tl); }   // the trail never longer than this on screen
        vec2 dv = sq - sp; float l = length(dv);
        vec2 dir = l > 1e-3 ? dv / l : vec2(1.0, 0.0), nrm = vec2(-dir.y, dir.x);
        vQ = position.xy * vec2(2.0, 1.0) - vec2(1.0, 0.0);   // x -1..1 along, y -1..1 across
        vLong = longK; vTrain = train; vHead = 1.0;
        vec2 c = dir * vQ.x * px * longK + nrm * vQ.y * px;
        if (train > 0.5) {
          // the quad runs from the tail (sq) to past the head (sp): x -1 at the tail's end, +1 past the head
          float half_ = 0.5 * l + px;
          vec2 mid = 0.5 * (sp + sq) - dir * 0.5 * px;      // dir points head -> tail
          vHead = px / half_;                               // the head's dash, as a share of the half-length
          c = mid - sp - dir * vQ.x * half_ + nrm * vQ.y * px * 0.75;
        }
        float hz = smoothstep(uDist * 0.75, uDist * 2.7, cp.z);
        vA = a * (1.0 - 0.7 * hz);
        vCol = aC.rgb;
        gl_Position = clipOf(sp + c);
      }`,
    fragmentShader: GLSL_CAM + GLSL_RING + /* glsl */`
      varying vec2 vQ; varying float vA, vLong, vTrain, vHead; varying vec3 vCol;
      void main(){
        float r2 = dot(vQ, vQ);
        float core = exp(-r2 * 11.0), halo = exp(-r2 * 3.2) * 0.38;
        if (vTrain > 0.5) {
          // a short bright dash at the head, a trail fading back along the line in the line's colour
          float hx = (vQ.x - (1.0 - vHead)) / vHead;          // 0 at the head's centre
          float dash = exp(-(hx * hx * 2.2 + vQ.y * vQ.y * 9.0));
          float along = clamp((vQ.x + 1.0) / max(2.0 - vHead, 1e-3), 0.0, 1.0);
          float trail = pow(along, 2.4) * exp(-vQ.y * vQ.y * 7.0) * 0.6 * step(vQ.x, 1.0 - vHead);
          core = dash; halo = max(trail, exp(-(hx * hx * 0.8 + vQ.y * vQ.y * 2.5)) * 0.35);
        }
        float I = max(core, halo) * vA * ringK() * uFade;
        if (I < 0.003) discard;
        gl_FragColor = vec4(mix(vCol, vec3(1.0), core * (vTrain > 0.5 ? 0.85 : 0.6)) * I, 1.0);
      }`,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation,
  }));
  moverMesh.frustumCulled = false; moverMesh.renderOrder = 5.8;
  root.add(moverMesh);

  // ---- the names (DOM, hidden from assistive tech, as the Japan level's)
  const labelsRoot = document.createElement('div');
  labelsRoot.className = 'scene-city-labels';
  labelsRoot.setAttribute('aria-hidden', 'true');
  Object.assign(labelsRoot.style, { position: 'fixed', inset: '0', pointerEvents: 'none', zIndex: 'var(--z-content)', overflow: 'hidden' });
  const sceneRoot = document.getElementById('scene-root');
  (sceneRoot?.parentNode || document.body).insertBefore(labelsRoot, sceneRoot ? sceneRoot.nextSibling : null);
  const mk = (tag, css) => { const e = document.createElement(tag); Object.assign(e.style, { position: 'absolute', left: '0', top: '0', opacity: '0', visibility: 'hidden', willChange: 'transform, opacity', pointerEvents: 'none', ...css }); labelsRoot.appendChild(e); return e; };
  const labels = B.names.map(n => {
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
  const pp = [0, 0, 0];
  let labelK = still ? 1 : 0, phone = false, placedKey = '';
  function placeLabels() {
    const L = globe.layout, k = U.uFade.value * labelK;
    phone = L.r < PHONE_R;
    if (k < 0.01) { for (const l of labels) if (l.op !== '0') { l.op = '0'; l.el.style.opacity = '0'; l.el.style.visibility = 'hidden'; l.lead.style.opacity = '0'; l.lead.style.visibility = 'hidden'; l.shown = false; } placedKey = ''; return; }
    const key = `${L.cx.toFixed(1)},${L.cy.toFixed(1)},${L.r.toFixed(1)},${cam.F[0].toFixed(4)},${cam.F[1].toFixed(4)},${cam.F[2].toFixed(4)}`;
    if (key !== placedKey) {
      placedKey = key;
      labels.forEach((l, i) => {
        if (!l.w) { l.el.style.visibility = 'visible'; l.w = l.el.offsetWidth; l.h = l.el.offsetHeight; l.el.style.visibility = 'hidden'; }
        project(cam, l.x, l.y, l.z, pp);
        const it = items[i];
        it.x = L.cx + pp[0] * L.r; it.y = L.cy - pp[1] * L.r; it.w = l.w; it.h = l.h;
        it.ok = pp[2] > 0 && Math.hypot(pp[0], pp[1]) < 0.94 && (!phone || i < PHONE_NAMES);
      });
      /* LV2b: the city's names in the band above the city (placeBand); Haneda, far from the tangle at the lower left,
         keeps its own short leader beside it (placeNames) */
      const ring = { cx: L.cx, cy: L.cy, r: L.r };
      const isLocal = i => labels[i].name === 'HANEDA';
      const band = placeBand(items.map((it, i) => (isLocal(i) ? { ...it, ok: false } : it)), ring, { max: phone ? PHONE_NAMES : labels.length });
      const local = placeNames(items.map((it, i) => (isLocal(i) ? it : { ...it, ok: false })), ring);
      const res = labels.map((l, i) => (isLocal(i) ? (phone ? null : local[i]) : band[i]));
      labels.forEach((l, i) => { l.box = res[i]?.box || null; l.leader = res[i]?.leader || null; l.inBand = !isLocal(i); });
    }
    for (const l of labels) {
      const show = !!l.box;
      l.shown = show;
      const op = show ? String(+(LABEL_K * k).toFixed(3)) : '0';
      if (op !== l.op) {
        l.op = op; const vis = show ? 'visible' : 'hidden';
        l.el.style.opacity = op; l.el.style.visibility = vis;
        l.lead.style.opacity = show ? String(+(0.55 * k).toFixed(3)) : '0'; l.lead.style.visibility = vis;
      }
      if (!show) continue;
      const tx = `translate(${l.box.x.toFixed(1)}px, ${l.box.y.toFixed(1)}px)`;
      if (tx !== l.tx) { l.tx = tx; l.el.style.transform = tx; }
      const ld = l.leader, lx1 = ld.x1 ?? ld.lx, ang = (Math.atan2(ld.y1 - ld.y0, lx1 - ld.lx) * 180) / Math.PI, len = Math.max(1, Math.hypot(lx1 - ld.lx, ld.y1 - ld.y0));
      const s = `translate(${ld.lx.toFixed(1)}px, ${(ld.y0 - 0.5).toFixed(1)}px) rotate(${ang.toFixed(2)}deg) scaleX(${len.toFixed(1)})`;
      if (s !== l.ltx) { l.ltx = s; l.lead.style.transform = s; }
    }
  }

  // ---- per frame
  let drawT = still ? 1e4 : 0, drawing = false, drawn = still, draws = 0, clock = 0, nightK = 1;
  const setCam = () => {
    U.uCamPos.value.fromArray(cam.pos); U.uCamF.value.fromArray(cam.F); U.uCamR.value.fromArray(cam.R); U.uCamU.value.fromArray(cam.U);
  };
  setCam();
  const sample = { s: 0, a: 1 };
  return {
    mesh: root, stats: B.stats, built: B, camera: base,
    setFade(a) { U.uFade.value = a; root.visible = a > 0.002; },
    fade: () => U.uFade.value,
    setScale(r) { U.uK.value = Math.min(1.2, Math.max(0.55, r / REF_R)); },
    scale: () => U.uK.value,
    /** Per frame: the follow, the draw-in, the clock, the sun, the names. */
    update(dt) {
      const yaw = follow ? follow.outYaw * FOLLOW_K[0] : 0, pitch = follow ? -follow.outPitch * FOLLOW_K[1] : 0;
      makeCamera(base, yaw, pitch, cam); setCam();
      ridgeRing(cam, ridgeA);
      for (let i = 0; i < RIDGE_N; i++) ridgeV[i].set(ridgeA[3 * i], ridgeA[3 * i + 1], ridgeA[3 * i + 2]);
      const shown = U.uFade.value > 0.002;
      /* LV2b: the draw-in waits until another level's picture (the Japan ink) has gone, so the lines never draw over it */
      const held = typeof holdDraw === 'function' && holdDraw();
      if (!drawn && !drawing && !held && U.uFade.value > 0.05) { drawing = true; draws++; }
      if (drawing) { drawT += dt; if (drawT >= DRAW_S) { drawing = false; drawn = true; drawT = 1e4; } }
      U.uDraw.value = drawT;
      U.uMove.value = still ? 1 : Math.min(1, Math.max(0, (drawT - DRAW.movers[0]) / DRAW.movers[1]));
      if (!still && shown) { clock += dt; U.uClock.value = clock; }
      const night = globe.tokyoIsNight() ? 1 : 0;
      nightK = still ? night : nightK + (night - nightK) * Math.min(1, dt * 1.5);
      U.uNight.value = nightK;
      if (drawn && !still) labelK = Math.min(1, labelK + dt / LABEL_IN);
      placeLabels();
    },
    /** Skip the draw-in (reduced motion). */
    finish() { drawing = false; drawn = true; drawT = 1e4; U.uDraw.value = drawT; U.uMove.value = 1; labelK = 1; },
    progress: () => (drawn ? 1 : Math.min(1, drawT / DRAW_S)),
    drawing: () => drawing, draws: () => draws, clock: () => U.uClock.value,
    /** The first n trains' places (metres along their runs) as the shader puts them, for tests. */
    trains(n = 6) {
      const out = [];
      for (let i = 0; i < B.movers.length / MOVER_FLOATS && out.length < n; i++) {
        const o = i * MOVER_FLOATS;
        if (B.movers[o + 11] !== MOVER.train) continue;
        const row = B.rows[B.movers[o]], dir = B.movers[o + 1], ph = B.movers[o + 2], su = B.movers[o + 3];
        const u = U.uStill.value > 0.5 ? su : (((ph + (dir > 0.5 ? -1 : 1) * U.uClock.value / row.period) % 1) + 1) % 1;
        trainAt(row.tt, u * row.period, sample);
        const s = sample.s, dwell = sample.dwell;
        // the trail, as the shader draws it: where the train was TRAIL_S ago (none under reduced motion)
        const sT = U.uStill.value > 0.5 ? s : trainAt(row.tt, u * row.period - (dir > 0.5 ? -1 : 1) * TRAIL_S, sample).s;
        out.push({ line: row.id, dir, s: +s.toFixed(1), dwell, trail: +Math.abs(((s - sT) % row.len + row.len * 1.5) % row.len - row.len * 0.5).toFixed(1) });
      }
      return out;
    },
    labels: () => labels.map(l => ({ name: l.name, shown: l.shown, band: !!l.inBand, box: l.shown ? [Math.round(l.box.x), Math.round(l.box.y), Math.round(l.box.w), Math.round(l.box.h)] : null, at: l.shown ? [+l.leader.lx.toFixed(1), +l.leader.y0.toFixed(1)] : null })),
    phone: () => phone,
    night: () => +nightK.toFixed(3),
    labelsRoot,
  };
}
