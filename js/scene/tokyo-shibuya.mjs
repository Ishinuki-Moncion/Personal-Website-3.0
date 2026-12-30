import { LIGHT, once, rect, ring } from './tokyo-kit.mjs?v=3';
import { SHIBUYA } from './tokyo-places.mjs?v=1';
import { SHEEN, floor, wayOf } from './tokyo-street.mjs?v=1';

const [X, Y] = SHIBUYA.c, at = ([x, y], z = 0) => [X + x, Y + y, z], mix = (a, b, k) => a + (b - a) * k;
const ASPH = [0.27, 0.275, 0.285], PAVE = [0.50, 0.49, 0.475], KERB = [0.60, 0.59, 0.57], STONE = [0.60, 0.585, 0.555], LINE = [0.86, 0.86, 0.84], POST = [0.30, 0.31, 0.32], STEEL = [0.70, 0.71, 0.73], CONC = [0.47, 0.46, 0.44];
const SHOPS = [0.115, 0.092, 0.080], ROAD = [0.016, 0.014, 0.017], PAINT = [0.04, 0.036, 0.034];

const KERBS = {
  northWest: [[-122, 24.5], [-98, 14.3], [-75, 13.5], [-55, 15], [-40, 13.8], [-20, 12.5], [-8, 16], [2, 22], [9.5, 36], [14.5, 66], [20, 94], [21.5, 120], [22, 170]],
  northEast: [[35, 170], [34.5, 120], [33, 92], [27.5, 64], [22, 34], [20, 22], [20.5, 13], [27, 6.5], [34, 5], [60, 3], [100, 1.6], [150, 0]],
  east: [[150, -18], [100, -17.5], [62, -15.6]],
  southWest: [[-41, -80], [-38.5, -54], [-32.5, -26], [-33, -17], [-40, -4.2], [-55, -3.2], [-75, -4.2], [-98, -4.6], [-122, -14.6]],
  bunkamuraNorth: [[-320, 120], [-185, 56], [-136, 31.5], [-122, 24.5]], bunkamuraSouth: [[-185, 43.5], [-320, 107]], dogenzakaSouth: [[-122, -14.6], [-136, -20.2], [-185, -36]],
};
const WALLS = {
  northWest: [[-122, 40], [-98, 36], [-75, 36], [-55, 36], [-42, 38], [-28, 42], [-16, 46], [-8, 52], [0, 60], [3, 76], [7, 100], [9, 122], [9, 170]],
  northEast: [[49, 170], [49, 120], [47, 90], [43, 64], [39, 42], [39, 34], [40, 28], [43, 24], [48, 22], [62, 20], [100, 20], [150, 20]],
  east: [[150, -40], [100, -40], [62, -40]],
  southWest: [[-60, -80], [-58, -54], [-54, -34], [-54, -30], [-54, -24], [-58, -22], [-75, -24], [-98, -26], [-122, -34]],
  bunkamuraNorth: [[-320, 136], [-185, 72], [-138, 50], [-122, 40]], bunkamuraSouth: [[-185, 28], [-320, 91]], dogenzakaSouth: [[-122, -34], [-138, -38], [-185, -52]],
};
const SQUARE = [[-28, -80], [62, -80], [62, -15.6], [34, -13], [20, -14.5], [4, -17], [-10, -22], [-19.5, -29], [-25.5, -54]], POINT = [[-122, 1.5], [-122, 12.5], [-136, 20.6], [-185, 43.5], [-185, 38], [-150, 8], [-185, -16], [-185, -20.4], [-136, -4.0]];
export const MIDDLE = [[34, -13], [34, 5], [27, 6.5], [20.5, 13], [20, 22], [22, 34], [9.5, 36], [2, 22], [-8, 16], [-20, 12.5], [-40, 13.8], [-40, -4.2], [-33, -17], [-32.5, -26], [-19.5, -29], [-10, -22], [4, -17], [20, -14.5]];
export const OUT = [
  [[[-40, 13.8], [-55, 15], [-75, 13.5], [-98, 14.3], [-122, 24.5]], [[-40, -4.2], [-55, -3.2], [-75, -4.2], [-98, -4.6], [-122, -14.6]]],
  [[[-122, 24.5], [-136, 31.5], [-185, 56], [-320, 120]], [[-122, 12.5], [-136, 20.6], [-185, 43.5], [-320, 107]]], [[[-122, 1.5], [-136, -4.0], [-185, -20.4]], [[-122, -14.6], [-136, -20.2], [-185, -36]]],
  [[[22, 34], [27.5, 64], [33, 92], [34.5, 120], [35, 170]], [[9.5, 36], [14.5, 66], [20, 94], [21.5, 120], [22, 170]]],
  [[[34, -13], [62, -15.6], [100, -17.5], [150, -18]], [[34, 5], [60, 3], [100, 1.6], [150, 0]]],
  [[[-32.5, -26], [-38.5, -54], [-41, -80]], [[-19.5, -29], [-25.5, -54], [-28, -80]]],
];
export const LANE = [[-19, 25], [-30, 35], [-50, 54], [-62, 63], [-80, 67], [-130, 81]];
export const STRIPES = [[[-26, 12.9], [-36, -11], 4], [[-32.8, -20], [-13, -24.2], 4], [[29.5, 6], [27.5, -13.8], 4], [[4, 25.5], [20.4, 22.5], 4], [[8, -15.8], [-6, 16.9], 5]];
export const SHIBUYA_CARS = { c: SHIBUYA.c, cycle: 42, comes: [17.6, 3.15], still: 35, ways: [
  { pts: [[-185, -28.2], [-136, -12], [-122, -6.6], [-98, 4.85], [-75, 4.65], [-55, 5.9], [-40, 4.8], [34, -4], [60, -6.2], [100, -8], [150, -9]], starts: 0, holds: [42.5, 38], lanes: [2.7, 6.2], n: 7 },
  { pts: [[28.5, 170], [28, 120], [26.5, 93], [21, 65], [15.75, 35], [12.5, 27], [-20.5, -17], [-26, -27.5], [-32, -54], [-34.5, -80], [-36, -96]], starts: 14, holds: [37.5, 42], lanes: [3.2], n: 5 },
] };

