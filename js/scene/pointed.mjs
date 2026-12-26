/* THE PLACE POINTED AT (the owner's list, E11; 25 December 2026): point at a city on the Earth, and its name and its time stand beside it: "SEOUL" over "21:00", in the look of the
   globe's other labels (css/site.css, "The globe's labels"). The cities are those of data/zones.mjs, each the one its time zone is named after, and Tokyo: a city whose clock the site
   does not know for certain is not named.

   WHO CAN ASK. A mouse or a pen, by resting on the city; a finger, by a tap (a sideways drag still turns the globe, a double tap still goes a level deeper); the keyboard, by one
   control among the globe's hidden buttons: its arrows go from city to city, westward and eastward, and turn the Earth to each (the words are there at once, in the middle, where
   the city is coming to). The still scene (reduced motion) and the paused one answer the same way, the Earth without its travel.
   WHEN NOT. While a hand turns the globe, while it runs on from a flick or goes home, at another level, where the eye or a photo place answers the pointer already, and where
   the city's own label stands (Tokyo's, the visitor's).
   WHERE THE LABEL STANDS. Beside the city, on open sea where there is some near by, inside the ring; on neither the amber line nor the visitor's clock by it, nor Tokyo's label,
   nor the level buttons' frame; and clear of the pointer, or of the finger. Where no such place is free it is not shown.

   next.mjs loads this after the first frame. Pure but for its last function: no page, no three.js. */
import { TOKYO } from './data/places.mjs?v=2';
import { ZONES, visitorOf } from './data/zones.mjs?v=1';
import { insideRing } from './overlay.mjs?v=5';
import { clockIn, crosses, meet } from './visitor.mjs?v=2';

/** The cities as the keyboard goes through them, from the west to the east, the far south after the rest, or the Earth would swing from north to south at every other step:
    { zone, name, lat, lon }. (Kyiv's zone by its older name: a browser from before 2023 knows only that.) */
export const CITIES = [...Object.keys(ZONES).map(z => ({ ...visitorOf(z), zone: z === 'Europe/Kyiv' ? 'Europe/Kiev' : z })), { zone: 'Asia/Tokyo', name: 'Tokyo', lat: TOKYO.lat, lon: TOKYO.lon }]
  .sort((a, b) => (a.lat < -10) - (b.lat < -10) || a.lon - b.lon);

/** A city's clock, or nothing where the browser does not know its zone: one clock less, and not all of them gone. */
const clock = i => { try { return clockIn(CITIES[i].zone); } catch { return ''; } };

/** The city at a point of the page: its place in pts ([{ x, y, near }], css px; near: it faces the viewer), or -1. reach: how far off it may be. held: the one it was, which stays
    until another is clearly nearer, for the Earth moves a little under a resting pointer. */
export function cityAt(pts, x, y, reach, held = -1) {
  let best = -1, least = reach;
  for (let i = 0; i < pts.length; i++) { const p = pts[i], d = p.near ? Math.hypot(p.x - x, p.y - y) - (i === held ? 6 : 0) : Infinity; if (d < least) { least = d; best = i; } }
  return best;
}

/* The places round the point, in the order they are tried: near, then farther; to the right and over it first (a cursor's arrow hangs to the right and down, a finger comes from below). */
const SIDES = [[1, -1], [-1, -1], [1, 1], [-1, 1], [0, -1], [0, 1]], AWAY = [1, 1.6, 2.4];
/** The label's box (w x h css px) for a city at p, or null. clear: the radius round the city that belongs to the pointer. v: { ring: { cx, cy, r }, frame, tokyo, you: boxes or null,
    line: the amber line's points; land(x, y): truthy on land }. spot: the place it had, which it keeps while that is clear, so that it does not jump about while the Earth
    sways. The box carries the place: b.spot. */
export function boxFor(p, w, h, v, clear, spot = null) {
  const all = AWAY.flatMap(k => SIDES.map(([sx, sy]) => ({ sx, sy, k })));
  /* air: css px to spare round it; stray: how much farther off than it hangs the ring may push it; sea: only where it covers no land */
  for (const [air, stray, sea, tries] of [[2, 16, false, spot ? [spot] : []], [6, 16, true, all], [6, 16, false, all], [2, 16, false, all], [2, Infinity, false, all]]) for (const at of tries) {
    const b = hang(p, w, h, v, clear, at);
    if (gapTo(b, p) <= clear * at.k + stray && isClear(b, p, v, clear, air) && (!sea || atSea(b, v))) return b;
  }
  return null;
}
/** The box at one of those places, slid inside the ring and off the pointer. */
function hang(p, w, h, v, clear, at) {
  const o = clear * at.k * (at.sx ? 0.75 : 1);   // (on a slant three quarters each way are the whole way)
  return insideRing({ x: at.sx > 0 ? p.x + o : at.sx < 0 ? p.x - o - w : p.x - w / 2, y: at.sy > 0 ? p.y + o : p.y - o - h, w, h, spot: at }, v.ring, p.x, p.y, clear, at.sy < 0);
}
/** Whether a box covers no land (looked at every nine px or so). */
function atSea(b, { land }) {
  const nx = Math.ceil(b.w / 9), ny = Math.ceil(b.h / 9);
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) if (land(b.x + b.w * i / nx, b.y + b.h * j / ny)) return false;
  return true;
}
/** How far a box is from a point, css px. */
const gapTo = (b, p) => Math.hypot(Math.max(b.x - p.x, p.x - b.x - b.w, 0), Math.max(b.y - p.y, p.y - b.y - b.h, 0));
/** Whether the words may stand there: inside the ring, off the pointer, and on none of the things named above (air: css px to spare). */
export function isClear(b, p, { ring: { cx, cy, r }, frame, tokyo, you, line }, clear, air = 2) {
  if (gapTo(b, p) < clear - 1) return false;
  for (const x of [b.x, b.x + b.w]) for (const y of [b.y, b.y + b.h]) if (Math.hypot(x - cx, y - cy) > r - 6) return false;
  for (const o of [frame, tokyo, you]) if (o && meet(b, o, air)) return false;
  return !crosses(line, b, air);
}

