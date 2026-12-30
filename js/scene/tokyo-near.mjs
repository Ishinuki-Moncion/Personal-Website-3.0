import { LIGHT, ring, rect } from './tokyo-kit.mjs?v=3';

export const FUJI_AT = [139.77477, 35.6270];
export const SPHERE_END = 'east';
export const FUJI = { x: 396, y: -3680.4, a: 33 * Math.PI / 180, long: 213, high: 123.45, sphere: { u: SPHERE_END === 'east' ? 34 : -11, v: 1.5, z: 101, r: 16 },
  office: [-106, -37, -22.3, 7.6], media: [60, 106, -22.3, 33.3], rows: [[-22.3, -17.2], [2.7, 8.2]], across: [[-37, -28.7], [-16.7, -12.9], [9.2, 13], [50, 60]] };

export function fujiTV(kit) {
  const { x: X, y: Y, a: A, high: TOP, sphere: S, office: O, media: M, rows, across } = FUJI, c = Math.cos(A), s = Math.sin(A), HI = TOP - 3;
  const at = (u, v, z) => [X + u * c - v * s, Y + u * s + v * c, z], out = (u0, u1, v0, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => at(u, v, 0).slice(0, 2));
  const METAL = [0.56, 0.59, 0.625], PALE = [0.71, 0.73, 0.75], DARK = [0.32, 0.36, 0.41], ROOF = [0.50, 0.51, 0.52], TILE = [0.55, 0.50, 0.475], WELL = [0.40, 0.42, 0.44], LEAF = [0.27, 0.40, 0.20], WHITE = [0.90, 0.90, 0.88], ROOM = [1.05, 0.88, 0.62], POST = [0.10, 0.11, 0.13], OFF = [0.012, 0.014, 0.014];
  const box = (u0, u1, v0, v1, z0, z1, col = METAL, lit = ROOM, mode = LIGHT.rooms, topCol = ROOF) => kit.loft(out(u0, u1, v0, v1), z0, out(u0, u1, v0, v1), z1, col, lit, mode, { topCol });
  const block = (u, v, hu, hv, z0, z1, col, topCol = col) => box(u - hu, u + hu, v - hv, v + hv, z0, z1, col, OFF, 0, topCol);
  const grid = (p, a0, a1, z0, z1, da, dz, w) => {
    const n = Math.max(1, Math.round((a1 - a0) / da)), m = Math.max(1, Math.round((z1 - z0) / dz));
    for (let i = 0; i <= n; i++) kit.beam(p(a0 + (a1 - a0) * i / n, z0), p(a0 + (a1 - a0) * i / n, z1), w, PALE, POST);
    for (let j = 0; j <= m; j++) kit.beam(p(a0, z0 + (z1 - z0) * j / m), p(a1, z0 + (z1 - z0) * j / m), w, PALE, POST);
  };
  const frame = (u0, u1, v, ...r) => grid((u, z) => at(u, v, z), u0, u1, ...r), side = (u, v0, v1, ...r) => grid((v, z) => at(u, v, z), v0, v1, ...r);
  box(-95, 92, -32, O[2], 0, 14.6, METAL, [0.02, 0.02, 0.025], 0, [0.47, 0.50, 0.45]);
  for (const u of [-64, -38, -4, 20, 66]) block(u, -27.2, 7.5, 3, 14.6, 16.4, [0.25, 0.36, 0.20], LEAF);
  box(O[1], M[0], O[2], 27, 0, 9, DARK, [0.95, 0.80, 0.58]); box(O[1], M[0], O[2], 27, 9, 38, METAL, [0.02, 0.02, 0.025], 0, [0.66, 0.655, 0.63]); box(O[1] - 6, O[1], O[3], 27, 9, 38, METAL, [0.02, 0.02, 0.025], 0, [0.66, 0.655, 0.63]); frame(O[1], M[0], O[2] - 0.5, 15.5, 38, 13.9, 11.2, 1.1); frame(O[1] - 6, M[0], 27.4, 9, 38, 14.7, 14.5, 0.9);
  for (const [u, v, hu, hv] of [[-27, 15, 6.5, 2.3], [11, 21, 8, 4], [37, 21.5, 7, 3], [-5, -7, 7, 5], [-23, -7, 3.5, 6]]) block(u, v, hu, hv, 38, 40.4, [0.25, 0.36, 0.20], LEAF);
  for (let k = 0; k < 6; k++) { const a = (200 - k * 17) * Math.PI / 180; block(S.u + 25 * Math.cos(a), S.v + 25 * Math.sin(a), 1.8, 1.8, 38, 41.6, WHITE); }
  box(...O, 0, 117); frame(O[0], O[1], O[2] - 0.6, 15.5, 117, 11.5, 12.7, 1.3); frame(O[0], O[1], O[3] + 0.6, 0, 117, 11.5, 13, 1.3); side(O[1] + 0.6, O[2], O[3], 38, 117, 10, 13.2, 1.3); side(O[0] - 0.6, O[2], O[3], 0, 117, 10, 13, 1.3);
  box(...M, 0, HI, METAL, ROOM, LIGHT.rooms, TILE); frame(M[0], M[1], M[2] - 0.6, 15.5, HI, 11.5, 13.1, 1.3); frame(M[0], M[1], M[3] + 0.6, 0, HI, 11.5, 13.4, 1.3); side(M[1] + 0.6, M[2], M[3], 0, HI, 13.9, 13.4, 1.3); side(M[0] - 0.6, M[2], M[3], 38, HI, 13.9, 13.7, 1.3);
  for (const z of [56, 82, 109]) {
    for (const [v0, v1] of rows) for (const [u0, u1] of z > 100 && v0 > 0 ? [[O[1], S.u - 15.5], [S.u + 15.5, M[0]]] : [[O[1], M[0]]]) { box(u0, u1, v0, v1, z, z + 7.5, [0.50, 0.55, 0.60], [1.15, 0.98, 0.72]); const f = v0 > 0 ? v1 + 0.6 : v0 - 0.6; frame(u0, u1, f, z, z + 7.5, 13.9, 7.5, 1.2); }
    for (const [u0, u1] of across) box(u0, u1, rows[0][1], rows[1][0], z, z + 7.5, [0.50, 0.55, 0.60], [1.15, 0.98, 0.72]);
  }
  for (const [u0, u1] of across.slice(1, 3)) for (const [v0, v1] of rows) {
    for (const u of [u0 - 2.4, u1 + 2.4]) for (const v of [v0 - 0.9, v1 + 0.9]) box(u - 1.4, u + 1.4, v - 1.4, v + 1.4, 38, 117, PALE, [0.07, 0.08, 0.10], 0);
    for (let z = 46; z < 117; z += 8.9) for (const v of [v0 - 2.3, v1 + 2.3]) kit.beam(at(u0 - 2.4, v, z), at(u1 + 2.4, v, z), 0.9, PALE, POST);
  }
  for (const [u, v, h] of [[-18.2, -25.2, 2.6], [32.7, -25.2, 2.6], [42.9, -25.2, 2.6], [-7.3, 11.8, 3.4]]) block(u, v, h, h, v < 0 ? 14.6 : 38, 100, PALE, WELL);
  const TI = [0.50, 0.53, 0.58], N = 22, K = 12, on = (i, j) => { const b = -Math.PI / 2 + Math.PI * j / K, a = 2 * Math.PI * i / N; return at(S.u + S.r * Math.cos(b) * Math.cos(a), S.v + S.r * Math.cos(b) * Math.sin(a), S.z + S.r * Math.sin(b)); };
  for (let j = 0; j < K; j++) for (let i = 0; i < N; i++) { const mid = j === 5 || j === 6; kit.quad(on(i, j), on(i + 1, j), on(i + 1, j + 1), on(i, j + 1), mid ? [0.16, 0.20, 0.25] : j % 2 ? TI : TI.map(v => v * 1.12), mid ? [1.10, 1.0, 0.80] : [0.13, 0.17, 0.24], 0); }
  for (const j of [3, 5, 7, 9]) for (let i = 0; i < N; i++) kit.beam(on(i, j), on(i + 1, j), 0.6, [0.74, 0.77, 0.81], [0.20, 0.25, 0.33]);
  block(-92, -7.4, 11, 10, 117, 117.4, WELL); for (const u of [-99, -92, -85]) for (const v of [-12.5, -2.5]) block(u, v, 2.4, 2.8, 117.4, 120.4, [0.62, 0.64, 0.66], [0.52, 0.54, 0.56]);
  block(-59, -8.2, 10.6, 9.8, 117, 118.2, [0.50, 0.53, 0.52], [0.47, 0.64, 0.54]); helipad(kit, ...at(-59, -8.2, 0).slice(0, 2), 118.2, A);
  { const w = [68, 100.5, -16.4, 28]; box(...w, HI, HI + 0.4, WELL, OFF, 0, WELL); coping(kit, out(...w), HI + 0.4); block(82, -9.5, 11, 4.5, HI + 0.4, HI + 5, [0.60, 0.62, 0.64], ROOF); block(93.5, 10, 3.5, 11, HI + 0.4, HI + 4, [0.60, 0.62, 0.64], ROOF); }
  for (const [u, v, r, z] of [[75, 21.5, 3.8, HI], [-102.5, 3.6, 2.4, 117], [-102.5, -18.4, 2.4, 117]]) kit.loft(ring(...at(u, v, 0).slice(0, 2), r * 0.5, 10), z, ring(...at(u + 1.2, v - 1.4, 0).slice(0, 2), r, 10), z + 3.5, [0.92, 0.92, 0.91], [0.02, 0.02, 0.02], 0, { topCol: [0.80, 0.81, 0.82] });
  kit.beam(at(92, 10, HI), at(92, 10, TOP + 18), 1.1, [0.85, 0.30, 0.24], [0.4, 0.06, 0.03]); kit.beam(at(92, 10, TOP + 18), at(92, 10, TOP + 20), 2.0, [0.6, 0.1, 0.08], [2.8, 0.12, 0.05], LIGHT.beacon);
  coping(kit, out(...O), 117); coping(kit, out(...M), HI); coping(kit, out(O[1], M[0], O[2], 27), 38);
}

