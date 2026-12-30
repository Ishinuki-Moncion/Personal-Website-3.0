import { ground, makeCamera } from './tokyo.mjs?v=4';
import { fitLens } from './tokyo-lens.mjs?v=2';

const DEG = Math.PI / 180, VEX = 1.35;
const clamp = (a, b, x) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k, sm = (a, b, x) => { const t = clamp(0, 1, (x - a) / (b - a)); return t * t * (3 - 2 * t); };
const wrap = d => ((d % 360) + 540) % 360 - 180;

export const GINZA = Object.freeze({ c: [-448.6, 1246.4], a: [-0.749, 0.663], b: [0.654, 0.7565], ha: 11.5, hb: 8.2, wa: 18, wb: 13.5, own: 430 });
const SQUARE = [...ground(139.76492, 35.68152), Math.sin(108 * Math.PI / 180), Math.cos(108 * Math.PI / 180)];
export const SHIBUYA = Object.freeze({ c: ground(139.7005, 35.6595), own: 165 });

export function view(name, eye, at, half, { lens = 0, bend = 60000, ...more } = {}) {
  const [ex, ey] = ground(eye[0], eye[1]), [tx, ty] = ground(at[0], at[1]), tz = (at[2] || 0) * VEX, dx = tx - ex, dy = ty - ey, dz = tz - eye[2] * VEX, dist = Math.hypot(dx, dy, dz);
  return Object.freeze({ ...more, name, tilt: Math.acos(-dz / dist) / DEG, heading: (Math.atan2(dx, dy) / DEG + 360) % 360, dist, target: [tx, ty], raise: tz, half, lens, focal: fitLens(half, lens), bend });
}

const CITY_HALF = 22.918, CITY = Object.freeze({ name: 'city', tilt: 66, heading: 310, dist: 6000, target: (([x, y]) => [x - 1013, y - 1065])(ground(139.7671, 35.6812)), raise: 0, half: CITY_HALF, lens: 0, focal: fitLens(CITY_HALF, 0), bend: 40000 });

export const PLACES = Object.freeze([
  { id: 'bay', en: 'Bay', ja: '湾岸' },
  { id: 'tower', en: 'Tokyo Tower', ja: '東京タワー', view: view('tower', [139.7560, 35.6475, 300], [139.7449, 35.6592, 128], 15) },
  { id: 'shinjuku', en: 'Shinjuku', ja: '新宿', view: view('shinjuku', [139.7112, 35.7002, 285], [139.6936, 35.6912, 118], 18, { bare: 1900 }), ward: [3400, 0], parts: ['tocho', 'cocoon'] },
  { id: 'shibuya', en: 'Shibuya', ja: '渋谷', view: view('shibuya', [139.70155, 35.65885, 88], [139.6998, 35.6599, 20], 38, { near: 20, own: [...SHIBUYA.c, SHIBUYA.own], rise: true, bare: 2300 }), ward: [2200, 900], parts: ['scramble'], laid: [[[...SHIBUYA.c, 1, 0], [1, 0, 0, SHIBUYA.own]]], wardRoofs: [[2651, 3260], [1536, 1594]] },
  { id: 'ginza', en: 'Ginza', ja: '銀座', view: view('ginza', [139.76437, 35.67050, 44], [139.76510, 35.67127, 1], 24, { near: 8, own: [...GINZA.c, GINZA.own] }), models: true, parts: ['crossing'], decks: [{ b: 8489, z: 43.3, P: [[-491.3, 1162.5], [-483.0, 1172.0], [-488.2, 1176.5], [-496.5, 1167.0]] }], laid: [[[...GINZA.c, ...GINZA.a], [-GINZA.own, GINZA.own, -GINZA.wa, GINZA.wa]], [[...GINZA.c, ...GINZA.a], [-GINZA.wb, GINZA.wb, -GINZA.own, GINZA.own]]], fronts: [8489, 8506],
    roofs: [7839, 7841, 7873, 7885, 7887, 7986, 8122, 8129, 8130, 8135, 8321, 8323, 8362, 8422, 8457, 8462, 8465, 8486, 8489, 8496, 8500, 8502, 8503, 8504, 8506, 8508, 8551, 8553, 10160, 18629, 18642, 18643, 18651, 18683, 18693, 18729, 18740, 18750, 18751, 28149] },
  { id: 'station', en: 'Tokyo Station', ja: '東京駅', view: view('station', [139.76315, 35.68195, 46], [139.7662, 35.68115, 17], 31, { near: 8 }), models: true, laid: [[SQUARE, [-74, 66, -132, 132]], [SQUARE, [-395, -74, -36, 36]]], parts: ['plaza'], roofs: [18763, 18766, 18767, 18768, 18769, 18869, 18871, 18873, 18879] },
  { id: 'bridge', en: 'Rainbow Bridge', ja: 'レインボーブリッジ', view: view('bridge', [139.7716, 35.6268, 58], [139.7600, 35.6413, 74], 18, { bend: Infinity }) },
  { id: 'fuji', en: 'Fuji', ja: '富士山', view: view('fuji', [139.7385, 35.7060, 185], [139.6925, 35.6893, 250], 9, { bend: Infinity }), ward: [4200, 0], parts: ['tocho', 'cocoon', 'fuji'] },
  { id: 'city', en: 'City', ja: '都心', view: CITY, ward: [0, 0], parts: ['dome', 'stadium', 'river'], labels: 1, far: 1.7 },
]);
export const placeOf = id => PLACES.find(p => p.id === id) || null;

