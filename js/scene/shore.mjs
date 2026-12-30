export const SHORE = {
  light: 2.0,
  colour: [0.22, 0.85, 1.0],
  pale: [0.66, 0.95, 1.0],
  image: 0.16,
  long: 3,
  x0: -2.5, cell: 0.0125, n: 400,
  thin: [0.82, 1.15],
  seed: 17176,
};

export function shoreLights({ x0, cell, n, thin, seed } = SHORE) {
  const out = new Float32Array(n * 4); let s = seed;
  const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  for (const side of [-1, 1]) for (let x = 0; ;) {
    const far = Math.min(1, Math.max(0, (x - thin[0]) / (thin[1] - thin[0])));
    x += (rnd() < 0.15 ? 0.045 + 0.075 * rnd() : 0.010 + 0.030 * rnd() ** 1.6) * (1 + 0.45 * x + 1.6 * far);
    const c = (side * x - x0) / cell, i = Math.floor(c), high = 1.7 + 2.3 * rnd() ** 3, bright = (0.09 + 0.91 * rnd() ** 2.6) / (1 + 0.35 * x), pale = rnd();
    if (i < 0 || i >= n) break;
    if (!out[i * 4 + 2]) out.set([c - i, high, bright, pale], i * 4);
  }
  return out;
}

const AIR = 34, LEAST = 44, CLEAR = 14, NEAR = 60, UNDER = 20;
export const LEAVING = [0.04, 0.22];
export function shoreSpan(comp, h, words, end) {
  if (comp.phone) return null;
  const d = comp.horizon * h - comp.cy, half = Math.sqrt(Math.max(0, comp.r * comp.r - d * d)) + 10, left = comp.cx - half, right = comp.cx + half;
  const from = words + AIR, to = end - AIR / 2;
  return [left - from < LEAST ? Math.max(left, from) : from, to - right < LEAST ? Math.min(right, to) : to];
}
export function readShore(comp, h, closeAt, way, leaves = LEAVING[1], doc = document) {
  if (comp.phone) return { hero: null, close: null };
  const y = comp.horizon * h, over = y - 14, under = y + 30, reach = leaves * way, sy = doc.defaultView.scrollY, range = doc.createRange(), wide = doc.documentElement.clientWidth, { keys } = comp, end = keys.top < under && keys.foot > over ? wide - keys.room : wide - 11;
  const words = id => {
    const el = doc.getElementById(id), out = []; if (!el) return out;
    const walk = doc.createTreeWalker(el, 4);
    for (let t = walk.nextNode(); t; t = walk.nextNode()) {
      if (!t.nodeValue.trim() || t.parentElement.closest('.sr-only, .scene-levels, .scene-targets, .place, h1')) continue;
      range.selectNodeContents(t);
      for (const b of range.getClientRects()) if (b.width > 2 && b.left < comp.cx - comp.r) out.push([b.top + sy, b.right, b.bottom + sy]);
    }
    return out;
  };
  const home = words('home'), contact = words('contact'), right = (list, top, bottom) => list.reduce((far, w) => (w[2] > top && w[0] < bottom ? Math.max(far, w[1]) : far), 0);
  const hero = shoreSpan(comp, h, right(home, over, under + reach), end), close = shoreSpan(comp, h, right(contact, closeAt + over - reach, closeAt + under), end);
  const after = (list, top, span) => list.filter(w => w[0] >= top && w[1] + CLEAR > span[0]);
  return { hero, close, y, next: [after(home, under + reach, hero), after(contact, closeAt + under, close)] };
}
const moved = [0, 0];
export function shoreAt(read, atClose, scroll, still = false) {
  const span = atClose ? read.close : read.hero; if (!span || !read.next) return span;
  let from = span[0];
  for (const [top, right] of read.next[atClose ? 1 : 0]) {
    const near = Math.min(1, 1 - (top - scroll - read.y - UNDER) / NEAR);
    if (near > 0) from = Math.max(from, span[0] + (right + CLEAR - span[0]) * (still ? 1 : near));
  }
  if (from === span[0]) return span;
  moved[0] = from; moved[1] = span[1]; return moved;
}