export const DECK = 5.6; const TRACKS = { yamanote: [[84.5, -92], [76, -48], [70, -15], [62.5, 18], [61, 51], [64, 85], [67, 118], [70, 152], [72, 172]], saikyo: [[95.5, -92], [86, -48], [78.5, -15], [73.5, 2], [73, 29], [74, 58], [76, 87], [78, 117], [80, 146], [82, 172]] };
const beside = (pts, off) => pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [p[0] + (b[1] - a[1]) / l * off, p[1] - (b[0] - a[0]) / l * off]; });
const xAt = (pts, y) => { let i = 1; while (i < pts.length - 1 && pts[i][1] < y) i++; const [a, b] = [pts[i - 1], pts[i]]; return mix(a[0], b[0], (y - a[1]) / (b[1] - a[1])); };
export const TRAINS = { period: 52, speed: 15, pull: 0.8, sets: [
  { on: beside(TRACKS.yamanote, 1.9), way: -1, from: 0, cars: 11, col: [0.52, 0.76, 0.23] }, { on: beside(TRACKS.yamanote, -1.9), way: 1, from: 23, cars: 11, col: [0.52, 0.76, 0.23] },
  { on: beside(TRACKS.saikyo, 1.9), way: -1, from: 35, cars: 10, col: [0.10, 0.63, 0.52] }, { on: beside(TRACKS.saikyo, -1.9), way: 1, from: 9, cars: 10, col: [0.95, 0.45, 0.10] },
] };

