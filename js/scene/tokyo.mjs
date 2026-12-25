/* The Tokyo level's flat-map helpers, pure (no DOM, no three.js; tests/unit/tokyo-level.test.mjs runs them in Node).
   This file drew the first city (LV2, 2026-11-28: a city of light in lines over a ground plane); since T7 the level is
   tokyo3d.mjs and nothing of that picture is drawn. What stays is what the new level reads: the ground plane in metres
   about ORIGIN (ground, BOXM, R_EARTH), the camera maths (makeCamera, project, fitFocal), the runs of the baked
   OpenStreetMap table (layerRuns), the timetable (tokyo-movers.mjs), the names' placement, and buildCitySteps: the
   ground's masks (water, glow, parks, the palace) and the names' anchors. */
import { toRing, fromRing, fitLens } from './tokyo-lens.mjs?v=1';
import { TOKYO_STATIONS, TOKYO_LAYERS, TOKYO_M_PER_DEG, TOKYO_BOX, decodeTokyoLayer } from './data/tokyo-map.mjs?v=1';

const DEG = Math.PI / 180;
export const R_EARTH = 6371000;
/** The ground's origin (metres are measured from here, east and north). */
export const ORIGIN = { lat: 35.66, lon: 139.77 };
export const MX = TOKYO_M_PER_DEG.lon, MY = TOKYO_M_PER_DEG.lat;
export const ground = (lon, lat) => [(lon - ORIGIN.lon) * MX, (lat - ORIGIN.lat) * MY];
/** The box in ground metres. */
export const BOXM = (() => { const [x0, y0] = ground(TOKYO_BOX.west, TOKYO_BOX.south), [x1, y1] = ground(TOKYO_BOX.east, TOKYO_BOX.north); return { x0, y0, x1, y1 }; })();

/* ---------------------------------------------------------------- the camera
   heading: the compass bearing it looks along; tilt: degrees from straight down; dist: metres from the target (the
   ground point at the ring's centre) back along the view; focal and lens: what the ring shows (tokyo-lens.mjs; with no lens
   the flat one: the ring's radius is atan(1 / focal) off the axis). */
/* horizon: where the true horizon crosses the ring's vertical (ring radii); the focal is fitted to it (fitFocal). */
/** How far the cursor follow turns the view (degrees of heading and of tilt for one degree of the Earth's follow). */
export const FOLLOW_K = [1.3, 0.8];

/** The axes (forward F, right R, up U) of an eye that looks along heading and tilt (degrees), into out. */
export function lookAlong(heading, tilt, out) {
  const th = heading * DEG, al = tilt * DEG, sa = Math.sin(al), ca = Math.cos(al), st = Math.sin(th), ct = Math.cos(th);
  out.F[0] = sa * st; out.F[1] = sa * ct; out.F[2] = -ca;
  out.R[0] = ct; out.R[1] = -st; out.R[2] = 0;
  // U = R x F
  out.U[0] = out.R[1] * out.F[2] - out.R[2] * out.F[1];
  out.U[1] = out.R[2] * out.F[0] - out.R[0] * out.F[2];
  out.U[2] = out.R[0] * out.F[1] - out.R[1] * out.F[0];
  return out;
}
/** A camera: its position, axes and lens for a view; yaw and pitch (degrees) walk the eye round the target, as the cursor's
    follow does; turn ({ yaw, pitch }) then turns the eye where it stands, as the visitor's hand does. */
export function makeCamera(c, yaw = 0, pitch = 0, out = { pos: [0, 0, 0], F: [0, 0, 0], R: [0, 0, 0], U: [0, 0, 0], f: 1, k: 0, dist: 0 }, turn = null) {
  lookAlong(c.heading + yaw, c.tilt + pitch, out);
  out.pos[0] = c.target[0] - out.F[0] * c.dist; out.pos[1] = c.target[1] - out.F[1] * c.dist; out.pos[2] = -out.F[2] * c.dist;
  out.f = c.focal; out.k = c.lens || 0; out.dist = c.dist;
  if (turn && (turn.yaw || turn.pitch)) lookAlong(c.heading + yaw + turn.yaw, c.tilt + pitch + turn.pitch, out);
  return out;
}
/** The heading and tilt (degrees) at which an eye with lens (f, k) sees the direction d at the place q in its ring. */
export function aimAt(d, f, k, qx, qy, out = [0, 0]) {
  const [x, y, z] = fromRing(f, k, qx, qy), r = Math.hypot(y, z), al = Math.atan2(z, y) + Math.asin(Math.min(1, Math.max(-1, d[2] / r)));
  out[0] = (Math.atan2(d[0], d[1]) - Math.atan2(x, z * Math.sin(al) + y * Math.cos(al))) / DEG; out[1] = al / DEG;
  return out;
}
/** A view given by where the eye is and what it looks at ([lon, lat, true metres up], the second on the ground): the camera
    makeCamera takes. half: degrees from the ring's middle to its edge; lens: tokyo-lens.mjs k; vex: the heights' exaggeration. */
export function lookFrom({ eye, at, half, lens = 0, vex = 1, ...more }) {
  const [ex, ey] = ground(eye[0], eye[1]), [tx, ty] = ground(at[0], at[1]), dx = tx - ex, dy = ty - ey, h = eye[2] * vex, dist = Math.hypot(dx, dy, h);
  return { ...more, tilt: Math.acos(h / dist) / DEG, heading: (Math.atan2(dx, dy) / DEG + 360) % 360, dist, target: [tx, ty], half, lens, focal: fitLens(half, lens) };
}
/** A ground point (metres; z up) in the ring: [x, y] in ring radii from its centre (y up) and the depth w (metres
    along the view; <= 0 behind the eye). The ground falls away with the Earth's curve. */
