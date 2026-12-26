/* What the opening view of the Tokyo level has nearest to the eye, made by hand on top of the city's plain blocks: Odaiba stands
 * six hundred metres off along the ring's lower edge and takes more pixels than anything else in it.
 * - THE FUJI TV BUILDING (Kenzo Tange, 1996), in place of its block: a slab 213 x 60 m in the data, which is only its outline.
 * - ROOFS seen from above: a coping round each, machine rooms, rows of cooling units, and the landing circle that Tokyo asks of
 *   its towers.
 * - ROWS OF TREES along the main roads.
 * Public sizes, shapes by eye; no data beyond what the level loads. Drawn with tokyo-kit.mjs. Pure: no three.js, no DOM
 * (tests/unit/tokyo-near.test.mjs). */
import { LIGHT, ring, rect } from './tokyo-kit.mjs?v=2';

export const FUJI_AT = [139.77477, 35.6270];
/** Which tower the sphere hangs beside: 'east' or 'west'. Not confirmed: no source says it outright, only that the view from it is open to the west and the north.
    This one word turns it round. */
export const SPHERE_END = 'east';
/** Its frame: the middle of its footprint in the city's data, and the way its long side runs. */
export const FUJI = { x: 396, y: -3680.4, a: 33 * Math.PI / 180, long: 213, high: 123.45, sphere: { u: SPHERE_END === 'east' ? 43 : -26, v: -13, z: 101, r: 16 } };   // twenty metres from its tower

/** Two towers over a block of studios, three glazed corridors between them, and the sphere (32 m across, 25 storeys up) caught in the
    corridors beside one of the towers (SPHERE_END). */