export const DRUM = { at: [-135.6, 8.9], r: 8.4 };
const FRONT = { a: [-15.7, 28.5], b: [1.3, 30.5], c: [5.3, 49] }, NORTH = { a: [25.8, 19.5], b: [33.3, 11.5], c: [49.3, 10], d: [51.8, 62.5] }, SOUTH = { a: [-45.2, -54.5], b: [-38.2, -20.5], c: [-46.7, -10.5] };
export const SCREENS = [
  { on: [FRONT.a, FRONT.b, FRONT.c], from: 0.8, to: 26.5, z: [13, 38], seed: 0.13 }, { on: [NORTH.a, NORTH.b, NORTH.c], from: 1.0, to: 25.8, z: [14.5, 27], seed: 0.47 },
  { on: [SOUTH.b, SOUTH.c], from: 0.8, to: 12.3, z: [8.5, 17], seed: 0.71 }, { on: [SOUTH.b, SOUTH.c], from: 0.8, to: 12.3, z: [18.5, 30.5], seed: 0.29 }, { on: [SOUTH.a, SOUTH.b], from: 23, to: 33.6, z: [11, 29], seed: 0.83 },
  { on: [[-94.2, 24], [-73.2, 20]], from: 11.5, to: 20.4, z: [14, 26], seed: 0.58 },
];
const RED = [0.86, 0.13, 0.13], GOLD = [0.96, 0.70, 0.12], SKY = [0.13, 0.60, 0.82], PINK = [0.90, 0.20, 0.50], WHITE = [0.88, 0.87, 0.83], BLUE = [0.14, 0.27, 0.78], LEAF = [0.12, 0.56, 0.30];
export const BOARDS = [
  [[-67.2, 21.5], [-36.2, 25], 1, 8, 5.2, 9.4, RED], [[-67.2, 21.5], [-36.2, 25], 8.6, 17.5, 5.2, 9.4, WHITE], [[-67.2, 21.5], [-36.2, 25], 18.2, 30, 5.2, 9.4, GOLD], [[-67.2, 21.5], [-36.2, 25], 3, 12, 11, 18.5, SKY], [[-67.2, 21.5], [-36.2, 25], 20, 29.5, 11, 18.5, PINK],
  [[-94.2, 24], [-73.2, 20], 1, 4.2, 7, 27, RED], [[-94.2, 24], [-73.2, 20], 5, 10.5, 5, 9.5, GOLD], [[-121.7, 33.5], [-103.7, 25], 2, 17, 4.6, 8.6, WHITE], [[-121.7, 33.5], [-103.7, 25], 12.5, 16.5, 10, 26, LEAF],
  [NORTH.c, NORTH.d, 4, 12, 9, 28, WHITE], [NORTH.c, NORTH.d, 16, 34, 20, 28.5, RED], [NORTH.c, NORTH.d, 38, 45, 9, 28, SKY], [SOUTH.a, SOUTH.b, 2, 20, 21, 29, BLUE], [SOUTH.a, SOUTH.b, 6, 21.5, 4.5, 9, WHITE],
  [[-58, 24], [-39, 26.2], 0, 19.1, 22, 29.5, WHITE], [[-46, -50], [-40.6, -25], 0, 25.5, 35, 42.5, GOLD], [[-92.5, 25.6], [-75, 22.2], 0, 17.8, 34, 41.5, PINK], [[-13, 31], [0.5, 32.6], 0, 13.6, 47, 53, RED],
];

