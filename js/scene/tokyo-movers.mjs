/* T7 (the Tokyo level): what moves in the city, baked once into paths and pools and moved in the vertex
 * shader from one clock (tokyo3d.mjs draws them). Pure: no three.js, no DOM.
 *
 * - TRAINS on the surface lines (JR, the private railways, the Shinkansen, the Yurikamome and the monorail; the
 *   metros run underground and are not drawn): sets of cars 20 m long (the Shinkansen 25 m), on the real lines, at a
 *   believable pace compressed by TIME_K3 (a time-lapse, 30 times life, so that a train plainly moves at the ring's
 *   size), standing at every station (at least DWELL_MIN scene seconds). Their colour by day: the Yamanote green, the Chuo orange, the Sobu
 *   yellow, the Keihin-Tohoku sky blue, the Shinkansen white with its blue band, the rest neutral steel; by night
 *   strips of lit windows, a white head and a red tail.
 * - BOATS on the Sumida and the bay (water buses, a few ships), with a wake.
 * - THE PLANE on the central approach into Haneda (the south-wind route over Shinjuku, Shibuya and Oi), now and then.
 * - CARS on the motorways and the primary roads, both ways, as pools on the roads' straight pieces; their density by
 *   the hour (tokyo-light.mjs traffic).
 * Fewer of everything on the phone tier.
 *
 * Paths and timetables share one float texture (PATH_N wide, two rows a route: the path's points by distance, then
 * the timetable's place and strength at PATH_N moments over its period), as tokyo.mjs's own trains did. */
import { layerRuns, cumulative, pointAt, timetable, trainAt, trainPhases, stillPhase, ground, PATH_N } from './tokyo.mjs?v=2';
import { TOKYO_LINES } from './data/tokyo-map.mjs?v=1';

/** The time-lapse: everything moves TIME_K3 times faster than life (tokyo.mjs's old trains ran 30 times). */
export const TIME_K3 = 30;   // the owner, 2026-11-29: 30 times life (at 12 a train crawled about 10 px a second at the ring's size)
/** The plane keeps the gentler lapse (at 30 it crossed the ring in a few seconds); the clouds drift in real time (tokyo3d.mjs). */
export const PLANE_K3 = 12;
/** A station stop never shorter than this many scene seconds (DWELL_S / TIME_K3 would be 1 s: a stop must read as one). */
export const DWELL_MIN = 1.6;
export const TRAIN_KMH = 42, DWELL_S = 30, TERMINUS_S = 3;   // DWELL_S in life; TERMINUS_S scene seconds
export const SPACING3 = { yamanote: 2300, line: 3600, shinkansen: 12000, phone: 1.8 };   // metres between trains each way (phone: times)
export const CAR_M = 20, CAR_M_SHINKANSEN = 25;
export const CARS3 = { yamanote: 11, 'chuo-rapid': 10, 'chuo-sobu': 10, 'keihin-tohoku': 10, shinkansen: 12, monorail: 6, yurikamome: 6, other: 8 };
export const NC_MAX = 12;   // the most cars a set draws (the geometry's segments; a boat's wake uses one more)
/** Bodies by day (display rgb hex). */
export const BODY = {
  yamanote: '#86c23a', 'chuo-rapid': '#f15a22', 'chuo-sobu': '#ffd400', 'keihin-tohoku': '#00b2e5',
  shinkansen: '#f2f4f6', steel: '#b9bec4',
};
export const MOVER3 = { train: 0, boat: 1, plane: 2 };
/** A line runs on the surface (not a metro): the one-letter refs are the metros, but the Yurikamome (U) is elevated. */
export const onSurface = L => L.id === 'yurikamome' || !/^[A-Z]$/.test(L.ref || '');
const isShinkansen = L => /shinkansen/.test(L.id);
const hexRGB = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

/* The boats' routes (lon, lat): water buses on the Sumida (Asakusa to Hinode) and across the harbour (Hinode to
   Odaiba), and two ships in the bay. Checked on the ground file's water (S/tools/boat-check.mjs). */