export function fujiTV(kit) {
  const { x: X, y: Y, a: A, high: TOP, sphere: S } = FUJI, c = Math.cos(A), s = Math.sin(A);
  const at = (u, v, z) => [X + u * c - v * s, Y + u * s + v * c, z], out = (u0, u1, v0, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => at(u, v, 0).slice(0, 2));
  const METAL = [0.56, 0.59, 0.625], PALE = [0.71, 0.73, 0.75], DARK = [0.32, 0.36, 0.41], ROOF = [0.50, 0.51, 0.52], ROOM = [1.05, 0.88, 0.62];
  const box = (u0, u1, v0, v1, z0, z1, col = METAL, lit = ROOM, mode = LIGHT.rooms, topCol = ROOF) => kit.loft(out(u0, u1, v0, v1), z0, out(u0, u1, v0, v1), z1, col, lit, mode, { topCol });
  /** the building's order, on a face: posts and belts of pale metal standing on it */
  const frame = (u0, u1, v, z0, z1, du, dz, w) => {
    const n = Math.max(1, Math.round((u1 - u0) / du)), m = Math.max(1, Math.round((z1 - z0) / dz));
    for (let i = 0; i <= n; i++) kit.beam(at(u0 + (u1 - u0) * i / n, v, z0), at(u0 + (u1 - u0) * i / n, v, z1), w, PALE, [0.10, 0.11, 0.13]);
    for (let j = 0; j <= m; j++) kit.beam(at(u0, v, z0 + (z1 - z0) * j / m), at(u1, v, z0 + (z1 - z0) * j / m), w, PALE, [0.10, 0.11, 0.13]);
  };
  const side = (u, v0, v1, z0, z1, dv, dz, w) => {
    const n = Math.max(1, Math.round((v1 - v0) / dv)), m = Math.max(1, Math.round((z1 - z0) / dz));
    for (let i = 0; i <= n; i++) kit.beam(at(u, v0 + (v1 - v0) * i / n, z0), at(u, v0 + (v1 - v0) * i / n, z1), w, PALE, [0.10, 0.11, 0.13]);
    for (let j = 0; j <= m; j++) kit.beam(at(u, v0, z0 + (z1 - z0) * j / m), at(u, v1, z0 + (z1 - z0) * j / m), w, PALE, [0.10, 0.11, 0.13]);
  };
  // the studios: metal over two storeys of glass, a garden on their roof
  box(-105, 105, -32, 26, 0, 9, DARK, [0.95, 0.80, 0.58]); box(-106, 106, -33, 27, 9, 38, METAL, [0.02, 0.02, 0.025], 0, [0.66, 0.655, 0.63]);
  frame(-106, 106, -33.4, 9, 38, 17.7, 14.5, 0.9); side(106.4, -33, 27, 9, 38, 15, 14.5, 0.9);
  for (const [u, v] of [[-30, 8], [-12, 12], [6, 8], [24, 12]]) kit.loft(rect(...at(u, v, 0).slice(0, 2), 6.5, 4, A), 38, rect(...at(u, v, 0).slice(0, 2), 6.5, 4, A), 40.5, [0.25, 0.36, 0.20], [0.01, 0.014, 0.01], 0, { topCol: [0.27, 0.40, 0.20] });
  // the office tower to the west, the media tower to the east
  box(-105, -46, -31, 13, 38, 117); frame(-105, -46, -31.6, 38, 117, 11.8, 13.2, 1.3); side(-45.4, -31, 13, 38, 117, 14.7, 13.2, 1.3);
  box(63, 104, -31, 31, 38, TOP - 3); frame(63, 104, -31.6, 38, TOP - 3, 10.3, 13.7, 1.3); side(104.6, -31, 31, 38, TOP - 3, 15.5, 13.7, 1.3);
  // the corridors, and the posts that carry them
  for (const z of [56, 82, 109]) { box(-46, 63, -19, -7, z, z + 7.5, [0.50, 0.55, 0.60], [1.15, 0.98, 0.72]); frame(-46, 63, -19.6, z, z + 7.5, 13.6, 7.5, 1.2); }
  for (const u of [-21, 9]) for (const [du, v] of [[-5, -21], [5, -21], [-5, -5], [5, -5]]) kit.loft(rect(...at(u + du, v, 0).slice(0, 2), 1.5, 1.5, A), 38, rect(...at(u + du, v, 0).slice(0, 2), 1.5, 1.5, A), 117, PALE, [0.07, 0.08, 0.10], 0);
  for (const u of [-21, 9]) for (let z = 46; z < 117; z += 8.9) { kit.beam(at(u - 5, -21, z), at(u + 5, -21, z), 0.9, PALE, [0.10, 0.11, 0.13]); kit.beam(at(u + 6.5, -21, z), at(u + 6.5, -5, z), 0.9, PALE, [0.10, 0.11, 0.13]); }
  // the sphere: titanium, a belt of windows round its middle
  const TI = [0.50, 0.53, 0.58], N = 22, M = 12, on = (i, j) => { const b = -Math.PI / 2 + Math.PI * j / M, a = 2 * Math.PI * i / N; return at(S.u + S.r * Math.cos(b) * Math.cos(a), S.v + S.r * Math.cos(b) * Math.sin(a), S.z + S.r * Math.sin(b)); };
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const mid = j === 5 || j === 6; kit.quad(on(i, j), on(i + 1, j), on(i + 1, j + 1), on(i, j + 1), mid ? [0.16, 0.20, 0.25] : j % 2 ? TI : TI.map(v => v * 1.12), mid ? [1.10, 1.0, 0.80] : [0.13, 0.17, 0.24], 0); }
  for (const j of [3, 5, 7, 9]) for (let i = 0; i < N; i++) kit.beam(on(i, j), on(i + 1, j), 0.6, [0.74, 0.77, 0.81], [0.20, 0.25, 0.33]);
  // what stands on the roofs
  for (const [u, v, r] of [[-60, 17, 3.4], [-70, 18, 2.6], [40, 18, 3.8], [52, 19, 2.8]]) kit.loft(ring(...at(u, v, 0).slice(0, 2), r * 0.5, 10), 38, ring(...at(u + 1.2, v - 1.4, 0).slice(0, 2), r, 10), 41.5, [0.92, 0.92, 0.91], [0.02, 0.02, 0.02], 0, { topCol: [0.80, 0.81, 0.82] });   // the dishes
  kit.beam(at(92, 14, TOP - 3), at(92, 14, TOP + 18), 1.1, [0.85, 0.30, 0.24], [0.4, 0.06, 0.03]); kit.beam(at(92, 14, TOP + 18), at(92, 14, TOP + 20), 2.0, [0.6, 0.1, 0.08], [2.8, 0.12, 0.05], LIGHT.beacon);
  helipad(kit, ...at(-78, -9, 0).slice(0, 2), 117, A); coping(kit, out(-105, -46, -31, 13), 117); coping(kit, out(63, 104, -31, 31), TOP - 3); coping(kit, out(-106, 106, -33, 27), 38);
  kit.loft(rect(...at(80, 8, 0).slice(0, 2), 11, 9, A), TOP - 3, rect(...at(80, 8, 0).slice(0, 2), 11, 9, A), TOP + 2.5, [0.56, 0.58, 0.60], [0.01, 0.01, 0.012], 0, { topCol: [0.42, 0.43, 0.44] });
}

