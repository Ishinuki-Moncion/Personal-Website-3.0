/* The Tokyo level: the trains and the cars, baked once into paths and pools and moved in the vertex shader from one clock
 * (tokyo3d.mjs draws them; boats and what flies are tokyo-boats.mjs and tokyo-sky.mjs). Pure: no three.js, no DOM.
 *
 * - TRAINS on the surface lines (JR, the private railways, the Shinkansen, the Yurikamome and the monorail; the
 *   metros run underground and are not drawn): sets of cars 20 m long (the Shinkansen 25 m), on the real lines, at a
 *   believable pace compressed by TIME_K3 (a time-lapse, 30 times life, so that a train plainly moves at the ring's
 *   size), standing at every station (at least DWELL_MIN scene seconds), each in its own line's colour by day; by night
 *   strips of lit windows, a white head and a red tail. The Yurikamome runs inside the Rainbow Bridge, near the eye, so
 *   it goes slower.
 * - CARS on the motorways and the primary roads, both ways, as pools on the roads' straight pieces; their density by
 *   the hour (tokyo-light.mjs traffic).
 * Fewer of everything on the phone tier.
 *
 * Paths and timetables share one float texture (PATH_N wide, two rows a route: the path's points by distance, then
 * the timetable's place and strength at PATH_N moments over its period), as tokyo.mjs's own trains did. */
import { layerRuns, cumulative, pointAt, timetable, trainAt, trainPhases, stillPhase, ground, PATH_N } from './tokyo.mjs?v=3';
import { deckAt, onBridge, cutRun } from './tokyo-landmarks.mjs?v=1';
import { TOKYO_LINES } from './data/tokyo-map.mjs?v=1';

/** The time-lapse: everything moves TIME_K3 times faster than life (tokyo.mjs's old trains ran 30 times). */
export const TIME_K3 = 30;   // the owner, 2026-11-29: 30 times life (at 12 a train crawled about 10 px a second at the ring's size)
/** A station stop never shorter than this many scene seconds (DWELL_S / TIME_K3 would be 1 s: a stop must read as one). */
export const DWELL_MIN = 1.6;
export const TRAIN_KMH = 42, DWELL_S = 30, TERMINUS_S = 3;   // DWELL_S in life; TERMINUS_S scene seconds
export const SPACING3 = { yamanote: 2300, line: 3600, shinkansen: 12000, phone: 1.8 };   // metres between trains each way (phone: times)
export const CAR_M = 20, CAR_M_SHINKANSEN = 25;
export const CARS3 = { yamanote: 11, 'chuo-rapid': 10, 'chuo-sobu': 10, 'keihin-tohoku': 10, shinkansen: 12, monorail: 6, yurikamome: 6, other: 8 };
export const NC_MAX = 6;   // the most cars a set is drawn with (half its own: tokyo3d.mjs)
/** Bodies by day (display rgb hex). */
export const BODY = {
  yamanote: '#86c23a', 'chuo-rapid': '#f15a22', 'chuo-sobu': '#ffd400', 'keihin-tohoku': '#00b2e5',
  shinkansen: '#f2f4f6', steel: '#b9bec4',
  tokaido: '#f08a1d', 'yokosuka-sobu': '#1c5fb0', saikyo: '#1aa184', joban: '#1f9e6a', keiyo: '#c42b3a', monorail: '#2f73c4', yurikamome: '#2a8fd0', rinkai: '#1d4f9c',
  keikyu: '#d3202c', toyoko: '#d63a35', 'den-en-toshi': '#1f9c7c', odakyu: '#2b84c9', keio: '#d2307f', inokashira: '#3f6fb5', 'seibu-ikebukuro': '#e39a1f',
  'seibu-shinjuku': '#2f8fb8', 'tobu-tojo': '#23539b', 'tobu-skytree': '#2d6fc0', keisei: '#27509c',
};
/** The Yurikamome's pace beside the other lines' (it is the one near the eye), and its height: over the plain, and inside the bridge. */
export const YURIKAMOME = { pace: 0.32, z: 20 };
/** A line runs on the surface (not a metro): the one-letter refs are the metros, but the Yurikamome (U) is elevated. */
export const onSurface = L => L.id === 'yurikamome' || !/^[A-Z]$/.test(L.ref || '');
const isShinkansen = L => /shinkansen/.test(L.id);
const hexRGB = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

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

/** The trains: { rows, tex, texRows, inst (Float32Array, INST_FLOATS each: tokyo3d.mjs names them), stats }.
    A generator (it yields after each line) so the level can build it in slices. */