export const BOATS = [
  { id: 'sumida', kmh: 22, n: 3, river: [[139.7985, 35.7105], [139.7690, 35.6585]] },   // the river's own line (OpenStreetMap), Azumabashi to Hamarikyu
  { id: 'harbour', kmh: 24, n: 2, pts: [[139.75918, 35.65245], [139.7665, 35.6440], [139.7700, 35.6360], [139.7745, 35.6305]] },
  { id: 'bay-a', kmh: 26, n: 1, pts: [[139.8000, 35.6280], [139.8120, 35.6120], [139.8300, 35.5980]] },
  { id: 'bay-b', kmh: 20, n: 1, pts: [[139.8150, 35.6300], [139.8250, 35.6150], [139.8450, 35.6000]] },
];
/** The stretch of a river run between the points nearest two places (both within 400 m of one run), as [x, y]. */
export function riverRoute([a, b]) {
  const A = ground(...a), B = ground(...b);
  let best = null;
  for (const pts of layerRuns('rivers')) {
    let ia = -1, ib = -1, da = 400, db = 400;
    pts.forEach((p, i) => { const d1 = Math.hypot(p[0] - A[0], p[1] - A[1]), d2 = Math.hypot(p[0] - B[0], p[1] - B[1]); if (d1 < da) { da = d1; ia = i; } if (d2 < db) { db = d2; ib = i; } });
    if (ia >= 0 && ib >= 0 && (!best || da + db < best.d)) best = { d: da + db, pts: ia <= ib ? pts.slice(ia, ib + 1) : pts.slice(ib, ia + 1).reverse() };
  }
  return best ? best.pts : [A, B];
}
/** A route kept on the water: densified to 50 m, each point off the water (the ground file's signed distance sdAt,
    metres, negative on water) moved to the nearest point at least 8 m out from the shore within 250 m, then smoothed. */
export function snapToWater(pts, sdAt) {
  if (!sdAt) return pts;
  const d = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 50);
    for (let k = 1; k <= n; k++) d.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
  }
  const fix = p => {
    const s0 = sdAt(p[0], p[1]);
    if (s0 !== null && s0 < -8) return p;
    for (let r = 10; r <= 250; r += 10) {
      let best = null, bs = -8;
      for (let k = 0; k < 24; k++) { const t = (k / 24) * 2 * Math.PI, x = p[0] + Math.cos(t) * r, y = p[1] + Math.sin(t) * r, s = sdAt(x, y); if (s !== null && s < bs) { bs = s; best = [x, y]; } }
      if (best) return best;
    }
    return p;
  };
  let q = d.map(fix);
  for (let pass = 0; pass < 3; pass++) q = q.map((p, i) => (i === 0 || i === q.length - 1 ? p : fix([(q[i - 1][0] + 2 * p[0] + q[i + 1][0]) / 4, (q[i - 1][1] + 2 * p[1] + q[i + 1][1]) / 4])));
  // the longest stretch whose every step stays on the water (a step over land splits the route)
  const wet = (a, b) => { for (let t = 0; t <= 1; t += 0.2) { const s = sdAt(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t); if (s === null || s > -2) return false; } return true; };
  let best = [0, 0], st = 0;
  for (let i = 1; i <= q.length; i++) {
    if (i === q.length || !wet(q[i - 1], q[i])) { if (i - 1 - st > best[1] - best[0]) best = [st, i - 1]; st = i; }
  }
  return best[1] > best[0] ? q.slice(best[0], best[1] + 1) : q;
}
/* The plane: the south-wind approach over central Tokyo to runway 16L (lon, lat, metres up), a flight every
   PLANE3.period scene seconds */
export const PLANE3 = { kmh: 270, period: 75, pts: [[139.6600, 35.7900, 1500], [139.6900, 35.7300, 1150], [139.7000, 35.6900, 900], [139.7130, 35.6560, 700], [139.7300, 35.6200, 460], [139.7600, 35.5850, 200], [139.7830, 35.5560, 20]] };