/** Where the cities stand on the page now: (i, out) => out, { x, y, near }, css px; near: well on the side of the Earth that faces the viewer. globe: globe.mjs. */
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

/** The label as a target of overlay.mjs (t.find: it is many places, and looks for its own). where(i, out): the i-th city on the page (cityPlaces); view(): what the
    label stands among, now (boxFor), and rate, how fast the Earth is being turned; shown(): whether the Earth is there, whole; turnTo(lat, lon): the keyboard's way to a city;
    own: the name of the visitor's city, whose clock may stand there already. */
export function pointedLabel({ where, view, shown, turnTo, hold = () => {}, own = null, finger = 22, mouse = 15 }) {
  const REST = 110, TURNING = 0.2, pts = CITIES.map(() => ({ x: 0, y: 0, near: false })), none = { x: 0, y: 0, hit: 0, live: false };
  /* at: the city named; by: 'pointer' | 'finger' | 'key'; since: when it came to it; key: where the keyboard is; spot: where the words stand; coming: the Earth is on its way there */
  let at = -1, by = null, since = 0, key = -1, spot = null, coming = false;
  const labelled = (i, v) => (CITIES[i].name === 'Tokyo' && v.tokyo) || (CITIES[i].name === own && v.you);   // its own label stands there
  const clearOf = () => (by === 'finger' ? 34 : 20);
  const look = () => { for (let i = 0; i < CITIES.length; i++) where(i, pts[i]); return pts; };
  const name = (i, who, now) => { if (who !== by || (i !== at && who !== 'key')) spot = null; if (i !== at) since = now; at = i; by = who; coming = false; };   // (the keyboard's words stay where they are from city to city)
  return {
    key: 'city', button: false, leader: true, fades: false,
    pos: () => none, activate() {}, tone: () => 'event', name: () => '',
    lines: () => (at < 0 ? ['', ''] : [CITIES[at].name, clock(at)]),   // the capitals are the page's
    which: () => at,
    /** The pointer is at x, y (null: it is not on the globe). True while its city's label is to be up: after a short rest, so that a hand on its way across names nothing. */
    find(p, now) {
      const v = p && view();
      if (!p || Math.hypot(p.x - v.ring.cx, p.y - v.ring.cy) > v.ring.r + mouse || v.rate > TURNING || !shown()) { if (by === 'pointer') name(-1, null, now); return false; }
      const i = cityAt(look(), p.x, p.y, mouse, by === 'pointer' ? at : -1);
      if (i < 0 || labelled(i, v)) { if (by === 'pointer') name(-1, null, now); return false; }
      name(i, 'pointer', now); return now - since >= REST;
    },
    /** A hand is on the globe: the keyboard's city no longer comes to the middle. */
    press() { coming = false; },
    /** A finger's tap: true when it is a city's, which it then names (now null: only asked). within: where something else would answer it, a city has to be nearer than this. */
    tap(x, y, now, within = Infinity) { const i = shown() ? cityAt(look(), x, y, Math.min(finger, within)) : -1, is = i >= 0 && !labelled(i, view()); if (is && now !== null) name(i, 'finger', now); return is; },
    /** The keyboard's control: how many steps it has, what it is called, what each step says, and the step itself. */
    steps: {
      count: CITIES.length, label: 'A city and its time',
      says: i => [CITIES[i].name, clock(i)].filter(Boolean).join(', '),
      /** Where it starts: the city nearest the middle of the view. */
      first() { const { ring } = view(), i = cityAt(look(), ring.cx, ring.cy, ring.r); return i < 0 ? 0 : i; },
      go(i, now) { key = i; name(i, 'key', now); coming = true; hold(true); turnTo(CITIES[i].lat, CITIES[i].lon); },
      leave(now) { hold(false); if (by === 'key') name(-1, null, now); key = -1; },
      /** The keyboard's own city again, when the pointer or a finger has left another. */
      back(now) { if (key >= 0 && by !== 'key') name(key, 'key', now); },
    },
    place(w, h) {
      if (at < 0 || !shown()) return null;
      const v = view(), city = where(at, pts[at]), { cx, cy, r } = v.ring;
      if (coming && city.near && v.rate <= TURNING) {   // it is there: in the middle (at once, where the turn is a cut), or as near to it as a pointer that draws the Earth aside lets it, once the turn is over
        const off = Math.hypot(city.x - cx, city.y - cy); if (off < r * 0.08 || (off < r * 0.3 && performance.now() - since > 700)) coming = false;
      }
      if (!coming && (!city.near || v.rate > TURNING)) return null;
      const p = coming ? { x: cx, y: cy } : city, b = coming && spot ? hang(p, w, h, v, clearOf(), spot) : boxFor(p, w, h, v, clearOf(), spot); if (!b) return null;
      spot = b.spot;
      b.x0 = p.x; b.y0 = p.y; b.x1 = Math.max(b.x, Math.min(b.x + w, p.x)); b.y1 = Math.max(b.y, Math.min(b.y + h, p.y));   // the short line from the city to its words
      return b;
    },
    debug: () => ({ at: at < 0 ? null : CITIES[at].name, by, spot }),
  };
}
