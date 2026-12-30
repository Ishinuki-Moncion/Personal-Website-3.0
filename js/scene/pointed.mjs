import { TOKYO } from './data/places.mjs?v=2';
import { ZONES, visitorOf } from './data/zones.mjs?v=1';
import { insideRing } from './overlay.mjs?v=7';
import { clockIn, crosses, meet } from './visitor.mjs?v=3';

export const CITIES = [...Object.keys(ZONES).map(z => ({ ...visitorOf(z), zone: z === 'Europe/Kyiv' ? 'Europe/Kiev' : z })), { zone: 'Asia/Tokyo', name: 'Tokyo', lat: TOKYO.lat, lon: TOKYO.lon }]
  .sort((a, b) => (a.lat < -10) - (b.lat < -10) || a.lon - b.lon);

const clock = (i, now) => { try { return clockIn(CITIES[i].zone, new Date(now)); } catch { return ''; } };

export function cityAt(pts, x, y, reach, held = -1) {
  let best = -1, least = reach;
  for (let i = 0; i < pts.length; i++) { const p = pts[i], d = p.near ? Math.hypot(p.x - x, p.y - y) - (i === held ? 6 : 0) : Infinity; if (d < least) { least = d; best = i; } }
  return best;
}

const SIDES = [[1, -1], [-1, -1], [1, 1], [-1, 1], [0, -1], [0, 1]], AWAY = [1, 1.6, 2.4], FARTHER = [3.2, 4];
export function boxFor(p, w, h, v, clear, spot = null) {
  const round = k => SIDES.map(([sx, sy]) => ({ sx, sy, k })), all = AWAY.flatMap(round), farther = FARTHER.flatMap(round);
  for (const [air, stray, sea, tries, line = v.line] of [[2, 16, false, spot ? [spot] : []], [6, 16, true, all], [6, 16, false, all], [2, 16, false, all], [2, 16, false, farther], [2, 16, false, all, []], [2, Infinity, false, all]]) for (const at of tries) {
    const b = hang(p, w, h, v, clear, at);
    if (gapTo(b, p) <= clear * at.k + stray && isClear(b, p, line === v.line ? v : { ...v, line }, clear, air) && (!sea || atSea(b, v))) return b;
  }
  return null;
}
function hang(p, w, h, v, clear, at) {
  const o = clear * at.k * (at.sx ? 0.75 : 1);
  return insideRing({ x: at.sx > 0 ? p.x + o : at.sx < 0 ? p.x - o - w : p.x - w / 2, y: at.sy > 0 ? p.y + o : p.y - o - h, w, h, spot: at }, v.ring, p.x, p.y, clear, at.sy < 0);
}
function atSea(b, { land }) {
  const nx = Math.ceil(b.w / 9), ny = Math.ceil(b.h / 9);
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) if (land(b.x + b.w * i / nx, b.y + b.h * j / ny)) return false;
  return true;
}
const gapTo = (b, p) => Math.hypot(Math.max(b.x - p.x, p.x - b.x - b.w, 0), Math.max(b.y - p.y, p.y - b.y - b.h, 0));
export function isClear(b, p, { ring: { cx, cy, r }, frame, tokyo, you, line, pins = [] }, clear, air = 2) {
  if (gapTo(b, p) < clear - 1) return false;
  for (const x of [b.x, b.x + b.w]) for (const y of [b.y, b.y + b.h]) if (Math.hypot(x - cx, y - cy) > r - 6) return false;
  for (const o of [frame, tokyo, you, ...pins]) if (o && meet(b, o, air)) return false;
  return !crosses(line, b, air);
}

export function cityPlaces(globe) {
  const points = CITIES.map(c => globe.earthPoint(c.lat, c.lon)), w = { x: 0, y: 0, z: 0 };
  return (i, out) => {
    const [x, y, z] = points[i], m = globe.earth.matrixWorld.elements, eye = globe.camera.position;
    w.x = m[0] * x + m[4] * y + m[8] * z + m[12]; w.y = m[1] * x + m[5] * y + m[9] * z + m[13]; w.z = m[2] * x + m[6] * y + m[10] * z + m[14];
    const dx = eye.x - w.x, dy = eye.y - w.y, dz = eye.z - w.z;
    globe.project(w, out); out.near = (w.x * dx + w.y * dy + w.z * dz) / (Math.hypot(w.x, w.y, w.z) * Math.hypot(dx, dy, dz)) > 0.2;
    return out;
  };
}