/** A route's two texture rows from its 3-d points (resampled by distance) and a moment function f(t, out) -> {s, a}. */
function bakeRow(pts3, period, at) {
  const p2 = pts3.map(p => [p[0], p[1]]), cum = cumulative(p2), len = cum[cum.length - 1];
  const path = new Float32Array(PATH_N * 4), time = new Float32Array(PATH_N * 4);
  for (let i = 0; i < PATH_N; i++) {
    const s = (i / (PATH_N - 1)) * len, p = pointAt(p2, cum, s);
    let k = 1; while (k < cum.length - 1 && cum[k] < s) k++;
    const t = (s - cum[k - 1]) / Math.max(1e-9, cum[k] - cum[k - 1]), z = pts3[k - 1][2] + (pts3[k][2] - pts3[k - 1][2]) * Math.min(1, Math.max(0, t));
    path.set([p[0], p[1], z, 0], 4 * i);
  }
  const o = { s: 0, a: 1 };
  for (let i = 0; i < PATH_N; i++) { at((i / PATH_N) * period, o); time.set([o.s / len, o.a, 0, 0], 4 * i); }
  return { path, time, len };
}

/** The movers on rails and water and in the air: { rows, tex, texRows, inst (Float32Array, INST_FLOATS each), stats }.
    A generator (it yields after each line) so the level can build it in slices. */
export const INST_FLOATS = 16;
export function* buildMovers3({ phone = false, sdAt = null } = {}) {
  const lineRuns = layerRuns('lines');
  const rows = [], inst = [], stats = { trains: 0, boats: 0, planes: 0, lines: 0, cars: 0 };
  const speed = (TRAIN_KMH / 3.6) * TIME_K3, dwell = Math.max(DWELL_MIN, DWELL_S / TIME_K3);
  let hseed = 7;
  const hash = () => { hseed = (hseed * 16807) % 2147483647; return hseed / 2147483647; };
  for (const L of TOKYO_LINES) {
    yield L.id;
    if (!onSurface(L)) continue;
    const kind = L.id === 'yamanote' ? 'yamanote' : isShinkansen(L) ? 'shinkansen' : 'line';
    const body = hexRGB(BODY[L.id] || (kind === 'shinkansen' ? BODY.shinkansen : BODY.steel));
    const colourful = BODY[L.id] ? 1 : kind === 'shinkansen' ? 2 : 0;
    const cars = CARS3[L.id] || CARS3[kind] || CARS3.other, carM = kind === 'shinkansen' ? CAR_M_SHINKANSEN : CAR_M;
    const z = kind === 'shinkansen' ? 16 : L.id === 'yurikamome' || L.id === 'monorail' ? 20 : 8;   // drawn metres over the ground (the viaducts)
    let base = 0;
    stats.lines++;
    for (let r = L.runs[0]; r < L.runs[0] + L.runs[1]; r++) {
      const pts = lineRuns[r], cum = cumulative(pts), len = cum[cum.length - 1];
      const dataLen = L.runM[r - L.runs[0]] || len, sk = len / dataLen;
      const stops = L.stops.filter(([, m]) => m >= base - 1 && m <= base + dataLen + 1).map(([, m]) => (m - base) * sk);
      base += dataLen;
      if (stops.length < 2) continue;
      const tt = timetable(stops, { loop: L.loop, len, speed: kind === 'shinkansen' ? speed * 2.2 : speed, dwell, terminus: TERMINUS_S });
      const span = L.loop ? len : tt.stops[tt.stops.length - 1] - tt.stops[0];
      const n = Math.max(1, Math.round(span / (SPACING3[kind] * (phone ? SPACING3.phone : 1))));
      const row = rows.length;
      rows.push({ ...bakeRow(pts.map(p => [p[0], p[1], z]), tt.period, (t, out) => trainAt(tt, t, out)), id: L.id, period: tt.period, loop: !!L.loop, tt });
      const ph = trainPhases(n);
      for (const [dir, list] of [[0, ph.f], [1, ph.b]]) {
        for (const p of list) {
          inst.push(row, dir, p, stillPhase(tt, p), tt.period, L.loop ? 1 : 0, cars, carM / len, ...body, MOVER3.train, 1.8, z, hash(), colourful);
          stats.trains++;
        }
      }
    }
  }
  yield 'boats';
  for (const B of BOATS) {
    if (phone && B.n < 2 && B.id === 'bay-b') continue;
    const pts = snapToWater(B.river ? riverRoute(B.river) : B.pts.map(([lon, lat]) => ground(lon, lat)), sdAt), len = cumulative(pts).at(-1);
    const tt = timetable([0, len], { loop: false, len, speed: (B.kmh / 3.6) * TIME_K3, dwell: 4, terminus: 5 });
    const row = rows.length;
    rows.push({ ...bakeRow(pts.map(p => [p[0], p[1], 1.5]), tt.period, (t, out) => trainAt(tt, t, out)), id: `boat-${B.id}`, period: tt.period, loop: false, tt });
    const big = B.id.startsWith('bay');
    for (let k = 0; k < B.n; k++) {
      const dir = k % 2, p = (k * 0.37 + 0.1) % 1;
      inst.push(row, dir, p, stillPhase(tt, p), tt.period, 0, 1, (big ? 90 : 34) / len, ...hexRGB(big ? '#e8e6e0' : '#f4f6f8'), MOVER3.boat, big ? 7 : 3.5, 1.5, hash(), 0);
      stats.boats++;
    }
  }
  yield 'plane';
  {
    const pts = PLANE3.pts.map(([lon, lat, h]) => [...ground(lon, lat), h]), len = cumulative(pts.map(p => [p[0], p[1]])).at(-1);
    const flight = len / ((PLANE3.kmh / 3.6) * PLANE_K3), P = Math.max(PLANE3.period, flight + 10);
    const at = (t, out) => { const u = ((t % P) + P) % P; out.s = Math.min(1, u / flight) * len; out.a = u < flight ? Math.min(1, u / 2, (flight - u) / 1.5) : 0; out.dwell = false; return out; };
    const row = rows.length;
    rows.push({ ...bakeRow(pts, P, at), id: 'plane', period: P, loop: false });
    inst.push(row, 0, 0.15, 0.3, P, 0, 1, 70 / len, 0.95, 0.96, 0.98, MOVER3.plane, 20, 0, hash(), 0);
    stats.planes++;
  }
  const tex = new Float32Array(PATH_N * 4 * rows.length * 2);
  rows.forEach((r, i) => { tex.set(r.path, PATH_N * 4 * (2 * i)); tex.set(r.time, PATH_N * 4 * (2 * i + 1)); });
  return { rows: rows.map(r => ({ id: r.id, period: r.period, loop: r.loop, len: r.len, tt: r.tt })), tex, texRows: rows.length * 2, inst: Float32Array.from(inst), stats };
}