export const BEACH = { u: [-1735, -1050], v: [-3110, -2950], wide: 13 };
export const onBeach = (x, y, shore) => { const c = Math.cos(FUJI.a), s = Math.sin(FUJI.a), u = x * c + y * s, v = -x * s + y * c; return shore < BEACH.wide && u > BEACH.u[0] && u < BEACH.u[1] && v > BEACH.v[0] && v < BEACH.v[1]; };

export function coping(kit, P, z, col = [0.88, 0.88, 0.87]) { P.forEach((p, i) => { const q = P[(i + 1) % P.length]; if (Math.hypot(q[0] - p[0], q[1] - p[1]) > 3) kit.beam([...p, z + 0.7], [...q, z + 0.7], 1.0, col, [0.012, 0.012, 0.014]); }); }
export function helipad(kit, x, y, z, a, r = 8.5) {
  kit.loft(ring(x, y, r, 20), z, ring(x, y, r, 20), z + 1, [0.50, 0.53, 0.52], [0.01, 0.01, 0.01], 0, { topCol: [0.33, 0.45, 0.40] });
  const o = ring(x, y, r * 0.84, 20), W = [0.95, 0.94, 0.90], L = [0.05, 0.05, 0.045]; o.forEach((p, i) => kit.beam([...p, z + 1.3], [...o[(i + 1) % 20], z + 1.3], 0.7, W, L));
  const at = (u, v) => [x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a), z + 1.3], k = r * 0.34;
  kit.beam(at(-k, -k * 1.3), at(-k, k * 1.3), 1.0, W, L); kit.beam(at(k, -k * 1.3), at(k, k * 1.3), 1.0, W, L); kit.beam(at(-k, 0), at(k, 0), 1.0, W, L);
}

