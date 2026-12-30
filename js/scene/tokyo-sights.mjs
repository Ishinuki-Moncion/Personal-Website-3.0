import { ground, layerRuns, cumulative, pointAt } from './tokyo.mjs?v=4';
import { LIGHT, ring, rect, chamfer } from './tokyo-kit.mjs?v=3';
import { isBridgeRun, onBridge } from './tokyo-landmarks.mjs?v=3';

const VEX = 1.35, D = Math.PI / 180;
const mix = (a, b, k) => a + (b - a) * k, sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
const STONY = LIGHT.window + 0.13, SOME = LIGHT.window + 0.02;
const times = (c, k) => c.map(v => v * k), rnd = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const frame = (cx, cy, a) => { const c = Math.cos(a), s = Math.sin(a); return (u, v, z) => (z === undefined ? [cx + u * c - v * s, cy + u * s + v * c] : [cx + u * c - v * s, cy + u * s + v * c, z]); };
function face(kit, pts, inside, col, lit, mode) {
  const n = cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])), p = dot(n, sub(pts[0], inside)) < 0 ? [...pts].reverse() : pts;
  if (p.length === 3) kit.tri(...p, col, lit, mode); else kit.quad(...p, col, lit, mode);
}
function soft(kit, p, n, col, lits) {
  kit.tri(p[0], p[1], p[2], col, lits[0], 0);
  const { N, E } = kit.out(), a = N.length - 9, b = E.length - 12;
  for (let k = 0; k < 3; k++) for (let c = 0; c < 3; c++) { N[a + 3 * k + c] = n[k][c]; E[b + 4 * k + c] = lits[k][c]; }
}
function rib(kit, P, across, w, h, col, lit, { ends = false } = {}) {
  const n = P.length - 1, H = typeof h === 'function' ? h : () => h, Lt = typeof lit === 'function' ? lit : () => lit;
  let last = null;
  const R = P.map((p, i) => { const t = unit(sub(P[Math.min(n, i + 1)], P[Math.max(0, i - 1)])); let u = unit(cross(t, across)); if (last ? dot(u, last) < 0 : u[2] < 0) u = times(u, -1); last = u; const a = times(across, w / 2), b = times(u, H(i / n) / 2); return [add(add(p, a, -1), b, -1), add(add(p, a), b, -1), add(add(p, a), b), add(add(p, a, -1), b)]; });
  for (let i = 1; i <= n; i++) { const m = times(add(P[i - 1], P[i]), 0.5), l = Lt((i - 0.5) / n, m); for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; face(kit, [R[i - 1][k], R[i][k], R[i][j], R[i - 1][j]], m, col, l); } }
  if (ends) for (const [i, o] of [[0, 1], [n, n - 1]]) face(kit, R[i], P[o], col, Lt(i / n, P[i]));
}
function banded(kit, r, z0, z1, step, col, lit, seed, { mode = SOME, ...opt } = {}) {
  const n = Math.max(1, Math.round((z1 - z0) / step));
  for (let i = 0; i < n; i++) { const a = mix(z0, z1, i / n), b = mix(z0, z1, (i + 1) / n); kit.loft(r, a, r, b, col, times(lit, 0.30 + 1.0 * rnd(seed + i * 1.7) ** 1.4), mode, { top: i === n - 1, ...opt }); }
}

const SITES = { tocho: [139.6917, 35.6896], cocoon: [139.6968, 35.6917], dome: [139.7519, 35.7056], stadium: [139.7145, 35.6779] };
export function under(d, parts) {
  const out = new Set(), S = parts.filter(p => SITES[p]).map(p => ground(...SITES[p])); if (parts.includes('river')) S.push(...KACHIDOKI_HOUSES);
  const has = (b, x, y) => { let q = false; for (let v = d.vertStart[d.ringStart[b]], e = d.vertStart[d.ringStart[b] + 1], w = e - 1; v < e; w = v++) { const ax = d.xy[2 * v], ay = d.xy[2 * v + 1], bx = d.xy[2 * w], by = d.xy[2 * w + 1]; if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) q = !q; } return q; };
  for (let b = 0; b < d.n; b++) { const v = d.vertStart[d.ringStart[b]], x0 = d.xy[2 * v], y0 = d.xy[2 * v + 1]; for (const [x, y] of S) if (Math.abs(x0 - x) < 260 && Math.abs(y0 - y) < 260 && has(b, x, y)) out.add(b); }
  return out;
}

const KACHIDOKI_HOUSES = [[452, 218], [471, 233], [414, 269], [434, 284]];
const RIVER = {
  tsukiji: { layer: 'primary', W: [-21, -3], E: [131, -173], L: 245, H: 10, hump: 2.4, w: 15 },
  kachidoki: { layer: 'primary', W: [369, 346], E: [516, 160], L: 246, H: 9, hump: 0.8, w: 11 },
  tsukuda: { layer: null, W: [932, 926], E: [1064, 793], L: 220, H: 9, hump: 1.2, w: 12 },
  chuo: { layer: null, W: [1280, 1390], E: [1399, 1262], L: 211, H: 9.5, hump: 1.6, w: 12.5 },
  eitai: { layer: 'primary', W: [1511, 1822], E: [1660, 1769], L: 185, H: 8.6, hump: 0.9, w: 12 },
  kiyosu: { layer: null, W: [1899, 2528], E: [2013, 2410], L: 186, H: 8.6, hump: 1.0, w: 10.5 },
  shinohashi: { layer: 'primary', W: [1936, 3011], E: [2059, 3082], L: 170, H: 8.4, hump: 0.9, w: 11.5 },
  ryogoku: { layer: 'trunk', W: [1631, 3820], E: [1770, 3796], L: 165, H: 8.2, hump: 1.0, w: 12 },
  kuramae: { layer: 'primary', W: [2064, 4560], E: [2178, 4518], L: 150, H: 9.0, hump: 1.0, w: 11 },
  umaya: { layer: null, W: [2217, 4956], E: [2327, 4898], L: 151, H: 8.2, hump: 0.6, w: 10.5 },
  komagata: { layer: null, W: [2422, 5383], E: [2525, 5313], L: 149, H: 9.0, hump: 1.0, w: 11 },
  azuma: { layer: null, W: [2560, 5592], E: [2673, 5525], L: 150, H: 9.0, hump: 1.0, w: 10 },
};
for (const b of Object.values(RIVER)) { b.mid = [(b.W[0] + b.E[0]) / 2, (b.W[1] + b.E[1]) / 2]; b.a = Math.atan2(b.E[1] - b.W[1], b.E[0] - b.W[0]); b.R = b.H * 10; b.at = frame(...b.mid, b.a); b.N = [-Math.sin(b.a), Math.cos(b.a), 0]; }
const FOOT = 0.75;
const topAt = (b, s) => FOOT + (b.H - FOOT + b.hump * Math.max(0, 1 - (2 * s / b.L) ** 2)) * sm(b.L / 2 + b.R, b.L / 2, Math.abs(s));

