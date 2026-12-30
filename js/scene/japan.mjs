import { TOKAIDO, SEA_LEG, SANYO, TOHOKU, HANEDA, AIR, PEAKS, RANGES, FUJI, MIST, LABELS, NEAR_LABELS, CURRENTS, COMPASS } from './data/japan-map.mjs?v=1';
import { decodeCoastJapan } from './data/coast-japan.mjs?v=1';
import { makeLandLookup } from './data/land-mask.mjs?v=1';
import { GLSL_AIR, GLSL_GROUND, GROUND } from './japan-ground.mjs?v=1';
import { SIDE, TABLE, seasonTable, sideSteps } from './japan-season.mjs?v=1';
import { HAND, RAILS, SEALS, SHEETS, SLIPS, fujiCap, glslHand } from './japan-hands.mjs?v=2';
import { CALM } from './noir.mjs?v=2';
import { BAY, createInvite } from './japan-tokyo.mjs?v=1';
import { drawTraffic, onBall } from './japan-traffic.mjs?v=1';
import { FRONT, frontAt, mapSide } from './front.mjs?v=1';
import { GLSL_AWAY, GLSL_ROUND, ringOf, roundAt, scaleAt, scaleOf } from './round.mjs?v=1';
import { glide, momentAt, sunAt } from './japan-year.mjs?v=1';
import { dayIn, seasonAt } from './season.mjs?v=1';

const DEG = Math.PI / 180;
const R_MAP = 1.0015;
export const CREAM = '#efe6d2';
export const SEAL = '#c8372d';
export const ROAD = '#a8613f';
export const GOLD = '#e2b55a';
export const MIST_K = 0.19, MIST_HW = 7, FLECK_K = 0.55, FLECK_EVERY = 18;
export const REF_R = 279;
export const PEAKS_MIN_SCALE = 0.75;

export const STYLE = { coast: 0, dab: 1, road: 2, station: 3, seal: 5, mist: 7, peak: 8, air: 9, current: 10, compass: 11 };

const BORDER = [[33.0, 126.0], [35.3, 130.2], [43.0, 134.5], [46.0, 141.0]];
export function borderLon(lat) {
  let i = 0;
  while (i < BORDER.length - 2 && lat > BORDER[i + 1][0]) i++;
  const [la0, lo0] = BORDER[i], [la1, lo1] = BORDER[i + 1];
  return lo0 + ((lat - la0) / (la1 - la0)) * (lo1 - lo0);
}
export function isNeighbour(lat, lon) {
  if (lat > 45.7 && lon > 141.6) return true;
  if (lat < 33.0 && lat > 26.0 && lon < 124.0) return true;
  if (lat < 25.4 && lon < 122.6) return true;
  if (lat >= 33.0 && lat < 34.0 && lon < 127.5) return true;
  return lon < borderLon(lat);
}
export const BOX = { west: 122, east: 146, south: 24, north: 46 };
export const inBox = (lat, lon) => lat > BOX.south && lat < BOX.north && lon > BOX.west && lon < BOX.east;
const arcDeg = (la0, lo0, la1, lo1) => {
  const s = Math.sin(la0 * DEG) * Math.sin(la1 * DEG) + Math.cos(la0 * DEG) * Math.cos(la1 * DEG) * Math.cos((lo1 - lo0) * DEG);
  return Math.acos(Math.min(1, Math.max(-1, s))) / DEG;
};
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const JAPAN_C = { lat: 38.2, lon: 137.9 };
export const NEAR_K = [0.52, 0.3], NEAR_FALL = [6, 20];
export const nearK = (lat, lon) => NEAR_K[0] + (NEAR_K[1] - NEAR_K[0]) * smooth(NEAR_FALL[0], NEAR_FALL[1], arcDeg(lat, lon, JAPAN_C.lat, JAPAN_C.lon));
export const inkStrength = (lat, lon) => (inBox(lat, lon) && !isNeighbour(lat, lon) ? 1 : nearK(lat, lon));

const KX = Math.cos(36 * DEG);
export const LINE_MIN = 0.42;
export const DAB_MIN = 0.13;
export const DAB_GAP = 0.5;
export const DAB_CLEAR = 0.2;
export const SIMPLIFY = 0.065;
export const WORLD_CAP = 55;

function simplify(pts, tol) {
  if (pts.length < 3) return pts.slice();
  const keep = new Uint8Array(pts.length); keep[0] = 1; keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [i0, i1] = stack.pop();
    const [ax, ay] = pts[i0], [bx, by] = pts[i1];
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
    let worst = -1, at = -1;
    for (let i = i0 + 1; i < i1; i++) {
      const [px, py] = pts[i];
      let t = L2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / L2 : 0;
      t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
      if (d > worst) { worst = d; at = i; }
    }
    if (worst > tol) { keep[at] = 1; stack.push([i0, at], [at, i1]); }
  }
  return pts.filter((_, i) => keep[i]);
}
function chaikin(pts, closed) {
  if (pts.length < 3) return pts.slice();
  const out = closed ? [] : [pts[0]];
  const n = pts.length, last = n - 1;
  for (let i = 0; i < last; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    out.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25], [ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]);
  }
  if (closed) out.push(out[0]); else out.push(pts[n - 1]);
  return out;
}
export function worldOutsideBox(world, cap = WORLD_CAP) {
  const { coords, offsets } = world;
  const runs = [];
  const edge = (ox, oy, ix, iy) => {
    let a = 0, b = 1;
    for (let k = 0; k < 24; k++) { const m = (a + b) / 2; if (inBox(oy + (iy - oy) * m, ox + (ix - ox) * m)) b = m; else a = m; }
    return [ox + (ix - ox) * a, oy + (iy - oy) * a];
  };
  for (let k = 0; k + 1 < offsets.length; k++) {
    const p0 = offsets[k], p1 = offsets[k + 1];
    let near = false;
    for (let p = p0; p < p1 && !near; p++) if (arcDeg(coords[2 * p + 1], coords[2 * p], JAPAN_C.lat, JAPAN_C.lon) <= cap) near = true;
    if (!near) continue;
    let run = [];
    const flush = () => { if (run.length >= 2) runs.push(run); run = []; };
    for (let p = p0; p < p1; p++) {
      const lon = coords[2 * p], lat = coords[2 * p + 1], inside = inBox(lat, lon);
      if (p > p0) {
        const plon = coords[2 * p - 2], plat = coords[2 * p - 1], pin = inBox(plat, plon);
        if (Math.abs(lon - plon) > 180) flush();
        else if (!pin && inside) { run.push(edge(plon, plat, lon, lat)); flush(); }
        else if (pin && !inside) run = [edge(lon, lat, plon, plat)];
      }
      if (!inside) run.push([lon, lat]);
    }
    flush();
  }
  return runs;
}

export function prepareCoast(coast = decodeCoastJapan(), { world = null } = {}) { return drain(prepareCoastSteps(coast, { world })); }
export const MAP_STEP = { lines: 64, strokes: 8, rows: 4, points: 511 };
const drain = it => { let r = it.next(); while (!r.done) r = it.next(); return r.value; };
export function* prepareCoastSteps(coast = decodeCoastJapan(), { world = null } = {}) {
  const { coords, offsets } = coast;
  const lines = [], small = [];
  const stats = { lines: offsets.length - 1, neighbours: 0, worldLines: 0, strokes: 0, dabs: 0, dropped: 0, points: 0 };
  const take = (src, world) => {
    let cl = 0, co = 0;
    for (const [lon, lat] of src) { co += lon; cl += lat; }
    cl /= src.length; co /= src.length;
    const k = world ? nearK(cl, co) : inkStrength(cl, co);
    const kx = world ? Math.max(0.2, Math.cos(cl * DEG)) : KX;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    const pts = src.map(([lon, lat]) => { x0 = Math.min(x0, lon * kx); x1 = Math.max(x1, lon * kx); y0 = Math.min(y0, lat); y1 = Math.max(y1, lat); return [lon * kx, lat]; });
    const extent = Math.hypot(x1 - x0, y1 - y0);
    const [f, l] = [src[0], src[src.length - 1]];
    const closed = f[0] === l[0] && f[1] === l[1];
    if (extent >= LINE_MIN) { lines.push({ pts, closed, extent, k, kx, world }); if (k < 1) stats.neighbours++; if (world) stats.worldLines++; }
    else if (extent >= DAB_MIN) small.push({ lat: (y0 + y1) / 2, lon: (x0 + x1) / 2 / kx, extent, k });
    else stats.dropped++;
  };
  for (let k = 0; k + 1 < offsets.length; k++) {
    if (k && k % MAP_STEP.lines === 0) yield;
    const p0 = offsets[k], p1 = offsets[k + 1];
    if (p1 - p0 < 2) { stats.dropped++; continue; }
    const src = [];
    for (let p = p0; p < p1; p++) src.push([coords[2 * p], coords[2 * p + 1]]);
    take(src, false);
  }
  yield;
  if (world) { const runs = worldOutsideBox(world); yield; for (let i = 0; i < runs.length; i++) { if (i && i % MAP_STEP.lines === 0) yield; take(runs[i], true); } }
  yield;
  const all = [];
  for (let i = 0; i < lines.length; i++) {
    if (i && i % MAP_STEP.strokes === 0) yield;
    const { pts, closed, extent, k, kx, world: w } = lines[i];
    let s = simplify(pts, SIMPLIFY);
    s = chaikin(s, closed);
    let len = 0;
    for (let i = 0; i + 1 < s.length; i++) len += Math.hypot(s[i + 1][0] - s[i][0], s[i + 1][1] - s[i][1]);
    stats.points += s.length;
    all.push({ pts: s.map(([x, y]) => [x / kx, y]), closed, len, extent, k, world: w });
  }
  const strokes = all.filter(s => s.pts.length >= 2 && s.len > 0);
  stats.strokes = strokes.length;
  yield;
  const grid = new Map(), G = 1;
  const key = (x, y) => `${Math.floor(x / G)},${Math.floor(y / G)}`;
  for (const s of strokes) for (const [lon, lat] of s.pts) { const x = lon * KX, kk = key(x, lat); if (!grid.has(kk)) grid.set(kk, []); grid.get(kk).push(x, lat); }
  yield;
  const near = (x, y, d) => {
    for (let gx = -1; gx <= 1; gx++) for (let gy = -1; gy <= 1; gy++) {
      const c = grid.get(`${Math.floor(x / G) + gx},${Math.floor(y / G) + gy}`);
      if (c) for (let i = 0; i < c.length; i += 2) if (Math.abs(c[i] - x) < d && Math.abs(c[i + 1] - y) < d && Math.hypot(c[i] - x, c[i + 1] - y) < d) return true;
    }
    return false;
  };
  const dabs = [];
  small.sort((a, b) => b.extent - a.extent);
  for (const d of small) {
    const x = d.lon * KX, y = d.lat;
    if (near(x, y, DAB_CLEAR)) { stats.dropped++; continue; }
    if (dabs.some(o => Math.hypot(o.lon * KX - x, o.lat - y) < DAB_GAP)) { stats.dropped++; continue; }
    dabs.push({ lat: d.lat, lon: d.lon, size: d.extent, k: d.k });
  }
  stats.dabs = dabs.length;
  return { strokes, dabs, stats };
}

export function earClip(pts) {
  const n0 = pts.length - (pts.length > 2 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1] ? 1 : 0);
  if (n0 < 3) return [];
  let area = 0;
  for (let i = 0; i < n0; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % n0]; area += x0 * y1 - x1 * y0; }
  const idx = [];
  for (let i = 0; i < n0; i++) idx.push(area > 0 ? i : n0 - 1 - i);
  const cross = (a, b, c) => (pts[b][0] - pts[a][0]) * (pts[c][1] - pts[a][1]) - (pts[b][1] - pts[a][1]) * (pts[c][0] - pts[a][0]);
  const inside = (p, a, b, c) => cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0;
  const tris = [];
  let guard = 0;
  while (idx.length > 3 && guard < n0 * 2) {
    guard++;
    let cut = false;
    for (let i = 0; i < idx.length; i++) {
      const a = idx[(i + idx.length - 1) % idx.length], b = idx[i], c = idx[(i + 1) % idx.length];
      if (cross(a, b, c) <= 1e-12) continue;
      let ok = true;
      for (const p of idx) {
        if (p === a || p === b || p === c) continue;
        if (inside(p, a, b, c)) { ok = false; break; }
      }
      if (!ok) continue;
      tris.push(a, b, c); idx.splice(i, 1); cut = true; break;
    }
    if (!cut) {
      let best = 0, bestX = -Infinity;
      for (let i = 0; i < idx.length; i++) {
        const x = cross(idx[(i + idx.length - 1) % idx.length], idx[i], idx[(i + 1) % idx.length]);
        if (x > bestX) { bestX = x; best = i; }
      }
      tris.push(idx[(best + idx.length - 1) % idx.length], idx[best], idx[(best + 1) % idx.length]); idx.splice(best, 1);
    }
  }
  if (idx.length === 3) tris.push(idx[0], idx[1], idx[2]);
  return tris;
}

export const PEAK_STEP = 0.62, PEAK_H = [13, 21], PEAK_SINGLE_M = 2000, PEAK_CAP = 24, NEAR_PEAK_H = [5.5, 8.5], PEAK_HALF = 0.5, NEAR_KEEP = 0.3, PEAK_STAGGER = 0.16;
export const FUJI_PX = 27, FUJI_HALF = 23;
export const PEAK_ABOVE = 0.78, PEAK_TURN = [0.93, 0.995];
const RELIEF_W = 384, RELIEF_H = 192;
const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
export function buildPeaks({ relief = null, land = makeLandLookup() } = {}) { return drain(buildPeaksSteps({ relief, land })); }
export function* buildPeaksSteps({ relief = null, land = makeLandLookup() } = {}) {
  const out = [];
  const fuji = PEAKS.find(p => p.name === FUJI);
  out.push({ lat: fuji.lat, lon: fuji.lon, h: FUJI_PX, w: FUJI_HALF, k: 1, fuji: true, range: -1 });
  RANGES.forEach((range, ri) => {
    for (const ridge of range.ridges) {
      const cum = [0];
      for (let i = 0; i + 1 < ridge.length; i++) cum.push(cum[i] + arcDeg(ridge[i][0], ridge[i][1], ridge[i + 1][0], ridge[i + 1][1]));
      const len = cum[cum.length - 1], n = Math.max(2, Math.round(len / PEAK_STEP) + 1);
      for (let j = 0; j < n; j++) {
        const d = len * (j + 0.5) / n;
        let i = 0; while (i < ridge.length - 2 && cum[i + 1] < d) i++;
        const t = (d - cum[i]) / Math.max(1e-9, cum[i + 1] - cum[i]);
        let lat = ridge[i][0] + (ridge[i + 1][0] - ridge[i][0]) * t, lon = ridge[i][1] + (ridge[i + 1][1] - ridge[i][1]) * t;
        const dl = Math.abs(ridge[ridge.length - 1][0] - ridge[0][0]), dn = Math.abs(ridge[ridge.length - 1][1] - ridge[0][1]) * Math.cos(lat * DEG);
        if (dl > dn) lon += (j % 2 ? 1 : -1) * PEAK_STAGGER / Math.cos(lat * DEG);
        const sd = ri * 31 + j * 7.3, mid = Math.sin(Math.PI * (j + 0.5) / n);
        const h = PEAK_H[0] + (PEAK_H[1] - PEAK_H[0]) * (0.25 + 0.75 * mid) * (0.55 + 0.45 * hash(sd));
        out.push({ lat: lat + (hash(sd + 1) - 0.5) * 0.12, lon: lon + (hash(sd + 2) - 0.5) * 0.16, h, w: h * PEAK_HALF * (0.8 + 0.45 * hash(sd + 3)), k: 1, fuji: false, range: ri });
      }
    }
  });
  const clear = (lat, lon, d) => out.every(p => arcDeg(lat, lon, p.lat, p.lon) >= d);
  PEAKS.forEach((p, i) => {
    if (p.name === FUJI || p.m < PEAK_SINGLE_M || !clear(p.lat, p.lon, 0.6)) return;
    const h = PEAK_H[0] * 0.95 + Math.min(1, (p.m - PEAK_SINGLE_M) / 1300) * 3.5;
    out.push({ lat: p.lat, lon: p.lon, h, w: h * PEAK_HALF, k: 1, fuji: false, range: -2 - i });
  });
  if (relief) {
    yield;
    for (let cy = 0, rows = 0; cy < RELIEF_H; cy++) {
      const lat0 = 90 - (cy + 0.5) * 180 / RELIEF_H;
      if (Math.abs(lat0 - JAPAN_C.lat) > PEAK_CAP) continue;
      if (++rows % MAP_STEP.rows === 0) yield;
      for (let cx = 0; cx < RELIEF_W; cx++) {
        const lon0 = -180 + (cx + 0.5) * 360 / RELIEF_W;
        if (!relief(lon0, lat0)) continue;
        let around = 0;
        for (const [dy, dx] of [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]) around += relief(lon0 + dx * 360 / RELIEF_W, lat0 - dy * 180 / RELIEF_H);
        if (around < 3) continue;
        const sd = cy * 977 + cx * 13.1;
        if (hash(sd + 9) >= NEAR_KEEP) continue;
        const ang = hash(sd + 5) * Math.PI, n = hash(sd + 6) > 0.55 ? 2 : 1;
        const lat1 = lat0 + (hash(sd) - 0.5) * 0.4, lon1 = lon0 + (hash(sd + 1) - 0.5) * 0.5;
        for (let j = 0; j < n; j++) {
          const o = (j - (n - 1) / 2) * 0.42, lat = lat1 + Math.sin(ang) * o * 0.6, lon = lon1 + Math.cos(ang) * o / Math.max(0.3, Math.cos(lat1 * DEG));
          if (arcDeg(lat, lon, JAPAN_C.lat, JAPAN_C.lon) > PEAK_CAP) continue;
          if (inBox(lat, lon) && !isNeighbour(lat, lon)) continue;
          let onLand = land(lon, lat);
          for (const [dy, dx] of [[0.45, 0], [-0.45, 0], [0, 0.55], [0, -0.55]]) onLand = onLand && land(lon + dx, lat + dy);
          if (!onLand) continue;
          const h = (NEAR_PEAK_H[0] + (NEAR_PEAK_H[1] - NEAR_PEAK_H[0]) * hash(sd + 2 + j)) * (j === 0 ? 1 : 0.8);
          out.push({ lat, lon, h, w: h * PEAK_HALF * (0.9 + 0.3 * hash(sd + 3 + j)), k: nearK(lat, lon) * 0.95, fuji: false, range: -100 });
        }
      }
    }
  }
  return out;
}