export function flightTime(a, b) { const way = Math.hypot(b.target[0] - a.target[0], b.target[1] - a.target[1]); return clamp(2.4, 4.4, 2.1 + way / 3400); }

const CRUISE = 900, smoother = u => u * u * u * (u * (6 * u - 15) + 10);
const eyeUp = v => v.dist * Math.cos(v.tilt * DEG) + (v.raise || 0), low = v => 1 - sm(60, 400, eyeUp(v));
function lift(v) {
  if (v.rise) { const h0 = v.dist * Math.sin(v.tilt * DEG), up = CRUISE - (v.raise || 0); return [0, Math.log(Math.hypot(h0 * RISE, up) / v.dist)]; }
  const back = clamp(0, 0.75, 0.5 * Math.log(CRUISE / eyeUp(v))), D = v.dist * Math.exp(back); return [clamp(4, 38, v.tilt - Math.acos(clamp(0, 1, (CRUISE - (v.raise || 0)) / D)) / DEG), back];
}
const RISE = 0.85, tiltAt = (v, l, h) => (v.rise ? Math.asin(clamp(0, 1, Math.sin(v.tilt * DEG) * mix(1, RISE, h) / Math.exp(l[1] * h))) / DEG : v.tilt - l[0] * h);
const higher = (v, l, k) => { const h = v.dist * Math.exp(l[1]) * Math.cos(tiltAt(v, l, 1) * DEG) + (v.raise || 0); return k > 0 && h < CRUISE ? [l[0], l[1] + k * Math.log(CRUISE / h)] : l; };
export function between(a, b, u, out = {}) {
  const from = 0.03 + 0.11 * low(a), to = 0.03 + 0.17 * low(b), k = clamp(0, 1, (u - from) / (1 - from - to)), t = mix(k * k * (3 - 2 * k), smoother(k), 0.4);
  const way = Math.hypot(b.target[0] - a.target[0], b.target[1] - a.target[1]), far = a.turned ? low(b) * sm(600, 1800, way) : low(a) * low(b) * sm(2000, 4000, way), la = higher(a, lift(a), far), lb = higher(b, lift(b), far), hop = clamp(0.7, 1, way / 3000) * sm(0, 0.36, u) * (1 - sm(0.62, 1, u));
  const g = (x, y) => Math.exp(mix(Math.log(x), Math.log(y), t)), bend = v => (Number.isFinite(v) ? 1 / (2 * v) : 0), lens = mix(a.lens || 0, b.lens || 0, t), half = g(a.half, b.half) * (1 + 0.55 * hop);
  return Object.assign(out, {
    name: 'flight', tilt: mix(tiltAt(a, la, hop), tiltAt(b, lb, hop), t), heading: a.heading + wrap(b.heading - a.heading) * t, dist: g(a.dist, b.dist) * Math.exp(mix(la[1], lb[1], t) * hop),
    target: [mix(a.target[0], b.target[0], t), mix(a.target[1], b.target[1], t)], raise: mix(a.raise || 0, b.raise || 0, t), near: Math.min(a.near || 40, b.near || 40), bare: mix(a.bare || 5200, b.bare || 5200, t), own: t < 0.5 ? a.own : b.own, rise: t < 0.5 ? a.rise : b.rise, half, lens, focal: fitLens(half, lens), bendK: mix(bend(a.bend), bend(b.bend), t),
  });
}
const OUT = [400, 3800];
export function climb(v, d) {
  const z = d.dist * Math.cos(d.tilt * DEG) + (d.raise || 0), k = v.near < 40 && low(v) > 0 ? 1 - sm(Math.log(OUT[0]), Math.log(OUT[1]), Math.log(Math.max(1, z))) : 0; if (!(k > 0)) return d;
  const l = lift(v), at = h => { const tilt = tiltAt(v, l, h) * DEG, D = v.dist * Math.exp(l[1] * h); return [D * Math.cos(tilt) + (v.raise || 0), D * Math.sin(tilt)]; };
  let h0 = 0, h1 = 1; for (let i = 0; i < 24; i++) { const h = (h0 + h1) / 2; if (at(h)[0] < z) h0 = h; else h1 = h; }
  const back = at((h0 + h1) / 2)[1], out = d.dist * Math.sin(d.tilt * DEG), a = v.heading * DEG, b = d.heading * DEG;
  const x = v.target[0] - back * Math.sin(a) - (d.target[0] - out * Math.sin(b)), y = v.target[1] - back * Math.cos(a) - (d.target[1] - out * Math.cos(b));
  return { ...d, target: [d.target[0] + x * k, d.target[1] + y * k] };
}
export function wayIn(b, n = 3) {
  const l = lift(b), out = [];
  for (let i = 1; i <= n; i++) { const h = 0.5 * i / n; out.push(makeCamera({ ...b, tilt: tiltAt(b, l, h), dist: b.dist * Math.exp(l[1] * h) })); }
  return out;
}
export const onTheWays = (v, others, at) => others.flatMap(o => (o === v ? [] : at.map(u => Object.assign(makeCamera(between(v, o, u)), { u }))));
export { sm as ease };