const UNDER = { motorway: [[-520, -4640, 800], [-1080, -9340, 500], [-2600, -4700, 1000]], trunk: [[-520, -4640, 800], [-1100, -9340, 500]], primary: [] };
const MW = 9.4;
const RAILS = [[1804, 4050], [2803, 5782]];
function crossingsOf(GR) {
  const [x0, y0, x1, y1] = GR.header.box, n = GR.header.water.n, W = GR.water, CROSS = [];
  const sd = (x, y) => { const u = (x - x0) / (x1 - x0) * n - 0.5, v = (y1 - y) / (y1 - y0) * n - 0.5, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= n - 1 || j >= n - 1) return 9; const p = u - i, q = v - j, k = j * n + i; return ((W[k] * (1 - p) + W[k + 1] * p) * (1 - q) + (W[k + n] * (1 - p) + W[k + n + 1] * p) * q - 128) * 0.5; };
  const wetSpans = (r, cum, join, dry = () => false) => { const len = cum[cum.length - 1], out = []; for (let s = 0, on = -1; s <= len + 4; s += 4) { const p = pointAt(r, cum, Math.min(s, len)), wet = s <= len && sd(...p) < 0 && !dry(p); if (wet && on < 0) on = s; if (!wet && on >= 0) { const l = out[out.length - 1]; if (l && on - l[1] < join) l[1] = Math.min(s, len); else out.push([on, Math.min(s, len)]); on = -1; } } return out; };
  for (const layer of ['motorway', 'trunk', 'primary']) {
    const mw = layer === 'motorway', join = mw ? 90 : 110, least = mw ? 30 : 16;
    for (const r of layerRuns(layer)) {
      const cum = cumulative(r), len = cum[cum.length - 1], at = s => pointAt(r, cum, s);
      const S0 = wetSpans(r, cum, join, p => (mw && isBridgeRun(r) && onBridge(...p)) || UNDER[layer].some(t => Math.hypot(p[0] - t[0], p[1] - t[1]) < t[2])).filter(([a, b]) => b - a >= least);
      for (const [k, [a, b]] of S0.entries()) {
        const mid = at((a + b) / 2);
        if (mw) { const P = [], s0 = Math.max(0, a - 22), s1 = Math.min(len, b + 22); for (const s of [...new Set([s0, ...cum.filter(c => c > s0 + 6 && c < s1 - 6), s1])]) P.push(s); CROSS.push({ layer, pts: P.flatMap((s, i) => { if (!i) return [s]; const k = Math.ceil((s - P[i - 1]) / 60); return Array.from({ length: k }, (_, j) => mix(P[i - 1], s, (j + 1) / k)); }).map(s => [...at(s), MW]), len: b - a }); continue; }
        if (Object.values(RIVER).some(q => q.layer === layer && Math.hypot(q.mid[0] - mid[0], q.mid[1] - mid[1]) < 60)) continue;
        const H = 4.6 + 4.2 * sm(24, 130, b - a), R = H * 10, f0 = Math.max(0, a - R, k ? (S0[k - 1][1] + a) / 2 : 0), f1 = Math.min(len, b + R, k + 1 < S0.length ? (b + S0[k + 1][0]) / 2 : len), L0 = Math.max(12, a - f0), L1 = Math.max(12, f1 - b);
        const top = s => FOOT + (H - FOOT) * sm(0, L0, s - f0) * sm(0, L1, f1 - s), S = [f0], steps = (p, q, d) => { const k = Math.max(1, Math.ceil((q - p) / d)); for (let i = 1; i <= k; i++) S.push(mix(p, q, i / k)); };
        if (a > f0 + 1) steps(f0, a, 22); steps(a, b, 48); if (f1 > b + 1) steps(b, f1, 22);
        CROSS.push({ layer, pts: S.map(s => [...at(s), top(s), s <= a + 0.01 || s >= b - 0.01, s]), len: b - a, a, b });
      }
    }
  }
  const over = layerRuns('lines').flatMap(r => { const cum = cumulative(r); return wetSpans(r, cum, 30).map(([a, b]) => ({ r, cum, a, b, m: pointAt(r, cum, (a + b) / 2) })); });
  for (const [x, y] of RAILS) { const { r, cum, a, b } = over.reduce((p, q) => (Math.hypot(q.m[0] - x, q.m[1] - y) < Math.hypot(p.m[0] - x, p.m[1] - y) ? q : p)), S = [a - 24]; for (let i = 0; i <= 4; i++) S.push(mix(a, b, i / 4)); S.push(b + 24); CROSS.push({ layer: 'rail', pts: S.map(s => [...pointAt(r, cum, s), 5.5]), len: b - a }); }
  return CROSS;
}

const CONCRETE = [0.47, 0.475, 0.48], ASPHALT = [0.31, 0.315, 0.325], GLOW = [0.26, 0.18, 0.095], LAMP = [1.25, 0.82, 0.38];
function slab(kit, P, { w = 9, th = 1.7, rail = 1, col = CONCRETE, side = null, glow = GLOW, lamps = LAMP, gap = 30, high = 8, caps = true } = {}) {
  const n = P.length, S = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
  const at = (i, t, z) => [P[i][0] + S[i][0] * t, P[i][1] + S[i][1] * t, z], edge = side || col.map(v => v * 0.16);
  for (let i = 1; i < n; i++) {
    const a = i - 1, za = P[a][2], zb = P[i][2], land = P[a][3] && P[i][3], ua = land ? 0 : Math.max(0, za - th), ub = land ? 0 : Math.max(0, zb - th);
    kit.quad(at(a, -w, za), at(i, -w, zb), at(i, w, zb), at(a, w, za), ASPHALT, glow);
    if (!land) kit.quad(at(a, w, ua), at(i, w, ub), at(i, -w, ub), at(a, -w, ua), times(col, 0.8), [0.03, 0.03, 0.03]);
    kit.quad(at(a, -w, ua), at(i, -w, ub), at(i, -w, zb + rail), at(a, -w, za + rail), col, edge); kit.quad(at(i, w, ub), at(a, w, ua), at(a, w, za + rail), at(i, w, zb + rail), col, edge);
    if (land !== (P[a - 1] && P[a - 1][3] && P[a][3]) && a > 0) { const q = land ? [at(a, w, 0), at(a, -w, 0), at(a, -w, za), at(a, w, za)] : [at(a, -w, 0), at(a, w, 0), at(a, w, za), at(a, -w, za)]; kit.quad(...q, times(col, 0.9), times(edge, 0.6)); }
    if (lamps && (za + zb) / 2 > 3) for (const q of [-1, 1]) kit.beam(at(a, q * (w - 0.4), za + high), at(i, q * (w - 0.4), zb + high), 0.05, col, lamps, LIGHT.bulbs, gap);
  }
  if (caps && !P[0][3]) for (const [i, q] of [[0, 1], [n - 1, -1]]) { const z = P[i][2]; kit.quad(at(i, q * w, z - th), at(i, -q * w, z - th), at(i, -q * w, z + rail), at(i, q * w, z + rail), col, edge); }
}
export function plainBridges(kit, CROSS) {
  for (const c of CROSS) {
    const rail = c.layer === 'rail', mw = c.layer === 'motorway' || rail, w = rail ? 5 : mw ? 8.5 : c.layer === 'trunk' ? 10.5 : 9;
    slab(kit, c.pts, rail ? { w, th: 2.2, rail: 1.2, col: [0.50, 0.49, 0.42], glow: [0.05, 0.045, 0.035], lamps: null } : { w, lamps: times(LAMP, mw ? 0.62 : 0.55), gap: 34 });
    const P = c.pts, cum = cumulative(P), wet = mw ? [22, cum[cum.length - 1] - 22] : [c.a - P[0][4], c.b - P[0][4]], l = wet[1] - wet[0], k = Math.max(0, Math.round(l / 46) - 1);
    for (let i = 1; i <= k; i++) { const s = wet[0] + (l * i) / (k + 1); let j = 1; while (j < cum.length - 1 && cum[j] < s) j++; const u = (s - cum[j - 1]) / Math.max(1e-6, cum[j] - cum[j - 1]), x = mix(P[j - 1][0], P[j][0], u), y = mix(P[j - 1][1], P[j][1], u), z = mix(P[j - 1][2], P[j][2], u) - 1.7, a = Math.atan2(P[j][1] - P[j - 1][1], P[j][0] - P[j - 1][0]) + Math.PI / 2; if (z > 2) kit.loft(rect(x, y, w * 0.5, 1.5, a), 0, rect(x, y, w * 0.82, 1.5, a), z, times(CONCRETE, 0.92), [0.05, 0.045, 0.035], 0, { top: false }); }
  }
}

