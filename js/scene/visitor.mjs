export const clockIn = (zone, now = new Date()) => now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: zone });

const GAP = 8, RIM_AIR = 12, RIM_FAR = 90, CLEAR = 12, ENOUGH = 5;
const TYPE = 2;
const PLACES = [['rim', CLEAR], ['city', CLEAR], ['beside', CLEAR], ['beside', ENOUGH], ['edge', CLEAR], ['edge', ENOUGH], ['over', CLEAR], ['over', 9], ['over', 7], ['over', ENOUGH], ['over', 3], ['under', ENOUGH], ['line', CLEAR], ['line', ENOUGH], ['city', 1], ['beside', 1], ['over', 1], ['under', 1], ['line', 1], ['over', -1], ['under', -1], ['over', -2], ['over', -3]];
export const meet = (a, b, m) => a.x < b.x + b.w + m && a.x + a.w > b.x - m && a.y < b.y + b.h + m && a.y + a.h > b.y - m;
const ease = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function reach(path, k, from, to) {
  const o = k === 'x' ? 'y' : 'x'; let lo = Infinity, hi = -Infinity;
  for (let i = 1; i < path.length; i++) for (let j = 0; j <= 4; j++) {
    const p = path[i - 1], q = path[i], u = p[o] + (q[o] - p[o]) * j / 4;
    if (u >= from && u <= to) { const v = p[k] + (q[k] - p[k]) * j / 4; lo = Math.min(lo, v); hi = Math.max(hi, v); }
  }
  return [lo, hi];
}
const CHOICES = {
  rim: v => [{ right: Boolean(v.out && v.out.x < v.ring.cx) }],
  city: (v, w, h) => [9, 15].flatMap(g => [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([sx, sy]) => ({ dx: sx > 0 ? g : -g - w, dy: sy > 0 ? g * 0.6 : -g * 0.6 - h, right: sx < 0 }))),
  beside: (v, w) => [6, 14, 22].flatMap(
    dy => [16, 24, 32].map(d => ({ dx: -d - w, dy }))),
  under: () => [{ side: 1 }, { side: -1 }],
  line: (v, w, h) => [0.5, 0.44, 0.56, 0.38, 0.62, 0.32, 0.26, 0.2, 0.14, 0.08].flatMap(at =>
    [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([sx, sy]) => ({ at, dx: sx > 0 ? 12 : -12 - w, dy: sy > 0 ? 4 : -4 - h, right: sx < 0 }))),
  edge: () => [{ kind: 'over', dx: TYPE }],
  over: () => [0, 8, -8, 16, -16, 24, -24, 32].map(d => ({ dx: TYPE + d })),
};
export function boxAt(spot, w, h, v, held = false) {
  const { ring: { cx, cy, r }, room, frame, tokyo: t, out: a } = v, inner = r - 10;
  const by = p => (p ? { x: p.x + spot.dx, y: p.y + spot.dy, w, h } : null);
  if (spot.kind === 'city') return by(v.city.near ? v.city : null);
  if (spot.kind === 'line') return by(v.lineAt(spot.at));
  if (spot.kind === 'rim') {
    const d = a ? Math.hypot(a.x - cx, a.y - cy) : 0;
    if (d < r * (held ? 0.88 : 0.93) || a.y > cy + r * 0.2) return null;
    const x = Math.max(room.left, Math.min(room.right - w, spot.right ? a.x - GAP - w : a.x + GAP)), into = spot.right ? x + w - (a.x - GAP) : a.x + GAP - x;
    let foot = a.y + h * 0.4 - (h * 0.4 + 6) * ease(0, 12, into);
    const dx = Math.max(0, x - cx, cx - x - w), R = r + RIM_AIR + 1; if (dx < R) foot = Math.min(foot, cy - Math.sqrt(R * R - dx * dx));
    if (frame) foot -= Math.max(0, foot - (frame.y - GAP - 1)) * ease(frame.x - GAP - 12, frame.x - GAP, x + w);
    return a.y - foot > RIM_FAR ? null : { x, y: foot - h, w, h };
  }
  if (!t) return null;
  if (spot.kind === 'under') {
    const [way, end] = reach(v.orbit, 'y', t.x - 6, t.x + w + 6), y = t.y + t.h <= way ? end + (spot.tall ?? 0) + GAP : t.y + t.h + GAP + 1, low = y + h - cy, [lo, hi] = reach(v.line, 'x', y - 6, y + h + 6); let x = t.x + TYPE;
    if (hi > x - GAP && lo < x + w + GAP) x = spot.side > 0 ? hi + GAP : lo - GAP - w;
    return { x: low < inner ? Math.min(x, cx + Math.sqrt(inner * inner - low * low) - w) : x, y, w, h };
  }
  const x = t.x + spot.dx, [top, foot] = reach(v.orbit, 'y', x - 6, x + w + 6), tall = spot.tall ?? 0;
  const over = t.y + t.h <= top;
  const y = spot.kind !== 'beside' ? Math.min(t.y, top - tall) - GAP - h : over ? t.y + spot.dy : Math.max(t.y + spot.dy, foot + tall + GAP - 1), low = Math.max(Math.abs(y - cy), Math.abs(y + h - cy)), R = r - 4;
  return { x: held && low < R ? Math.min(x, cx + Math.sqrt(R * R - low * low) - w) : x, y, w, h };
}
export function isFree(kind, b, v, m = ENOUGH, tall = 0) {
  const { ring: { cx, cy, r }, room } = v, far = (x, y) => Math.hypot(x - cx, y - cy);
  if (b.x < room.left - 1 || b.x + b.w > room.right + 1 || b.y < room.top || b.y + b.h > room.bottom || (v.frame && meet(b, v.frame, GAP / 2))) return false;
  if (kind === 'rim') return true;
  if (Math.max(far(b.x, b.y), far(b.x + b.w, b.y), far(b.x, b.y + b.h), far(b.x + b.w, b.y + b.h)) > r - 4 - m) return false;
  if (v.tokyo && (kind === 'city' || kind === 'line') && meet(b, v.tokyo, Math.max(m, 2))) return false;
  if ((v.pins || []).some(o => meet(b, o, 2))) return false;
  const near = Math.min(m, kind === 'city' || kind === 'line' ? 4 : ENOUGH);
  if (crosses(v.line, b, kind === 'beside' ? m : near) || crosses(v.orbit, { x: b.x, y: b.y - tall, w: b.w, h: b.h + 2 * tall }, near)) return false;
  const l = m < 0 ? 2 * m : m, nx = Math.ceil((b.w + 2 * l) / 4), ny = Math.ceil((b.h + 2 * l) / 4);
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) if (v.land(b.x - l + (b.w + 2 * l) * i / nx, b.y - l + (b.h + 2 * l) * j / ny)) return false;
  return true;
}
export function crosses(path, b, n) {
  for (let i = 1; i < path.length; i++) for (let k = 0; k <= 4; k++) {
    const p = path[i - 1], q = path[i], x = p.x + (q.x - p.x) * k / 4, y = p.y + (q.y - p.y) * k / 4;
    if (x > b.x - n && x < b.x + b.w + n && y > b.y - n && y < b.y + b.h + n) return true;
  }
  return false;
}
export function choosePlace(w, h, v, not = null, tall = v.tall ?? 0) {
  for (const last of not ? [false, true] : [false]) for (const [kind, m] of PLACES) {
    if (not && ((kind === 'edge' ? 'over' : kind) === not) !== last) continue;
    for (const c of CHOICES[kind](v, w, h)) { const spot = { kind, right: false, tall, ...c }, b = boxAt(spot, w, h, v); if (b && isFree(spot.kind, b, v, m, tall)) return spot; }
  }
  return tall ? choosePlace(w, h, v, not, 0) : null;
}
export function holds(spot, w, h, v) { const b = boxAt(spot, w, h, v, true); return b && isFree(spot.kind, b, v, -3, spot.tall) ? b : null; }

