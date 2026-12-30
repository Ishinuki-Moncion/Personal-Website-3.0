import { latLonToXYZ } from './data/places.mjs?v=2';

export const POLES = [{ lat: 80.7, lon: -72.7 }, { lat: -80.7, lon: 107.3 }];
export const OVAL_R = 20, OVAL_SHIFT = 3;
export const DARK_FULL = -8, DARK_GONE = -1;

const DEG = Math.PI / 180;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const comb = (a, ka, b, kb) => [a[0] * ka + b[0] * kb, a[1] * ka + b[1] * kb, a[2] * ka + b[2] * kb];

export const poleVec = which => latLonToXYZ(POLES[which].lat, POLES[which].lon);

export function ovalFrame(pole, sun) {
  const s = norm(sun);
  let e = comb(s, -1, pole, dot(s, pole));
  e = Math.hypot(...e) > 1e-6 ? norm(e) : norm(cross(pole, [0, 1, 0]));
  const C = norm(comb(pole, Math.cos(OVAL_SHIFT * DEG), e, Math.sin(OVAL_SHIFT * DEG)));
  const t1 = norm(comb(e, 1, C, -dot(e, C))), t2 = cross(C, t1);
  return { C, t1, t2 };
}
export function ovalPoint(frame, a, dDeg = 0) {
  const th = (OVAL_R + dDeg) * DEG;
  const r = comb(frame.t1, Math.cos(a), frame.t2, Math.sin(a));
  return norm(comb(frame.C, Math.cos(th), r, Math.sin(th)));
}
export const angleDeg = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(norm(a), norm(b))))) / DEG;

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const darkness = sinElev => 1 - smooth(Math.sin(DARK_FULL * DEG), Math.sin(DARK_GONE * DEG), sinElev);