function river(kit, b, { paint, lit, side = null, lamps = LAMP, gap = 24, th = 1.9, piers = [], pierCol = [0.48, 0.475, 0.46], rail = 1.1 } = {}) {
  const e = b.L / 2, f = e + b.R, S = []; for (let i = 0; i < 4; i++) S.push(-f + (b.R * i) / 4); for (let i = 0; i <= 8; i++) S.push(-e + (b.L * i) / 8); for (let i = 1; i <= 4; i++) S.push(e + (b.R * i) / 4);
  const pts = S.map(s => [...b.at(s, 0), topAt(b, s), Math.abs(s) >= e - 0.01]);
  slab(kit, pts.slice(0, 5), { w: b.w, lamps: null }); slab(kit, pts.slice(4, 13), { w: b.w, col: paint, side: side || times(lit, 0.45), th, rail, lamps, gap, high: 6.5 }); slab(kit, pts.slice(12), { w: b.w, lamps: null });
  for (const q of [-1, 1]) face(kit, [b.at(q * e, -b.w, 0), b.at(q * e, b.w, 0), b.at(q * e, b.w, b.H), b.at(q * e, -b.w, b.H)], b.at(q * (e + 9), 0, 4), times(CONCRETE, 0.9), [0.06, 0.05, 0.04]);
  for (const p of piers) { const [x, y] = b.at(p.s, 0), z = p.z ?? topAt(b, p.s) - th; kit.loft(rect(x, y, p.l ?? 3, p.w ?? b.w * 0.95, b.a), 0, rect(x, y, (p.l ?? 3) * 0.86, (p.w ?? b.w * 0.95) * 0.97, b.a), z, pierCol, times(pierCol, 0.10), 0); }
}
function arches(kit, b, s0, s1, { t = b.w, foot = 0, rise = 15, lean = 0, w = 1.6, h = 2.2, n = 18, hang = 8, cross: brace = 0, braceFrom = 6.5, col, lit, tie = 0, hangW = 0.34, pow = 2 } = {}) {
  const z = u => foot + (rise - foot) * (1 - Math.abs(2 * u - 1) ** pow), at = (q, u) => { const s = mix(s0, s1, u), k = z(u); return b.at(s, q * (t + lean * (k - foot) / (rise - foot)), topAt(b, s) + k); };
  const L = (u, m) => times(lit, 0.62 + 0.38 * Math.sin(Math.PI * u));
  for (const q of [-1, 1]) {
    rib(kit, Array.from({ length: n + 1 }, (_, i) => at(q, i / n)), b.N, w, h, col, L);
    const k = Math.round(Math.abs(s1 - s0) / hang); if (hang) for (let i = 1; i < k; i++) { const u = i / k, s = mix(s0, s1, u); if (z(u) > 1.6) kit.beam(b.at(s, q * t, topAt(b, s)), at(q, u), hangW, col, times(lit, 0.45)); }
    if (tie) rib(kit, [0, 0.25, 0.5, 0.75, 1].map(u => { const s = mix(s0, s1, u); return b.at(s, q * t, topAt(b, s) + 0.2); }), b.N, w - 0.12, tie, col, times(lit, 0.6));
  }
  if (brace) { const U = []; for (let i = 0; i <= brace; i++) { const u = i / brace; if (z(u) > braceFrom) U.push(u); } U.forEach((u, i) => { kit.beam(at(-1, u), at(1, u), 0.9, col, times(lit, 0.6)); if (i) { kit.beam(at(-1, U[i - 1]), at(1, u), 0.45, col, times(lit, 0.4)); kit.beam(at(1, U[i - 1]), at(-1, u), 0.45, col, times(lit, 0.4)); } }); }
}
function underArch(kit, b, s0, s1, { z0 = 2.4, col, lit, t = b.w - 0.6, n = 12, h = 1.5, post = 5, planes = [-1, 1], half = false } = {}) {
  const crown = topAt(b, (s0 + s1) / 2) - 2.3, z = u => { const x = half ? 1 - u : Math.abs(2 * u - 1); return z0 + (crown - z0) * (1 - x * x); }, at = (q, u) => b.at(mix(s0, s1, u), q * t, z(u));
  for (const q of planes) { rib(kit, Array.from({ length: n + 1 }, (_, i) => at(q, i / n)), b.N, 1.4, h, col, lit); const k = Math.round(Math.abs(s1 - s0) / post); for (let i = 1; i < k; i++) { const u = i / k, s = mix(s0, s1, u), d = topAt(b, s) - 1.9; if (d - z(u) > 0.9) kit.beam(at(q, u), b.at(s, q * t, d), 0.55, col, times(lit, 0.7)); } }
}