const rng = seed => { let s = (seed * 16807 + 12345) % 2147483647; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
const inside = (P, x, y) => { let on = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) on = !on; return on; };
export const outlineOf = (d, b) => { const v0 = d.vertStart[d.ringStart[b]], v1 = d.vertStart[d.ringStart[b] + 1]; return Array.from({ length: v1 - v0 }, (_, i) => [d.xy[2 * (v0 + i)], d.xy[2 * (v0 + i) + 1]]); };
const areaOf = P => Math.abs(P.reduce((k, p, i) => { const q = P[(i + 1) % P.length]; return k + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;

export function* rooftops(kit, d, take, eye, { far = 2700, least = 6e-4, done = null } = {}) {
  let roofs = 0;
  for (let b = 0; b < d.n; b++) {
    const v = 2 * d.vertStart[d.ringStart[b]];
    if (Math.abs(d.xy[v] - eye[0]) > far || Math.abs(d.xy[v + 1] - eye[1]) > far || !take(b)) continue;
    const dist = Math.hypot(d.xy[v] - eye[0], d.xy[v + 1] - eye[1]), P = outlineOf(d, b), area = areaOf(P); if (area < 300 || area / (dist * dist) < least) continue;
    const z = d.height[b], r = rng(b + 7); let long = 0, a = 0; P.forEach((p, i) => { const q = P[(i + 1) % P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > long) { long = l; a = Math.atan2(q[1] - p[1], q[0] - p[0]); } });
    const ca = Math.cos(a), sa = Math.sin(a), U = P.map(([x, y]) => [x * ca + y * sa, -x * sa + y * ca]), u0 = Math.min(...U.map(p => p[0])), u1 = Math.max(...U.map(p => p[0])), v0 = Math.min(...U.map(p => p[1])), v1 = Math.max(...U.map(p => p[1])), L = u1 - u0, W = v1 - v0;
    const at = (u, w) => { const uu = u0 + u * L, vv = v0 + w * W; return [uu * ca - vv * sa, uu * sa + vv * ca]; };
    const put = (u, w, hu, hw, h, col, topCol) => { const [x, y] = at(u, w), o = rect(x, y, hu, hw, a); if (!o.every(p => inside(P, ...p))) return false; kit.loft(o, z, o, z + h, col, [0.010, 0.011, 0.013], 0, { topCol }); return true; };
    roofs++; done?.add(b); coping(kit, P, z);
    const tone = 0.60 + 0.16 * r(), CORE = [tone, tone * 1.01, tone * 1.02], CAP = [0.50 + 0.12 * r(), 0.52, 0.53], UNIT = [0.80, 0.81, 0.82], FAN = [0.36, 0.38, 0.40], tall = z > 84 && Math.min(L, W) > 26 && inside(P, ...at(0.5, 0.5));
    if (tall) helipad(kit, ...at(0.5, 0.5), z, a, Math.min(9, Math.min(L, W) * 0.3));
    const cores = Math.min(4, 1 + Math.floor(area / 3800));
    for (let i = 0; i < cores; i++) { const u = tall ? 0.16 : (i + 0.5) / cores + (r() - 0.5) * 0.12, hu = Math.min(12, L * (0.10 + 0.07 * r()) / Math.sqrt(cores) + 2), hw = Math.min(9, W * (0.12 + 0.08 * r()) + 1); put(u, 0.5 + (r() - 0.5) * 0.24, hu, hw, 3.6 + 2.6 * r(), CORE, CAP) || put(u, 0.5, hu * 0.6, hw * 0.6, 3.4, CORE, CAP); }
    const rows = Math.min(3, 1 + Math.floor(area / 5000)), per = dist < 1700 ? Math.min(14, Math.floor(L / 9)) : 0;
    for (let k = 0; k < rows; k++) { const w = 0.18 + 0.64 * (k + r() * 0.6) / Math.max(1, rows - 0.4), from = r() * 0.3; for (let i = 0; i < per; i++) { const u = 0.08 + 0.84 * (from + (1 - from) * i / Math.max(1, per - 1)); if (r() < 0.22) continue; put(u, w, 1.9, 1.5, 1.8, UNIT, FAN); } }
    yield;
  }
  return roofs;
}

export function roofsOf(d, b, T) {
  const rings = [], out = [], turn = P => Math.sign(P.reduce((k, p, i) => { const q = P[(i + 1) % P.length]; return k + p[0] * q[1] - q[0] * p[1]; }, 0)), z = d.ground[b];
  for (let r = d.ringStart[b]; r < d.ringStart[b + 1]; r++) rings.push(Array.from({ length: d.vertStart[r + 1] - d.vertStart[r] }, (_, i) => [d.xy[2 * (d.vertStart[r] + i)], d.xy[2 * (d.vertStart[r] + i) + 1]]));
  for (const P of rings) if (turn(P) === turn(rings[0])) out.push({ P, wells: [], foot: null, z: z + d.height[b] }); else out.at(-1).wells.push(P);
  if (d.peak[b] > d.height[b] * T.ratio && d.peak[b] > T.min) { const P = out[0].P, c = [0, 1].map(k => P.reduce((s, p) => s + p[k], 0) / P.length); out[0].foot = P.map(p => p.map((v, k) => c[k] + (v - c[k]) * T.inset)); out.push({ P: out[0].foot, wells: [], foot: null, z: z + d.peak[b] }); }
  return out;
}
export function dress(kit, seed, { P, wells, foot, z }) {
  const r = rng(seed * 3 + 11); let long = 0, a = 0; P.forEach((p, i) => { const q = P[(i + 1) % P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > long) { long = l; a = Math.atan2(q[1] - p[1], q[0] - p[0]); } });
  const ca = Math.cos(a), sa = Math.sin(a), into = ([x, y]) => [x * ca + y * sa, -x * sa + y * ca], back = (u, v) => [u * ca - v * sa, u * sa + v * ca], O = P.map(into), holes = [...wells, ...(foot ? [foot] : [])].map(w => w.map(into));
  const us = O.map(p => p[0]), vs = O.map(p => p[1]), u0 = Math.min(...us), u1 = Math.max(...us), v0 = Math.min(...vs), v1 = Math.max(...vs), L = u1 - u0, D = v1 - v0, area = areaOf(P), small = area < 1200, set = [];
  const walls = [O, ...holes].flatMap(Q => Q.map((p, i) => [p, Q[(i + 1) % Q.length]])), on = (u, v) => inside(O, u, v) && !holes.some(h => inside(h, u, v)), spots = [], um = (u0 + u1) / 2, vm = (v0 + v1) / 2;
  const crossed = (u, v, hu, hv) => walls.some(([p, q]) => {
    let from = 0, to = 1; for (const [s, d, h] of [[p[0] - u, q[0] - p[0], hu], [p[1] - v, q[1] - p[1], hv]]) { if (Math.abs(d) < 1e-6) { if (Math.abs(s) > h) return false; continue; } const i = (-h - s) / d, o = (h - s) / d; from = Math.max(from, Math.min(i, o)); to = Math.min(to, Math.max(i, o)); } return from <= to; });
  const fits = (u, v, hu, hv, air) => on(u, v) && !set.some(s => Math.abs(u - s[0]) < hu + s[2] + air && Math.abs(v - s[1]) < hv + s[3] + air) && !crossed(u, v, hu + 1.6, hv + 1.6);
  const toWall = (u, v) => { let d = Infinity; for (const [p, q] of walls) { const x = q[0] - p[0], y = q[1] - p[1], t = Math.min(1, Math.max(0, ((u - p[0]) * x + (v - p[1]) * y) / (x * x + y * y || 1))), a = p[0] + x * t - u, b = p[1] + y * t - v; d = Math.min(d, a * a + b * b); } return Math.sqrt(d); };
  for (let u = u0 + 1; u < u1; u += 2.2) for (let v = v0 + 1; v < v1; v += 2.2) if (on(u, v)) spots.push([u, v, toWall(u, v)]);
  const put = (u, v, hu, hv) => { set.push([u, v, hu, hv]); for (const s of spots) { const x = Math.abs(s[0] - u) - hu, y = Math.abs(s[1] - v) - hv; if (x < s[2] && y < s[2]) s[2] = Math.min(s[2], x > 0 && y > 0 ? Math.sqrt(x * x + y * y) : Math.max(0, x, y)); } };
  const emptiest = (mid = 0) => spots.reduce((m, s) => { const k = s[2] - mid * Math.hypot(s[0] - um, s[1] - vm); return k > m[0] ? [k, s] : m; }, [-1e9, [um, vm, 0]])[1];
  const DARK = [0.012, 0.013, 0.015], tone = 0.60 + 0.16 * r(), felt = 0.46 + 0.10 * r(), WALL = [tone, tone * 1.01, tone * 1.02], CAP = [felt, felt * 1.01, felt * 1.02], UNIT = [0.80, 0.81, 0.82], FAN = [0.36, 0.38, 0.40], KERB = [0.33, 0.34, 0.36], LID = CAP.map(c => c + 0.09);
  const box = (u, v, hu, hv, h0, h1, col, topCol, lit = DARK, mode = 0) => { const o = rect(...back(u, v), hu, hv, a); kit.loft(o, h0, o, h1, col, lit, mode, { topCol }); return o; };
  const stand = (u, v, hu, hv) => { put(u, v, hu, hv); kit.quad(...rect(...back(u, v), hu + 0.7, hv + 0.7, a).map(p => [...p, z + 0.10]), KERB, DARK, 0); };
  const line = (p, q, w, h, col, lit = DARK) => { const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 12)), at = i => [...back(p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n), h]; for (let i = 0; i < n; i++) kit.beam(at(i), at(i + 1), w, col, lit); };
  const bank = (u, v, n) => { stand(u, v, 2.2 * n, 1.5); box(u, v, 2.2 * n, 1.5, z, z + 1.9, UNIT, FAN); for (let i = 1; i < n; i++) line([u + 4.4 * i - 2.2 * n, v - 1.5], [u + 4.4 * i - 2.2 * n, v + 1.5], 0.45, z + 2, UNIT); };
  const tank = (u, v) => { stand(u, v, 1.5, 1.5); const o = ring(...back(u, v), 1.5, 10); kit.loft(o, z, o, z + 3.2, [0.74, 0.76, 0.78], DARK, 0, { topCol: [0.66, 0.68, 0.70] }); };
  const stairs = (u, v, hu = 2.2) => { stand(u, v, hu, 1.5); box(u, v, hu, 1.5, z, z + 3, WALL, CAP, [0.24, 0.19, 0.11], LIGHT.window); };
  const fan = (u, v, h) => { const o = ring(...back(u, v), 1.45, 8).map(p => [...p, h]); for (let k = 1; k < 7; k++) kit.tri(o[0], o[k], o[k + 1], FAN, DARK, 0); };
  kit.over = true; coping(kit, P, z); for (const w of wells) coping(kit, w, z);
  const R = Math.min(10, Math.min(L, D) * 0.28), [pu, pv] = emptiest(0.4), pad = z > 84 && R > 6.5 && fits(pu, pv, R, R, 0), n = Math.min(3, Math.ceil(Math.max(area / 5000, L / 62))); if (pad) { put(pu, pv, R, R); helipad(kit, ...back(pu, pv), z, a, R); }
  for (let i = 0; i < n; i++) {
    const [u, v] = emptiest(n > 1 || pad ? 0 : 0.4), top = z + 5 + 2.6 * r(), side = r() < 0.5 ? 1 : -1, size = s => [Math.min(18, Math.max(4, L * (n > 1 ? 0.13 : 0.18))) * s, Math.min(11, Math.max(3, D * 0.2)) * s], s = [1, 0.8, 0.6, 0.45].find(k => fits(u, v, ...size(k), 1)); if (!s) continue; const [hu, hv] = size(s);
    stand(u, v, hu, hv); coping(kit, box(u, v, hu, hv, z, top, WALL, CAP, [0.34, 0.28, 0.17], LIGHT.window), top);
    const m = Math.min(5, Math.floor((2 * hu - 5) / 5)); for (let k = 0; k < m; k++) { const x = u + (k - (m - 1) / 2) * 5, y = v + side * hv * 0.38; box(x, y, 1.9, 1.9, top, top + 2.4, UNIT, LID); fan(x, y, top + 2.5); }
    if (hv > 6) box(u - side * hu * 0.5, v - side * hv * 0.45, hu * 0.3, hv * 0.28, top, top + 2.9, WALL, LID);
  }
  const rows = Math.max(1, Math.round((D - 7) / 10)), few = [3, 3]; for (let k = 0; k < rows; k++) for (let u = u0 + 4 + 4 * r(), v = rows > 1 ? v0 + 4.6 + (D - 9.2) * k / (rows - 1) : v0 + D * 0.8; u < u1 - 4;) {
    const n = 2 + Math.floor(3 * r()), what = r(), m = [n, 2, 1].find(q => fits(u + 2.2 * q, v, 2.2 * q, 1.5, 1.4));
    if (!m) u += 2.2; else if (what < 0.16 && few[0]-- > 0) { tank(u + 2.2, v); u += 8 + 4 * r(); } else if (what < 0.32 && few[1]-- > 0) { stairs(u + 2.2, v); u += 9 + 4 * r(); } else { bank(u + 2.2 * m, v, m); u += 4.4 * m + 3.5 + 4.5 * r(); }
  }
  for (const most = small ? 4.6 : 6.4;;) { const [u, v, free] = emptiest(); if (free < most && (set.length || !fits(u, v, 1.5, 1.5, 0))) break; if (!set.length) stairs(u, v, 1.5); else if (few[0]-- > 0) tank(u, v); else bank(u, v, fits(u, v, 4.4, 1.5, 1.4) ? 2 : 0.68); }
  const IN = 2.7, way = Math.sign(O.reduce((s, p, i) => { const q = O[(i + 1) % O.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) * IN, side = (o, d, c) => (d[0] - o[0]) * (c[1] - o[1]) - (d[1] - o[1]) * (c[0] - o[0]); if (!small) O.forEach((p, i) => {
    const q = O[(i + 1) % O.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), x = (q[0] - p[0]) / l, y = (q[1] - p[1]) / l, from = [p[0] - y * way + IN * x, p[1] + x * way + IN * y], to = [q[0] - y * way - IN * x, q[1] + x * way - IN * y];
    if (l > 9 && on(...from) && on(...to) && !walls.some(([c, d]) => side(from, to, c) * side(from, to, d) < 0 && side(c, d, from) * side(c, d, to) < 0)) line(from, to, 0.4, z + 0.45, [0.72, 0.73, 0.74], [0.03, 0.03, 0.035]);
  });
  for (const [n, o, k] of [[L, u0, 0], [D, v0, 1]]) for (let i = 1, c = Math.max(1, Math.round(n / 8.4)); i < c; i++) {
    const s = o + n * i / c, at = t => (k ? [t, s] : [s, t]), across = Q => { const t = []; Q.forEach((p, j) => { const q = Q[(j + 1) % Q.length]; if (p[k] < s !== q[k] < s) t.push(p[1 - k] + (q[1 - k] - p[1 - k]) * (s - p[k]) / (q[k] - p[k])); }); t.sort((x, y) => x - y); return t.flatMap((x, j) => (j % 2 ? [] : [[x, t[j + 1]]])); };
    const shut = [...holes.flatMap(across), ...set.filter(b => Math.abs(b[k] - s) < b[2 + k] + 0.7).map(b => [b[1 - k] - b[3 - k] - 0.7, b[1 - k] + b[3 - k] + 0.7])].sort((x, y) => x[0] - y[0]);
    for (const [first, last] of across(O)) { let t = first; for (const [from, to] of [...shut, [last, Infinity]]) { const end = Math.min(from, last); if (end - t > 0.8) line(at(t), at(end), 0.26, z + 0.16, [0.30, 0.31, 0.33], [0.02, 0.02, 0.024]); t = Math.max(t, to); } }
  }
  kit.over = false; return set.map(([u, v, hu, hv]) => [...back(u, v), hu, hv]);
}
export const LOW = 0.5;
export function dressLow(kit, { P, z }) {
  const [A, B, , D] = P, L = Math.hypot(B[0] - A[0], B[1] - A[1]), W = Math.hypot(D[0] - A[0], D[1] - A[1]), u = [(B[0] - A[0]) / L, (B[1] - A[1]) / L], v = [(D[0] - A[0]) / W, (D[1] - A[1]) / W], at = (s, t, h) => [A[0] + u[0] * s + v[0] * t, A[1] + u[1] * s + v[1] * t, z + h], a = Math.atan2(u[1], u[0]), DARK = [0.012, 0.013, 0.015];
  const flat = (s0, s1, t0, t1, h, col, lit = DARK) => kit.quad(at(s0, t0, h), at(s1, t0, h), at(s1, t1, h), at(s0, t1, h), col, lit, 0), box = (s, t, hs, ht, h, col, top, lit = DARK) => { const o = rect(...at(s, t, 0).slice(0, 2), hs, ht, a); kit.loft(o, z + 0.02, o, z + h, col, DARK, 0, { topCol: top, topLit: lit }); };
  flat(0.35, L - 0.35, 0.35, W - 0.35, 0.03, [0.485, 0.495, 0.49]); for (let s = 1.9; s < L - 0.8; s += 1.55) flat(s - 0.05, s + 0.05, 0.35, W - 0.35, 0.05, [0.39, 0.40, 0.40]); flat(0.35, L - 0.35, W - 0.75, W - 0.5, 0.05, [0.34, 0.35, 0.36]);
  const n = Math.max(2, Math.round(L / 3.2)); for (let i = 0; i < n; i++) box(L * (i + 0.5) / n, W * 0.30, 0.72, 0.62, 0.34, [0.80, 0.81, 0.80], [0.27, 0.37, 0.46], [0.10, 0.085, 0.06]);
  for (const [t, from, to] of [[0.60, 0.10, 0.62], [0.74, 0.30, 0.90]]) box(L * (from + to) / 2, W * t, L * (to - from) / 2, 0.26, 0.42, [0.70, 0.715, 0.73], [0.79, 0.80, 0.81]); box(L * 0.82, W * 0.55, 0.55, 0.5, 0.45, [0.60, 0.61, 0.63], [0.68, 0.69, 0.70]);
}
export function* overflown(kit, d, list, T) { for (const b of list) { for (const roof of roofsOf(d, b, T)) dress(kit, b, roof); yield; } }

export function roadTrees(runs, [cx, cy, r], free, { gap = 13, off = 17, cap = 700 } = {}) {
  const out = [], h = i => { const v = Math.sin(i * 91.7) * 43758.5453; return v - Math.floor(v); }, near = [];
  for (const run of runs) for (let i = 1; i < run.length; i++) { const [ax, ay] = run[i - 1], [bx, by] = run[i]; if (Math.min(ax, bx) < cx + r + 30 && Math.max(ax, bx) > cx - r - 30 && Math.min(ay, by) < cy + r + 30 && Math.max(ay, by) > cy - r - 30) near.push([ax, ay, bx - ax, by - ay]); }
  const onRoad = (x, y) => near.some(([ax, ay, dx, dy]) => { const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(ax + dx * t - x, ay + dy * t - y) < off - 2; });
  for (const run of runs) for (let i = 1; i < run.length; i++) {
    const [ax, ay] = run[i - 1], [bx, by] = run[i], l = Math.hypot(bx - ax, by - ay); if (l < 1 || Math.min(Math.hypot(ax - cx, ay - cy), Math.hypot(bx - cx, by - cy)) > r + l) continue;
    const ux = (bx - ax) / l, uy = (by - ay) / l;
    for (let s = gap / 2; s < l; s += gap) for (const q of [-1, 1]) {
      const k = out.length + i * 7 + s, x = ax + ux * s - uy * q * (off + 2 * h(k)), y = ay + uy * s + ux * q * (off + 2 * h(k + 3));
      if (out.length < cap * 5 && Math.hypot(x - cx, y - cy) < r && h(k + 5) > 0.12 && free(x, y) && !onRoad(x, y)) out.push(x, y, 2.7 + 1.3 * h(k + 1), 6 + 2.6 * h(k + 2), h(k + 4) * 0.7);
    }
  }
  return out;
}