export const FLOATS = 24;
export const NIB = 40;
export const STROKE_DEG = 7.5;
function xyz(lat, lon, out, o = 0, r = R_MAP) {
  const p = (90 - lat) * DEG, q = (lon + 180) * DEG;
  out[o] = -r * Math.sin(p) * Math.cos(q); out[o + 1] = r * Math.cos(p); out[o + 2] = r * Math.sin(p) * Math.sin(q);
}
export const nibFactor = a => 0.55 + 0.45 * Math.abs(Math.sin(a - NIB * DEG));

export const COAST_S = 1.2;
export const ROAD_AT = 1.15, ROAD_S = 0.6;
export const PEAKS_AT = 1.6, PEAKS_S = 0.7;
export const AIR_AT = 2.0, AIR_S = 0.6;
export const SEAL_AT = 2.25, SEAL_S = 0.18;
export const SEAL_PX = { x: 34, y: 14, half: 7.5 };
export const AIR_LIFT = 0.006, AIR_SEG = 40;
export const CURRENT_AT = 0.7, CURRENT_S = 1.1, CURRENT_K = 0.28, FLOW_DEG = 0.11, CURRENT_STEP = 0.35;
export const COMPASS_AT = 2.25, COMPASS_S = 0.5;
export const FLOW_STILL = 0;

function roadDeg(stations, seaLeg = -1) { let t = 0; for (let i = 0; i + 1 < stations.length; i++) if (i !== seaLeg) t += arcDeg(stations[i].lat, stations[i].lon, stations[i + 1].lat, stations[i + 1].lon); return t; }
export const ROAD_DEG = roadDeg(TOKAIDO, SEA_LEG);
export const SANYO_DEG = roadDeg(SANYO), TOHOKU_DEG = roadDeg(TOHOKU);
export const ROADS = [
  { name: 'Tokaido', stations: TOKAIDO, seaLeg: SEA_LEG, deg: ROAD_DEG, at: ROAD_AT },
  { name: 'Sanyo', stations: SANYO, seaLeg: -1, deg: SANYO_DEG, at: ROAD_AT + ROAD_S * 0.9 },
  { name: 'Tohoku', stations: TOHOKU, seaLeg: -1, deg: TOHOKU_DEG, at: ROAD_AT + 0.05 },
];

export function currentLines(currents = CURRENTS) {
  const out = [];
  currents.forEach((cur, ci) => {
    const lat0 = cur.course.reduce((s, p) => s + p[0], 0) / cur.course.length, kx = Math.cos(lat0 * DEG);
    let pl = cur.course.map(([la, lo]) => [lo * kx, la]);
    pl = chaikin(chaikin(pl, false), false);
    const cum = [0];
    for (let i = 0; i + 1 < pl.length; i++) cum.push(cum[i] + Math.hypot(pl[i + 1][0] - pl[i][0], pl[i + 1][1] - pl[i][1]));
    const L = cum[cum.length - 1];
    const at = d => {
      let i = 0; while (i < pl.length - 2 && cum[i + 1] < d) i++;
      const t = (d - cum[i]) / Math.max(1e-9, cum[i + 1] - cum[i]);
      const x = pl[i][0] + (pl[i + 1][0] - pl[i][0]) * t, y = pl[i][1] + (pl[i + 1][1] - pl[i][1]) * t;
      const dx = pl[i + 1][0] - pl[i][0], dy = pl[i + 1][1] - pl[i][1], dl = Math.hypot(dx, dy) || 1;
      return [x, y, -dy / dl, dx / dl];
    };
    for (let j = 0; j < cur.lines; j++) {
      const sd = ci * 101 + j * 17.3, mid = j === Math.floor(cur.lines / 2);
      const off = (j - (cur.lines - 1) / 2) * cur.gap;
      const d0 = L * (mid ? 0.01 : 0.04 + 0.12 * hash(sd)), d1 = L * (mid ? 0.99 : 0.96 - 0.14 * hash(sd + 1));
      const n = Math.max(2, Math.round((d1 - d0) / CURRENT_STEP) + 1), pts = [];
      for (let q = 0; q < n; q++) {
        const d = d0 + (d1 - d0) * q / (n - 1), [x, y, nx, ny] = at(d);
        const o = off + 0.13 * Math.sin(d * 1.1 + sd) + 0.06 * Math.sin(d * 2.9 + sd * 1.7);
        pts.push([y + ny * o, (x + nx * o) / kx]);
      }
      let deg = 0;
      for (let q = 0; q + 1 < pts.length; q++) deg += arcDeg(pts[q][0], pts[q][1], pts[q + 1][0], pts[q + 1][1]);
      out.push({ name: cur.name, pts, deg, seed: 1200 + sd, k: mid ? 1 : 0.72, speed: FLOW_DEG * (0.85 + 0.3 * hash(sd + 2)) });
    }
  });
  return out;
}