export function riverBridges(kit) {
  const B = RIVER;
  {
    const b = B.tsukiji, col = [0.69, 0.70, 0.73], lit = [0.36, 0.38, 0.50];
    river(kit, b, { paint: col, lit, th: 2.6, piers: [{ s: -74, l: 5, w: 17 }, { s: 74, l: 5, w: 17 }] });
    arches(kit, b, -73, 73, { t: 15.6, foot: -6.5, rise: 22, lean: 7.5, w: 2.2, h: u => 2.2 + 1.8 * Math.abs(2 * u - 1), n: 22, hang: 7, col, lit, pow: 2.1 });
  }
  {
    const b = B.kachidoki, col = [0.46, 0.52, 0.54], lit = [0.10, 0.32, 0.31], stone = [0.55, 0.53, 0.49];
    river(kit, b, { paint: col, lit, th: 2.4, piers: [{ s: -31.7, l: 9, w: 16 }, { s: 31.7, l: 9, w: 16 }], pierCol: stone });
    for (const q of [-1, 1]) arches(kit, b, q * 38, q * 121, { t: 11.4, rise: 15.5, w: 1.5, h: 2.4, n: 14, hang: 8.3, cross: 10, col, lit, tie: 2.6 });
    for (const s of [-31.7, 31.7]) for (const t of [-13.2, 13.2]) { const [x, y] = b.at(s, t); kit.loft(rect(x, y, 3, 2.8, b.a), 0, rect(x, y, 3, 2.8, b.a), 16.4, stone, [0.26, 0.22, 0.15], LIGHT.window, { topCol: times(stone, 0.8) }); kit.loft(rect(x, y, 3.5, 3.3, b.a), 16.4, rect(x, y, 3.2, 3.0, b.a), 17.6, stone, [0.20, 0.17, 0.12], 0); }
  }
  river(kit, B.tsukuda, { paint: [0.52, 0.55, 0.57], lit: [0.16, 0.18, 0.20], th: 2.8, lamps: times(LAMP, 0.7), piers: [-74, -26, 26, 74].map(s => ({ s, l: 2 })) });
  {
    const b = B.chuo, col = [0.69, 0.70, 0.72], lit = [0.40, 0.42, 0.50], s0 = 4, d = topAt(b, s0), mast = q => [[13.4, 0], [13.0, d], [9.4, d + 34], [8.6, d + 42], [10.6, d + 54]].map(([t, z]) => b.at(s0, q * t, z)), X = [Math.cos(b.a), Math.sin(b.a), 0];
    river(kit, b, { paint: col, lit, th: 2.6, piers: [{ s: s0, l: 5, w: 17, z: 5 }] });
    for (const q of [-1, 1]) { rib(kit, mast(q), X, 3.0, u => 2.7 - 1.1 * u, col, (u, m) => times(lit, 0.55 + 0.75 * sm(10, 60, m[2])), { ends: true });
      for (const e of [-1, 1]) for (let i = 0; i < 9; i++) kit.beam(b.at(s0 + e * (15 + i * 9.4), q * 12.2, topAt(b, s0 + e * (15 + i * 9.4))), b.at(s0, q * mix(10.4, 8.8, i / 8), d + 22 + i * 2.4), 0.42, col, times(lit, 0.62)); }
    rib(kit, [-9.6, -4.8, 0, 4.8, 9.6].map(t => b.at(s0, t, d + 38.5 - 4.5 * (1 - (t / 9.6) ** 2))), X, 2.4, 2.6, col, times(lit, 1.1)); rib(kit, [-11.4, 11.4].map(t => b.at(s0, t, d + 15)), X, 1.8, 1.8, col, times(lit, 0.8));
    for (const q of [-1, 1]) kit.beam(b.at(s0, q * 10.6, d + 54), b.at(s0, q * 10.6, d + 56), 1.2, [0.5, 0.1, 0.08], [2.4, 0.11, 0.05], LIGHT.beacon);
  }
  {
    const b = B.eitai, col = [0.23, 0.33, 0.44], lit = [0.045, 0.16, 0.50];
    river(kit, b, { paint: col, lit, side: [0.02, 0.07, 0.24], th: 2.4, piers: [{ s: -50.5, l: 4.5, w: 14, z: 3.4 }, { s: 50.5, l: 4.5, w: 14, z: 3.4 }], pierCol: [0.52, 0.50, 0.47] });
    arches(kit, b, -50.5, 50.5, { t: 12.6, foot: -6, rise: 17.5, w: 1.8, h: u => 2.2 + 2.2 * Math.abs(2 * u - 1) ** 2, n: 20, hang: 7.2, cross: 14, braceFrom: 9, col, lit });
    for (const q of [-1, 1]) underArch(kit, b, q * 50.5, q * 91, { z0: 3, col, lit: times(lit, 0.8), t: 12.2, n: 8, h: 2.4, half: true });
  }
  {
    const b = B.kiyosu, col = [0.31, 0.41, 0.51], lit = [0.06, 0.21, 0.52], P = 45.7, hT = 17.5, X = [Math.cos(b.a), Math.sin(b.a), 0];
    river(kit, b, { paint: col, lit, side: [0.04, 0.13, 0.32], th: 2.8, piers: [{ s: -P, l: 5, w: 13.5, z: 5 }, { s: P, l: 5, w: 13.5, z: 5 }] });
    const z = s => { const a = Math.abs(s); return a <= P ? topAt(b, s) + 3.2 + (hT - 3.2) * (a / P) ** 2 : mix(topAt(b, P) + hT, topAt(b, b.L / 2) + 1.5, (a - P) / (b.L / 2 - P)) - 2.2 * Math.sin(Math.PI * (a - P) / (b.L / 2 - P)); };
    for (const q of [-1, 1]) {
      const S = []; for (let i = 0; i <= 28; i++) S.push(mix(-b.L / 2, b.L / 2, i / 28)); for (const e of [-1, 1]) { let j = 0; S.forEach((s, i) => { if (Math.abs(s - e * P) < Math.abs(S[j] - e * P)) j = i; }); S[j] = e * P; }
      for (const dz of [0, 1.1]) { const P = S.map(s => b.at(s, q * 11, z(s) + dz)); for (let i = 1; i < P.length; i++) kit.beam(P[i - 1], P[i], 0.75, col, times(lit, 1.25)); }
      for (let i = 1; i < 37; i++) { const s = mix(-b.L / 2, b.L / 2, i / 37); if (Math.abs(Math.abs(s) - P) > 2.5) kit.beam(b.at(s, q * 11, topAt(b, s)), b.at(s, q * 11, z(s)), 0.3, col, times(lit, 0.5)); }
      for (const e of [-1, 1]) rib(kit, [[11.4, 3], [11.2, b.H], [10.9, b.H + hT + 2.4]].map(([t, h]) => b.at(e * P, q * t, h)), X, 3.2, 2.2, col, (u, m) => times(lit, 0.6 + 0.6 * sm(8, 26, m[2])), { ends: true });
    }
    for (const e of [-1, 1]) for (const h of [hT + 0.6, hT - 4.6]) rib(kit, [-10.8, 10.8].map(t => b.at(e * P, t, b.H + h)), X, 1.8, 1.6, col, lit);
  }
  {
    const b = B.shinohashi, col = [0.70, 0.52, 0.20], lit = [0.56, 0.31, 0.055], s0 = 27, d = topAt(b, s0), X = [Math.cos(b.a), Math.sin(b.a), 0];
    river(kit, b, { paint: [0.62, 0.59, 0.51], lit: [0.30, 0.22, 0.10], th: 2.6, piers: [{ s: s0, l: 4, w: 14, z: 5 }] });
    for (const q of [-1, 1]) { rib(kit, [[12.6, 3], [12.4, d], [12.0, d + 36]].map(([t, z]) => b.at(s0, q * t, z)), X, 2.8, 2.6, col, (u, m) => times(lit, 0.7 + 0.5 * sm(10, 44, m[2])), { ends: true });
      for (const [e, far] of [[-1, 104], [1, 54]]) for (const [k, f] of [[1, 34], [0.62, 27]]) for (const o of [-0.8, 0.8]) kit.beam(b.at(s0 + e * far * k + o, q * 11.6, topAt(b, s0 + e * far * k)), b.at(s0, q * 12, d + f), 0.5, [0.68, 0.66, 0.61], times(lit, 0.8)); }
    rib(kit, [-12, 12].map(t => b.at(s0, t, d + 25)), X, 2.4, 2.6, col, times(lit, 1.1));
  }
  {
    const b = B.ryogoku, col = [0.46, 0.28, 0.235], lit = [0.30, 0.085, 0.045], P = 31, dip = s => 2.0 + 3.2 * Math.exp(-(((Math.abs(s) - P) / 12) ** 2));
    river(kit, b, { paint: col, lit, th: 2, piers: [{ s: -P, l: 3.4, w: 13, z: 4 }, { s: P, l: 3.4, w: 13, z: 4 }] });
    for (const q of [-1, 1]) for (let i = 0; i < 26; i++) { const a = mix(-b.L / 2, b.L / 2, i / 26), c = mix(-b.L / 2, b.L / 2, (i + 1) / 26); face(kit, [b.at(a, q * (b.w + 0.2), topAt(b, a) - dip(a)), b.at(c, q * (b.w + 0.2), topAt(b, c) - dip(c)), b.at(c, q * (b.w + 0.2), topAt(b, c) + 0.9), b.at(a, q * (b.w + 0.2), topAt(b, a) + 0.9)], b.at(a, 0, 6), col, lit); }
    for (const s of [-P, P]) for (const t of [-b.w - 1.4, b.w + 1.4]) { const [x, y] = b.at(s, t), h = topAt(b, s); kit.loft(rect(x, y, 1.5, 1.5, b.a), 2, rect(x, y, 1.2, 1.2, b.a), h + 2.6, [0.66, 0.62, 0.56], [0.16, 0.12, 0.07], 0); for (const [z0, r0, z1, r1] of [[2.6, 0.9, 3.5, 1.7], [3.5, 1.7, 5.0, 1.7], [5.0, 1.7, 5.9, 0.6]]) kit.loft(ring(x, y, r0, 8), h + z0, ring(x, y, r1, 8), h + z1, [0.80, 0.76, 0.66], [0.80, 0.56, 0.28], 0); }
  }
  {
    const b = B.kuramae, col = [0.66, 0.57, 0.30], lit = [0.46, 0.30, 0.06];
    river(kit, b, { paint: col, lit, th: 1.7, piers: [-75, -25, 25, 75].map(s => ({ s, l: 2.6, w: 12, z: 3 })), pierCol: [0.54, 0.52, 0.47] });
    for (const s of [-50, 0, 50]) underArch(kit, b, s - 24, s + 24, { col, lit });
  }
  {
    const b = B.umaya, col = [0.26, 0.40, 0.32], lit = [0.05, 0.36, 0.15];
    river(kit, b, { paint: col, lit, th: 2.2, piers: [-25, 25].map(s => ({ s, l: 3, w: 12.5 })) });
    for (const s of [-50.2, 0, 50.2]) arches(kit, b, s - 24.6, s + 24.6, { t: 11, rise: 8.6, w: 1.3, h: 2.0, n: 12, hang: 5.4, cross: 8, braceFrom: 6, col, lit, tie: 2.2 });
  }
  {
    const b = B.komagata, col = [0.29, 0.42, 0.53], lit = [0.05, 0.27, 0.58];
    river(kit, b, { paint: col, lit, th: 1.8, piers: [-38.5, 38.5].map(s => ({ s, l: 4, w: 13.5, z: 3 })), pierCol: [0.53, 0.51, 0.48] });
    arches(kit, b, -37, 37, { t: 11.6, foot: -6, rise: 8.8, w: 1.5, h: u => 1.8 + 1.0 * Math.abs(2 * u - 1), n: 18, hang: 5.7, cross: 0, col, lit });
    for (const q of [-1, 1]) underArch(kit, b, q * 41, q * 74, { col, lit, n: 9 });
  }
  {
    const b = B.azuma, col = [0.55, 0.19, 0.16], lit = [0.50, 0.055, 0.03];
    river(kit, b, { paint: col, lit, th: 1.7, piers: [-75, -25, 25, 75].map(s => ({ s, l: 2.6, w: 11, z: 3 })), pierCol: [0.54, 0.52, 0.48] });
    for (const s of [-50, 0, 50]) underArch(kit, b, s - 24, s + 24, { col, lit });
  }
}