export function visitorLabel({ visitor, view, shown, still = false, now = Date.now }) {
  const LOOK = 200, AWAY = 260, SHY = 30000, TURNING = 0.2, box = { x: 0, y: 0, right: false }, pos = { x: 0, y: 0, hit: 0, live: false };
  let spot = null, looked = -1e9, since = -1e9, lost = null;
  return {
    key: 'you', button: false, bare: true, fades: !still,
    pos: () => pos, always: shown, tone: () => 'event', name: () => '', activate() {},
    lines: () => [`${visitor.name} time`, `You: ${clockIn(visitor.zone, new Date(now()))}`],
    place(w, h) {
      const t = performance.now(), look = still || t - looked > LOOK, v = view(look); let b = null;
      if (v.rate > TURNING) { since = t; return null; }
      if (look) looked = t;
      if (spot) b = look ? holds(spot, w, h, v) : boxAt(spot, w, h, v, true);
      if (look && !b) {
        if (spot && !still) { since = t; lost = spot.kind; }
        spot = choosePlace(w, h, v, t - since < SHY ? lost : null); b = spot && boxAt(spot, w, h, v);
      }
      if (!b || t - since < AWAY) return null;
      box.x = b.x; box.y = b.y; box.right = Boolean(spot.right);
      return box;
    },
    debug: () => ({ ...visitor, spot }),
  };
}