export function scramble(kit) {
  const up = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0, S = LIGHT.street;
  const three = (a, b, c, z, col, lit) => kit.tri(at(a, z), at(up(a, b, c) ? b : c, z), at(up(a, b, c) ? c : b, z), col, lit, S), fan = (o, pts, z, col, lit) => pts.forEach((p, i) => three(o, p, pts[(i + 1) % pts.length], z, col, lit)), band = (L, R, z, col, lit) => { for (let i = 1; i < L.length; i++) { three(L[i - 1], L[i], R[i], z, col, lit); three(L[i - 1], R[i], R[i - 1], z, col, lit); } };
  floor(kit, SHIBUYA.c, SHIBUYA.own, PAVE.map(v => v * 0.84), SHOPS.map(v => v * 0.55)); fan([0, 0], MIDDLE, 0.05, ASPH, ROAD); for (const [L, R] of OUT) band(L, R, 0.05, ASPH, ROAD.map(v => v * 0.6));
  for (const [a, b, w] of STRIPES) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l * w, (b[0] - a[0]) / l * w], c = (p, k) => at([p[0] + n[0] * k, p[1] + n[1] * k], 0.12); kit.mapped(c(a, -1), c(b, -1), c(b, 1), c(a, 1), LINE, [[0, 1.25, 0], [l, 1.25, 0], [l, 1.25, 0], [0, 1.25, 0]], LIGHT.zebra); }
  for (const k of Object.keys(KERBS)) { band(KERBS[k], WALLS[k], 0.24, PAVE, SHOPS); for (let i = 1; i < KERBS[k].length; i++) kit.beam(at(KERBS[k][i - 1], 0.26), at(KERBS[k][i], 0.26), 0.35, KERB, SHOPS); }
  fan([8, -48], SQUARE, 0.24, STONE, SHOPS.map(v => v * 0.9)); fan([-128, 7], POINT, 0.24, PAVE, SHOPS); for (let i = 3; i < SQUARE.length; i++) kit.beam(at(SQUARE[i - 1], 0.26), at(SQUARE[i], 0.26), 0.35, KERB, SHOPS);
  band(beside(LANE, -8), beside(LANE, 8), 0.22, PAVE, SHOPS.map(v => v * 1.15));
  for (const [a, b] of [[[-39.5, 5.2], [-39.3, 13.4]], [[35.2, -4.4], [35.6, -12.8]], [[15.2, 32.6], [21.4, 31.4]], [[-32.8, -28.6], [-26.6, -29.8]]]) kit.beam(at(a, 0.14), at(b, 0.14), 0.45, LINE, PAINT);
  for (const run of [[[-39.5, 4.8], [-55, 5.9], [-75, 4.65], [-98, 4.85]], [[35.5, -4.1], [60, -6.2], [100, -8]], [[15.2, 32.5], [21, 65], [26.5, 93], [28, 120], [28.5, 168]], [[-26.4, -29.6], [-32, -54], [-34, -76]]]) for (let i = 1; i < run.length; i++) for (const o of [-0.22, 0.22]) kit.beam(at([run[i - 1][0], run[i - 1][1] + o], 0.14), at([run[i][0], run[i][1] + o], 0.14), 0.14, [0.85, 0.62, 0.18], PAINT);
  for (const o of [4.45, -4.45]) for (const [a, b, s0, s1] of [[[-98, 4.85], [-42, 4.8], 0, 56], [[38, -4.3], [58, -6.0], 0, 20]]) for (let s = s0; s < s1 - 3; s += 9) { const l = s1 - s0, p = k => [mix(a[0], b[0], k / l), mix(a[1], b[1], k / l) + o]; kit.beam(at(p(s), 0.14), at(p(s + 4), 0.14), 0.15, LINE, PAINT); }
  const lamp = (p, h = 8.4) => { const [x, y] = at(p); kit.posts.push([x, y, h + 0.2, 0.43]); kit.beam([x, y, 0.2], [x, y, h], 0.24, POST, [0.05, 0.04, 0.03]); kit.loft(ring(x, y, 0.5, 6), h - 0.1, ring(x, y, 0.36, 6), h + 0.5, [0.8, 0.78, 0.72], [3.0, 2.2, 1.3], 0); };
  for (const k of ['northWest', 'northEast', 'southWest', 'east']) for (const p of walk(KERBS[k], 24, -1.1, 9)) lamp(p); for (const p of [[-13, -31], [3, -24], [24, -20], [44, -19], [-19, -58], [17, -56]]) lamp(p, 5.2);
  square(kit); viaduct(kit); drum(kit); walls(kit);
  for (const [x, y, r, s, k] of [[3, 19, 21, 0.13, 4.2], [38, 2, 17, 0.47, 3.6], [-35, -7, 15, 0.71, 3.4], [-33, -30, 15, 0.83, 3.4], [-80, 11, 13, 0.58, 2.6]]) kit.spill.push([X + x, Y + y, r, s, k]);
}
function walk(run, step, off, start = 0) { const out = []; let next = start, s = 0; for (let i = 1; i < run.length; i++) { const [a, b] = [run[i - 1], run[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; while (next < s + l) { const u = next - s; out.push([a[0] + d[0] * u + d[1] * off, a[1] + d[1] * u - d[0] * off]); next += step; } s += l; } return out; }

const GROVE = [[-2, -28, 3.6, 9], [8, -26, 3.8, 9.5], [17, -25, 3.4, 8.5], [27, -27, 3.6, 9], [-10, -35, 3.4, 8.5], [0, -38, 4.0, 10], [-14, -47, 3.4, 8.5], [-16, -65, 3.2, 8], [-4, -57, 3.8, 9.5], [14, -38, 3.6, 9], [21, -33, 3.2, 8], [37, -30, 3.0, 7.5]], DOG = [7.2, -48.8];
function within(P, o, d) { const s = []; P.forEach((a, i) => { const b = P[(i + 1) % P.length], u = (a[0] - o[0]) * d[1] - (a[1] - o[1]) * d[0], v = (b[0] - o[0]) * d[1] - (b[1] - o[1]) * d[0]; if ((u > 0) !== (v > 0)) { const k = u / (u - v); s.push((a[0] + (b[0] - a[0]) * k - o[0]) * d[0] + (a[1] + (b[1] - a[1]) * k - o[1]) * d[1]); } }); s.sort((a, b) => a - b); return s.flatMap((v, i) => (i % 2 ? [[s[i - 1], v]] : [])); }
function square(kit) {
  for (const [a, step, w] of [[0.42, 6.4, 0.42], [0.42 + Math.PI / 2, 12.8, 0.42]]) { const d = [Math.cos(a), Math.sin(a)], n = [-d[1], d[0]]; for (let k = -14; k <= 14; k++) { const o = [8 + n[0] * k * step, -48 + n[1] * k * step]; for (const [s0, s1] of within(SQUARE, o, d)) { if (s1 - s0 < 3) continue; const p = (s, e) => at([o[0] + d[0] * s + n[0] * e, o[1] + d[1] * s + n[1] * e], a > 1 ? 0.29 : 0.27); kit.quad(p(s0 + 0.5, -w / 2), p(s1 - 0.5, -w / 2), p(s1 - 0.5, w / 2), p(s0 + 0.5, w / 2), [0.46, 0.45, 0.43], SHOPS.map(v => v * 0.72), LIGHT.street); } } }
  for (const [x, y, r] of GROVE) { const [u, v] = at([x, y]), o = ring(u, v, r * 0.42 + 0.5, 10); kit.loft(o, 0.24, o, 0.72, KERB, SHOPS, 0, { topCol: [0.22, 0.26, 0.15], topLit: [0.012, 0.015, 0.007] }); }
  const [x, y] = at(DOG), a = -0.5, box = (u, v, hx, hy) => rect(x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a), hx, hy, a), BRONZE = [0.27, 0.22, 0.17], glow = [0.05, 0.04, 0.03];
  kit.loft(box(0, 0, 0.95, 0.75), 0.24, box(0, 0, 0.8, 0.62), 1.9, [0.42, 0.40, 0.38], [0.05, 0.042, 0.034], 0);
  kit.loft(box(-0.12, 0, 0.46, 0.26), 1.9, box(0.06, 0, 0.24, 0.2), 2.75, BRONZE, glow, 0); kit.loft(box(0.12, 0, 0.27, 0.17), 2.7, box(0.16, 0, 0.2, 0.15), 3.15, BRONZE, glow, 0); for (const v of [-0.11, 0.11]) kit.loft(box(0.08, v, 0.07, 0.05), 3.12, box(0.08, v, 0.02, 0.02), 3.34, BRONZE, glow, 0); for (const v of [-0.14, 0.14]) kit.loft(box(0.3, v, 0.07, 0.06), 1.9, box(0.26, v, 0.06, 0.05), 2.4, BRONZE, glow, 0);
}
export function squareTrees() {
  const out = [], h = i => { const v = Math.sin(i * 78.233) * 43758.5453; return v - Math.floor(v); }; GROVE.forEach(([x, y, r, z], i) => { const [u, v] = at([x, y]); out.push(u, v, r, z, 0.75 * h(i + 3)); });
  ['northWest', 'northEast'].forEach((k, s) => { for (const [i, p] of walk(KERBS[k], 9, -1.6, k === 'northWest' ? 150 : 5).entries()) { if (p[1] < 40) continue; const [u, v] = at(p); out.push(u, v, 2.0 + 0.6 * h(i + 11 + 40 * s), 7 + 1.6 * h(i + 17 + 40 * s), 0.8 * h(i + 23 + 40 * s)); } }); return out;
}
function viaduct(kit) {
  const W = y => xAt(TRACKS.yamanote, y) - 5.2, E = y => xAt(TRACKS.saikyo, y) + 5.4, ys = [-90, -66, -48, -30, -17.6, 4.6, 18, 34, 51, 68, 85, 101, 118, 135, 152, 170];
  for (let i = 1; i < ys.length; i++) {
    const [a, b] = [ys[i - 1], ys[i]], w0 = [W(a), a], w1 = [W(b), b], e0 = [E(a), a], e1 = [E(b), b], open = a < 0 && b > 0, foot = open ? DECK - 1.7 : 0;
    kit.quad(at(w0, DECK), at(e0, DECK), at(e1, DECK), at(w1, DECK), [0.45, 0.43, 0.40], [0.030, 0.027, 0.024], LIGHT.street);
    for (const [p, q] of [[w1, w0], [e0, e1]]) { kit.quad(at(p, foot), at(q, foot), at(q, DECK + 1.2), at(p, DECK + 1.2), open ? [0.33, 0.42, 0.40] : CONC, [0.055, 0.047, 0.040], 0); kit.quad(at(q, DECK), at(p, DECK), at(p, DECK + 1.2), at(q, DECK + 1.2), CONC, [0.030, 0.027, 0.024], 0); }
    if (!open && a > 0) { const n = 3, l = Math.hypot(e1[0] - e0[0], b - a), d = [(e1[0] - e0[0]) / l, (b - a) / l]; for (let k = 0; k < n; k++) { const u = (k + 0.18) * l / n, v = (k + 0.82) * l / n, p = s => [e0[0] + d[0] * s + d[1] * 0.12, e0[1] + d[1] * s - d[0] * 0.12]; kit.quad(at(p(u), 0.3), at(p(v), 0.3), at(p(v), 3.9), at(p(u), 3.9), [0.16, 0.15, 0.15], k % 2 ? [0.9, 0.62, 0.34] : [0.34, 0.26, 0.18], 0); } }
  }
  for (const t of Object.values(TRACKS)) for (const o of [-1.9, 1.9]) {
    const L = beside(t, o - 1.25), R = beside(t, o + 1.25); for (let i = 1; i < L.length; i++) { const a = Math.max(L[i - 1][1], -89), z = DECK + 0.10; if (L[i][1] < -89) continue; kit.quad(at(L[i - 1], z), at(R[i - 1], z), at(R[i], z), at(L[i], z), [0.33, 0.30, 0.275], [0.020, 0.018, 0.016], LIGHT.street); for (const r of [-0.55, 0.55]) { const g = beside(t, o + r); kit.beam(at(g[i - 1], z + 0.16), at(g[i], z + 0.16), 0.13, [0.62, 0.60, 0.58], [0.06, 0.055, 0.05]); } }
  }
  for (const y of [-44, 9, 44, 80, 116, 152]) { const a = [W(y) + 0.7, y], b = [E(y) - 0.7, y]; for (const p of [a, b]) kit.beam(at(p, DECK), at(p, DECK + 7.2), 0.3, POST, [0.03, 0.027, 0.022]); for (const z of [6.3, 7.0]) kit.beam(at(a, DECK + z), at(b, DECK + z), 0.2, POST, [0.03, 0.027, 0.022]); }
}
function drum(kit) {
  const [x, y] = at(DRUM.at), n = 28, r = DRUM.r, o = ring(x, y, r, n), z1 = 41;
  for (let i = 0; i < n; i++) { const a = o[i], b = o[(i + 1) % n]; for (const [lo, hi, k0, k1] of [[4.6, 16, 1.0, 0.62], [16, 33.4, 0.62, 0.40], [38.6, z1, 0.42, 0.40]]) kit.wash([...a, lo], [...b, lo], [...b, hi], [...a, hi], STEEL, [0.62 * k0, 0.60 * k0, 0.64 * k0], [0.62 * k1, 0.60 * k1, 0.64 * k1]); }
  const w = ring(x, y, r + 0.25, n); kit.loft(w, 0.2, w, 4.6, [0.30, 0.30, 0.32], [1.5, 1.15, 0.82], LIGHT.window, { top: false }); kit.loft(w, 33.4, w, 38.6, [0.80, 0.10, 0.14], [1.75, 0.20, 0.34], 0, { topCol: STEEL, bottom: true }); kit.loft(o, z1 - 0.01, ring(x, y, r - 0.6, n), z1, STEEL, [0.1, 0.1, 0.1], 0, { topCol: [0.52, 0.53, 0.55], topLit: [0.02, 0.02, 0.02] });
}
function walls(kit) {
  const side = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return { l, d: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] }; }, DARK = [0.05, 0.052, 0.058], NIL = [0, 0, 0];
  for (const { on, from, to, z: [z0, z1], seed } of SCREENS) {
    let s = 0; const all = to - from, wide = all / (z1 - z0), legs = on.slice(1).map((b, i) => { const g = { a: on[i], ...side(on[i], b), s }; s += g.l; return g; });
    for (const [i, g] of legs.entries()) {
      const s0 = Math.max(from, g.s), s1 = Math.min(to, g.s + g.l); if (s1 <= s0) continue; const p = (v, o) => { const e = v === g.s && i ? legs[i - 1] : v === g.s + g.l && legs[i + 1] ? legs[i + 1] : null, u = v - g.s, n = [g.d[1], -g.d[0]], m = e ? [e.d[1], -e.d[0]] : n, k = o / (1 + n[0] * m[0] + n[1] * m[1]); return [g.a[0] + g.d[0] * u + (n[0] + m[0]) * k, g.a[1] + g.d[1] * u + (n[1] + m[1]) * k]; };
      const f0 = s0 === from ? s0 - 0.5 : s0, f1 = s1 === to ? s1 + 0.5 : s1; kit.quad(at(p(f0, 0.25), z0 - 0.5), at(p(f1, 0.25), z0 - 0.5), at(p(f1, 0.25), z1 + 0.5), at(p(f0, 0.25), z1 + 0.5), DARK, NIL, 0);
      kit.mapped(at(p(s0, 0.45), z0), at(p(s1, 0.45), z0), at(p(s1, 0.45), z1), at(p(s0, 0.45), z1), [wide, 0, 0], [[(s0 - from) / all, 0, seed], [(s1 - from) / all, 0, seed], [(s1 - from) / all, 1, seed], [(s0 - from) / all, 1, seed]], LIGHT.screen);
    }
  }
  for (const [i, [a, b, s0, s1, z0, z1, col]] of BOARDS.entries()) {
    const { d } = side(a, b), n = [d[1], -d[0]], p = (s, o) => [a[0] + d[0] * s + n[0] * o, a[1] + d[1] * s + n[1] * o], roof = z0 > 21.9 && s0 === 0; { const m = Math.round(100 * (s1 - s0) / (z1 - z0)) + (i * 0.618 + 0.07) % 1; kit.mapped(at(p(s0, 0.3), z0), at(p(s1, 0.3), z0), at(p(s1, 0.3), z1), at(p(s0, 0.3), z1), col, [[0, 0, m], [1, 0, m], [1, 1, m], [0, 1, m]], LIGHT.board); }
    if (roof) { kit.quad(at(p(s1, -0.3), z0), at(p(s0, -0.3), z0), at(p(s0, -0.3), z1), at(p(s1, -0.3), z1), POST, [0.02, 0.02, 0.02], 0); for (let s = s0 + 1; s < s1; s += 4.2) kit.beam(at(p(s, -0.1), z0 - 1.6), at(p(s, -0.1), z0), 0.25, POST, [0.03, 0.03, 0.03]); }
  }
  for (const [a, b] of [[FRONT.a, FRONT.b], [FRONT.b, FRONT.c], [NORTH.b, NORTH.c], [SOUTH.a, SOUTH.b], [SOUTH.b, SOUTH.c]]) { const { l, d } = side(a, b), n = [d[1] * 0.3, -d[0] * 0.3], p = s => [a[0] + d[0] * s + n[0], a[1] + d[1] * s + n[1]]; kit.quad(at(p(0.4), 0.25), at(p(l - 0.4), 0.25), at(p(l - 0.4), 4.1), at(p(0.4), 4.1), [0.20, 0.21, 0.23], [1.45, 1.18, 0.88], LIGHT.window); }
}