export function tocho(kit) {
  const [X, Y, A, G] = [-7079.4, 3273.0, -79.4 * D, 0], f = frame(X, Y, A), STONE = [0.525, 0.52, 0.51], PALE = [0.60, 0.595, 0.585], DARK = [0.20, 0.225, 0.26], ROOM = [0.74, 0.56, 0.33];
  const box = (u0, u1, v) => [f(u0, -v), f(u1, -v), f(u1, v), f(u0, v)], z = h => G + h;
  const B = [[-22, 22, 16.4, 146], [-16, 16, 18, 141]]; for (const q of [-1, 1]) for (const [a, b, v, h] of [[22, 43, 24, 158], [16, 48.5, 16.6, 163], [48, 54.5, 11, 148], [54, 57.6, 6.5, 136]]) B.push(q > 0 ? [a, b, v, h] : [-b, -a, v, h]);
  B.forEach(([a, b, v, h], i) => { const r = box(a, b, v); kit.loft(r, 0, r, z(0), times(STONE, 0.80), times(ROOM, 0.42), STONY, { top: false }); banded(kit, r, z(0), z(h), 17, STONE, ROOM, 11 * i + 3, { mode: STONY, topCol: [0.42, 0.42, 0.43] }); });
  const up = (u, v, h0, h1, w = 1.0) => kit.beam(f(u, v, z(h0)), f(u, v, z(h1)), w, PALE, [0.030, 0.030, 0.034]);
  const belt = (r, h, w = 1.3, lit = [0.030, 0.030, 0.034]) => { for (let i = 0; i < r.length; i++) { const j = (i + 1) % r.length; kit.beam([...r[i], z(h)], [...r[j], z(h)], w, PALE, lit); } };
  for (const q of [-1, 1]) {
    for (const v of [-24.2, 24.2]) for (const u of [22.4, 26.4, 30.4, 34.6, 38.6, 42.6]) up(q * u, v, 0, 158, u === 22.4 || u === 42.6 ? 1.9 : 1.0);
    for (const v of [-16.8, 16.8]) for (const u of [45.6, 48.2]) up(q * u, v, 0, 163, 1.3); for (const v of [-11.2, 11.2]) up(q * 54.2, v, 0, 148, 1.3);
    for (const v of [-6.2, -2.1, 2.1, 6.2]) up(q * 57.8, v, 0, 136); for (const v of [-10.6, -8.4, 8.4, 10.6]) up(q * 54.7, v, 0, 148);
    for (const h of [21, 42, 63, 84, 105, 126, 147, 157]) belt(box(...(q > 0 ? [21.8, 43.2] : [-43.2, -21.8]), 24.2), h, h === 157 ? 2.2 : 1.3);
    for (const h of [42, 84, 126, 162]) belt(box(...(q > 0 ? [15.9, 48.7] : [-48.7, -15.9]), 16.8), h);
  }
  for (const v of [-18.2, 18.2]) { for (let u = -15.6; u < 16; u += 5.2) up(u, v, 0, 141); for (const h of [21, 42, 63, 84, 105, 126, 140]) kit.beam(f(-16, v, z(h)), f(16, v, z(h)), h === 140 ? 2 : 1.3, PALE, [0.030, 0.030, 0.034]); }
  for (const q of [-1, 1]) {
    const [x, y] = f(q * 32.4, 0), c8 = (h, c, a = A + Math.PI / 4) => chamfer(x, y, h, c, a), wash = h => { const k = 0.055 + 0.36 * sm(165, 238, h) ** 1.3; return [0.95 * k, 0.96 * k, 1.12 * k]; };
    banded(kit, c8(15.4, 3, A), z(158), z(171), 13, STONE, ROOM, 70 + q, { mode: STONY, topCol: [0.42, 0.42, 0.43] });
    for (let h = 171; h < 228; h += 9.5) { const r = c8(14, 3.4); kit.loft(r, z(h), r, z(h + 9.5), times(STONE, 1.06), h > 199 && h < 208 ? [0.85, 0.70, 0.47] : times(ROOM, 0.35 + 0.8 * rnd(h + q)), h > 199 && h < 208 ? LIGHT.window : STONY, { top: h > 217, topCol: [0.42, 0.42, 0.43] }); }
    for (let k = 0; k < 4; k++) {
      const a = A + Math.PI / 4 + k * Math.PI / 2, n = [Math.cos(a), Math.sin(a)], t = [-n[1], n[0]], p = (o, s, h) => [x + n[0] * o + t[0] * s, y + n[1] * o + t[1] * s, z(h)];
      kit.quad(p(14.25, -2.3, 171), p(14.25, 2.3, 171), p(14.25, 2.3, 226), p(14.25, -2.3, 226), DARK, [0.05, 0.07, 0.11]);
      for (const s of [-2.6, 2.6, -6.6, 6.6, -10.4, 10.4]) for (const [h0, h1] of [[163, 199], [199, 230]]) kit.beam(p(14.2, s, h0), p(14.2, s, h1), Math.abs(s) < 3 ? 1.5 : 1.1, PALE, wash((h0 + h1) / 2 + 6));
      for (const h of [180, 199, 209, 229]) kit.beam(p(14.2, -10.6, h), p(14.2, 10.6, h), 1.4, PALE, wash(h + 6));
      const e = a + Math.PI / 4, cx = x + Math.cos(e) * 17.2, cy = y + Math.sin(e) * 17.2;
      for (const [h0, h1] of [[158, 190], [190, 220], [220, 238]]) kit.loft(rect(cx, cy, 2.7, 2.7, e), z(h0), rect(cx, cy, 2.7, 2.7, e), z(h1), PALE, wash((h0 + h1) / 2 + 8), 0, { top: h1 === 238 });
      kit.loft(rect(cx, cy, 1.9, 1.9, e), z(238), rect(cx, cy, 1.5, 1.5, e), z(243), PALE, wash(243), 0);
    }
    kit.loft(c8(10.6, 3), z(228), c8(10.2, 3), z(236), [0.52, 0.52, 0.52], times(wash(243), 1.25), 0, { topCol: [0.42, 0.42, 0.43] });
    for (const [u, v] of [[-4, -3], [4.4, 2.4]]) kit.loft(ring(x + u, y + v, 2.0, 8), z(236), ring(x + u, y + v, 3.6, 8), z(239.6), [0.66, 0.66, 0.66], times(wash(243), 0.8), 0);
    kit.beam([x, y, z(236)], [x, y, z(247)], 0.7, PALE, [0.1, 0.1, 0.1]); kit.beam([x, y, z(247)], [x, y, z(249)], 1.2, [0.5, 0.1, 0.08], [2.4, 0.11, 0.05], LIGHT.beacon);
  }
}

