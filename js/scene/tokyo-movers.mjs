import { layerRuns, cumulative, pointAt, timetable, trainAt, trainPhases, stillPhase, ground, PATH_N } from './tokyo.mjs?v=4';
import { deckAt, onBridge, cutRun } from './tokyo-landmarks.mjs?v=3';
import { TOKYO_LINES } from './data/tokyo-map.mjs?v=1';

export const TIME_K3 = 30;
export const DWELL_MIN = 1.6;
export const TRAIN_KMH = 42, DWELL_S = 30, TERMINUS_S = 3;
export const SPACING3 = { yamanote: 2300, line: 3600, shinkansen: 12000, phone: 1.8 };
export const CAR_M = 20, CAR_M_SHINKANSEN = 25;
export const CARS3 = { yamanote: 11, 'chuo-rapid': 10, 'chuo-sobu': 10, 'keihin-tohoku': 10, shinkansen: 12, monorail: 6, yurikamome: 6, other: 8 };
export const NC_MAX = 6;
export const BODY = {
  yamanote: '#86c23a', 'chuo-rapid': '#f15a22', 'chuo-sobu': '#ffd400', 'keihin-tohoku': '#00b2e5',
  shinkansen: '#f2f4f6', steel: '#b9bec4',
  tokaido: '#f08a1d', 'yokosuka-sobu': '#1c5fb0', saikyo: '#1aa184', joban: '#1f9e6a', keiyo: '#c42b3a', monorail: '#2f73c4', yurikamome: '#2a8fd0', rinkai: '#1d4f9c',
  keikyu: '#d3202c', toyoko: '#d63a35', 'den-en-toshi': '#1f9c7c', odakyu: '#2b84c9', keio: '#d2307f', inokashira: '#3f6fb5', 'seibu-ikebukuro': '#e39a1f',
  'seibu-shinjuku': '#2f8fb8', 'tobu-tojo': '#23539b', 'tobu-skytree': '#2d6fc0', keisei: '#27509c',
};
export const YURIKAMOME = { pace: 0.32, z: 20 };
export const onSurface = L => L.id === 'yurikamome' || !/^[A-Z]$/.test(L.ref || '');
export const UNDER = {
  'den-en-toshi': [0, 8950], toyoko: [0, 1300],
  keio: [0, 3250], odakyu: [4150, 5850],
  'yokosuka-sobu': [15700, 25800], keiyo: [0, 3900],
};
const isShinkansen = L => /shinkansen/.test(L.id);
const hexRGB = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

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
    const inBridge = L.id === 'yurikamome', z = kind === 'shinkansen' ? 16 : inBridge || L.id === 'monorail' ? YURIKAMOME.z : 8;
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
      rows.push({ ...bakeRow(inBridge ? cutRun(pts, 40).map(p => [p[0], p[1], onBridge(p[0], p[1]) ? Math.max(z, (deckAt(p[0], p[1]) - 9) * 1.35 + 2) : z]) : pts.map(p => [p[0], p[1], z]), tt.period, (t, out) => { trainAt(tt, t, out); const u = UNDER[L.id]; if (u && out.s > u[0] * sk && out.s < u[1] * sk) out.a = 0; }), id: L.id, period: tt.period, loop: !!L.loop, tt });
      const ph = trainPhases(n);
      for (const [dir, list] of [[0, ph.f], [1, ph.b]]) {
        for (const p of list) {
          inst.push(row, dir, p, stillPhase(tt, p), tt.period, L.loop ? 1 : 0, cars, carM / len, ...body, colourful, inBridge ? 2.6 : 1.8, inBridge ? 999 : z, inBridge ? 0.8 : 1.2, hash());
          stats.trains++;
        }
      }
    }
  }
  const tex = new Float32Array(PATH_N * 4 * rows.length * 2);
  rows.forEach((r, i) => { tex.set(r.path, PATH_N * 4 * (2 * i)); tex.set(r.time, PATH_N * 4 * (2 * i + 1)); });
  return { rows: rows.map(r => ({ id: r.id, period: r.period, loop: r.loop, len: r.len, tt: r.tt })), tex, texRows: rows.length * 2, inst: Float32Array.from(inst), stats };
}

export const CARS_ROAD = {
  motorway: { gap: 48, kmh: 70, side: 5, z: 15, kind: 0 },
  trunk: { gap: 70, kmh: 45, side: 4, z: 2, kind: 1 },
  primary: { gap: 84, kmh: 38, side: 3.5, z: 2, kind: 2 },
};
export const CAR_FLOATS = 12;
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
        const nx = -(by - ay) / Ls, ny = (bx - ax) / Ls;
        for (const dir of [0, 1]) {
          const n = Math.max(1, Math.round(Ls / (C.gap * (phone ? 2.2 : 1))));
          const s = C.side;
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