/** The beach of the inner bay below it: sand, and no tree on it. Its box in the frame of Odaiba's own grid (metres turned by FUJI.a, from the
    level's origin); tokyo-relight.mjs lays the sand. */
export const BEACH = { u: [-1735, -1050], v: [-3110, -2950], wide: 13 };
export const onBeach = (x, y, shore) => { const c = Math.cos(FUJI.a), s = Math.sin(FUJI.a), u = x * c + y * s, v = -x * s + y * c; return shore < BEACH.wide && u > BEACH.u[0] && u < BEACH.u[1] && v > BEACH.v[0] && v < BEACH.v[1]; };

/** The low wall round a roof: a pale line that says where the roof ends. */
export function coping(kit, P, z, col = [0.88, 0.88, 0.87]) { P.forEach((p, i) => { const q = P[(i + 1) % P.length]; if (Math.hypot(q[0] - p[0], q[1] - p[1]) > 3) kit.beam([...p, z + 0.7], [...q, z + 0.7], 1.0, col, [0.012, 0.012, 0.014]); }); }
/** The landing circle on a tower's roof. */
export function helipad(kit, x, y, z, a, r = 8.5) {
  kit.loft(ring(x, y, r, 20), z, ring(x, y, r, 20), z + 1, [0.50, 0.53, 0.52], [0.01, 0.01, 0.01], 0, { topCol: [0.33, 0.45, 0.40] });
  const o = ring(x, y, r * 0.84, 20), W = [0.95, 0.94, 0.90], L = [0.05, 0.05, 0.045]; o.forEach((p, i) => kit.beam([...p, z + 1.3], [...o[(i + 1) % 20], z + 1.3], 0.7, W, L));
  const at = (u, v) => [x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a), z + 1.3], k = r * 0.34;
  kit.beam(at(-k, -k * 1.3), at(-k, k * 1.3), 1.0, W, L); kit.beam(at(k, -k * 1.3), at(k, k * 1.3), 1.0, W, L); kit.beam(at(-k, 0), at(k, 0), 1.0, W, L);
}

