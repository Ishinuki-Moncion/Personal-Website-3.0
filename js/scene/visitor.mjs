/* THE VISITOR'S CLOCK by the amber line (data/zones.mjs says from which city that comes): "NEW YORK TIME" over "YOU: 07:00", as Tokyo's own label
   stands by Tokyo. next.mjs loads this after the first frame, for a visitor who has such a city; a phone has no room for it and draws the line alone.
   Pure but for its last function: no page, no three.js. */

/** Their clock, as Tokyo's is written: "07:00". */
export const clockIn = (zone, now = new Date()) => now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: zone });

/* ---------------------------------------------------------------- where the label stands
   All in css px, y down. Six kinds of place, tried in this order, the first that is free:
     rim     outside the ring, where the line stands out over the Earth's edge (New York, London)
     city    on the sea beside the city's own point (Honolulu, Taipei)
     beside  left of Tokyo's label, on the sea south of Japan: the two clocks side by side (Seoul, Dubai)
     under   under Tokyo's label (Sydney, Singapore)
     line    on the sea beside the line, wherever that is free
     over    over Tokyo's label and the satellite's line, on the open sea east of Japan
   Free: inside the page's own room, on no land, and on neither the line, nor the satellite's, nor Tokyo's label, nor the ring, nor the
   level buttons' frame. The Earth sways and answers the pointer, so a place is not a spot but a rule: it hangs from something that moves
   with the Earth, and slides along what bounds it. It is chosen with CLEAR px to spare, or ENOUGH where there is less room, and kept
   until something really lies under the words. */
const GAP = 8, RIM_AIR = 12, RIM_FAR = 90, CLEAR = 12, ENOUGH = 5;
const PLACES = [['rim', CLEAR], ['city', CLEAR], ['beside', CLEAR], ['beside', ENOUGH], ['under', ENOUGH], ['line', CLEAR], ['line', ENOUGH], ['over', ENOUGH], ['city', 1], ['beside', 1], ['under', 1], ['line', 1], ['over', 1]];
/** Whether two boxes { x, y, w, h } are nearer to each other than m px. */
export const meet = (a, b, m) => a.x < b.x + b.w + m && a.x + a.w > b.x - m && a.y < b.y + b.h + m && a.y + a.h > b.y - m;
const ease = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** The reach of a drawn path in one direction (k: 'x' or 'y') where it passes between two values of the other: [least, most]. */
function reach(path, k, from, to) {
  const o = k === 'x' ? 'y' : 'x'; let lo = Infinity, hi = -Infinity;
  for (let i = 1; i < path.length; i++) for (let j = 0; j <= 4; j++) {
    const p = path[i - 1], q = path[i], u = p[o] + (q[o] - p[o]) * j / 4;
    if (u >= from && u <= to) { const v = p[k] + (q[k] - p[k]) * j / 4; lo = Math.min(lo, v); hi = Math.max(hi, v); }
  }
  return [lo, hi];
}
/* the choices within a kind (w, h: the label's size): offsets from what it hangs from, or a side */
const CHOICES = {
  rim: v => [{ right: Boolean(v.out && v.out.x < v.ring.cx) }],
  city: (v, w, h) => [9, 15].flatMap(g => [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([sx, sy]) => ({ dx: sx > 0 ? g : -g - w, dy: sy > 0 ? g * 0.6 : -g * 0.6 - h, right: sx < 0 }))),
  beside: (v, w) => [6, 14, 22].flatMap(   // 6: the two on one line of type (Tokyo's label has its padding)
    dy => [16, 24, 32].map(d => ({ dx: -d - w, dy }))),
  under: () => [{ side: 1 }, { side: -1 }],
  line: (v, w, h) => [0.5, 0.44, 0.56, 0.38, 0.62, 0.32, 0.26, 0.2, 0.14, 0.08].flatMap(at =>   // well away from Tokyo's own point
    [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([sx, sy]) => ({ at, dx: sx > 0 ? 12 : -12 - w, dy: sy > 0 ? 4 : -4 - h, right: sx < 0 }))),
  over: () => [0, 16, 32].map(dx => ({ dx })),
};
/** The box of a place now, or null where what it hangs from is gone. held: it stands there already. v, what it is worked out from:
    line: the line's points as they are seen, from the city to Tokyo, [{ x, y }]; lineAt(t): the line's point at t, or null where it is hidden;
    out: its outermost point, or null; orbit: the satellite's line before the Earth, as line; city: { x, y, near } (near: it faces the viewer);
    ring: { cx, cy, r }; rate: how fast the Earth is being turned, radians a second; room: { left, top, right, bottom }, the free part of the page; frame, tokyo: { x, y, w, h } or null; land(x, y): truthy on land. */
