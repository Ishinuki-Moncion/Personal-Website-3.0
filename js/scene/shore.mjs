/* THE FAR SHORE (the owner's list, R11; 25 December 2026): the few small lights of a shore on the room's horizon, beside the ring. What they look like, which there are, and
 * where the page leaves them room; weather.mjs draws them, in the air and in the water. The rest of the room's look is in look.mjs. Pure but for readShore: no three.js, no DOM. */

/** Values to tune. A colour is light, linear [r, g, b]. */
export const SHORE = {
  light: 2.0,                     // how bright the lights are; 0: none, and nothing is drawn for them
  colour: [0.22, 0.85, 1.0],      // the ring's own light, paler: the room has one light, and what is far takes the haze's colour. (Amber is Tokyo's on this page)
  pale: [0.66, 0.95, 1.0],        // and the palest of them
  image: 0.16,                    // their glints in the water: how bright beside the light itself,
  long: 3,                        // and how fast they fade, css px (the brightest; a dim one in a third of it). Longer or brighter, and light and glint run together into a tick
  x0: -2.5, cell: 0.0125, n: 400, // the table's cells along the horizon, in half page-heights from the ring's middle: the first, each one's width, how many
  thin: [0.82, 1.15],             // past the ring's surroundings (the same measure) they are few
  seed: 17176,                    // every visit has the same shore
};

/** The lights, one a cell at most: [where in its cell (0..1), how high over the water (css px), how bright (0..1), how pale (0..1)]. A walk along the shore to either side: small
    gaps make loose groups, now and then a wide one leaves dark water; many are dim and few are bright. */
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

/* WHERE THEY MAY STAND: beside the ring only, and never behind a word. AIR: clear of the words, the lights' own way under the pointer in it (the far water goes 8 css px aside
   with the camera's lean on a 900 px screen); LEAST: a shorter stretch than this has none. LEAVING: they go with the ring, over this part of its way out (0..1), and are gone
   before the page's next words have come up to the horizon.
   Some words come up to it all the same: the footer, for the page goes on past its landing at Contact; and in the scene that stands still, whose lights stay until the Earth goes, the
   hint at the hero's foot. Such a word puts out the lights it would meet; the next ones beside it begin as softly as at any word, and until it comes near none goes (shoreAt). CLEAR: as
   near as a light may stand to it, its way under the pointer and its own width; NEAR: the scroll over which they go out, before it is there; UNDER: how far under the horizon the longest glint is seen (css px). */
const AIR = 34, LEAST = 44, CLEAR = 14, NEAR = 60, UNDER = 20;
export const LEAVING = [0.04, 0.22];
/** [from, to], css px from the left. comp: the composition (layout.mjs), h: the page's height, words: the right edge of the words at the horizon, ticks: the left edge of the
    section ticks (their frame with the level buttons begins 11 px before them). A side without room ends at the ring's own edge, or where the words let it. null: a phone, where the words have the horizon. */
export function shoreSpan(comp, h, words, ticks) {
  if (comp.phone) return null;
  const d = comp.horizon * h - comp.cy, half = Math.sqrt(Math.max(0, comp.r * comp.r - d * d)) + 10, left = comp.cx - half, right = comp.cx + half;   // the ring at the horizon, its second edge with it
  const from = words + AIR, to = ticks - 11 - AIR / 2;
  return [left - from < LEAST ? Math.max(left, from) : from, to - right < LEAST ? Math.min(right, to) : to];
}
/** The two ends' own stretches, read from the page: { hero, close }. The words that count stand at the horizon there, or cross it while the lights are up: they come from under it
    at the hero and stand over it at the close. closeAt: the scroll there; way: the scroll that the ring's whole way out takes (both css px).
    next: for each end the words that come up to the horizon after these and reach into its stretch, [top, right], css px of the page; y: the horizon, css px from the window's top (shoreAt). */
export function readShore(comp, h, closeAt, way, doc = document) {
  if (comp.phone) return { hero: null, close: null };
  const y = comp.horizon * h, over = y - 14, under = y + 30, reach = LEAVING[1] * way, sy = doc.defaultView.scrollY, range = doc.createRange(), ticks = doc.querySelector('.scroll-hud')?.getBoundingClientRect().left ?? doc.documentElement.clientWidth;
  const words = id => {   // a section's words left of the ring: [top, right, bottom], css px of the page
    const el = doc.getElementById(id), out = []; if (!el) return out;
    const walk = doc.createTreeWalker(el, 4);   // its text (NodeFilter.SHOW_TEXT)
    for (let t = walk.nextNode(); t; t = walk.nextNode()) {
      if (!t.nodeValue.trim() || t.parentElement.closest('.sr-only, .scene-levels, .scene-targets, h1')) continue;   // (the name stands over the horizon, and its entrance gives its letters boxes of their own)
      range.selectNodeContents(t);
      for (const b of range.getClientRects()) if (b.width > 2 && b.left < comp.cx - comp.r) out.push([b.top + sy, b.right, b.bottom + sy]);
    }
    return out;
  };
  const home = words('home'), contact = words('contact'), right = (list, top, bottom) => list.reduce((far, w) => (w[2] > top && w[0] < bottom ? Math.max(far, w[1]) : far), 0);
  const hero = shoreSpan(comp, h, right(home, over, under + reach), ticks), close = shoreSpan(comp, h, right(contact, closeAt + over - reach, closeAt + under), ticks);
  const after = (list, top, span) => list.filter(w => w[0] >= top && w[1] + CLEAR > span[0]);   // still under the horizon there, and on their way up to it
  return { hero, close, y, next: [after(home, under + reach, hero), after(contact, closeAt + under, close)] };
}
const moved = [0, 0];
/** The stretch at a scroll (css px): the end's own (atClose: the close's), its left end moved on past every word that has come up to the horizon. The lights it passes go out one after the other.
    still: a scene drawn only when something changes has them there or not, with nothing between. */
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