const rng = seed => { let s = (seed * 16807 + 12345) % 2147483647; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
const inside = (P, x, y) => { let on = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) on = !on; return on; };
/** The outline of a block of a city file ([x, y] arrays). */
export const outlineOf = (d, b) => { const v0 = d.vertStart[d.ringStart[b]], v1 = d.vertStart[d.ringStart[b] + 1]; return Array.from({ length: v1 - v0 }, (_, i) => [d.xy[2 * (v0 + i)], d.xy[2 * (v0 + i) + 1]]); };
const areaOf = P => Math.abs(P.reduce((k, p, i) => { const q = P[(i + 1) % P.length]; return k + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;

/** What stands on the roofs near the eye, of the blocks take(b) wants, where a roof is large enough to the eye (its area over its distance
    squared). A generator: it yields after each roof, so the level can build it in slices; it returns how many roofs got any. */
export function* rooftops(kit, d, take, eye, { far = 2700, least = 6e-4 } = {}) {
  let roofs = 0;
  for (let b = 0; b < d.n; b++) {
    const v = 2 * d.vertStart[d.ringStart[b]];
    if (Math.abs(d.xy[v] - eye[0]) > far || Math.abs(d.xy[v + 1] - eye[1]) > far || !take(b)) continue;
    const dist = Math.hypot(d.xy[v] - eye[0], d.xy[v + 1] - eye[1]), P = outlineOf(d, b), area = areaOf(P); if (area < 300 || area / (dist * dist) < least) continue;
    const z = d.height[b], r = rng(b + 7); let long = 0, a = 0; P.forEach((p, i) => { const q = P[(i + 1) % P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > long) { long = l; a = Math.atan2(q[1] - p[1], q[0] - p[0]); } });
    const ca = Math.cos(a), sa = Math.sin(a), U = P.map(([x, y]) => [x * ca + y * sa, -x * sa + y * ca]), u0 = Math.min(...U.map(p => p[0])), u1 = Math.max(...U.map(p => p[0])), v0 = Math.min(...U.map(p => p[1])), v1 = Math.max(...U.map(p => p[1])), L = u1 - u0, W = v1 - v0;
    const at = (u, w) => { const uu = u0 + u * L, vv = v0 + w * W; return [uu * ca - vv * sa, uu * sa + vv * ca]; };
    /** a box on the roof where it fits: its middle by its share of the roof, half sizes in metres */
    const put = (u, w, hu, hw, h, col, topCol) => { const [x, y] = at(u, w), o = rect(x, y, hu, hw, a); if (!o.every(p => inside(P, ...p))) return false; kit.loft(o, z, o, z + h, col, [0.010, 0.011, 0.013], 0, { topCol }); return true; };
    roofs++; coping(kit, P, z);
    const tone = 0.60 + 0.16 * r(), CORE = [tone, tone * 1.01, tone * 1.02], CAP = [0.50 + 0.12 * r(), 0.52, 0.53], UNIT = [0.80, 0.81, 0.82], FAN = [0.36, 0.38, 0.40], tall = z > 84 && Math.min(L, W) > 26 && inside(P, ...at(0.5, 0.5));
    if (tall) helipad(kit, ...at(0.5, 0.5), z, a, Math.min(9, Math.min(L, W) * 0.3));
    const cores = Math.min(4, 1 + Math.floor(area / 3800));   // machine rooms and stairs
    for (let i = 0; i < cores; i++) { const u = tall ? 0.16 : (i + 0.5) / cores + (r() - 0.5) * 0.12, hu = Math.min(12, L * (0.10 + 0.07 * r()) / Math.sqrt(cores) + 2), hw = Math.min(9, W * (0.12 + 0.08 * r()) + 1); put(u, 0.5 + (r() - 0.5) * 0.24, hu, hw, 3.6 + 2.6 * r(), CORE, CAP) || put(u, 0.5, hu * 0.6, hw * 0.6, 3.4, CORE, CAP); }
    const rows = Math.min(3, 1 + Math.floor(area / 5000)), per = dist < 1700 ? Math.min(14, Math.floor(L / 9)) : 0;   // cooling units in rows along the roof
    for (let k = 0; k < rows; k++) { const w = 0.18 + 0.64 * (k + r() * 0.6) / Math.max(1, rows - 0.4), from = r() * 0.3; for (let i = 0; i < per; i++) { const u = 0.08 + 0.84 * (from + (1 - from) * i / Math.max(1, per - 1)); if (r() < 0.22) continue; put(u, w, 1.9, 1.5, 1.8, UNIT, FAN); } }
    yield;
  }
  return roofs;
}

/** Trees in rows along the main roads near the eye, on none of them: [x, y, radius, height, hash] each, as tokyo-kit.mjs treeSpots gives
    them. runs: the roads; free(x, y): nothing stands there. */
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