export const INST_FLOATS = 16;
export function* buildMovers3({ phone = false } = {}) {
  const lineRuns = layerRuns('lines');
  const rows = [], inst = [], stats = { trains: 0, lines: 0 };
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
    const inBridge = L.id === 'yurikamome', z = kind === 'shinkansen' ? 16 : inBridge || L.id === 'monorail' ? YURIKAMOME.z : 8;   // drawn metres over the ground (the viaducts)
    let base = 0;
    stats.lines++;
    for (let r = L.runs[0]; r < L.runs[0] + L.runs[1]; r++) {
      const pts = lineRuns[r], cum = cumulative(pts), len = cum[cum.length - 1];
      const dataLen = L.runM[r - L.runs[0]] || len, sk = len / dataLen;
      const stops = L.stops.filter(([, m]) => m >= base - 1 && m <= base + dataLen + 1).map(([, m]) => (m - base) * sk);
      base += dataLen;
      if (stops.length < 2) continue;
      const tt = timetable(stops, { loop: L.loop, len, speed: kind === 'shinkansen' ? speed * 2.2 : inBridge ? speed * YURIKAMOME.pace : speed, dwell, terminus: TERMINUS_S });
      const span = L.loop ? len : tt.stops[tt.stops.length - 1] - tt.stops[0];
      const n = Math.max(1, Math.round(span / (SPACING3[kind] * (phone ? SPACING3.phone : 1))));
      const row = rows.length;
      rows.push({ ...bakeRow(inBridge ? cutRun(pts, 40).map(p => [p[0], p[1], onBridge(p[0], p[1]) ? Math.max(z, (deckAt(p[0], p[1]) - 9) * 1.35 + 2) : z]) : pts.map(p => [p[0], p[1], z]), tt.period, (t, out) => trainAt(tt, t, out)), id: L.id, period: tt.period, loop: !!L.loop, tt });
      const ph = trainPhases(n);
      for (const [dir, list] of [[0, ph.f], [1, ph.b]]) {
        for (const p of list) {
          inst.push(row, dir, p, stillPhase(tt, p), tt.period, L.loop ? 1 : 0, cars, carM / len, ...body, colourful, inBridge ? 2.6 : 1.8, inBridge ? 999 : z, inBridge ? 0.8 : 1.2, hash());   // 999: the height is the path's own
          stats.trains++;
        }
      }
    }
  }
  const tex = new Float32Array(PATH_N * 4 * rows.length * 2);
  rows.forEach((r, i) => { tex.set(r.path, PATH_N * 4 * (2 * i)); tex.set(r.time, PATH_N * 4 * (2 * i + 1)); });
  return { rows: rows.map(r => ({ id: r.id, period: r.period, loop: r.loop, len: r.len, tt: r.tt })), tex, texRows: rows.length * 2, inst: Float32Array.from(inst), stats };
}

/* ---- the cars: pools on the roads' straight pieces, both ways (Japan keeps left), each car running its piece from
   end to end and fading at the ends, so the stream reads as continuous along the road */
export const CARS_ROAD = {
  motorway: { gap: 48, kmh: 70, side: 5, z: 15, kind: 0 },
  trunk: { gap: 70, kmh: 45, side: 4, z: 2, kind: 1 },
  primary: { gap: 84, kmh: 38, side: 3.5, z: 2, kind: 2 },
};
export const CAR_FLOATS = 12;
/** Car pools: Float32Array of CAR_FLOATS each [ax, ay, bx, by, speed (1/s along the piece), phase, z, hash, kind,
    piece length, 1 on the bridge's deck, 0]; keep(x, y) culls pieces no camera sees; pace(x, y): the time-lapse there;
    lift(name, run) and onLift(x, y): the run that goes over the bridge, and where it does. */
export function buildCars3({ phone = false, keep = () => true, pace = () => TIME_K3, lift = () => false, onLift = () => false } = {}) {
  const out = [];
  let seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (const [name, C] of Object.entries(CARS_ROAD)) {
    for (const pts of layerRuns(name)) {
      const up = lift(name, pts);
      for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = pts[i - 1], [bx, by] = pts[i], Ls = Math.hypot(bx - ax, by - ay);
        if (Ls < 25 || !keep((ax + bx) / 2, (ay + by) / 2)) continue;
        const mx = (ax + bx) / 2, my = (ay + by) / 2, K = pace(mx, my), deck = up && onLift(mx, my) ? 1 : 0;
        const nx = -(by - ay) / Ls, ny = (bx - ax) / Ls;   // left of A -> B
        for (const dir of [0, 1]) {
          const n = Math.max(1, Math.round(Ls / (C.gap * (phone ? 2.2 : 1))));
          const s = C.side;
          // dir 0 drives A -> B on its left; dir 1 drives B -> A on its own left (A -> B's right)
          const [x0, y0, x1, y1] = dir === 0 ? [ax + nx * s, ay + ny * s, bx + nx * s, by + ny * s] : [bx - nx * s, by - ny * s, ax - nx * s, ay - ny * s];
          for (let j = 0; j < n; j++) {
            const v = (C.kmh / 3.6) * K * (0.85 + 0.3 * rnd());
            out.push(x0, y0, x1, y1, v / Ls, (j + rnd() * 0.7) / n, C.z, rnd(), C.kind, Ls, deck, 0);
          }
        }
      }
    }
  }
  return Float32Array.from(out);
}