export function buildMap(opts = {}) { return drain(buildMapSteps(opts)); }
export function* buildMapSteps({ coast = undefined, world = null, prepared = undefined, relief = null, land = undefined, wash: washWanted = true } = {}) {
  if (prepared === undefined) {
    if (coast === undefined) { coast = decodeCoastJapan(); yield; }
    prepared = yield* prepareCoastSteps(coast, { world });
  }
  const { strokes, dabs } = prepared;
  const peaks = yield* buildPeaksSteps({ relief, ...(land ? { land } : {}) });
  yield;
  let cap = dabs.length + peaks.length + 64 + AIR.length * AIR_SEG;
  for (const c of currentLines()) cap += c.pts.length;
  for (const r of ROADS) cap += r.stations.length * 2;
  for (const s of strokes) cap += s.pts.length;
  const buf = new Float32Array(cap * FLOATS);
  const a = new Float32Array(3), b = new Float32Array(3);
  let n = 0;
  const push = (A, B, o, sA, sB, len, seed, style, start, dur, w0, w1, reach, x0 = 1, x1 = 0, x2 = 0, x3 = 0) => {
    const k = n * FLOATS;
    buf.set(A, k); buf.set(B, k + 3);
    buf[k + 6] = o[0]; buf[k + 7] = o[1]; buf[k + 8] = o[2]; buf[k + 9] = o[3];
    buf[k + 10] = sA; buf[k + 11] = sB; buf[k + 12] = len; buf[k + 13] = seed;
    buf[k + 14] = style; buf[k + 15] = start; buf[k + 16] = dur;
    buf[k + 17] = w0; buf[k + 18] = w1; buf[k + 19] = reach;
    buf[k + 20] = x0; buf[k + 21] = x1; buf[k + 22] = x2; buf[k + 23] = x3;
    n++;
  };
  const Z4 = [0, 0, 0, 0];
  const stats = { strokes: 0, coastLines: 0, neighbourLines: 0, worldLines: 0, coastStrokes: 0, coastSegments: 0, dabs: 0, roads: 0, roadPieces: 0, stations: 0,
    peaks: 0, nearPeaks: 0, fuji: 0, airRoutes: 0, seals: 0, washTriangles: 0, mist: 0, roadDeg: 0, currents: 0, currentNames: 0, compass: 0 };
  const wash = [];

  const maxLen = Math.max(...strokes.map(s => s.len));
  for (let k = 0; k < strokes.length; k++) {
    if (k && k % MAP_STEP.strokes === 0) yield;
    const st = strokes[k];
    const { pts, closed } = st;
    const m = pts.length;
    const lead = 0.12 * (1 - Math.min(1, st.len / maxLen) ** 0.3);
    const T0 = lead, TD = COAST_S - lead - 0.02;
    const kx = st.world ? Math.max(0.2, Math.cos(pts[0][1] * DEG)) : KX;
    const at = i => (closed ? pts[((i % (m - 1)) + (m - 1)) % (m - 1)] : pts[Math.max(0, Math.min(m - 1, i))]);
    const dist = (p, q) => Math.hypot((q[0] - p[0]) * kx, q[1] - p[1]);
    const head = new Float32Array(m), calm = new Float32Array(m);
    for (let i = 0; i < m; i++) {
      if ((i & MAP_STEP.points) === MAP_STEP.points) yield;
      const p0 = at(i - 2), p1 = at(i + 2);
      head[i] = Math.atan2(p1[1] - p0[1], (p1[0] - p0[0]) * kx);
      let path = 0;
      for (let j = i - 4; j < i + 4; j++) path += dist(at(j), at(j + 1));
      const ratio = path > 0 ? dist(at(i - 4), at(i + 4)) / path : 1;
      calm[i] = Math.min(1, Math.max(0, (ratio - 0.5) / 0.42));
    }
    const isle = 0.55 + 0.45 * Math.min(1, Math.max(0, (st.extent - LINE_MIN) / 2.2));
    const cum = [0];
    for (let i = 0; i + 1 < m; i++) cum.push(cum[i] + arcDeg(pts[i][1], pts[i][0], pts[i + 1][1], pts[i + 1][0]));
    const len = cum[m - 1];
    const nS = Math.max(1, Math.round(len / STROKE_DEG));
    let area = 0;
    for (let i = 0; i + 1 < m; i++) area += pts[i][0] * kx * pts[i + 1][1] - pts[i + 1][0] * kx * pts[i][1];
    const landSide = closed && area < 0 ? -1 : 1;
    const bounds = [0];
    for (let q = 1; q < nS; q++) bounds.push(len * (q + 0.36 * (hash(k * 31 + q) - 0.5)) / nS);
    bounds.push(len);
    let q = 0;
    for (let i = 0; i + 1 < m; i++) {
      if ((i & MAP_STEP.points) === MAP_STEP.points) yield;
      const d = cum[i + 1] - cum[i];
      if (d <= 0) continue;
      const mid = (cum[i] + cum[i + 1]) / 2;
      while (q < nS - 1 && mid > bounds[q + 1]) q++;
      const b0 = bounds[q], sl = bounds[q + 1] - b0;
      xyz(pts[i][1], pts[i][0], a); xyz(pts[i + 1][1], pts[i + 1][0], b);
      const w = j => nibFactor(head[j]) * (0.3 + 0.7 * calm[j] * calm[j]) * isle;
      push(a, b, Z4, Math.max(0, (cum[i] - b0) / sl), Math.min(1, (cum[i + 1] - b0) / sl), sl, hash(k * 7 + q) * 97, STYLE.coast,
        T0 + TD * (b0 / len), TD * (sl / len), w(i), w(i + 1), 9.0 * landSide, st.k);
      stats.coastSegments++;
    }
    stats.coastStrokes += nS; stats.coastLines++; stats.strokes += nS;
    if (st.k < 1) stats.neighbourLines++;
    if (st.world) stats.worldLines++;
    if (washWanted && closed && st.k >= 1) {
      const plane = pts.map(([lon, lat]) => [lon * KX, lat]);
      const tris = earClip(plane);
      for (const i of tris) wash.push(pts[i][1], pts[i][0]);
      stats.washTriangles += tris.length / 3;
      yield;
    }
  }
  yield;
  dabs.forEach((d, i) => {
    xyz(d.lat, d.lon, a);
    const r = (1.1 + 1.3 * Math.min(1, (d.size - DAB_MIN) / (LINE_MIN - DAB_MIN))) * (d.k < 1 ? 0.8 : 1);
    push(a, a, [-0.01, 0, 0.01, 0], 0, 1, 0.1, 300 + i * 7.3, STYLE.dab, 0.35 + 0.7 * hash(i + 50), 0.2, r, 0, r + 1.6, d.k);
    stats.dabs++; stats.strokes++;
  });

  const speed = ROAD_DEG / ROAD_S;
  ROADS.forEach((road, id) => {
    const S = road.stations, total = road.deg;
    const at = []; { let c = 0; for (let i = 0; i < S.length; i++) { at.push(c); if (i + 1 < S.length && i !== road.seaLeg) c += arcDeg(S[i].lat, S[i].lon, S[i + 1].lat, S[i + 1].lon); } }
    const pieces = road.seaLeg >= 0 ? [[0, road.seaLeg], [road.seaLeg + 1, S.length - 1]] : [[0, S.length - 1]];
    for (const [i0, i1] of pieces) {
      const len = at[i1] - at[i0], start = road.at + at[i0] / speed, dur = Math.max(0.05, len / speed);
      for (let i = i0; i < i1; i++) {
        xyz(S[i].lat, S[i].lon, a); xyz(S[i + 1].lat, S[i + 1].lon, b);
        push(a, b, Z4, (at[i] - at[i0]) / len, (at[i + 1] - at[i0]) / len, len, 400 + id * 10 + i0, STYLE.road, start, dur, at[i] / total, at[i + 1] / total, 6.0, 1, id, total, 1);
      }
      stats.roadPieces++; stats.strokes++;
    }
    S.forEach((t, i) => {
      const end = i === 0 || i === S.length - 1, when = road.at + at[i] / speed;
      if (!end && i % 2 === 1) return;
      if (id > 0 && i === 0) return;
      xyz(t.lat, t.lon, a);
      push(a, a, [-0.01, 0, 0.01, 0], 0, 1, 0.1, 500 + id * 100 + i, STYLE.dab, when, 0.1, end ? 2.0 : 0.85, 1, end ? 3.6 : 2.4, 1, 0, 0, end ? 0 : 1);
      stats.stations++; stats.strokes++;
    });
    stats.roads++;
  });
  stats.roadDeg = +ROAD_DEG.toFixed(3);

  AIR.forEach((dest, j) => {
    const A0 = [0, 0, 0], B0 = [0, 0, 0];
    xyz(HANEDA.lat, HANEDA.lon, A0, 0, 1); xyz(dest.lat, dest.lon, B0, 0, 1);
    const om = Math.acos(Math.min(1, A0[0] * B0[0] + A0[1] * B0[1] + A0[2] * B0[2])), so = Math.sin(om);
    const deg = om / DEG, lift = AIR_LIFT * Math.sqrt(deg / 10);
    const pt = (t, out) => {
      const ka = Math.sin((1 - t) * om) / so, kb = Math.sin(t * om) / so, r = R_MAP + lift * Math.sin(Math.PI * t);
      out[0] = (A0[0] * ka + B0[0] * kb) * r; out[1] = (A0[1] * ka + B0[1] * kb) * r; out[2] = (A0[2] * ka + B0[2] * kb) * r;
    };
    const start = AIR_AT + 0.12 * j;
    for (let i = 0; i < AIR_SEG; i++) {
      pt(i / AIR_SEG, a); pt((i + 1) / AIR_SEG, b);
      push(a, b, Z4, i / AIR_SEG, (i + 1) / AIR_SEG, deg, 600 + j * 7, STYLE.air, start, AIR_S, i / AIR_SEG, (i + 1) / AIR_SEG, 6.0, 1, 3 + j, deg, 0);
    }
    stats.airRoutes++; stats.strokes++;
  });

  peaks.forEach((p, i) => {
    xyz(p.lat, p.lon, a);
    const start = p.fuji ? PEAKS_AT + PEAKS_S - 0.2 : PEAKS_AT + (PEAKS_S - 0.35) * smooth(122, 146, p.lon);
    push(a, a, [p.w, p.h, 0, 0], 0, 0, p.h, 700 + i * 3.7, STYLE.peak, start, 0.35, p.fuji ? 1 : 0, 0, 0, p.k);
    stats.peaks++; if (p.k < 1) stats.nearPeaks++; if (p.fuji) stats.fuji++;
  });

  MIST.forEach((band, i) => {
    const [lat, lon0, lon1] = band;
    const steps = Math.max(2, Math.ceil((lon1 - lon0) / 0.5));
    const len = arcDeg(lat, lon0, lat, lon1);
    for (let j = 0; j < steps; j++) {
      const l0 = lon0 + (lon1 - lon0) * j / steps, l1 = lon0 + (lon1 - lon0) * (j + 1) / steps;
      xyz(lat, l0, a); xyz(lat, l1, b);
      push(a, b, Z4, j / steps, (j + 1) / steps, len, 950 + i * 5, STYLE.mist, COAST_S * 0.5, 0.9, 1, 1, MIST_HW * 1.6 + 2);
    }
    stats.mist++; stats.strokes++;
  });

  for (const line of currentLines()) {
    const { pts, deg, seed, k: lk, speed } = line;
    let c = 0;
    for (let i = 0; i + 1 < pts.length; i++) {
      const d = arcDeg(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
      xyz(pts[i][0], pts[i][1], a); xyz(pts[i + 1][0], pts[i + 1][1], b);
      push(a, b, Z4, c / deg, (c + d) / deg, deg, seed, STYLE.current, CURRENT_AT + 0.15 * hash(seed), CURRENT_S, lk, speed, 3.0);
      c += d;
    }
    stats.currents++; stats.strokes++;
  }
  stats.currentNames = CURRENTS.length;
  {
    const { lat, lon, r } = COMPASS, e = [0, 0, 0], nn = [0, 0, 0], q0 = [0, 0, 0];
    xyz(lat, lon, a); xyz(lat, lon + 0.01, e); xyz(lat + 0.01, lon, nn);
    const unit = v => { const L = Math.hypot(v[0], v[1], v[2]); return v.map(x => x / L); };
    const E = unit([e[0] - a[0], e[1] - a[1], e[2] - a[2]]), N = unit([nn[0] - a[0], nn[1] - a[1], nn[2] - a[2]]);
    const rr = r * DEG * R_MAP;
    for (let i = 0; i < 3; i++) { q0[i] = E[i] * rr; }
    push(a, q0, [N[0] * rr, N[1] * rr, N[2] * rr, 0], 0, 1, 0.1, 977, STYLE.compass, COMPASS_AT, COMPASS_S, 1, 0, 0);
    stats.compass++; stats.strokes++;
  }

  { const T = TOKAIDO[0]; xyz(T.lat, T.lon, a); push(a, a, [SEAL_PX.x - 0.01, -SEAL_PX.y, SEAL_PX.x + 0.01, -SEAL_PX.y], 0, 1, 0.1, 901, STYLE.seal, SEAL_AT, SEAL_S, SEAL_PX.half, 0, SEAL_PX.half + 2); stats.seals++; stats.strokes++; }

  const washPos = new Float32Array(wash.length / 2 * 3);
  for (let i = 0; i < wash.length / 2; i++) xyz(wash[2 * i], wash[2 * i + 1], washPos, i * 3);
  let end = 0;
  for (let i = 0; i < n; i++) end = Math.max(end, buf[i * FLOATS + 15] + buf[i * FLOATS + 16]);
  return { inst: buf.slice(0, n * FLOATS), count: n, stats, wash: washPos, drawSeconds: end };
}

const GLSL_NOISE = `
  float h1(float n){ return fract(sin(n) * 43758.5453); }
  float vn(float x){ float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h1(i), h1(i + 1.0), f); }
  float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vn2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
`;
export const PAPER_CENTRE = '#0d1638', PAPER_RIM = '#060a1a';
export const NIGHT_TINT = [0.34, 0.4, 0.62], DUSK = [0.085, 0.04, 0.012], RIM = [0.1, 0.36, 0.42];
export const DAY_RAMP = [-0.07, 0.06], DUSK_HW = 0.045;
export const GRAT_DEG = 5, GRAT_K = 0.075;
export const LEAF_DEG = 0.075, LEAF_K = 0.75, LEAF_GLOW = 0.35;
const glslRGB = hex => { const n = parseInt(hex.slice(1), 16); return `vec3(${((n >> 16) / 255).toFixed(5)}, ${(((n >> 8) & 255) / 255).toFixed(5)}, ${((n & 255) / 255).toFixed(5)})`; };
const glslV = v => `vec3(${v.map(x => x.toFixed(4)).join(', ')})`;
const BALL_K = 0.97, BALL_IN = 1.5;
export const WASH_K = 0.16, WASH_NEAR = 0.62, WASH_AT = 0.5, WASH_S = 0.9;
export const GROUND_IN = 1.2;
const GLSL_BOX = `
  float boxIn(float lat, float lon){   // 1 inside the ground's pictures, over their last two degrees 0
    float e = min(min(lon - ${GROUND.west.toFixed(1)}, ${GROUND.east.toFixed(1)} - lon), min(lat - ${GROUND.south.toFixed(1)}, ${GROUND.north.toFixed(1)} - lat));
    return smoothstep(0.0, 2.0, e);
  }
`;
export const words = glsl => glsl + mapSide(glsl) + (glsl.includes('uniform vec3 uRound;') ? '' : GLSL_ROUND) + GLSL_AWAY;
const PLAIN = { centre: PAPER_CENTRE, rim: PAPER_RIM, day: [1.32, 1.94, 1.32], night: NIGHT_TINT, dusk: DUSK, edge: RIM, net: GOLD, wash: 1, mark: null };
const glslPaper = (hand = 'light', sheet = PLAIN) => `
  uniform vec2 uRes; uniform float uDpr, uWash, uTileOn; uniform vec4 uGround;   // uGround: x how far the ground has come in (0..1), yz the land picture's size in texels, w 1 where its shadows are walked
  uniform vec4 uDive;   // T7 dive: x on, y the camera's height over the ball (Earth radii, kept apart from 1 so it survives float), z tan of the limb's half angle
  /* T7 points: uDiveJ x the join's share (the map's land and sea taking the city's ground tones uDiveLand, uDiveSea as
     the city comes in), y how much thinner the air is: so low, through so wide a lens, almost every ray grazes the ground, and the haze made for the level would lie over all of it */
  uniform vec4 uDiveJ; uniform vec3 uDiveLand, uDiveSea;
  /* T7 points2: the joined ground is still a ball: darker toward the limb, lit from the sun's side (uDiveSun xyz the
     sun over Tokyo, east north up; w the day's share), a thin rim of air (uDiveAir) on its edge. The city's ground
     (tokyo3d.mjs diveBall) shades itself by the same rule, so the two meet without a seam. */
  uniform vec3 uDiveAir; uniform vec4 uDiveSun;
  vec3 diveBall(vec3 c, vec2 q){
    float r2 = min(dot(q, q), 1.0), r = sqrt(r2), nz = sqrt(1.0 - r2);
    float lam = clamp(dot(vec3(q, nz), uDiveSun.xyz) / max(uDiveSun.z, 0.3), 0.3, 1.12);
    float f = (1.0 - 0.42 * (1.0 - nz)) * mix(1.0, lam, 0.45 * uDiveSun.w);
    return c * f + uDiveAir * (0.5 * pow(r, 30.0) + 0.14 * pow(r, 5.0));
  }
  uniform mat3 uObjRot; uniform vec3 uSun, uJapanC, cCream, cGold;
  uniform sampler2D uLand, uTile, uLightsW, uLightsJ;
  ${GLSL_BOX}
  ${GLSL_AIR}
  #ifdef GROUND
  ${GLSL_GROUND}${glslHand(hand)}
  #endif
  #ifndef HAND
  uniform float uK;
  #endif
  float paperMask(){
    float d = length(gl_FragCoord.xy - uLens.xy), e = uLens.z + ${BALL_IN.toFixed(1)} * uDpr;
    return (1.0 - smoothstep(e - 1.5 * uDpr, e, d)) * mapShare() * ${BALL_K.toFixed(2)};
  }
  vec3 gN; float gNdl, gNdv, gLat, gLon, gU; vec2 gPG, gTJ;
  float paperDay(){ return smoothstep(0.02, 0.40, gNdl); }
  vec3 paperBase(){
    /* the ball under this pixel (its limb outside the ring), by the ring's own coordinates (round.mjs). On the way down to the city too: no matrices, so nothing cancels at a few metres of ground a pixel */
    vec2 rq = (gl_FragCoord.xy - uLens.xy) / uLens.z; vec3 n = placeUnder(rq), rd = -eyeOver(rq, n);
    gN = n; gNdv = clamp(-dot(n, rd), 0.0, 1.0); gNdl = dot(n, uSun);
    /* T7 dive: so near the ball almost every ray grazes it, and the paper's limb (its darkening and rim light, made for
       the levels' heights) would cover the disc; going down it is shaded instead by the ring radius, as the ball reads
       from the levels (uDive.w: 0 at the Japan level's height, 1 well below it) */
    if (uDive.w > 0.0) { float qr = min(length(rq), 1.0); gNdv = mix(gNdv, sqrt(1.0 - qr * qr), uDive.w); }
    vec3 o = uObjRot * n;                                   // the Earth's own frame
    gNdl = mix(gNdl, dot(plainUnder(rq), uSun), smoothstep(0.24, 0.40, dot(uJapanC, uObjRot * uSun)) * (2.0 - uRound.y));   // (the drawn map's light, black glass has its own: at the ring stands the polar night now)
    gLat = degrees(asin(clamp(o.y, -1.0, 1.0)));
    float q = degrees(atan(o.z, -o.x));                     // lon + 180, as globe.mjs reads it
    gU = fract(q / 360.0 + 1.0);
    gLon = q - 180.0; if (gLon < -40.0) gLon += 360.0;       // counted on past the date line, which the round globe reaches: Japan's pictures end in the open Pacific, not in China
    gPG = vec2((gLon - 138.0) * cos(radians(gLat)), gLat);   // degrees on a plane local to Japan (no shear there): the dye, fibres and leaf fixed to the ball
    gTJ = vec2((gLon - 122.0) / 24.0, (46.0 - gLat) / 22.0);   // the Japan box's pictures
    float rr = 1.0 - gNdv;
    vec3 c = mix(${glslRGB(sheet.centre)}, ${glslRGB(sheet.rim)}, smoothstep(0.08, 0.98, rr));
    float cloud = vn2(gPG / 2.4 + 3.1) * 0.6 + vn2(gPG / 0.9 + 8.7) * 0.4;      // the dye taken a little unevenly
    float fibre = vn2(vec2(gPG.x * 1.9, gPG.y * 22.0) + 17.0);                // long fibres, laid along the parallels
    float grain = vn2(gl_FragCoord.xy / uDpr * 0.9 + 5.0);                    // the sheet's tooth, about a css px
    c *= 1.0 + 0.16 * (cloud - 0.5) + 0.07 * (fibre - 0.5) + 0.12 * (grain - 0.5);
    // the land's wash: the world's land texture, the Japan tile inside its box (feathered over its last degree)
    float lw = texture2D(uLand, vec2(gU, (90.0 - gLat) / 180.0)).r;
    vec2 tl = texture2D(uTile, clamp(gTJ, 0.0, 1.0)).rg;
    float inT = uTileOn * smoothstep(0.0, 0.045, min(min(gTJ.x, 1.0 - gTJ.x), min(gTJ.y, 1.0 - gTJ.y)));
    float land = smoothstep(0.3, 0.7, mix(lw, tl.r, inT));
    float jp = smoothstep(0.3, 0.7, tl.g) * inT;
    float far = smoothstep(${NEAR_FALL[0].toFixed(1)}, ${NEAR_FALL[1].toFixed(1)}, degrees(acos(clamp(dot(o, uJapanC), -1.0, 1.0))));
    float nk = mix(${NEAR_K[0].toFixed(3)}, ${NEAR_K[1].toFixed(3)}, far) / ${NEAR_K[0].toFixed(3)};
    float wk = land * ${WASH_K.toFixed(3)} * mix(${WASH_NEAR.toFixed(3)} * nk, 1.0, jp);
    float wg = vn2(gPG * 40.0) * 0.55 + vn2(gPG * 40.0 + 7.0) * 0.45;
    float wc = vn2(gPG / 1.3 + 3.0) * 0.6 + vn2(gPG / 0.45) * 0.4;           // large soft blotches, as an ink wash dries
    c = mix(c, toSRGB(cCream), clamp(${sheet.wash.toFixed(2)} * wk * (0.5 + 0.35 * wg) * (0.35 + 1.25 * wc) * uWash, 0.0, 1.0));
    // the sun: night a deeper indigo, the day side a little lifted, a soft warm band along the day/night line (LV1d)
    float day = smoothstep(${DAY_RAMP[0].toFixed(3)}, ${DAY_RAMP[1].toFixed(3)}, gNdl);
    c *= mix(${glslV(sheet.night)}, vec3(1.0), day);
    c *= 1.0 + 0.22 * smoothstep(0.05, 0.9, gNdl);
    c *= mix(vec3(1.0), ${sheet.landDay ? `mix(${glslV(sheet.day)}, ${glslV(sheet.landDay)}, land)` : glslV(sheet.day)}, paperDay());   // the drawn map has its day too: the paper opens to the sea's blue, and the land's wash comes up (the lite tier; where the land has a day of its own the blue is the sea's alone)
    c += ${glslV(sheet.dusk)} * exp(-pow(gNdl / ${DUSK_HW.toFixed(3)}, 2.0)) * (0.4 + 0.6 * gNdv);
    c *= turnedAway(length(rq), paperDay(), land);                            // the ball turns away toward the ring: less light on it there, but for the day's glow
    #ifdef GROUND
    float form = 1.0;
    if (uGround.x > 0.0) {   // the ground in this hour's light, over the paper
      vec3 sunO = uObjRot * uSun, eyeO = uObjRot * -rd;
      float pxd = degrees(length(fwidth(gN))) * 0.70711;
      #ifdef HAND
      Facts F = factsAt(o, sunO, eyeO, gLat, gLon, pxd, land); land = mix(land, F.land, uGround.x); c = mix(c, handAt(F), uGround.x);
      #else
      vec3 g = groundAt(o, sunO, eyeO, gLat, gLon, pxd, land);
      land = mix(land, gLand, uGround.x); form = gForm;
      c = mix(c, toSRGB(tonemap(mix(airOver(g, gNdl, gNdv), g, uDiveJ.y))), uGround.x);
      #endif
    }
    #endif
    // the rim of light at the limb: the curve reads
    c += ${glslV(sheet.edge)} * pow(rr, 16.0);
    /* T7 points: the join. As the city comes in, the map's land and sea take the city's own ground tones (its light, its
       weather), so the city's rim melts into the same ground instead of reading as a window */
    if (uDiveJ.x > 0.0) {
      /* points2: shaded as a ball (diveBall), never an even field; the ground's own light and shade kept faintly in it */
      #ifndef GROUND
      float form = 1.0;
      #endif
      vec3 jt = mix(uDiveSea, uDiveLand, land) * mix(1.0, form, 0.35);
      c = mix(c, diveBall(jt, (gl_FragCoord.xy - uLens.xy) / uLens.z), uDiveJ.x);
    }
    return c + (h2(gl_FragCoord.xy) - 0.5) / 255.0;                           // a dither: no steps in the fall
  }
  /** The ground under a map mark here, as the paper's draw left it (without its ruled lines and gold). */
  vec3 paperUnder(){ return paperBase() * paperMask(); }
  /** The ruled lines and the night's gold leaf, over paperBase()'s c (the paper's own draw only: it needs derivatives). */
  vec3 paperLines(vec3 c){
    float pxc = length(fwidth(gN)) * 57.29578 / 1.41421 * uDpr;              // degrees per css px here
    float fwG = length(fwidth(gPG));                                          // (both taken before any branch)
    float lk = 1.0 - smoothstep(0.09, 0.32, pxc);                             // where the lines crowd toward the limb they fade
    float dLat = abs(fract(gLat / ${GRAT_DEG.toFixed(1)} + 0.5) - 0.5) * ${GRAT_DEG.toFixed(1)};
    float dLon = abs(fract(gLon / ${GRAT_DEG.toFixed(1)} + 0.5) - 0.5) * ${GRAT_DEG.toFixed(1)} * cos(radians(gLat));
    float d10 = abs(fract(gLat / ${(2 * GRAT_DEG).toFixed(1)} + 0.5) - 0.5) * ${(2 * GRAT_DEG).toFixed(1)};
    float lLat = 1.0 - smoothstep(0.25, 0.95, dLat / pxc), lLon = (1.0 - smoothstep(0.25, 0.95, dLon / pxc)) * (1.0 - smoothstep(70.0, 84.0, abs(gLat)));
    float tenLat = 1.0 - smoothstep(0.25, 0.95, d10 / pxc);                 // every other parallel a little stronger
    float line = max(max(lLat * 0.75, tenLat), lLon * 0.85);
    c = mix(c, ${glslRGB(sheet.net)}, line * ${GRAT_K.toFixed(3)} * lk * uWash * (1.0 - uGround.x) * (0.6 + 0.4 * smoothstep(-0.1, 0.25, gNdl)));   // the drawn map's: the ground is no chart
${sheet.mark ? `    /* where one can go: Tokyo, a ring and a rule to its name, as black glass has it */
    { float pd = uLens.z / (uDpr * uK) * 0.09804, aa = 0.55 / (uDpr * uK); vec2 t = vec2((gLon - 139.767) * cos(radians(gLat)), gLat - 35.681) * pd, a = vec2(0.86, -0.51) * 4.6, b = vec2(24.0, -14.0), bb = b - a, d1 = t - a; float hh = clamp(dot(d1, bb) / dot(bb, bb), 0.0, 1.0);
      float k = max(1.0 - smoothstep(0.30 - aa, 0.30 + aa, abs(length(t) - 4.4)), 1.0 - smoothstep(0.75, 1.25, length(t))); k = max(k, 1.0 - smoothstep(0.20 - aa, 0.20 + aa, length(d1 - bb * hh))); k = max(k, (1.0 - smoothstep(0.20 - aa, 0.20 + aa, abs(t.y + 14.0))) * step(24.0, t.x) * step(t.x, 34.0 + 8.0 / uK));
      c = mix(c, ${glslRGB(sheet.mark)}, clamp(k, 0.0, 1.0) * (1.0 - uGround.x) * uWash); }
` : ''}    // the gold leaf by night, from the night-light pictures (stored level / 15; linear light its square)
    bool inJ = gTJ.x >= 0.0 && gTJ.x <= 1.0 && gTJ.y >= 0.0 && gTJ.y <= 1.0;
    float lv = inJ ? texture2D(uLightsJ, gTJ).r : texture2D(uLightsW, vec2(gU, (90.0 - gLat) / 180.0)).r;
    float city = 1.0 - exp(-7.0 * lv * lv);
    city = city > 0.03 ? city : 0.0;
    float night = 1.0 - smoothstep(-0.14, 0.04, gNdl);
    float k = night * uWash * (1.0 - uGround.x);
    if (k < 0.002 || city <= 0.0) return c;
    // a faint warm light where the cities are (added, so it never browns the indigo)
    c += vec3(0.11, 0.085, 0.04) * city * k * ${LEAF_GLOW.toFixed(2)};
    /* the leaf, as a screen's gold is laid: fine dust (sunago) wherever the lights are, and larger cut squares
       (kirigane) only where they are bright; each catches the light as the ball turns (the cursor follow) */
    float glint = 0.0, cover = 0.0;
    for (int L = 0; L < 2; L++) {
      float cell = L == 0 ? ${LEAF_DEG.toFixed(3)} : ${(LEAF_DEG * 3).toFixed(3)};
      vec2 g = gPG / cell + float(L) * 31.7, ci = floor(g), f = fract(g);
      float hc = h2(ci + 17.0);
      float want = L == 0 ? city * ${LEAF_K.toFixed(2)} : pow(city, 1.6) * 0.5;
      if (hc >= want) continue;
      vec2 c0 = vec2(0.22 + 0.56 * h2(ci + 3.1), 0.22 + 0.56 * h2(ci + 7.7));
      float ang = h2(ci + 1.3) * 3.1416;
      vec2 dq = mat2(cos(ang), sin(ang), -sin(ang), cos(ang)) * (f - c0);
      float sz = L == 0 ? 0.16 + 0.1 * h2(ci + 9.2) : 0.15 + 0.13 * h2(ci + 9.2);
      float aa = max(fwG / cell * 0.7, 1e-4);
      float leaf = 1.0 - smoothstep(sz - aa, sz + aa, max(abs(dq.x), abs(dq.y) * 1.15));
      float px = cell / max(pxc, 1e-5);                                          // css px a cell
      leaf *= smoothstep(L == 0 ? 1.3 : 2.4, L == 0 ? 2.4 : 4.0, px);           // too small to read: left out near the limb
      leaf *= 1.0 - smoothstep(L == 0 ? 9.0 : 18.0, L == 0 ? 22.0 : 44.0, px);  // T7 dive: too large (the view come down to the city): the warm light alone
      float gl = 0.5 + 0.5 * sin(hc * 41.0 + dot(gN, vec3(23.0, 17.0, 11.0)) * (L == 0 ? 6.0 : 3.0));
      if (leaf > cover) { cover = leaf; glint = gl; }
    }
    vec3 gold = mix(toSRGB(cGold), vec3(0.98, 0.9, 0.66), glint * glint * glint);
    return mix(c, gold, clamp(cover * k * (0.7 + 0.3 * glint), 0.0, 1.0));
  }
`;
export const LIGHT_EVERY = 9, LIGHT_RUN = 4.5, LIGHT_DELAY = 0.8;
export const LIGHTS = [
  { line: 'Tokaido', phase: 0, every: LIGHT_EVERY, run: LIGHT_RUN },
  { line: 'Sanyo', phase: 4.5, every: 12, run: LIGHT_RUN * SANYO_DEG / ROAD_DEG },
  { line: 'Tohoku', phase: 1.5, every: 12, run: LIGHT_RUN * TOHOKU_DEG / ROAD_DEG },
  { line: 'air: Fukuoka', phase: 9, every: 18, run: 8 },
];
export function lightAt(t, { phase = 0, every = LIGHT_EVERY, run = LIGHT_RUN } = {}) {
  const u = t - LIGHT_DELAY - phase;
  if (u < 0) return -1;
  const c = u % every;
  return c <= run ? c / run : -1;
}
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
export const DRIFT_DESK = 11, DRIFT_PHONE = 6, DRIFT_MAX = 12;
export const DRIFT_CROSS = [20, 40];
export function seasonOf(t = Date.now()) {
  const j = new Date(+t + 9 * 3600e3);
  const md = (j.getUTCMonth() + 1) * 100 + j.getUTCDate();
  if (md >= 320 && md <= 420) return 'spring';
  if (md >= 421 && md <= 914) return 'summer';
  if (md >= 915 && md <= 1210) return 'autumn';
  return 'winter';
}
export function driftSeeds(n = DRIFT_MAX) {
  const out = new Float32Array(n * 4), g = 1.32471795724474602596, a1 = 1 / g, a2 = 1 / (g * g);
  for (let i = 0; i < n; i++) {
    out[i * 4] = ((0.5 + a1 * (i + 1)) % 1) * 2 - 1;
    out[i * 4 + 1] = ((0.5 + a2 * (i + 1)) % 1) * 2 - 1;
    out[i * 4 + 2] = hash(i * 13.7 + 2.1) * 100;
    const cross = DRIFT_CROSS[0] + (DRIFT_CROSS[1] - DRIFT_CROSS[0]) * hash(i * 5.3 + 0.7);
    out[i * 4 + 3] = 2 / cross;
  }
  return out;
}
export const DRIFT_STILL_T = 37.0;

export const PHONE_PLACES = { SAPPORO: ['l', -18, 27], KYOTO: ['l', 4, 45], FUKUOKA: ['r', -5, -55] };
const HAND_PHONE = { ...PHONE_PLACES, KYOTO: ['r', -8, 46] };
export const GROUND_PLACES = { SAPPORO: ['l', -22, 2], SENDAI: ['r', 28, -6], OSAKA: ['r', -34, 40], KYOTO: ['l', -6, -44], FUKUOKA: ['r', -18, -32], BUSAN: ['r', 14, -14], SEOUL: ['l', -10, 6], VLADIVOSTOK: ['r', 4, 24] };
export const NEAR_NAMES = Math.cos(10.2 * Math.PI / 180);
export const LABEL_IN = 0.6, LABEL_K = 0.72, LABEL_K_TOKYO = 0.88, LABEL_K_NEAR = 0.5;
export function boxesClash(a, b, gap = 4) { return a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap; }
export const LEADER_MIN = 7, LEADER_K = 0.55;
export function nameBox(l, x, y, uk, w, h, out = {}) {
  const ax = x + l.place[0] * uk, ay = y + l.place[1] * uk;
  out.x = l.side === 'l' ? ax - w : ax; out.y = ay - h / 2; out.w = w; out.h = h;
  return out;
}
export function leaderLine(l, x, y, uk, box, out = {}) {
  if (Math.hypot(l.place[0], l.place[1]) < LEADER_MIN) return null;
  const tx = Math.max(box.x - 2, Math.min(box.x + box.w + 2, x)), ty = Math.max(box.y - 2, Math.min(box.y + box.h + 2, y));
  const dx = tx - x, dy = ty - y, d = Math.hypot(dx, dy);
  if (d < 6) return null;
  const s = 3 / d;
  out.x = x + dx * s; out.y = y + dy * s; out.a = Math.atan2(dy, dx) / DEG; out.len = d - 3;
  return out;
}
export function insideRing(bx, cx, cy, r, pad = 8) {
  for (let c = 0; c < 4; c++) {
    const x = c & 1 ? bx.x + bx.w : bx.x, y = c & 2 ? bx.y + bx.h : bx.y;
    if (Math.hypot(x - cx, y - cy) > r - pad) return false;
  }
  return true;
}
export function tileBytes({ LAND_JAPAN_W: W, LAND_JAPAN_H: H, LAND_JAPAN_B64: B64, LAND_JAPAN_WEST: west, LAND_JAPAN_NORTH: north }) {
  const bits = atob(B64), out = new Uint8Array(W * H * 2), cell = 0.1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (!((bits.charCodeAt(i >> 3) >> (7 - (i & 7))) & 1)) continue;
    out[i * 2] = 255;
    out[i * 2 + 1] = isNeighbour(north - (y + 0.5) * cell, west + (x + 0.5) * cell) ? 0 : 255;
  }
  return { data: out, width: W, height: H };
}
export function frontStands(run, there, was, globe) { const ready = there && (was || run <= 0 || run >= FRONT.reach); return { ready, on: ready && !(run >= FRONT.reach && globe > 0) }; }
export const WAIT_S = 2.5, NEAR_S = 6, GIVE_S = 0.5, GOES = [0.25, 0.9];
export function changeMaterial(s, dt, { waits, land, wait, asked, view, globe }) {
  const seen = asked > 0.02, ran = s.late < 1;
  if (!waits) s.k = s.late = 1;
  else if (ran) { s.late = Math.min(1, s.late + dt / GROUND_IN); s.k = smooth(...GOES, s.late); }
  else if (s.k < 1) {
    if (land && s.k === 0 && seen) s.late = 0;
    else if (!land && s.k === 0 && s.waited < wait) { if (asked > 0.5) s.waited += dt; }
    else s.k = seen ? Math.min(1, s.k + dt / GIVE_S) : 1;
  }
  s.run = Math.min(view, FRONT.reach * s.late); const f = frontStands(s.run, land, s.ready, ran || s.late < 1 ? 0 : globe); s.ready = f.ready; s.on = f.on;
  return s;
}
export function createJapanMap({ THREE, globe, GLSL, still = false, built = buildMap(), season = null, now = () => Date.now(), tile = null, landTexture = false, detail = 'desktop', hand = HAND, go = () => {}, intent = () => {}, redraw = () => {} }) {
  const sheet = SHEETS[hand] ?? PLAIN;
  const lin3 = hex => { const c = new THREE.Color(hex); return new THREE.Vector3(c.r, c.g, c.b); };
  const blank = () => { const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); t.needsUpdate = true; return t; };
  let tileTex = null;
  if (tile) {
    const tb = tileBytes(tile);
    tileTex = new THREE.DataTexture(tb.data, tb.width, tb.height, THREE.RGFormat, THREE.UnsignedByteType);
    Object.assign(tileTex, { flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1 });
    tileTex.needsUpdate = true;
  }
  const blankT = blank();
  const jc = [0, 0, 0]; xyz(JAPAN_C.lat, JAPAN_C.lon, jc, 0, 1);
  const tex = globe.tex || {};
  const P = {
    uLens: globe.U.uLens, uFade: { value: 0 }, uExposure: globe.U.uExposure, uRes: globe.U.uRes, uDpr: globe.U.uDpr, uSun: { value: globe.U.uSun.value.clone() },
    uRound: { value: new THREE.Vector3(1, 2, 1) }, uObjRot: { value: new THREE.Matrix3() }, uJapanC: { value: new THREE.Vector3(...jc) },
    uLand: tex.land || { value: blank() }, uLightsW: tex.lightsW || { value: blank() }, uLightsJ: tex.lightsJ || { value: blank() },
    uTile: { value: tileTex || blank() }, uTileOn: { value: tileTex ? 1 : 0 }, uWash: { value: still ? 1 : 0 },
    uGround: { value: new THREE.Vector4(0, 1, 1, 0) }, uLandT: { value: blankT }, uShoreT: { value: blankT }, uDepthT: { value: blankT },
    cCream: { value: lin3(sheet.ink?.[0] ?? CREAM) }, cGold: { value: lin3(sheet.leaf ?? GOLD) },
    uDive: { value: new THREE.Vector4(0, 0, 0, 0) },
    uGlowW: { value: tex.lightsW?.value ?? blankT }, uK: { value: 1 }, uFront: { value: globe.U.uFront?.value?.isVector4 ? globe.U.uFront.value : new THREE.Vector4(0, 0, 0, -1) }, uPart: { value: 0 }, uFuji: { value: 0 }, uFlow: { value: FLOW_STILL }, uSeasonT: { value: blankT }, uSideT: { value: blankT }, uSeason: { value: 0 },
    uCalm: { value: Array.from({ length: CALM }, () => new THREE.Vector4()) }, uCalmK: { value: new Float32Array(CALM) }, uCalmN: { value: 0 },
    uDiveJ: { value: new THREE.Vector4(0, 0, 0, 0) }, uDiveLand: { value: new THREE.Vector3() }, uDiveSea: { value: new THREE.Vector3() },
    uDiveAir: { value: new THREE.Vector3() }, uDiveSun: { value: new THREE.Vector4(0, 0, 1, 0) },
  };
  const U = {
    ...P, uCall: { value: 0 }, uInk: { value: 1 }, uClock: { value: still ? 1e4 : 0 }, uPeaks: { value: 1 }, uSealOn: { value: SLIPS[hand] && (landTexture || sheet.mark) ? 0 : 1 },
    cSeal: { value: lin3(SEAL) }, cRoad: { value: lin3((landTexture && SLIPS[hand]?.marks?.[0]) || sheet.road || ROAD) }, uRoadL: { value: new THREE.Vector3(-1, -1, -1) }, uAirL: { value: new THREE.Vector3(-1, -1, -1) },
  };
  const rows = [[], []];
  for (let i = 0; i < built.count; i++) { const o = i * FLOATS, st = built.inst[o + 14]; if (sheet.mark && st === STYLE.compass) continue;    rows[st === STYLE.seal || (st === STYLE.dab && built.inst[o + 18] === 1) ? 1 : 0].push(o); }
  const marks = rows.map(r => { const a = new Float32Array(r.length * FLOATS); r.forEach((o, i) => a.set(built.inst.subarray(o, o + FLOATS), i * FLOATS)); return a; });
  const markGeometry = inst => {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0], 3));
  g.setIndex([0, 2, 1, 1, 2, 3]);
  const ib = new THREE.InstancedInterleavedBuffer(inst, FLOATS);
  g.setAttribute('aA', new THREE.InterleavedBufferAttribute(ib, 3, 0));
  g.setAttribute('aB', new THREE.InterleavedBufferAttribute(ib, 3, 3));
  g.setAttribute('aO', new THREE.InterleavedBufferAttribute(ib, 4, 6));
  g.setAttribute('aS', new THREE.InterleavedBufferAttribute(ib, 4, 10));
  g.setAttribute('aT', new THREE.InterleavedBufferAttribute(ib, 3, 14));
  g.setAttribute('aW', new THREE.InterleavedBufferAttribute(ib, 3, 17));
  g.setAttribute('aX', new THREE.InterleavedBufferAttribute(ib, 4, 20));
  g.instanceCount = inst.length / FLOATS;
  return g;
  };
  const g = markGeometry(marks[0]), gStay = markGeometry(marks[1]);
  const own = landTexture && SLIPS[hand]?.marks;
  const markMaterial = stays => new THREE.ShaderMaterial({
    uniforms: stays && own ? { ...U, cCream: { value: lin3(own[1]) } } : U, defines: stays ? { STAYS: 1 } : {},
    vertexShader: `
      attribute vec3 aA, aB, aT, aW; attribute vec4 aO, aS, aX;
      uniform vec2 uRes; uniform float uDpr, uClock, uK, uPeaks; uniform vec3 uSun;
      varying vec2 vL; varying float vLen; varying vec4 vS; varying vec3 vT; varying vec3 vW; varying float vSide, vLand; varying vec4 vX; varying vec2 vSun;
      varying float vPlate;
      ${GLSL_BOX}
      uniform vec4 uLens;
      ${GLSL_ROUND}
      float faces(vec3 p){ vec3 o = ringOf((modelMatrix * vec4(p, 1.0)).xyz); return o.z > 1.0 ? 0.0 : smoothstep(0.0, 0.2, facing(length(o.xy))); }
      /* the mountains of far neighbours are drawn as far off as the plain camera had them, and no further: at the ring they would be a scatter of dashes */
      float plainly(vec3 p){ vec3 w = normalize((modelMatrix * vec4(p, 1.0)).xyz); float y = uRound.x * length(w.xy) / max(1.0 + w.z, 1e-6); return y >= 1.0 ? 0.0 : smoothstep(0.0, 0.2, facing(2.0 * y / (1.0 + y * y))); }
      vec2 stands(vec3 p){ return onScreen((modelMatrix * vec4(p, 1.0)).xyz) / uRes * 2.0 - 1.0; }   // clip units
      void main(){
        float st = aT.x; int sty = int(st + 0.5);
        vec4 ca = projectionMatrix * modelViewMatrix * vec4(aA, 1.0), cb = projectionMatrix * modelViewMatrix * vec4(aB, 1.0);
        vec2 hv = uRes * 0.5 / (uDpr * uK);                // map px per clip unit: every width and mark scales with uK
        vec2 sa = stands(aA) * hv, sb = stands(aB) * hv, pa, pb, p;
        bool geo = sty == 0 || sty == 2 || sty == 7 || sty == 9 || sty == 10;
        float prog = clamp((uClock - aT.y) / max(aT.z, 1e-3), 0.0, 1.0);
        vS = aS; vW = aW; vX = aX; vLand = sign(aW.z); vSide = 0.0; vSun = vec2(-1.0, 1.0);
        { vec3 pp = normalize(geo && position.x > 0.5 ? aB : aA);   // JP1: inside the plate's region (feathered as the paper)
          float plon = degrees(atan(pp.z, -pp.x)) - 180.0; if (plon < -180.0) plon += 360.0;
          vPlate = boxIn(degrees(asin(clamp(pp.y, -1.0, 1.0))), plon); }
        if (sty == 8) {
          /* a peak standing on the ball. A picture map stands its peaks up toward the map's north; on a ball seen from
             above that is the projected north, and toward the limb, where the ground is seen from the side, a peak
             stands out from the ball along its normal (it turns to the normal's direction there, by the shorter way).
             Seen from above it is shorter (PEAK_ABOVE of its height), from the side its full height; smaller as it
             lies further from the eye. Both directions are taken across the line of sight (the part toward the eye
             would only push a mark out from the view's centre, as a wide lens leans every tower outward). */
          vec3 nO = normalize(aA), nth = vec3(0.0, 1.0, 0.0) - nO * nO.y;
          nth = dot(nth, nth) > 1e-8 ? normalize(nth) : vec3(1.0, 0.0, 0.0);
          vec3 wA = (modelMatrix * vec4(aA, 1.0)).xyz, toCam = cameraPosition - wA;
          float dist = length(toCam); vec3 vd = toCam / dist;
          vec3 nW = normalize(mat3(modelMatrix) * nO), tW = normalize(mat3(modelMatrix) * nth);
          float cn = dot(nW, vd), side = sqrt(max(0.0, 1.0 - cn * cn));
          vec2 s0 = ca.xy / ca.w * hv;                       // (which way they lean, by the plain camera)
          vec4 cN = projectionMatrix * viewMatrix * vec4(wA + (tW - dot(tW, vd) * vd) * 0.003, 1.0);
          vec4 cR = projectionMatrix * viewMatrix * vec4(wA + (nW - cn * vd) * 0.003, 1.0);
          vec2 sN = cN.xy / cN.w * hv - s0, sR = cR.xy / cR.w * hv - s0;
          float aN = atan(sN.y, sN.x), aR = dot(sR, sR) > 1e-12 ? atan(sR.y, sR.x) : aN;
          float dA = mod(aR - aN + 3.14159265, 6.2831853) - 3.14159265;
          float ang = aN + dA * smoothstep(${PEAK_TURN[0].toFixed(2)}, ${PEAK_TURN[1].toFixed(2)}, side);
          vec2 up = vec2(cos(ang), sin(ang)), nr = vec2(-up.y, up.x);
          float dk = clamp(pow((length(cameraPosition) - 1.0) / dist, 0.55), 0.38, 1.0);
          float grow = prog * prog * (3.0 - 2.0 * prog);
          float H = aO.y * dk * mix(${PEAK_ABOVE.toFixed(2)}, 1.0, pow(side, 6.0)) * grow, hw = aO.x * dk, mg = 1.5;
          float along = position.x > 0.5 ? H + mg : -mg, acr = position.y * (hw * 1.25 + mg);
          p = sa + up * along + nr * acr;
          vL = vec2(along, acr); vLen = H; vW = vec3(hw, aW.x, H);
          /* LV1d: the real sun lights one flank: its direction across the line of sight, on screen, against the mark's
             across axis (+: the nr side); by night (the ground's own sun angle) both flanks fall to the shade */
          vec3 sx = uSun - dot(uSun, vd) * vd;
          vec4 cS = projectionMatrix * viewMatrix * vec4(wA + sx * 0.003, 1.0);
          vec2 sS = cS.xy / cS.w * hv - s0;
          float ls = dot(sS, nr) / max(length(sS), 1e-6);
          vSun = vec2(abs(ls) > 0.12 ? sign(ls) : -1.0, smoothstep(-0.12, 0.3, dot(nW, uSun)));
        } else if (sty == 11) {
          /* LV1d: the compass rose, lying flat on the ball: its corners on the tangent plane (aB east, aO north, object
             units), so it turns and foreshortens with the Earth */
          vec2 q = vec2(position.x * 2.0 - 1.0, position.y) * 1.25;
          p = stands(aA + aB * q.x + aO.xyz * q.y) * hv;
          vL = q; vLen = 1.0;
        } else {
          if (geo) { pa = sa; pb = sb; }
          else if (sty == 3) {                                 // a station's tick: across the road, on screen
            vec2 dd = sb - sa; vec2 dr = dot(dd, dd) > 1e-8 ? normalize(dd) : vec2(1.0, 0.0);
            vec2 nr = vec2(-dr.y, dr.x); pa = sa - nr * aW.x; pb = sa + nr * aW.x;
          }
          else { pa = sa + aO.xy; pb = sa + aO.zw; }
          vec2 d = pb - pa; float L = length(d);
          vec2 dir = L > 1e-4 ? d / L : vec2(1.0, 0.0), nrm = vec2(-dir.y, dir.x);
          float R = abs(aW.z);
          float along = position.x > 0.5 ? L + R : -R;
          p = pa + dir * along + nrm * position.y * R;
          vL = vec2(along, position.y * R); vLen = L;
          // the heavy side: toward the lower right on screen (y up), where a loaded brush's belly lies
          vSide = dot(nrm, normalize(vec2(0.62, -0.78)));
        }
        float face = geo && position.x > 0.5 ? faces(aB) : faces(aA); if (sty == 8 || sty == 9) face = min(face, plainly(aA));
        vT = vec3(st, prog, face);
        vec4 c = geo && position.x > 0.5 ? cb : ca;
        bool off = face < 0.002 || prog <= 0.0 || ((sty == 8 || sty == 9 || sty == 11) && uPeaks < 0.5);
        gl_Position = off ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(p / hv * c.w, c.z, c.w);
      }`,
    fragmentShader: words(GLSL) + GLSL_NOISE + (stays ? 'uniform vec3 cCream, cGold; uniform vec4 uGround;' : glslPaper('light', sheet)) + `
      uniform vec3 cSeal, cRoad, uRoadL, uAirL; uniform float uFlow, uInk, uCall, uSealOn;
      varying vec2 vL; varying float vLen; varying vec4 vS; varying vec3 vT; varying vec3 vW; varying float vSide, vLand; varying vec4 vX; varying vec2 vSun;
      varying float vPlate;
      void main(){
        float st = vT.x, prog = vT.y; int sty = int(st + 0.5);
        vec2 fwL = fwidth(vL);                           // (taken before any branch: the compass's pixel)
        float along = vL.x, across = vL.y;
        float t = clamp(along / max(vLen, 1e-4), 0.0, 1.0);
        float s = mix(vS.x, vS.y, t);                    // where along the stroke (0..1)
        float len = abs(vS.z), seed = vS.w;
        float sd = s * len;                              // degrees along the stroke
        float dist = along < 0.0 ? length(vL) : (along > vLen ? length(vec2(along - vLen, across)) : abs(across));
        vec3 col = vX.w > 0.5 ? cRoad : cCream; float k = 0.0;
        if (sty == 5) {                                  // the seal: a rounded square, its red a little uneven as a stamp's is
          col = cSeal * (1.0 + 0.55 * uCall); if (uSealOn < 0.5) discard;   // brighter while it is pointed at (japan-tokyo.mjs); in a hand the seal is a carved one (dressNames)
          float hs = vW.x, rc = hs * 0.24;
          vec2 q = abs(vL) - vec2(hs - rc);
          float sdf = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - rc;
          k = 1.0 - smoothstep(-0.5, 0.5, sdf);
          float frame = smoothstep(-hs * 0.24, -hs * 0.19, sdf) * (1.0 - smoothstep(-hs * 0.13, -hs * 0.08, sdf));   // a carved line inside its edge
          k *= 1.0 - 0.8 * frame;
          k *= 0.78 + 0.22 * vn2(vL * 0.7 + seed);
          k *= 1.0 - 0.35 * smoothstep(0.55, 0.8, vn2(vL * 0.35 + seed * 2.0));   // where the stamp took less ink
        } else if (sty == 3) {                           // a station's tick
          k = (1.0 - smoothstep(0.05, 0.75, dist)) * 0.7;
        } else if (sty == 11) {
          /* LV1d: the compass rose in thin gold: a ring, the four long points and four short ones in outline, each
             point's one half filled faintly as an old chart's rose is, and a small mark beyond north */
          col = cGold;
          vec2 q = vL; float px = max(max(fwL.x, fwL.y), 1e-4);    // q's units per device-ish px
          float r = length(q);
          float ringL = 1.0 - smoothstep(0.35, 1.0, abs(r - 0.62) / px);
          float ringL2 = (1.0 - smoothstep(0.35, 1.0, abs(r - 0.69) / px)) * 0.5;
          float line = max(ringL * 0.8, ringL2), fill = 0.0;
          for (int i = 0; i < 2; i++) {
            float ca = i == 0 ? 1.0 : 0.70710678, sa2 = i == 0 ? 0.0 : 0.70710678;
            vec2 u = mat2(ca, -sa2, sa2, ca) * q;                   // the long cross, then the short one at 45 degrees
            float R = i == 0 ? 1.0 : 0.52, b = i == 0 ? 0.15 : 0.1;
            for (int j = 0; j < 2; j++) {
              vec2 v = j == 0 ? u : vec2(u.y, -u.x);
              float f = abs(v.x) / b + abs(v.y) / R;
              float d = (f - 1.0) / length(vec2(1.0 / b, 1.0 / R));
              line = max(line, (1.0 - smoothstep(0.35, 1.0, abs(d) / px)) * (i == 0 ? 1.0 : 0.75));
              fill = max(fill, (1.0 - smoothstep(-0.5, 0.5, d / px)) * step(0.0, v.x * sign(v.y + 1e-5)) * (i == 0 ? 0.32 : 0.22));
            }
          }
          float nMark = 1.0 - smoothstep(0.03, 0.03 + px, length(q - vec2(0.0, 1.13)));
          k = max(max(line * 0.62, fill), nMark * 0.6) * (1.0 - smoothstep(1.16, 1.24, r)) * prog;
          k *= (0.85 + 0.15 * vn2(q * 9.0 + seed)) * 0.75;   // LV1d review: a quarter dimmer
        } else if (sty == 8 && vW.y > 0.5) {
          /* Fuji: wider, its flanks curving in to a flat top, with a pale cap; the face toward the real sun washed pale */
          float hw = vW.x, H = max(vW.z, 0.3), y = along, x = across;
          float ty = clamp(y / H, 0.0, 1.0);
          float xx = x - (h1(seed) - 0.5) * 0.35 * hw * ty;
          float hx = hw * (0.12 + 0.88 * pow(1.0 - ty, 1.8));
          float dd = (abs(xx) - hx) * 0.7;
          float inY = step(-0.3, y) * (1.0 - smoothstep(H - 0.3, H + 0.4, y));
          float inside = (1.0 - smoothstep(-0.45, 0.45, dd)) * inY;
          float foot = smoothstep(0.0, 0.3, ty + 0.04);
          float lit = 1.0 - smoothstep(-0.5, 0.5, -vSun.x * xx);
          float face = inside * mix(0.16, mix(0.22, 0.5, vSun.y), lit) * foot;
          float w = mix(0.75, 0.42, ty);
          float lineW = (1.0 - smoothstep(w - 0.45, w + 0.45, abs(dd))) * inY * foot * (xx * vSun.x > 0.0 ? 1.0 : 0.55);
          float top = (1.0 - smoothstep(-0.4, 0.4, abs(y - H) - 0.25)) * step(abs(xx), hw * 0.13);
          k = max(max(face, lineW * 0.95), top * 0.9);
          float capAt = 0.6 + 0.07 * sin(xx * 1.9 + seed);
          k = max(k, inside * smoothstep(capAt - 0.04, capAt + 0.04, ty) * 0.9);
          k *= 0.82 + 0.18 * vn2(vec2(x * 0.9, y * 0.6) + seed);
          k *= vX.x;
        } else if (sty == 8) {
          /* LV1d: a peak as two strokes of the brush, as an ink painter draws a hill: the brush lands at the summit and
             runs down each flank, the two flanks uneven (each its own spread and curve, the summit off centre). The
             flank toward the real sun is the firm stroke, its face washed pale with the brush's dry tooth; the other is
             a lighter, shorter stroke over a face left nearly bare, with a few dry streaks. Each stroke thins and breaks
             up toward the foot (the ragged dry edge), and the foot dissolves into the paper. */
          float hw = vW.x, H = max(vW.z, 0.3), y = along, x = across;
          float ty = clamp(y / H, 0.0, 1.0);
          float sx = (h1(seed) - 0.5) * 0.25 * hw;                    // the summit off centre
          float sp0 = 0.8 + 0.4 * h1(seed + 1.0), sp1 = 0.8 + 0.4 * h1(seed + 2.0);   // each flank's spread
          float cu0 = 0.75 + 0.6 * h1(seed + 3.0), cu1 = 0.75 + 0.6 * h1(seed + 4.0);  // each flank's curve
          float wob = (vn(ty * 4.0 + seed) - 0.5) * 0.12 * hw;
          float xl = sx - hw * sp0 * pow(1.0 - ty, cu0) + wob, xr = sx + hw * sp1 * pow(1.0 - ty, cu1) + wob;
          float sinT = H / sqrt(H * H + hw * hw);
          float dl = (xl - x) * sinT, dr = (x - xr) * sinT;            // + outside each flank (css px)
          float inY = step(-0.3, y) * (1.0 - smoothstep(H - 0.2, H + 0.5, y));
          float inside = (1.0 - smoothstep(-0.45, 0.45, max(dl, dr))) * inY;
          float foot = smoothstep(0.0, 0.32, ty + 0.03);
          bool litR = vSun.x > 0.0;                                     // the sun's side: the + (right) flank or the left
          float dLit = litR ? dr : dl, dSh = litR ? dl : dr;
          float g = vn2(vec2(y * 1.3 + seed, x * 0.35)) * 0.7 + vn2(vec2(y * 3.1, x * 1.1 + seed)) * 0.3;   // the dry tooth, along the strokes
          // the firm stroke down the lit flank: full at the summit, thinning and breaking up toward the foot
          float wl = mix(0.45, 1.0, ty);
          float sL = (1.0 - smoothstep(wl - 0.45, wl + 0.45, abs(dLit + wl * 0.35))) * inY;
          sL *= smoothstep(0.55 * pow(1.0 - ty, 2.0) - 0.07, 0.55 * pow(1.0 - ty, 2.0) + 0.07, g);
          // the light stroke down the shaded flank: thinner, lifting off before the foot
          float ws = mix(0.3, 0.6, ty);
          float sS2 = (1.0 - smoothstep(ws - 0.45, ws + 0.45, abs(dSh + ws * 0.3))) * inY * smoothstep(0.1, 0.3, ty);
          sS2 *= smoothstep(0.35 + 0.3 * (1.0 - ty) - 0.07, 0.42 + 0.3 * (1.0 - ty), g);
          /* the faces: no hard line between them. The lit face is a dry wash laid in from its flank stroke, fading toward
             the far flank (less by night); the shaded face a faint wash and a few dry streaks */
          float span = max(xr - xl, 0.5);
          float fromLit = clamp((litR ? xr - x : x - xl) / span, 0.0, 1.0);   // 0 at the lit flank .. 1 at the other
          float wash = inside * mix(0.16, 0.46, vSun.y) * (1.0 - smoothstep(0.1, 0.75, fromLit)) * smoothstep(0.15, 0.55, g + 0.15 * ty) * foot;
          wash = max(wash, inside * 0.07 * foot);
          float streak = inside * smoothstep(0.45, 0.8, fromLit) * 0.15 * smoothstep(0.62, 0.8, vn2(vec2(x * 0.9 + seed, y * 0.22))) * foot;
          k = max(max(sL * mix(0.7, 0.95, vSun.y), sS2 * 0.72) * foot, max(wash, streak));
          k *= vX.x;
        } else if (sty == 7) {
          /* a mist band of a folding screen (suyari-gasumi) over the open sea (none today: MIST is empty) */
          col = cGold;
          float pxDeg = vLen / max((vS.y - vS.x) * len, 1e-5);
          float bandPx = len * pxDeg, x = s * bandPx;
          float endIn = min(x, bandPx - x);
          float hw = ${MIST_HW.toFixed(1)} * (0.85 + 0.25 * vn(x / 46.0 + seed));
          float endK = smoothstep(0.0, 26.0, endIn);
          float hwE = hw * (0.45 + 0.55 * endK);
          float body = (1.0 - smoothstep(hwE * 0.78, hwE, abs(across + 0.6 * (vn(x / 60.0 + seed * 2.0) - 0.5)))) * endK;
          k = ${MIST_K.toFixed(3)} * body * (0.8 + 0.2 * vn(x / 19.0 + seed * 3.0));
          if (along < 0.0 || along > vLen) k = 0.0;
        } else if (sty == 1) {                           // a dab (an islet, a station): a blot, uneven at its rim
          float ang = atan(vL.y, vL.x);
          float r = vW.x * (0.85 + 0.3 * vn(ang * 1.6 + seed));
          k = (1.0 - smoothstep(r - 0.5, r + 0.5, length(vL))) * 0.95 * vX.x;
        } else {
          float pr = 0.72 * vn(sd * 0.3 + seed) + 0.28 * vn(sd * 0.95 + seed * 1.3);   // the brush's pressure
          float hw, a = 0.97, dry, side = 0.0;
          if (sty == 0) {                                // the coast: the neighbours' a lighter, thinner brush
            float nib = mix(vW.x, vW.y, t);
            float body = 0.25 + 0.75 * smoothstep(0.12, 0.88, pr);
            float pool = 1.0 + 0.45 * exp(-s * 16.0) + 0.2 * exp(-(1.0 - s) * 40.0);
            float lift = mix(0.05, 1.0, smoothstep(0.0, 0.2, 1.0 - s));
            float land = smoothstep(0.0, 0.02, s) * 0.5 + 0.5;
            hw = max(0.28, 2.9 * body * nib * pool * lift * land * mix(0.5, 1.0, vX.x));
            side = vSide;
            dry = 0.03 + 0.5 * pow(s, 1.6) * pow(1.0 - pr, 1.5) + 0.12 * (1.0 - vX.x);
            a = 0.97 * vX.x;
          } else if (sty == 2) {                         // a trunk line: thin and even, red-brown
            hw = 0.5 * mix(0.9, 1.1, pr); a = 0.9; dry = 0.04;
          } else if (sty == 10) {
            /* LV1d: a current: a long, fine, flowing line, its strength coming and going in long swells that drift
               along it with the water (uFlow: the drift's clock, s; vW.y the line's speed, degrees a second; it stands still under reduced motion), its ends tapering */
            float fl = sd - uFlow * vW.y;
            float sw = vn(fl * 0.55 + seed) * 0.65 + vn(fl * 1.7 + seed * 2.3) * 0.35;
            hw = mix(0.28, 0.62, smoothstep(0.3, 0.8, sw)) * (0.6 + 0.4 * smoothstep(0.0, 0.15, min(s, 1.0 - s)));
            a = ${CURRENT_K.toFixed(3)} * smoothstep(0.44, 0.68, sw) * smoothstep(0.0, 0.1, s) * smoothstep(0.0, 0.14, 1.0 - s) * vW.x;
            dry = 0.12;
          } else {                                       // an air route: a faint dashed line off the ball
            hw = 0.36; dry = 0.0;
            float pxDeg = vLen / max((vS.y - vS.x) * len, 1e-5);
            a = 0.36 * smoothstep(0.3, 0.42, fract(sd * pxDeg / 7.0)) * smoothstep(0.0, 0.08, s) * smoothstep(0.0, 0.08, 1.0 - s);
          }
          float u = across * sign(side + 1e-4);          // + toward the heavy side
          float hs = abs(side);
          float hwH = hw * (1.0 + 0.22 * hs), hwL = hw * (1.0 - 0.3 * hs) * (1.0 + 0.3 * (vn(sd * 6.0 + seed * 3.1) - 0.5));
          float centre = (hwH - hwL) * 0.5;
          float hh = 0.5 * (hwH + hwL), off = u - centre;
          float edge = along < 0.0 || along > vLen ? dist - hh : abs(off) - hh;
          k = (1.0 - smoothstep(-0.5, 0.5, edge)) * a;
          float toLight = clamp(-off / max(hh, 0.3), 0.0, 1.0) * hs;
          float grain = vn2(vec2(sd * 3.0 + seed, across * 1.3 + seed * 0.37)) * 0.75 + vn2(vec2(sd * 11.0, across * 2.6)) * 0.25;
          float thr = dry + 0.45 * toLight * toLight;
          k *= smoothstep(thr - 0.06, thr + 0.06, grain);
          k *= mix(0.8, 1.0, clamp(0.5 + off / max(hh, 0.3), 0.0, 1.0));
          if (sty == 0 && along >= 0.0 && along <= vLen) {   // the wash bleeds a little stronger just inside the coast
            float uL = across * vLand - hh;
            k = max(k, 0.075 * vX.x * smoothstep(-0.3, 0.8, uL) * exp(-max(uL, 0.0) / 3.5));
          }
          if (sty == 2 || sty == 9) {                    // the line's travelling light
            float id = vX.y;
            float Lp = id < 0.5 ? uRoadL.x : (id < 1.5 ? uRoadL.y : (id < 2.5 ? uRoadL.z : (id < 3.5 ? uAirL.x : (id < 4.5 ? uAirL.y : uAirL.z))));
            if (Lp >= 0.0) {
              float gR = mix(vW.x, vW.y, t);
              float pxPerDeg = vLen / max((vS.y - vS.x) * len, 1e-5);
              float ap = (gR - Lp) * vX.z * pxPerDeg;
              float glow = exp(-(ap * ap + across * across) / (sty == 2 ? 7.0 : 5.0)) * (sty == 2 ? 1.0 : 0.8);
              col = mix(col, cCream, clamp(glow * 1.5, 0.0, 1.0));
              k = max(k, glow);
            }
          }
        }
        if (sty != 11) k *= prog >= 1.0 ? 1.0 : 1.0 - smoothstep(prog - 0.015, prog, s);   // the draw-in's moving tip (the compass fades in)
        k *= vT.z;                                                                  // (the ink keeps its strength by night: the paper carries the night)
        /* the ground has the coast and the islets, its own mountains and its sea: those marks give way as it comes in (the stations' dabs, vW.y 1, stay) */
        if (sty == 0 || (sty == 1 && vW.y < 0.5)) k *= 1.0 - uGround.x * vPlate;
        if (sty == 7 || sty == 8 || sty == 10 || sty == 11) k *= 1.0 - uGround.x;
        k *= uInk;                                                                  // T7 dive: the marks give way as the view comes down
        if (k < 0.004) discard;
        #ifdef STAYS
        float a = clamp(k * mapK(), 0.0, 1.0); gl_FragColor = vec4(toSRGB(col) * a, a);
        #else
        // over the paper: the Max blend then keeps the strongest mark where two overlap, never their sum
        gl_FragColor = vec4(mix(paperUnder(), toSRGB(col), clamp(k * mapK(), 0.0, 1.0)), 1.0);
        #endif
      }`,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending,
    ...(stays ? { blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } : { blendEquation: THREE.MaxEquation }),
  });
  const mesh = new THREE.Mesh(g, markMaterial(false)), staying = new THREE.Mesh(gStay, markMaterial(true));
  staying.frustumCulled = false; staying.renderOrder = 6.2; staying.matrixAutoUpdate = false; staying.matrixWorldAutoUpdate = false; mesh.add(staying);
  mesh.frustumCulled = false; mesh.renderOrder = 6;
  mesh.matrixAutoUpdate = false; mesh.matrixWorldAutoUpdate = false;
  mesh.visible = false;
  const ball = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: P, defines: landTexture ? { GROUND: 1 } : {},
    vertexShader: `uniform vec4 uLens; uniform vec2 uRes; void main(){ gl_Position = vec4((uLens.xy + position.xy * (uLens.z + 2.0)) / uRes * 2.0 - 1.0, 0.0, 1.0); }`,
    fragmentShader: words(GLSL) + GLSL_NOISE + glslPaper(landTexture ? hand : 'light', sheet) + `
      void main(){
        float m = paperMask();
        if (m < 0.004) discard;
        vec3 c = paperLines(paperBase());
        gl_FragColor = vec4(c * m, m);
      }`,
    transparent: true, depthWrite: false, depthTest: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  }));
  ball.frustumCulled = false; ball.renderOrder = 1.5;
  mesh.add(ball);
  const moving = landTexture ? drawTraffic(THREE, { U, GLSL, phone: detail === 'phone', still, look: RAILS[hand] }) : null; if (moving) mesh.add(moving.mesh);
  const SEA = onBall(38, 134), sunO = new THREE.Vector3(), nowIs = { hour: 12, day: 0, night: 0, seed: 0 };
  let ahead = 0, yearOn = false, yearK = 0; const then = () => momentAt(now(), ahead), sunNow = [0, 0, 0], sunThen = [0, 0, 0], turnBack = new THREE.Matrix3();
  function lightOfYear(dt) {
    yearK = still ? (ahead ? 1 : 0) : glide(yearK, dt, yearOn, bound);
    const S = P.uSun.value.copy(globe.U.uSun.value); if (!ahead && !yearK) return;
    sunO.copy(S).applyMatrix3(P.uObjRot.value).toArray(sunNow); S.fromArray(sunAt(sunNow, ahead, yearK, now(), sunThen)).applyMatrix3(turnBack.copy(P.uObjRot.value).transpose()).normalize();
  }
  function runTraffic(dt) {
    moving.mesh.visible = P.uGround.value.x > 0.002 && U.uInk.value > 0.004; if (!moving.mesh.visible) return;
    sunO.copy(P.uSun.value).applyMatrix3(P.uObjRot.value); const lon = Math.atan2(sunO.z, -sunO.x) / DEG - 180, up = SEA[0] * sunO.x + SEA[1] * sunO.y + SEA[2] * sunO.z;
    nowIs.hour = ((12 + (135 - lon) / 15) % 24 + 24) % 24; nowIs.day = (dayIn(then()) + 58.5) % 365.25; nowIs.seed = Math.floor(dayIn(now()) + 58.5); nowIs.night = 1 - smooth(-0.06, 0.10, up);
    moving.update(dt, nowIs, bound);
  }
  const front = globe.U.uFront?.value?.isVector4 ? P.uFront.value : null, frontW = new THREE.Vector3(), frontP = { x: 0, y: 0 };
  const waits = Boolean(front) && landTexture && !still, change = { k: waits ? 0 : 1, late: 1, waited: 0, ready: false, run: 0, on: false }; let asked = 0, toTokyo = false, landWait = WAIT_S;
  const shareOut = () => { U.uFade.value = change.late < 1 ? asked : asked * change.k; mesh.visible = U.uFade.value > 0.002 || P.uFront.value.z > 0; };
  const rule = [1, 2, 1], stood = { x: 0, y: 0, e: 0 };
  function put(w, out) { const L = globe.layout, l = Math.hypot(w.x, w.y, w.z) || 1; ringOf(w.x / l, w.y / l, w.z / l, rule, stood); out.x = L.cx + stood.x * L.r; out.y = L.cy - stood.y * L.r; return out; }
  function rounding() { const L = globe.layout, d = P.uDive.value, z = L?.r > 0 ? globe.U.uObjPx.value / (L.r * L.dpr) : 1, S = globe.round ? globe.round()[0] : scaleOf(globe.camera.position.length()), s = d.x > 0.5 ? scaleAt(d.y) : S; roundAt(z * s / S, s, rule);
    P.uRound.value.set(rule[0], rule[1], rule[2]); }
  function runFront(dt) {
    if (!front) return; const L = globe.layout, laid = L?.r > 0;
    changeMaterial(change, dt, { waits, land: landTexture && P.uGround.value.x === 1 && laid, wait: toTokyo ? 0 : landWait, asked, view: laid ? frontAt(globe.U.uObjPx.value / (L.r * L.dpr)) : 0, globe: globe.U.uFade.value });
    const run = change.run; if (!change.on) { front.set(0, 0, 0, -1); return; }
    frontW.set(...edo).normalize().applyMatrix4(globe.earth.matrixWorld); put(frontW, frontP);
    front.set((frontP.x - L.cx) / L.r, (L.cy - frontP.y) / L.r, run, Math.min(1, globe.U.uFade.value + U.uFade.value)); if (front.z > 0) mesh.visible = true;
  }
  const inks = sheet.ink?.map(lin3); function inkOfTheHour() { frontW.set(...edo).normalize().applyMatrix4(globe.earth.matrixWorld).normalize(); const s = frontW.dot(P.uSun.value); P.cCream.value.copy(inks[1]).lerp(inks[0], smooth(0.08, 0.34, s)).lerp(inks[2], 1 - smooth(-0.13, 0.03, s)); }
  const behind = (x, y) => (!front || front.w < 0 || front.z >= FRONT.reach ? 1 : smooth(0.30, 0.62, front.z - Math.hypot((x - globe.layout.cx) / globe.layout.r - front.x, (globe.layout.cy - y) / globe.layout.r - front.y)));
  const slips = landTexture || sheet.mark ? SLIPS[hand] ?? null : null;
  const onGround = (lat, lon) => { const o = [0, 0, 0]; xyz(lat, lon, o, 0, 1); return o; }, edo = [0, 0, 0]; xyz(TOKAIDO[0].lat, TOKAIDO[0].lon, edo);
  const invite = createInvite(THREE, { U, GLSL, globe, put, ground: landTexture, still, seal: slips?.seal === false ? { x: 0, y: 0, half: 8 } : slips ? { ...SEAL_PX, half: 13 } : SEAL_PX, tokyo: edo, bay: { o: onGround(BAY.lat, BAY.lon), e: onGround(BAY.lat, BAY.lon + 0.1), n: onGround(BAY.lat + 0.1, BAY.lon), step: 0.1 },
    nameBox: () => { const l = labels.find(o => o.side === 'seal'); return l?.want ? l.box : null; }, go, intent, redraw });
  mesh.add(invite.mesh); let bound = true, stands = false;
  let seasonDay = null, seasonT = 0;
  const bytes = (data, w, h, format) => { const t = new THREE.DataTexture(data, w, h, format, THREE.UnsignedByteType); Object.assign(t, { flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1 }); t.needsUpdate = true; return t; };
  function setSeason() {
    const day = Math.floor(dayIn(then())); if (day === seasonDay) return; seasonDay = day;
    const T = P.uSeasonT.value; if (T === blankT) P.uSeasonT.value = bytes(seasonTable(then()), TABLE.w, TABLE.h * 2, THREE.RGBAFormat); else { seasonTable(then(), T.image.data); T.needsUpdate = true; }
    if (slips) P.uFuji.value = fujiCap(h => seasonAt(then(), 35.36, h, 0.5).snow);
  }
  function* seasonSteps() { if (!landTexture || P.uSeason.value) return; const side = yield* sideSteps(isNeighbour); P.uSideT.value = bytes(side, SIDE.w, SIDE.h, THREE.RGFormat); yield; setSeason(); P.uSeason.value = 1; }
  let washMesh = null;
  if (!landTexture) {
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute(built.wash, 3));
    washMesh = new THREE.Mesh(wg, new THREE.ShaderMaterial({
      uniforms: P,
      vertexShader: `uniform vec4 uLens; uniform vec2 uRes; varying vec3 vO; ${GLSL_ROUND} void main(){ vO = position; gl_Position = vec4(onScreen((modelMatrix * vec4(position, 1.0)).xyz) / uRes * 2.0 - 1.0, 0.0, 1.0); }`,
      fragmentShader: words(GLSL) + GLSL_NOISE + glslPaper('light', sheet) + `
        varying vec3 vO;
        void main(){
          float g = vn2(vO.xy * 2400.0) * 0.55 + vn2(vO.yz * 2400.0 + 7.0) * 0.45;
          float cloud = vn2(vO.xz * 60.0 + 3.0) * 0.6 + vn2(vO.xy * 24.0) * 0.4;
          vec3 under = paperUnder();
          float k = ${WASH_K.toFixed(3)} * (0.5 + 0.35 * g) * (0.35 + 1.25 * cloud) * uWash * (1.0 + 2.4 * paperDay());
          gl_FragColor = vec4(mix(under, toSRGB(cCream), clamp(k, 0.0, 0.55) * mapK()), 1.0);
        }`,
      transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation,
    }));
    washMesh.frustumCulled = false; washMesh.renderOrder = 5.5; washMesh.matrixAutoUpdate = false; washMesh.matrixWorldAutoUpdate = false;
    mesh.add(washMesh);
  }
  const seasonName = SEASONS.includes(season) ? season : seasonOf(now());
  const sg = new THREE.InstancedBufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3));
  sg.setIndex([0, 1, 2, 2, 1, 3]);
  sg.setAttribute('aD', new THREE.InstancedBufferAttribute(driftSeeds(DRIFT_MAX), 4));
  sg.instanceCount = DRIFT_DESK;
  const UD = { uT: { value: still ? DRIFT_STILL_T : 0 }, uShow: { value: still ? 1 : 0 } };
  const drift = new THREE.Mesh(sg, new THREE.ShaderMaterial({
    uniforms: { uLens: globe.U.uLens, uFade: U.uFade, uExposure: globe.U.uExposure, uRes: globe.U.uRes, uDpr: globe.U.uDpr, uK: U.uK, uT: UD.uT, uShow: UD.uShow },
    defines: { SEASON: SEASONS.indexOf(seasonName) },
    vertexShader: `
      attribute vec4 aD;
      uniform vec4 uLens; uniform vec2 uRes; uniform float uDpr, uK, uT;
      varying vec2 vQ; varying float vA, vHue;
      float hh(float n){ return fract(sin(n) * 43758.5453); }
      void main(){
        float seed = aD.z, sp = aD.w, t = uT + seed * 7.0;
        vec2 v; float size, ang, flip = 1.0, sway;
        #if SEASON == 0
          v = vec2(0.55, -0.83) * sp; size = 6.5; sway = 0.05;           // petals: down and across, fluttering
          ang = seed + t * 0.55; flip = 0.3 + 0.7 * abs(cos(t * 0.8 + seed));
        #elif SEASON == 1
          v = vec2(0.0); size = 1.75; sway = 0.03; ang = 0.0;           // fireflies: hardly moving, low over the sea
        #elif SEASON == 2
          v = vec2(0.3, -0.95) * sp; size = 6.5; sway = 0.07;            // maple leaves: falling, turning slowly
          ang = seed + t * 0.35; flip = 0.45 + 0.55 * abs(cos(t * 0.5 + seed));
        #else
          v = vec2(0.08, -1.0) * sp; size = 2.2 + 0.6 * hh(seed); sway = 0.025; ang = 0.0;   // snow
        #endif
        #if SEASON == 1
          /* below the map's middle, over the sea: south of Tokyo, or under Kyushu and Shikoku (where the sky's stars are not) */
          float hx = -0.4 + (aD.x * 0.5 + 0.5), hy = aD.y * 0.5 + 0.5;
          vec2 p = vec2(hx, hx < 0.1 ? -0.62 - 0.1 * hy : -0.2 - 0.48 * hy);
        #else
          vec2 p = mod(aD.xy + v * t + 1.15, 2.3) - 1.15;                 // wraps outside the ring, never in it
        #endif
        p += sway * vec2(sin(t * 0.37 + seed), 0.6 * cos(t * 0.29 + seed * 1.7));
        float r = length(p);
        vA = 1.0 - smoothstep(0.78, 0.93, r);                             // gone before the rim
        #if SEASON == 1
          float ph = fract(t / (5.5 + 3.0 * hh(seed + 1.0)));               // each its own slow pulse: on, then dark a while
          vA *= smoothstep(0.0, 0.12, ph) * (1.0 - smoothstep(0.42, 0.6, ph));   // lit about half the time
        #endif
        vHue = hh(seed + 3.0);
        float px = size * uK * uDpr * (0.85 + 0.3 * hh(seed + 2.0));
        #if SEASON == 1
          px *= 4.0;                                                       // room for the glow
        #endif
        vQ = position.xy;
        vec2 c = position.xy * vec2(flip, 1.0) * px;
        c = mat2(cos(ang), sin(ang), -sin(ang), cos(ang)) * c;
        vec2 dev = uLens.xy + p * uLens.z + c;
        gl_Position = vA < 0.002 ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(dev / uRes * 2.0 - 1.0, 0.0, 1.0);
      }`,
    fragmentShader: GLSL + `
      uniform float uShow;
      varying vec2 vQ; varying float vA, vHue;
      void main(){
        vec2 q = vQ; float k; vec3 c;
        #if SEASON == 0
          q.x /= 0.62;                                                     // a cherry petal: an oval with its notch
          float d = length(q * vec2(1.0, 0.95) + vec2(0.0, 0.08));
          k = 1.0 - smoothstep(0.8, 1.0, d);
          k *= smoothstep(-0.05, 0.12, (0.72 + 1.3 * abs(vQ.x)) - vQ.y);
          c = mix(vec3(0.93, 0.70, 0.76), vec3(0.98, 0.88, 0.90), smoothstep(-0.8, 0.6, vQ.y));
          k *= 0.6;
        #elif SEASON == 1
          float r2 = dot(q, q);
          k = exp(-r2 * 9.0) * 1.0 + exp(-r2 * 2.6) * 0.4 * (1.0 - smoothstep(0.7, 1.0, sqrt(r2)));   // a 4 px core, a 14 px glow
          c = vec3(1.0, 0.851, 0.541);                                     // #ffd98a: warm, never a star's white
        #elif SEASON == 2
          float a = atan(q.x, q.y), r = length(q);                          // a maple leaf: five lobes, a short stem
          float lobe = pow(abs(cos(a * 2.5)), 2.2);
          float edge = (0.36 + 0.56 * lobe + 0.04 * abs(sin(a * 17.5))) * (1.0 - 0.28 * smoothstep(1.9, 2.6, abs(a))) - 0.25 * smoothstep(2.75, 3.14, abs(a));
          k = 1.0 - smoothstep(edge - 0.07, edge + 0.03, r);
          k = max(k, (1.0 - smoothstep(0.03, 0.08, abs(q.x))) * step(q.y, -0.2) * step(-0.92, q.y));   // the stem
          float vein = (1.0 - smoothstep(0.0, 0.05, abs(sin(a * 2.5)) * r)) * step(r, edge - 0.08) * step(0.08, r);
          k *= 1.0 - 0.35 * vein;
          c = mix(vec3(0.72, 0.17, 0.10), vec3(0.86, 0.46, 0.16), vHue);
          k *= 0.62;
        #else
          k = (1.0 - smoothstep(0.35, 1.0, length(q))) * 0.55;            // snow: a soft fleck
          c = vec3(0.93, 0.95, 0.98);
        #endif
        k *= vA * uShow * globeK();
        if (k < 0.004) discard;
        #if SEASON == 1
          gl_FragColor = vec4(c * k, k * 0.35);                            // a light: nearer to adding than covering
        #else
          gl_FragColor = vec4(c * k, k);
        #endif
      }`,
    transparent: true, depthWrite: false, depthTest: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  }));
  drift.frustumCulled = false; drift.renderOrder = 6.5;
  mesh.add(drift);
  let clock = still ? 1e4 : 0, drawing = false, drawn = still, draws = 0, after = 0, labelK = still ? 1 : 0, phone = false;
  const labelsRoot = document.createElement('div');
  labelsRoot.className = 'scene-map-labels';
  labelsRoot.setAttribute('aria-hidden', 'true');
  Object.assign(labelsRoot.style, { position: 'fixed', inset: '0', pointerEvents: 'none', zIndex: 'var(--z-content)', overflow: 'hidden' });
  const sceneRoot = document.getElementById('scene-root');
  (sceneRoot?.parentNode || document.body).insertBefore(labelsRoot, sceneRoot ? sceneRoot.nextSibling : null);
  const mk = (tag, css) => { const e = document.createElement(tag); Object.assign(e.style, { position: 'absolute', left: '0', top: '0', opacity: '0', visibility: 'hidden', willChange: 'transform, opacity', pointerEvents: 'none', ...css }); labelsRoot.appendChild(e); return e; };
  const labels = [...LABELS, ...((landTexture || sheet.mark) && SLIPS[hand]?.figures || []), ...NEAR_LABELS.map(l => ({ ...l, near: true }))].map(l => { const g = landTexture && !SLIPS[hand] ? GROUND_PLACES[l.name] : null; return g ? { ...l, side: g[0], place: [g[1], g[2]] } : l; }).map(L => {
    const p = ((landTexture || sheet.mark) && SLIPS[hand] ? HAND_PHONE : PHONE_PLACES)[L.name], small = p ? { side: p[0], place: [p[1], p[2]] } : null;
    const dot = L.side === 'seal' ? null : mk('span', { width: L.near ? '2px' : '3px', height: L.near ? '2px' : '3px', borderRadius: '50%', background: CREAM });
    const lead = L.side === 'seal' ? null : mk('span', { width: '1px', height: '1px', background: CREAM, transformOrigin: '0 50%' });
    const el = mk('div', {
      whiteSpace: 'nowrap', fontFamily: 'var(--font-display)', fontSize: 'var(--label-map)', lineHeight: '1', letterSpacing: '0.01em',
      fontVariantLigatures: 'none', color: CREAM,
    });
    el.dataset.mapLabel = L.name.toLowerCase();
    if (L.near) el.dataset.mapNear = '1';
    el.textContent = L.name.toLowerCase().replace(/(^|[ -])([a-z])/g, (m, a, b) => a + b.toUpperCase());
    const o = [0, 0, 0]; xyz(L.lat, L.lon, o);
    return { ...L, near: !!L.near, small, el, dot, lead, obj: new THREE.Vector3(o[0], o[1], o[2]), w: 0, h: 0, shown: false, want: false, at: { x: 0, y: 0 }, box: { x: 0, y: 0, w: 0, h: 0 }, line: null, tx: '', dtx: '', ltx: '', op: '',
      cand: { x: 0, y: 0, w: 0, h: 0 }, sealBox: [{ x: 0, y: 0, w: 0, h: 0 }, { x: 0, y: 0, w: 0, h: 0 }], lineBox: { x: 0, y: 0, a: 0, len: 0 }, opK: NaN,
      prev: { bx: NaN, by: NaN, ax: NaN, ay: NaN, lx: NaN, ly: NaN, la: NaN, ll: NaN, lOff: true } };
  });
  const wv = new THREE.Vector3(), sp = { x: 0, y: 0 }, nv = new THREE.Vector3(), cv = new THREE.Vector3();
  const sealEl = slips && slips.seal !== false ? mk('div', { color: 'var(--seal)', lineHeight: '0', transformOrigin: '50% 50%', ...(slips.sealCss ?? {}) }) : null, sealW = slips?.seal === false ? 1 : 8.5; let slipAt = '';
  if (sealEl) sealEl.innerHTML = SEALS[slips.seal ?? 'stamp'];
  if (slips?.face) for (const l of labels) { const F = slips.face; Object.assign(l.el.style, { fontFamily: F.family, letterSpacing: F.track, fontWeight: F.weight ?? '400', fontSize: l.near ? F.near ?? F.size : F.size, textTransform: 'none' }); if (F.small && !l.figure) l.el.textContent = l.name[0] + l.name.slice(1).toLowerCase(); }
  for (const l of labels) if (l.figure) { l.el.textContent = l.name; Object.assign(l.el.style, { fontFamily: 'var(--font-mono)', fontSize: 'var(--reading, 13px)', letterSpacing: '0', textTransform: 'none' }); }
  if (slips?.plain) for (const l of labels) for (const e of [l.dot, l.lead]) if (e) e.style.background = 'var(--plain)';
  let papered = null;
  function cutSlips(small) {
    if (papered === small) return; papered = small; measured = false;
    for (const l of labels) { const t = l.side === 'seal', on = !l.near && (t || !small) && !slips.plain; l.w = 0; Object.assign(l.el.style, on ? { padding: '3px 5px 2px 6px', background: t ? 'var(--title)' : 'var(--slip)', color: t ? 'var(--title-ink)' : 'var(--slip-ink)', border: slips.frame, boxShadow: slips.shadow, clipPath: slips.cut ?? 'none', textShadow: 'none' }
      : { padding: '0', background: 'none', color: t ? 'var(--title)' : 'var(--plain)', border: '0', boxShadow: 'none', clipPath: 'none', textShadow: (!l.near && slips.glow ? slips.glow.replaceAll('INK', t ? 'var(--title)' : 'var(--plain)') + ', ' : '') + '0 0 1px var(--edge), 0 0 3px var(--edge), 0 0 5px var(--edge)' }); }
  }
  const mixHex = (a, b, k) => `#${[1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')}`;
  function dressNames() {
    wv.set(...edo).normalize().applyMatrix4(globe.earth.matrixWorld).normalize(); const s = wv.dot(P.uSun.value), night = 1 - smooth(-0.13, 0.03, s), day = smooth(0.10, 0.40, s), key = `${night.toFixed(2)} ${day.toFixed(2)} ${phone}`; if (key === slipAt) return; slipAt = key;
    const at = (t, i) => mixHex(mixHex(t[1][i], t[0][i], day), t[2][i], night), S = labelsRoot.style, seal = slips.stamp ?? slips.tokyo;
    const own = (phone && slips.small) || slips.letters, bare = own ?? slips.paper; S.setProperty('--plain', at(bare, 0)); S.setProperty('--edge', slips.plain || own ? at(bare, 1) : mixHex(at(bare, 1), '#0b1c34', 0.4)); S.setProperty('--seal', at(seal, 0)); S.setProperty('--slip', at(slips.paper, 0)); S.setProperty('--slip-ink', at(slips.paper, 1)); S.setProperty('--title', at(slips.tokyo, 0)); S.setProperty('--title-ink', at(slips.tokyo, 1)); S.setProperty('--cut', at(seal, 1));
  }
  const spread = t => { const o = new THREE.Texture(t.image); Object.assign(o, { flipY: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, colorSpace: THREE.NoColorSpace }); if (t.raw) o.raw = { ...t.raw, mip: 1 }; o.needsUpdate = true; return o; };
  const PART_S = 2.6; let partT = 0;
  function partClouds(dt) { const a = U.uFade.value; if (a < 0.004) { partT = 0; return; } partT = still || !dt ? PART_S : partT + (a * P.uGround.value.x > 0.3 ? dt : 0); const t = Math.min(1, partT / PART_S); P.uPart.value = slips.part * (1 - t) ** 3; }
  const placed = [];
  const clashesPlaced = box => { for (let i = 0; i < placed.length; i++) if (boxesClash(placed[i], box)) return true; return false; };
  const NAME_S = 0.15; let boundK = 1, frameS = 0;
  let measured = false;
  const measureLabels = () => {
    let all = true;
    for (const l of labels) if (!l.w) { l.w = l.el.offsetWidth; l.h = l.el.offsetHeight; if (!l.w) all = false; }
    measured = all;
  };
  function placeLabels() {
    const ease = (v, to) => (still || !frameS ? to : v + Math.max(-frameS / NAME_S, Math.min(frameS / NAME_S, to - v)));
    boundK = ease(boundK, bound ? 1 : 0);
    const k = U.uFade.value * labelK * U.uInk.value * boundK;
    const L = globe.layout, uk = U.uK.value;
    phone = L.r < 160;
    placed.length = 0; const sealScale = phone ? 0.86 : 1; if (slips) cutSlips(phone);
    if (k >= 0.01 && !measured) measureLabels(); if (slips) dressNames();
    for (const l of labels) {
      l.want = false;
      if (k < 0.01 || (phone && l.side !== 'seal' && !l.small)) continue;
      wv.copy(l.obj).applyMatrix4(globe.earth.matrixWorld);
      if (l.near && nv.copy(wv).normalize().z < NEAR_NAMES) continue;
      put(wv, sp);
      l.at.x = sp.x; l.at.y = sp.y;
      let ok = null;
      if (l.side === 'seal') {
        for (let c = 0; c < 2; c++) {
          const box = l.sealBox[c];
          box.x = c === 0 ? sp.x + (slips ? SEAL_PX.x * uk + sealW * sealScale + 3 : (SEAL_PX.x + SEAL_PX.half + 5) * uk) : sp.x + SEAL_PX.x * uk - l.w / 2;
          box.y = c === 0 ? sp.y + SEAL_PX.y * uk - l.h / 2 : sp.y + (SEAL_PX.y + SEAL_PX.half + 4) * uk;
          box.w = l.w; box.h = l.h;
          if (!insideRing(box, L.cx, L.cy, L.r) || clashesPlaced(box)) continue;
          ok = box; break;
        }
      } else {
        const box = nameBox(phone ? l.small : l, sp.x, sp.y, uk, l.w, l.h, l.cand);
        if (insideRing(box, L.cx, L.cy, L.r, l.near ? 14 : 8) && !clashesPlaced(box)) ok = box;
      }
      if (!ok) continue;
      l.box.x = ok.x; l.box.y = ok.y; l.box.w = ok.w; l.box.h = ok.h;
      placed.push(l.box); l.want = true;
      l.line = l.side === 'seal' ? null : leaderLine(l, sp.x, sp.y, uk, l.box, l.lineBox);
    }
    for (const l of labels) {
      l.k = ease(l.k ?? 0, l.want ? 1 : 0);
      const show = l.k > 0;
      l.shown = l.want;
      const base = slips ? (l.near ? 0.80 : 0.97) : l.side === 'seal' ? LABEL_K_TOKYO + (1 - LABEL_K_TOKYO) * U.uCall.value : (l.near ? LABEL_K_NEAR : LABEL_K);
      if (sealEl && l.side === 'seal') { const sx = l.at.x + SEAL_PX.x * uk - 8.5, sy = l.at.y + SEAL_PX.y * uk - 14.5; sealEl.style.opacity = show ? String(+k.toFixed(3)) : '0'; sealEl.style.visibility = show ? 'visible' : 'hidden'; sealEl.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) scale(${(sealScale * (1 + 0.06 * U.uCall.value)).toFixed(3)}) rotate(-1.5deg)`; }
      const opK = base * k * l.k * behind(l.at.x, l.at.y);
      if (opK !== l.opK) {
        l.opK = opK;
        const op = show ? String(+opK.toFixed(3)) : '0';
        if (op !== l.op) {
          l.op = op; const vis = show ? 'visible' : 'hidden';
          l.el.style.opacity = op; l.el.style.visibility = vis;
          if (l.dot) { l.dot.style.opacity = op; l.dot.style.visibility = vis; }
          if (l.lead) { l.lead.style.opacity = show ? String(+(base * k * l.k * LEADER_K).toFixed(3)) : '0'; l.lead.style.visibility = show && l.line ? 'visible' : 'hidden'; }
        }
      }
      if (!show) continue;
      const b = l.box, P = l.prev;
      if (b.x !== P.bx || b.y !== P.by) {
        P.bx = b.x; P.by = b.y;
        const tx = `translate(${b.x.toFixed(1)}px, ${b.y.toFixed(1)}px)`;
        if (tx !== l.tx) { l.tx = tx; l.el.style.transform = tx; }
      }
      if (l.dot && (l.at.x !== P.ax || l.at.y !== P.ay)) {
        P.ax = l.at.x; P.ay = l.at.y;
        const d = `translate(${(l.at.x - (l.near ? 1 : 1.5)).toFixed(1)}px, ${(l.at.y - (l.near ? 1 : 1.5)).toFixed(1)}px)`;
        if (d !== l.dtx) { l.dtx = d; l.dot.style.transform = d; }
      }
      if (l.lead) {
        const ln = l.line;
        if (!ln || ln.x !== P.lx || ln.y !== P.ly || ln.a !== P.la || ln.len !== P.ll || P.lOff) {
          if (ln) { P.lx = ln.x; P.ly = ln.y; P.la = ln.a; P.ll = ln.len; P.lOff = false; } else P.lOff = true;
          const s = ln ? `translate(${ln.x.toFixed(1)}px, ${(ln.y - 0.5).toFixed(1)}px) rotate(${ln.a.toFixed(2)}deg) scaleX(${ln.len.toFixed(1)})` : '';
          if (s !== l.ltx) { l.ltx = s; l.lead.style.visibility = ln ? 'visible' : 'hidden'; if (ln) l.lead.style.transform = s; }
        }
      }
    }
  }
  let calmOwn = 0;
  function calmUnder(x0, y0, x1, y1, k) {
    const i = P.uCalmN.value, L = globe.layout, m = 279 / L.r; if (i >= CALM || !(k > 0.01)) return;
    P.uCalm.value[i].set(((x0 + x1) / 2 - L.cx) * m, (L.cy - (y0 + y1) / 2) * m, (x1 - x0) / 2 * m, Math.max(0, (y1 - y0) / 2 - 2) * m); P.uCalmK.value[i] = Math.min(1, k); P.uCalmN.value = i + 1;
  }
  const total = built.drawSeconds;
  const setClock = c => { U.uClock.value = c; U.uWash.value = still ? 1 : Math.min(1, Math.max(0, (c - WASH_AT) / WASH_S)); };
  setClock(clock);
  const lights = new Float32Array(LIGHTS.length).fill(-1);
  let groundT = 0, ground = null, groundSize = [0, 0];
  const groundK = () => { const t = Math.min(1, groundT); return t * t * (3 - 2 * t); };
  const groundTexture = img => {
    const t = new THREE.Texture(img);
    Object.assign(t, { format: THREE.RedFormat, flipY: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    if ('colorSpace' in t) t.colorSpace = THREE.NoColorSpace || '';
    t.needsUpdate = true;
    return t;
  };
  return {
    groundTexture, seasonSteps,
    moving: () => moving, traffic: () => (moving ? { strokes: moving.count(), of: moving.traffic.max, on: moving.mesh.visible, hour: +nowIs.hour.toFixed(2), night: +nowIs.night.toFixed(2), clock: +moving.clock().toFixed(2), share: +moving.share().toFixed(3) } : null), seasonIs: () => (P.uSeason.value ? seasonDay : null),
    setGround(tex, { size = null, shadows = true } = {}) {
      ground = tex; groundT = still || U.uFade.value < 0.01 ? 1 : 0;
      P.uLandT.value = tex.land; P.uShoreT.value = tex.shore; P.uDepthT.value = tex.depth;
      groundSize = size ?? [tex.land.image.width, tex.land.image.height]; P.uGround.value.set(groundK(), ...groundSize, shadows ? 1 : 0);
    },
    clearGround() { if (ground) for (const t of Object.values(ground)) t.dispose(); ground = null; groundT = 0; P.uGround.value.set(0, 1, 1, 0); P.uLandT.value = P.uShoreT.value = P.uDepthT.value = blankT; },
    place: put, round: () => rule.map(v => +v.toFixed(4)),
    ground: () => (ground ? { width: groundSize[0], height: groundSize[1], on: +P.uGround.value.x.toFixed(3), shadows: P.uGround.value.w > 0.5, strokes: g.instanceCount } : null),
    mesh, stats: built.stats, count: built.count, drawSeconds: total,
    setFade(a) { asked = a; shareOut(); },
    fade: () => U.uFade.value,
    landed: () => change.k, groundIs(what) { landWait = what === 'none' ? 0 : what === 'near' ? NEAR_S : WAIT_S; }, front: () => (front ? { run: +change.run.toFixed(3), on: change.on, share: +front.w.toFixed(3), late: +change.late.toFixed(3), waited: +change.waited.toFixed(2) } : null),
    setScale(r) {
      U.uK.value = Math.min(1.2, Math.max(0.55, r / REF_R)); U.uPeaks.value = r / REF_R >= PEAKS_MIN_SCALE ? 1 : 0;
      sg.instanceCount = r / REF_R >= PEAKS_MIN_SCALE ? DRIFT_DESK : DRIFT_PHONE;
    },
    scale: () => U.uK.value,
    peaks: () => U.uPeaks.value > 0.5,
    setDive(d) {
      if (!d) { P.uDive.value.set(0, 0, 0, 0); P.uDiveJ.value.set(0, 0, 0, 0); U.uInk.value = 1; UD.uShow.value = labelK; return; }
      P.uDive.value.set(1, d.h, d.tanL, d.ortho ?? 0);
      P.uDiveJ.value.set(d.join && d.join.k > 0 ? d.join.k : 0, 0.8 * Math.min(1, 1.35 * (d.ortho ?? 0)), 0, 0);
      if (d.join) { P.uDiveLand.value.fromArray(d.join.land); P.uDiveSea.value.fromArray(d.join.sea); }
      if (d.join && d.join.air) { P.uDiveAir.value.fromArray(d.join.air); P.uDiveSun.value.fromArray(d.join.sun); }
      else { P.uDiveAir.value.set(0, 0, 0); P.uDiveSun.value.set(0, 0, 1, 0); }
      U.uInk.value = d.ink;
      UD.uShow.value = labelK * d.ink;
    },
    dive: () => (P.uDive.value.x > 0.5 ? { h: P.uDive.value.y, ink: +U.uInk.value.toFixed(3) } : null),
    update(dt, pace = 1) {
      frameS = dt;
      const ew = globe.earth.matrixWorld;
      mesh.matrix.copy(ew); mesh.matrixWorld.copy(ew);
      if (washMesh) washMesh.matrixWorld.copy(ew);
      staying.matrixWorld.copy(ew); moving?.mesh.matrixWorld.copy(ew);
      g.instanceCount = P.uGround.value.x === 1 ? 0 : marks[0].length / FLOATS;
      const cam = globe.camera;
      P.uObjRot.value.setFromMatrix4(ew).transpose(); lightOfYear(dt); rounding(); runFront(dt);
      if (!drawn && !drawing) { if (P.uGround.value.x === 1) { drawn = true; clock = 1e4; } else if (U.uFade.value > 0.05) { drawing = true; draws++; } }
      if (drawing) { clock += dt * pace; if (clock >= total) { drawing = false; drawn = true; clock = 1e4; } }
      setClock(clock);
      if (sheet.ink && P.uGround.value.x < 1) inkOfTheHour();
      if (ground && groundT < 1) { groundT += dt / GROUND_IN; P.uGround.value.x = groundK(); }
      if (drawn && !still) { after += dt; labelK = Math.min(1, labelK + dt / LABEL_IN); }
      if (!still) { UD.uT.value += dt; UD.uShow.value = labelK * U.uInk.value; U.uFlow.value += dt; }
      UD.uShow.value *= 1 - P.uGround.value.x;
      for (let i = 0; i < LIGHTS.length; i++) lights[i] = drawn && !still ? lightAt(after, LIGHTS[i]) : -1;
      U.uRoadL.value.set(lights[0], lights[1], lights[2]); U.uAirL.value.set(lights[3] ?? -1, lights[4] ?? -1, lights[5] ?? -1);
      if (slips?.glowW && !P.uGlowW.value.generateMipmaps && (tex.lightsW?.value?.image?.width ?? 0) > 1) P.uGlowW.value = spread(tex.lightsW.value);
      if (slips?.part) partClouds(dt);
      if (moving) runTraffic(dt);
      if (P.uSeason.value && (seasonT += dt) > 60) { seasonT = 0; setSeason(); }
      placeLabels(); P.uCalmN.value = 0; for (const l of labels) if (l.k > 0) calmUnder(l.box.x, l.box.y, l.box.x + l.box.w, l.box.y + l.box.h, l.opK); calmOwn = P.uCalmN.value; invite.update(dt, stands && drawn);
    },
    calm(names) { P.uCalmN.value = calmOwn; names(calmUnder); },
    setHere(on, rest, tokyo = false) { bound = on; stands = rest; toTokyo = tokyo; },
    ask: on => invite.ask(on), invite: () => invite.read(),
    setYear(u) { ahead = u; if (P.uSeason.value) setSeason(); }, playing(on) { yearOn = on; }, year: () => ahead, yearLight: () => yearK,
    finish() { partT = 1e3; drawing = false; drawn = true; clock = 1e4; setClock(clock); labelK = 1; UD.uShow.value = 1; if (ground) { groundT = 1; P.uGround.value.x = 1; } if (ground || !landWait || toTokyo) change.k = change.late = 1; shareOut(); moving?.finish(); },
    progress: () => (drawn ? 1 : Math.min(1, clock / total)),
    drawing: () => drawing,
    draws: () => draws,
    light: () => lights[0],
    lights: () => LIGHTS.map((L, i) => ({ line: L.line, at: +lights[i].toFixed(4) })),
    paper: () => ({ kind: 'sphere', landTexture, tile: !!tileTex, liteWash: !!washMesh, wash: +U.uWash.value.toFixed(3) }),
    setClouds() {},
    clouds: () => ({ on: false, style: '0', glyphMeshes: 0 }),
    flow: () => U.uFlow.value,
    compassAt() {
      const o = [0, 0, 0]; xyz(COMPASS.lat, COMPASS.lon, o);
      wv.set(o[0], o[1], o[2]).applyMatrix4(globe.earth.matrixWorld);
      nv.copy(wv).normalize(); cv.copy(globe.camera.position).sub(wv).normalize();
      put(wv, sp);
      return { x: +sp.x.toFixed(1), y: +sp.y.toFixed(1), shown: mesh.visible && U.uPeaks.value > 0.5 && nv.dot(cv) > 0.05 };
    },
    season: () => seasonName,
    drifters: () => sg.instanceCount,
    driftClock: () => UD.uT.value,
    labels: () => labels.map(l => ({ name: l.name, near: l.near, shown: l.shown, box: l.shown ? [Math.round(l.box.x), Math.round(l.box.y), Math.round(l.box.w), Math.round(l.box.h)] : null, dot: l.shown ? [+l.at.x.toFixed(1), +l.at.y.toFixed(1)] : null, leader: l.shown && !!l.line })),
    labelsRoot,
  };
}