export function boxAt(spot, w, h, v, held = false) {
  const { ring: { cx, cy, r }, room, frame, tokyo: t, out: a } = v, inner = r - 10;
  const by = p => (p ? { x: p.x + spot.dx, y: p.y + spot.dy, w, h } : null);
  if (spot.kind === 'city') return by(v.city.near ? v.city : null);
  if (spot.kind === 'line') return by(v.lineAt(spot.at));
  if (spot.kind === 'rim') {
    /* beside the line's end, on the side away from the Earth's middle, and as low as the ring, the frame and the line itself let it */
    const d = a ? Math.hypot(a.x - cx, a.y - cy) : 0;
    if (d < r * (held ? 0.88 : 0.93) || a.y > cy + r * 0.2) return null;   // (below that is the floor's own light)
    const x = Math.max(room.left, Math.min(room.right - w, spot.right ? a.x - GAP - w : a.x + GAP)), into = spot.right ? x + w - (a.x - GAP) : a.x + GAP - x;
    let foot = a.y + h * 0.4 - (h * 0.4 + 6) * ease(0, 12, into);   // pushed over the line's end by the page's edge, it goes up over it
    const dx = Math.max(0, x - cx, cx - x - w), R = r + RIM_AIR + 1; if (dx < R) foot = Math.min(foot, cy - Math.sqrt(R * R - dx * dx));
    if (frame) foot -= Math.max(0, foot - (frame.y - GAP - 1)) * ease(frame.x - GAP - 12, frame.x - GAP, x + w);
    return a.y - foot > RIM_FAR ? null : { x, y: foot - h, w, h };
  }
  if (!t) return null;
  if (spot.kind === 'under') {
    /* at the left edge of Tokyo's label, moved off the line where that comes down there, and into the ring where the name is long */
    const y = t.y + t.h + GAP + 1, low = y + h - cy, [lo, hi] = reach(v.line, 'x', y - 6, y + h + 6); let x = t.x + 3;
    if (hi > x - GAP && lo < x + w + GAP) x = spot.side > 0 ? hi + GAP : lo - GAP - w;
    return { x: low < inner ? Math.min(x, cx + Math.sqrt(inner * inner - low * low) - w) : x, y, w, h };
  }
  const x = t.x + spot.dx, [top, foot] = reach(v.orbit, 'y', x - 6, x + w + 6);
  return { x, y: spot.kind === 'beside' ? Math.max(t.y + spot.dy, foot + GAP - 1) : Math.min(t.y, top) - GAP - h, w, h };
}
/** Whether the words can stand there. m: the px to spare round them; under 0, how far something may reach in. */
export function isFree(kind, b, v, m = ENOUGH) {
  const { ring: { cx, cy, r }, room } = v, far = (x, y) => Math.hypot(x - cx, y - cy);
  if (b.x < room.left - 1 || b.x + b.w > room.right + 1 || b.y < room.top || b.y + b.h > room.bottom || (v.frame && meet(b, v.frame, GAP / 2))) return false;
  if (kind === 'rim') return true;   // (boxAt has kept it off the ring and the line)
  if (Math.max(far(b.x, b.y), far(b.x + b.w, b.y), far(b.x, b.y + b.h), far(b.x + b.w, b.y + b.h)) > r - 4 - Math.min(m, ENOUGH)) return false;
  if (v.tokyo && (kind === 'city' || kind === 'line') && meet(b, v.tokyo, Math.max(m, 2))) return false;
  const near = Math.min(m, kind === 'city' || kind === 'line' ? 4 : ENOUGH);   // (each stands by one of the two lines)
  if (crosses(v.line, b, kind === 'beside' ? m : near) || crosses(v.orbit, b, near)) return false;
  const l = m < 0 ? -6 : m, nx = Math.ceil((b.w + 2 * l) / 7), ny = Math.ceil((b.h + 2 * l) / 7);   // finer than a cell of the land mask is wide
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) if (v.land(b.x - l + (b.w + 2 * l) * i / nx, b.y - l + (b.h + 2 * l) * j / ny)) return false;
  return true;
}
/** Whether a drawn path ([{ x, y }]) comes within n px of a box. */
export function crosses(path, b, n) {
  for (let i = 1; i < path.length; i++) for (let k = 0; k <= 4; k++) {
    const p = path[i - 1], q = path[i], x = p.x + (q.x - p.x) * k / 4, y = p.y + (q.y - p.y) * k / 4;
    if (x > b.x - n && x < b.x + b.w + n && y > b.y - n && y < b.y + b.h + n) return true;
  }
  return false;
}
/** The first free place, or null. not: a kind to be left for the last (it has just been lost there: a label must not go back and forth). */
export function choosePlace(w, h, v, not = null) {
  for (const last of not ? [false, true] : [false]) for (const [kind, m] of PLACES) {
    if (not && (kind === not) !== last) continue;
    for (const c of CHOICES[kind](v, w, h)) { const spot = { kind, right: false, ...c }, b = boxAt(spot, w, h, v); if (b && isFree(kind, b, v, m)) return spot; }
  }
  return null;
}
/** The box of the place it stands at, or null when it can no longer stand there. */
export function holds(spot, w, h, v) { const b = boxAt(spot, w, h, v, true); return b && isFree(spot.kind, b, v, -3) ? b : null; }