export function cocoon(kit) {
  const [X, Y, G] = [-6607.2, 3503.2, 0], z = h => G + h, WHITE = [0.71, 0.72, 0.735], GLASS = [0.13, 0.17, 0.22];
  const prof = [[0, 20.5], [14, 22.6], [40, 25.2], [72, 26.4], [104, 25.6], [136, 23.0], [162, 19.4], [182, 15.0], [195, 10.4], [202, 6.0], [204, 3.2]];
  const R = h => { let i = 1; while (i < prof.length - 1 && prof[i][0] < h) i++; const [a, ra] = prof[i - 1], [b, rb] = prof[i], t = (h - a) / (b - a), s = j => { const p = prof[Math.max(0, j - 1)], q = prof[Math.min(prof.length - 1, j + 1)]; return (q[1] - p[1]) / (q[0] - p[0]); }, d = b - a, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * ra + (t3 - 2 * t2 + t) * d * s(i - 1) + (3 * t2 - 2 * t3) * rb + (t3 - t2) * d * s(i); };
  const at = (a, h, k = 1, o = 0) => { const r = R(h) * k + o; return [X + Math.cos(a) * r, Y + Math.sin(a) * r, z(h)]; }, F = [184.8, 304.8, 64.8].map(v => v * D);
  const Z = [0, 8, 16, 26, 38, 52, 68, 84, 100, 116, 130, 143, 155, 166, 175, 183, 190, 196, 200, 203, 204], ang = i => (-50 + 10 * i) * D;
  for (let j = 1; j < Z.length; j++) for (const [k, a0] of F.entries()) {
    const h0 = Z[j - 1], h1 = Z[j], lit = q => { const s = 0.25 + 1.0 * rnd(j * 7.3 + k * 3.1 + q) ** 1.6; return [0.60 * s, 0.63 * s, 0.64 * s]; };
    for (let i = 0; i < 10; i++) kit.quad(at(a0 + ang(i), h0), at(a0 + ang(i + 1), h0), at(a0 + ang(i + 1), h1), at(a0 + ang(i), h1), GLASS, lit(i >> 1), SOME);
    const l = a0 + 50 * D, m = a0 + 60 * D, r = a0 + 70 * D, S = [0.86, 0.74, 0.52].map(v => v * (0.35 + 0.65 * rnd(j * 3.7 + k)));
    kit.quad(at(l, h0), at(m, h0, 0.93), at(m, h1, 0.93), at(l, h1), times(GLASS, 1.25), S, LIGHT.window); kit.quad(at(m, h0, 0.93), at(r, h0), at(r, h1), at(m, h1, 0.93), times(GLASS, 1.25), S, LIGHT.window);
  }
  kit.loft(ring(X, Y, 3.2, 12), 0, ring(X, Y, 3.2, 12), z(204), WHITE, [0.1, 0.1, 0.1], 0, { top: true }); kit.loft(ring(X, Y, 25, 24), 0, ring(X, Y, 25, 24), z(-7), [0.33, 0.335, 0.34], [0.50, 0.40, 0.26], STONY, { topCol: [0.36, 0.36, 0.35] }); kit.loft(ring(X, Y, 17, 18), z(-7), ring(X, Y, 20.3, 18), z(0), times(GLASS, 1.2), [0.62, 0.52, 0.36], SOME, { top: false });
  const lit = h => { const k = 0.05 + 0.20 * sm(110, 204, h) ** 1.5; return [0.93 * k, 1.0 * k, 1.08 * k]; }, n = 8;
  for (const [s, a0] of F.entries()) {
    for (const way of [-1, 1]) for (let h = -92, i = 0; h < 198; i++) {
      const r = k => rnd(i * 5.1 + s * 37 + way * 11 + k), climb = 58 + 52 * r(1), bow = 14 * (r(2) - 0.5), w = 0.55 + 1.15 * r(3) ** 2, p = q => [a0 + way * (-50 + 100 * q) * D, h + climb * q + bow * Math.sin(Math.PI * q)];
      for (let j = 0; j < n; j++) { const [a, h0] = p(j / n), [b, h1] = p((j + 1) / n); if (h0 < 0 || h1 > 203 || h1 < 0) continue; kit.beam(at(a, h0, 1, 0.45), at(b, h1, 1, 0.45), w, WHITE, lit(h0)); }
      h += 7.5 + 9 * r(4);
    }
    for (const e of [-50, 50]) for (let j = 1; j < Z.length; j++) kit.beam(at(a0 + e * D, Z[j - 1], 1, 0.4), at(a0 + e * D, Z[j], 1, 0.4), 1.3, WHITE, lit(Z[j]));
  }
  kit.beam([X, Y, z(204)], [X, Y, z(206.5)], 1.2, [0.5, 0.1, 0.08], [2.4, 0.11, 0.05], LIGHT.beacon);
  const H = [-6569.4, 3507.4], e = [[0, 20.5], [5, 22.2], [10, 20.6], [14.2, 16], [17, 9], [18, 1.5]]; kit.loft(ring(...H, 22, 24), 0, ring(...H, 22, 24), z(0), [0.33, 0.335, 0.34], [0.50, 0.40, 0.26], STONY, { topCol: [0.36, 0.36, 0.35] });
  for (let j = 1; j < e.length; j++) kit.loft(ring(...H, e[j - 1][1], 24), z(e[j - 1][0]), ring(...H, e[j][1], 24), z(e[j][0]), times(GLASS, 1.5), times([0.60, 0.50, 0.35], j < 3 ? 0.9 : 0.3), SOME, { top: j === e.length - 1 });
  for (let i = 0; i < 12; i++) for (const way of [-1, 1]) for (let j = 1; j < e.length; j++) { const p = (k, o) => { const a = (i / 12) * 2 * Math.PI + way * k * 0.16; return [H[0] + Math.cos(a) * (e[k][1] + o), H[1] + Math.sin(a) * (e[k][1] + o), z(e[k][0]) + o]; }; kit.beam(p(j - 1, 0.35), p(j, 0.35), 0.7, WHITE, [0.07, 0.075, 0.08]); }
}