export function pointedLabel({ where, view, shown, turnTo, hold = () => {}, own = null, finger = 22, mouse = 15, clockNow = Date.now }) {
  const REST = 110, TURNING = 0.2, pts = CITIES.map(() => ({ x: 0, y: 0, near: false })), none = { x: 0, y: 0, hit: 0, live: false };
  let at = -1, by = null, since = 0, key = -1, spot = null, coming = false;
  const labelled = (i, v) => (CITIES[i].name === 'Tokyo' && v.tokyo) || (CITIES[i].name === own && v.you);
  const clearOf = () => (by === 'finger' ? 34 : 20);
  const look = () => { for (let i = 0; i < CITIES.length; i++) where(i, pts[i]); return pts; };
  const name = (i, who, now) => { if (who !== by || (i !== at && who !== 'key')) spot = null; if (i !== at) since = now; at = i; by = who; coming = false; };
  return {
    key: 'city', button: false, leader: true, fades: false,
    pos: () => none, activate() {}, tone: () => 'event', name: () => '',
    lines: () => (at < 0 ? ['', ''] : [CITIES[at].name, clock(at, clockNow())]),
    which: () => at,
    find(p, now) {
      const v = p && view();
      if (!p || Math.hypot(p.x - v.ring.cx, p.y - v.ring.cy) > v.ring.r + mouse || v.rate > TURNING || !shown()) { if (by === 'pointer') name(-1, null, now); return false; }
      const i = cityAt(look(), p.x, p.y, mouse, by === 'pointer' ? at : -1);
      if (i < 0 || labelled(i, v)) { if (by === 'pointer') name(-1, null, now); return false; }
      name(i, 'pointer', now); return now - since >= REST;
    },
    press() { coming = false; },
    tap(x, y, now, within = Infinity) { const i = shown() ? cityAt(look(), x, y, Math.min(finger, within)) : -1, is = i >= 0 && !labelled(i, view()); if (is && now !== null) name(i, 'finger', now); return is; },
    steps: {
      count: CITIES.length, label: 'A city and its time',
      says: i => [CITIES[i].name, clock(i, clockNow())].filter(Boolean).join(', '),
      first() { const { ring } = view(), i = cityAt(look(), ring.cx, ring.cy, ring.r); return i < 0 ? 0 : i; },
      go(i, now) { key = i; name(i, 'key', now); coming = true; hold(true); turnTo(CITIES[i].lat, CITIES[i].lon); },
      leave(now) { hold(false); if (by === 'key') name(-1, null, now); key = -1; },
      back(now) { if (key >= 0 && by !== 'key') name(key, 'key', now); },
    },
    place(w, h) {
      if (at < 0 || !shown()) return null;
      const v = view(), city = where(at, pts[at]), { cx, cy, r } = v.ring;
      if (coming && city.near && v.rate <= TURNING) {
        const off = Math.hypot(city.x - cx, city.y - cy); if (off < r * 0.08 || (off < r * 0.3 && performance.now() - since > 700)) coming = false;
      }
      if (!coming && (!city.near || v.rate > TURNING)) return null;
      const p = coming ? { x: cx, y: cy } : city, b = coming && spot ? hang(p, w, h, v, clearOf(), spot) : boxFor(p, w, h, v, clearOf(), spot); if (!b) return null;
      spot = b.spot;
      b.x0 = p.x; b.y0 = p.y; b.x1 = Math.max(b.x, Math.min(b.x + w, p.x)); b.y1 = Math.max(b.y, Math.min(b.y + h, p.y));
      return b;
    },
    debug: () => ({ at: at < 0 ? null : CITIES[at].name, by, spot }),
  };
}