/** The label as a target of overlay.mjs. view(whole): what the place is worked out from, now (whole: all of it, to look round with); shown(): whether the Earth is there to stand by.
    It keeps its place for as long as that is free, looks again a few times a second, and comes up elsewhere after a short absence. */
export function visitorLabel({ visitor, view, shown, still = false }) {
  const LOOK = 200, AWAY = 260, SHY = 30000, TURNING = 0.2, box = { x: 0, y: 0, right: false }, pos = { x: 0, y: 0, hit: 0, live: false };
  let spot = null, looked = -1e9, since = -1e9, lost = null;   // lost: the kind of place it had to leave last, for SHY ms
  return {
    key: 'you', button: false, bare: true, fades: !still,
    pos: () => pos, always: shown, tone: () => 'event', name: () => '', activate() {},
    lines: () => [`${visitor.name} time`, `You: ${clockIn(visitor.zone)}`],   // the capitals are the page's (css/site.css, "The globe's labels")
    place(w, h) {
      const now = performance.now(), look = still || now - looked > LOOK, v = view(look); let b = null;
      if (v.rate > TURNING) { since = now; return null; }   // a hand on the globe, a flick, the way home: the label is back when it rests
      if (look) looked = now;
      if (spot) b = look ? holds(spot, w, h, v) : boxAt(spot, w, h, v, true);
      if (look && !b) {
        if (spot && !still) { since = now; lost = spot.kind; }
        spot = choosePlace(w, h, v, now - since < SHY ? lost : null); b = spot && boxAt(spot, w, h, v);
      }
      if (!b || now - since < AWAY) return null;
      box.x = b.x; box.y = b.y; box.right = Boolean(spot.right);
      return box;
    },
    debug: () => ({ ...visitor, spot }),
  };
}