export function dome(kit) {
  const [X, Y, A, G] = [-1637.0, 5058.0, -6 * D, 0], a = 99.6, e = 2.7, f = frame(X, Y, A), z = h => G + h, RIM = 34, TOP = 56.2, WHITE = [0.665, 0.67, 0.67];
  const gauge = (u, v) => (Math.abs(u / a) ** e + Math.abs(v / a) ** e) ** (1 / e), edge = (t, k = 1) => { const c = Math.cos(t), s = Math.sin(t), r = k / (Math.abs(c / a) ** e + Math.abs(s / a) ** e) ** (1 / e); return [r * c, r * s]; };
  const O = Array.from({ length: 64 }, (_, i) => edge((i / 64) * 2 * Math.PI)), out = (k, o = 0) => O.map(([u, v]) => { const l = Math.hypot(u, v); return f(u * k + (u / l) * o, v * k + (v / l) * o); });
  const PANEL = [0.55, 0.545, 0.53]; kit.loft(out(1, -4), 0, out(1, -4), z(9), [0.42, 0.43, 0.45], [0.62, 0.48, 0.30], LIGHT.window, { top: false }); kit.loft(out(1), z(9), out(1, 1.5), z(27), PANEL, [0.05, 0.05, 0.055], 0, { top: false, bottom: true }); kit.loft(out(1, 1.0), z(27), out(1, 1.0), z(30), [0.36, 0.38, 0.41], [0.30, 0.24, 0.15], 0, { top: false }); kit.loft(out(1, 2.4), z(30), out(1, 2.0), z(RIM), WHITE, [0.09, 0.095, 0.10], 0, { top: false, bottom: true });
  for (let i = 0; i < 64; i++) { const j = (i + 1) % 64, p = out(1, 2.0), q = out(0.985); kit.quad([...p[i], z(RIM)], [...p[j], z(RIM)], [...q[j], z(RIM - 0.6)], [...q[i], z(RIM - 0.6)], [0.58, 0.58, 0.575], [0.07, 0.075, 0.08]); if (i % 2) kit.beam([...out(1, 0.3)[i], z(9)], [...out(1, 1.8)[i], z(27)], 0.8, times(PANEL, 0.86), [0.03, 0.03, 0.03]); }
  const h = (u, v) => { const g = Math.min(1, gauge(u, v) / 0.985); return RIM - 0.6 + (TOP - RIM + 0.6) * (1 - g ** 2.3); }, S = 14.6, C = Math.SQRT1_2, uv = (p, q) => [(p - q) * C, (p + q) * C], N = 14, line = i => (i - (N - 1) / 2) * S;
  const nrm = (p, q, dp, dq) => { const d = 0.5, [u, v] = uv(p, q), hp = (h(...uv(p + d, q)) - h(...uv(p - d, q))) / (2 * d) + dp, hq = (h(...uv(p, q + d)) - h(...uv(p, q - d))) / (2 * d) + dq, w = Math.hypot(u, v) > 95 ? 0.7 : 1, n = unit([-(hp - hq) * C * w, -(hp + hq) * C * w, 1]), c = Math.cos(A), s = Math.sin(A); return [n[0] * c - n[1] * s, n[0] * s + n[1] * c, n[2]]; };
  const inside = O.map(([u, v]) => [u * 0.985, v * 0.985]).map(([u, v]) => [(u + v) * C, (v - u) * C]);
  const cut = poly => { for (let i = 0; i < inside.length && poly.length; i++) { const a = inside[i], b = inside[(i + 1) % inside.length], sd = p => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]), out = []; for (let k = 0; k < poly.length; k++) { const p = poly[k], q = poly[(k + 1) % poly.length], dp = sd(p), dq = sd(q); if (dp >= 0) out.push(p); if ((dp >= 0) !== (dq >= 0)) { const t = dp / (dp - dq); out.push([mix(p[0], q[0], t), mix(p[1], q[1], t)]); } } poly = out; } return poly; };
  const glow = (u, v) => { const q = 1 - Math.min(1, gauge(u, v)) ** 2, k = 0.07 + 0.27 * q ** 1.25; return [(1.04 + 0.05 * q) * k, 0.98 * k, (0.92 - 0.10 * q) * k]; };
  for (let i = -1; i < N; i++) for (let j = -1; j < N; j++) {
    const p0 = i < 0 ? -120 : line(i), p1 = i === N - 1 ? 120 : line(i + 1), q0 = j < 0 ? -120 : line(j), q1 = j === N - 1 ? 120 : line(j + 1), P = cut([[p0, q0], [p1, q0], [p1, q1], [p0, q1]]); if (P.length < 3) continue;
    const cp = P.reduce((s, p) => s + p[0], 0) / P.length, cq = P.reduce((s, p) => s + p[1], 0) / P.length, B = 0.085, V = (p, q) => { const [u, v] = uv(p, q); return { x: f(u, v, z(h(u, v))), n: nrm(p, q, -B * Math.max(-1, Math.min(1, (p - cp) / (S / 2))), -B * Math.max(-1, Math.min(1, (q - cq) / (S / 2)))), l: glow(u, v) }; }, m = V(cp, cq), W = P.map(p => V(...p));
    for (let k = 0; k < W.length; k++) { const a = W[k], b = W[(k + 1) % W.length]; soft(kit, [m.x, a.x, b.x], [m.n, a.n, b.n], WHITE, [m.l, a.l, b.l]); }
  }
  for (let i = 0; i < N; i++) for (const w of [0, 1]) { const L = [], g = t => (w ? uv(t, line(i)) : uv(line(i), t)); for (let t = -112; t <= 112; t += 2) if (gauge(...g(t)) < 0.985) L.push(t); if (L.length < 2) continue; const n = Math.max(2, Math.round((L[L.length - 1] - L[0]) / 20)); let last = null; for (let k = 0; k <= n; k++) { const [u, v] = g(mix(L[0], L[L.length - 1], k / n)), p = f(u, v, z(h(u, v) + 0.25)); if (last) kit.beam(last, p, 0.6, [0.50, 0.515, 0.53], times(glow(u, v), 0.42)); last = p; } }
}