/* ---- the cars: pools on the roads' straight pieces, both ways (Japan keeps left), each car running its piece from
   end to end and fading at the ends, so the stream reads as continuous along the road */
export const CARS_ROAD = {
  motorway: { gap: 55, kmh: 70, side: 5, z: 15, kind: 0 },
  trunk: { gap: 80, kmh: 45, side: 4, z: 2, kind: 1 },
  primary: { gap: 95, kmh: 38, side: 3.5, z: 2, kind: 2 },
};
export const CAR_FLOATS = 12;
/** Car pools: Float32Array of CAR_FLOATS each [ax, ay, bx, by, speed (1/s along the piece), phase, z, hash, kind,
    piece length, 0, 0]; keep(x, y) culls pieces no camera sees. */
export function buildCars3({ phone = false, keep = () => true } = {}) {
  const out = [];
  let seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (const [name, C] of Object.entries(CARS_ROAD)) {
    for (const pts of layerRuns(name)) {
      for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = pts[i - 1], [bx, by] = pts[i], Ls = Math.hypot(bx - ax, by - ay);
        if (Ls < 25 || !keep((ax + bx) / 2, (ay + by) / 2)) continue;
        const nx = -(by - ay) / Ls, ny = (bx - ax) / Ls;   // left of A -> B
        for (const dir of [0, 1]) {
          const n = Math.max(1, Math.round(Ls / (C.gap * (phone ? 2.2 : 1))));
          const s = C.side;
          // dir 0 drives A -> B on its left; dir 1 drives B -> A on its own left (A -> B's right)
          const [x0, y0, x1, y1] = dir === 0 ? [ax + nx * s, ay + ny * s, bx + nx * s, by + ny * s] : [bx - nx * s, by - ny * s, ax - nx * s, ay - ny * s];
          for (let j = 0; j < n; j++) {
            const v = (C.kmh / 3.6) * TIME_K3 * (0.85 + 0.3 * rnd());
            out.push(x0, y0, x1, y1, v / Ls, (j + rnd() * 0.7) / n, C.z, rnd(), C.kind, Ls, 0, 0);
          }
        }
      }
    }
  }
  return Float32Array.from(out);
}