export function project(cam, x, y, z, out = [0, 0, 0]) {
  const dx = x - cam.pos[0], dy = y - cam.pos[1], dz = z - (dx * dx + dy * dy) / (2 * R_EARTH) - cam.pos[2];
  return toRing(cam.f, cam.k || 0, dx * cam.R[0] + dy * cam.R[1] + dz * cam.R[2], dx * cam.U[0] + dy * cam.U[1] + dz * cam.U[2], dx * cam.F[0] + dy * cam.F[1] + dz * cam.F[2], out);
}
/** Where the true horizon crosses the ring's vertical (ring radii), straight ahead. */
export function horizonY(cam) {
  const h = cam.pos[2], d = Math.sqrt(2 * h * R_EARTH);
  const hx = cam.F[0], hy = cam.F[1], n = Math.hypot(hx, hy);
  return project(cam, cam.pos[0] + (hx / n) * d, cam.pos[1] + (hy / n) * d, 0)[1];
}
/** The focal that puts the horizon at c.horizon. */
export const fitFocal = c => c.horizon / horizonY(makeCamera({ ...c, focal: 1 }));

/* ---------------------------------------------------------------- places */
export const HANEDA = { lat: 35.5494, lon: 139.7798 };
/** The great stations named (desktop), in order of priority; the phone names the first three. */
export const NAMES = [
  { name: 'TOKYO', station: 'Tokyo' }, { name: 'SHINJUKU', station: 'Shinjuku' }, { name: 'SHIBUYA', station: 'Shibuya' },
  { name: 'IKEBUKURO', station: 'Ikebukuro' }, { name: 'UENO', station: 'Ueno' }, { name: 'SHINAGAWA', station: 'Shinagawa' },
  { name: 'AKIHABARA', station: 'Akihabara' }, { name: 'HANEDA', lat: HANEDA.lat, lon: HANEDA.lon },
];
export const PHONE_NAMES = 3;

/* ---------------------------------------------------------------- the lines */

export function hexRGB(hex) { const n = parseInt(hex.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; }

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
/** A smooth way through points of any size ([x, y] or [x, y, z]; Catmull-Rom, 24 steps a piece), walked by metres of ground:
    { len, at(s, out) }. A loop closes on its first point and s wraps; an open way is held at its ends. */
export function way(pts, loop = false) {
  const n = pts.length, dim = pts[0].length, g = i => pts[loop ? (i + n) % n : Math.min(n - 1, Math.max(0, i))], out = [];
  for (let i = 0; i < (loop ? n : n - 1); i++) for (let k = 0; k < 24; k++) {
    const t = k / 24, a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2);
    out.push(Array.from({ length: dim }, (_, j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)));
  }
  out.push(loop ? out[0] : pts[n - 1]);
  const cum = cumulative(out), len = cum[cum.length - 1];
  return {
    len,
    at(s, o = []) {
      s = loop ? ((s % len) + len) % len : Math.min(len, Math.max(0, s));
      let a = 0, b = cum.length - 1;
      while (b - a > 1) { const m = (a + b) >> 1; if (cum[m] <= s) a = m; else b = m; }
      const t = (s - cum[a]) / Math.max(1e-6, cum[b] - cum[a]);
      for (let j = 0; j < dim; j++) o[j] = out[a][j] + (out[b][j] - out[a][j]) * t;
      return o;
    },
  };
}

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

/** The trains' path samples a run (tokyo-movers.mjs). */
export const PATH_N = 1024;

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

/* ---------------------------------------------------------------- the build
   What the level reads of the flat map: the ground's masks and the names' anchors; pure, a few tens of ms. (The first
   city's line instances and movers are no longer built: the level draws tokyo3d.mjs and tokyo-movers.mjs.) */
export function buildCity() {
  const it = buildCitySteps();
  let r = it.next();
  while (!r.done) r = it.next();
  return r.value;
}
/** buildCity as a generator (TOKYO 3D, stage 3): it yields between its parts (after each layer's decode, in the
    ground's masks' heavier passes), so the level can build it in slices of the main thread. stats.primary: the primary
    roads' runs. */
export function* buildCitySteps() {
  const lineRuns = layerRuns('lines');
  yield 'coast';
  const coastRuns = layerRuns('coast');
  yield 'rivers';
  const riverRuns = layerRuns('rivers');
  yield 'roads';
  const mwRuns = layerRuns('motorway');
  yield 'primary';
  const primaryRuns = TOKYO_LAYERS.primary ? layerRuns('primary') : [];
  const palace = PALACE.map(([lon, lat]) => ground(lon, lat));
  yield 'masks';
  const stationW = TOKYO_STATIONS.map(s => [...ground(s[1], s[2]), s[3] + 2 * s[4]]);
  const masks = yield* groundMasksSteps({ coast: coastRuns, lines: lineRuns, roads: mwRuns, primary: primaryRuns, rivers: riverRuns, stations: stationW, palace });
  yield 'names';
  // the names' anchors (z: a station's name at the old loop's height, 330 m; a place's on the ground)
  const st = new Map(TOKYO_STATIONS.map(s => [s[0], s]));
  const names = NAMES.map(n => {
    const s = n.station ? st.get(n.station) : null;
    const [x, y] = s ? ground(s[1], s[2]) : ground(n.lon, n.lat);
    return { name: n.name, x, y, z: s ? 330 : 0 };
  });
  return { masks, names, stats: { primary: primaryRuns.length, quietCells: masks.quietCells } };
}