export function stadium(kit) {
  const [X, Y, A, G] = [-5013.7, 1976.0, 69.2 * D, 0], f = frame(X, Y, A), z = h => G + h, n = 80, WOOD = [0.50, 0.405, 0.31], WHITE = [0.635, 0.635, 0.625], GREEN = [0.25, 0.30, 0.20];
  const ov = (a, b, e = 2) => Array.from({ length: n }, (_, i) => { const t = (i / n) * 2 * Math.PI, c = Math.cos(t), s = Math.sin(t), r = 1 / (Math.abs(c) ** e + Math.abs(s) ** e) ** (1 / e); return f(a * r * c, b * r * s); });
  const band = (r0, h0, r1, h1, col, lit, { mode = 0, flip = false } = {}) => { for (let i = 0; i < n; i++) { const j = (i + 1) % n, q = [[...r0[i], z(h0)], [...r0[j], z(h0)], [...r1[j], z(h1)], [...r1[i], z(h1)]]; if (flip) q.reverse(); kit.quad(...q, typeof col === 'function' ? col(i) : col, typeof lit === 'function' ? lit(i) : lit, mode); } };
  band(ov(199, 152), -G, ov(183, 136), 0, i => times(GREEN, 0.92 + 0.12 * rnd(i >> 1)), [0.02, 0.025, 0.012]); band(ov(183, 136), 0, ov(166, 119), 0.1, [0.44, 0.43, 0.41], [0.13, 0.10, 0.06]);
  const wall = [168, 121], warm = [0.54, 0.335, 0.155];
  for (const [h0, h1] of [[0, 10], [10, 17.5], [17.5, 25], [25, 36]]) band(ov(...wall), h0, ov(...wall), h1, [0.33, 0.30, 0.27], times([0.62, 0.42, 0.22], h0 ? 0.72 : 0.9), { mode: LIGHT.window });
  for (const [h, o] of [[10, 5.6], [17.5, 6.6], [25, 7.6]]) {
    const r = ov(wall[0] + o, wall[1] + o), w = ov(...wall), m = ov(wall[0] + o - 1.8, wall[1] + o - 1.8);
    band(w, h - 1.6, r, h - 0.2, WOOD, warm); band(r, h - 0.2, r, h + 0.5, times(WOOD, 1.12), times(warm, 0.55)); band(r, h + 0.5, m, h + 0.5, [0.47, 0.455, 0.43], [0.04, 0.03, 0.02]);
    band(m, h + 0.5, m, h + 1.8, i => (rnd(i * 1.9 + h) > 0.16 ? times(GREEN, 0.85 + 0.5 * rnd(i + h)) : WOOD), [0.03, 0.035, 0.015]); band(m, h + 1.8, ov(...wall), h + 1.8, i => times(GREEN, 0.9 + 0.4 * rnd(i * 2.3 + h)), [0.03, 0.035, 0.015]);
  }
  const r0 = ov(176.6, 129.4), r1 = ov(150, 105), r2 = ov(112, 74, 2.25), r3 = ov(88, 53.4, 2.5);
  band(ov(...wall), 34, ov(175.4, 128.2), 40.4, WOOD, times(warm, 0.9)); band(ov(175.4, 128.2), 40.4, r0, 43.2, times(WOOD, 1.05), times(warm, 0.42)); band(r0, 43.2, r0, 44.2, WHITE, [0.06, 0.06, 0.06]);
  const roof = i => times(WHITE, 0.97 + 0.035 * (i % 2)); band(r0, 44.2, r1, 46.6, roof, [0.028, 0.030, 0.034]); band(r1, 46.6, r2, 47.4, roof, [0.028, 0.030, 0.034]); band(r2, 47.4, r3, 46.2, i => times([0.565, 0.58, 0.588], 0.97 + 0.04 * (i % 2)), [0.085, 0.080, 0.065]);
  band(r3, 46.2, r3, 42.6, [0.56, 0.56, 0.55], [0.26, 0.22, 0.15]); band(r3, 42.6, ov(150, 105), 37, WOOD, [0.12, 0.09, 0.05]);
  for (let i = 0; i < n; i += 2) { kit.beam([...r0[i], z(44.5)], [...r1[i], z(46.9)], 0.5, [0.50, 0.51, 0.51], [0.02, 0.02, 0.02]); kit.beam([...r1[i], z(46.9)], [...r2[i], z(47.7)], 0.5, [0.50, 0.51, 0.51], [0.02, 0.02, 0.02]); kit.beam([...r2[i], z(47.7)], [...r3[i], z(46.5)], 0.5, [0.46, 0.47, 0.475], [0.03, 0.03, 0.03]); }
  const SEAT = [[0.31, 0.26, 0.215], [0.35, 0.385, 0.29], [0.50, 0.52, 0.44], [0.60, 0.60, 0.575]], seat = (h, s) => i => { const k = Math.min(2.99, Math.max(0, h * 3 + (rnd(i * 3.3 + s) - 0.5) * 1.5)), a = Math.floor(k); return SEAT[a].map((v, c) => mix(v, SEAT[a + 1][c], k - a)); };
  const T = [[100, 62, 1.5], [116, 78, 9.5], [118, 80, 12.5], [134, 95, 22], [136, 97, 26], [158, 113, 37.5]]; T.forEach(([a, b, h], i) => { if (!i) return; const [a0, b0, h0] = T[i - 1], tier = i % 2; band(ov(a0, b0, 2.25), h0, ov(a, b, 2.25), h, tier ? seat(i / 6, i) : [0.45, 0.44, 0.425], tier ? [0.050, 0.047, 0.038] : [0.18, 0.145, 0.09], { flip: true }); });
  const flat = (r, h, col, lit) => { for (let i = 1; i < n - 1; i++) kit.tri([...r[0], z(h)], [...r[i], z(h)], [...r[i + 1], z(h)], col, lit); };
  flat(ov(101, 63, 2.25), 1.2, [0.46, 0.46, 0.44], [0.06, 0.06, 0.055]); flat(ov(92, 50.5, 2.5), 1.3, [0.47, 0.27, 0.22], [0.10, 0.045, 0.032]); flat(ov(80, 38.5, 2.5), 1.4, [0.27, 0.36, 0.22], [0.055, 0.10, 0.038]);
  for (let i = 0; i < 12; i += 2) { const u = mix(-53, 53, i / 12), w = 106 / 12; kit.quad(f(u, -34, z(1.6)), f(u + w, -34, z(1.6)), f(u + w, 34, z(1.6)), f(u, 34, z(1.6)), [0.31, 0.41, 0.25], [0.070, 0.125, 0.045]); }
}

const BUILD = { tocho, cocoon, dome, stadium, river(kit, GR) { riverBridges(kit); plainBridges(kit, crossingsOf(GR)); } };
export function* sights(kit, parts, GR) { for (const p of parts) if (BUILD[p]) { BUILD[p](kit, GR); yield p; } }