const CAR = (() => { const L = 9.75, W = 1.46, z0 = 0.95, z1 = 3.75, v = [[-L, -W, z0], [L, -W, z0], [L, W, z0], [-L, W, z0], [-L, -W, z1], [L, -W, z1], [L, W, z1], [-L, W, z1]], out = []; for (const [a, b, c, d, n] of [[0, 1, 5, 4, [0, -1, 0]], [1, 2, 6, 5, [1, 0, 0]], [2, 3, 7, 6, [0, 1, 0]], [3, 0, 4, 7, [-1, 0, 0]], [4, 5, 6, 7, [0, 0, 1]]]) for (const i of [a, b, c, a, c, d]) out.push(...v[i], ...n); return new Float32Array(out); })();
export function trainsAt({ THREE, U, premul, FRAG, GLSL, VEX }) {
  const T = TRAINS, W = T.sets.map(s => wayOf(s.way > 0 ? s.on : [...s.on].reverse())), list = []; T.sets.forEach((s, k) => { for (let j = 0; j < s.cars; j++) list.push(k, j, s.cars, s.from, ...s.col, s.way); });
  const g = new THREE.InstancedBufferGeometry(), b = new THREE.InterleavedBuffer(CAR, 6), ib = new THREE.InstancedInterleavedBuffer(new Float32Array(list), 8), pick = f => W.map((w, i) => `${i < W.length - 1 ? `k < ${i}.5 ? ` : ''}(${f(w)})`).join(' : ');
  g.setAttribute('position', new THREE.InterleavedBufferAttribute(b, 3, 0)); g.setAttribute('aN', new THREE.InterleavedBufferAttribute(b, 3, 3)); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(ib, 4, 4)); g.instanceCount = list.length / 8;
  const mesh = new THREE.Mesh(g, once(U, 'trains', () => new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: GLSL + `attribute vec3 aN; attribute vec4 iA, iB; varying vec3 vP, vN, vC, vL; varying vec2 vE; varying float vT;
      vec2 wayAt(float k, float s){ return ${pick(w => w.glsl)}; }
      vec2 endsOf(float k){ return ${pick(w => `vec2(${(w.from + 1).toFixed(1)}, ${(w.to - 1).toFixed(1)})`)}; }
      void main(){
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vec2 e = endsOf(iA.x);
        /* one that goes north sets out from under the station's roof; one that comes south draws in under it, and its last metres are the other's first turned about */
        float t = mod((uStill > 0.5 ? 14.0 : uClock) - iA.w, ${T.period.toFixed(1)}), ta = ${(T.speed / T.pull).toFixed(2)}, away = 30.0 + 20.0 * iA.z, u = iB.w > 0.0 ? t : ${(T.period * 0.86).toFixed(1)} - t;
        float run = u < 0.0 ? 0.0 : u < ta ? ${(T.pull / 2).toFixed(2)} * u * u : ${(T.pull / 2).toFixed(2)} * ta * ta + ${T.speed.toFixed(1)} * (u - ta);
        float head = iB.w > 0.0 ? e.x - 6.0 + run : e.y + away - run, s = head - 9.8 - iA.y * 20.0; if (s < e.x || s > e.y) return;
        vec2 p0 = wayAt(iA.x, s - 6.9), p1 = wayAt(iA.x, s + 6.9), d = normalize(p1 - p0), at = vec2(${X.toFixed(3)}, ${Y.toFixed(3)}) + 0.5 * (p0 + p1);
        vec3 q = position; vL = position; vP = vec3(at + d * q.x + vec2(-d.y, d.x) * q.y, (q.z + ${DECK.toFixed(2)}) * ${VEX.toFixed(2)}); vN = vec3(d * aN.x + vec2(-d.y, d.x) * aN.y, aN.z); vC = iB.rgb; vE = vec2(iA.y < 0.5 ? 1.0 : 0.0, iA.y > iA.z - 1.5 ? 1.0 : 0.0);
        vec3 c = camOf(vP); vT = length(c); gl_Position = clipOf(c); }`,
    fragmentShader: FRAG + `varying vec3 vP, vN, vC, vL; varying vec2 vE; varying float vT;` + SHEEN + `
      void main(){
        vec3 n = normalize(vN), steel = vec3(0.74, 0.76, 0.78), paint = steel, e = vec3(0.0); float z = vL.z, x = vL.x / 19.5 + 0.5, w = fwidth(x) * 14.0, night = 1.0 - smoothstep(0.35, 0.7, uDay), glass = 0.0;
        if (abs(n.z) > 0.5) paint = mix(vec3(0.60, 0.62, 0.64), vec3(0.42, 0.44, 0.46), step(0.30, abs(fract(x * 3.0) - 0.5)) * step(abs(vL.y), 0.85));   // its roof, and what cools it
        else {
          float end = step(9.6, abs(vL.x)); paint = mix(steel, vC, max(smoothstep(1.42, 1.50, z) - smoothstep(1.80, 1.88, z), smoothstep(3.22, 3.30, z)));   // its band, low and high
          float pane = smoothstep(0.10 - w, 0.10 + w, fract(x * 14.0)) * (1.0 - smoothstep(0.90 - w, 0.90 + w, fract(x * 14.0))); glass = (smoothstep(1.92, 1.98, z) - smoothstep(2.98, 3.06, z)) * mix(pane, 1.0, end);
          float lead = end * step(0.0, vL.x) * vE.x, last = end * step(vL.x, 0.0) * vE.y, lamp = step(z, 1.42) * step(1.12, z) * step(0.75, abs(vL.y)); e = vec3(4.2, 4.0, 3.6) * lead * lamp + vec3(3.4, 0.14, 0.06) * last * lamp; }
        vec3 c = mix(lit(paint, n), lit(vec3(0.05, 0.06, 0.08), n) + min(lin(skyBase(normalize(vec3(n.xy, 0.4)))), vec3(1.0)) * 0.22, glass);
        c = c * mix(1.0, 0.55, night) + (e * mix(0.25, 1.0, night) + vec3(1.35, 1.22, 1.02) * glass * night);
        gl_FragColor = vec4(throughAir(c, vP, vT), 1.0); }`,
    depthWrite: true, depthTest: true, ...premul,
  })));
  mesh.frustumCulled = false; mesh.renderOrder = 5.42; return { mesh, bytes: CAR.byteLength + list.length * 4 };
}
