const root = document.documentElement, reduced = matchMedia('(prefers-reduced-motion: reduce)');
const still = () => reduced.matches || root.dataset.motion === 'paused';
const GROW = 540, DARK = 240;
const AHEAD = 110;
const GIVE_UP = 8000;
const EASE = 'cubic-bezier(.55, 0, .12, 1)';
const HOME = new URL(/\/case\/[^/]+\/(?:index\.html)?$/.test(location.pathname) ? '../../' : /\/ja\/(?:index\.html)?$/.test(location.pathname) ? '../' : './', location.href);

const linkOf = target => {
  const a = target instanceof Element ? target.closest('a[href]') : null;
  return a && a.origin === location.origin && !a.target && !a.hasAttribute('download') && a.pathname !== location.pathname && !/\.(?!html$)\w+$/.test(a.pathname) ? a : null;
};

const asked = new Set();
function ahead(a) {
  if (asked.has(a.pathname) || navigator.connection?.saveData) return;
  asked.add(a.pathname);
  const from = tag => [...tag.matchAll(/href="([^"]+)"/g)].map(m => new URL(m[1], a.href));
  fetch(a.pathname).then(r => r.text()).then(async html => {
    const links = html.match(/<link [^>]*>/g) || [];
    await Promise.all(links.filter(l => /rel="stylesheet"/.test(l)).flatMap(from).map(u => fetch(u)));
    for (const u of links.filter(l => /as="image"/.test(l)).flatMap(from)) new Image().src = u;
  }).catch(() => { asked.delete(a.pathname); });
}
for (const type of ['pointerover', 'touchstart', 'focusin']) addEventListener(type, e => { const a = linkOf(e.target); if (a) ahead(a); }, { passive: true });

let leaving = null;
addEventListener('click', e => {
  const a = linkOf(e.target);
  if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || still()) return;
  e.preventDefault();
  if (leaving) { leaving.go(); return; }
  leave(a);
});

const cover = (iw, ih, box, [px, py]) => { const k = Math.max(box.width / iw, box.height / ih); return { x: box.left + (box.width - iw * k) * px, y: box.top + (box.height - ih * k) * py, k }; };
const point = text => (text.match(/[\d.]+/g) || [50, 50]).map(v => v / 100);

function leave(a) {
  const layers = [], over = new AbortController();
  const add = name => { const d = document.createElement('div'); d.className = name; document.body.append(d); layers.push(d); return d; };
  const stop = () => { over.abort(); clearTimeout(soon); clearTimeout(late); layers.forEach(d => d.remove()); root.classList.remove('leaving'); leaving = null; };
  const go = () => { clearTimeout(soon); over.abort(); location.href = a.href; };
  let soon = 0;
  const late = setTimeout(stop, GIVE_UP);
  leaving = { stop, go };
  root.classList.add('leaving');
  ahead(a);
  const holder = a.closest('.pager-next[data-head], .pc-card[data-head]'), small = holder?.querySelector('.tc-pic img, .pc-pic img');
  const grows = small && small.complete && small.naturalWidth > 0;
  add('move-dark').animate([{ opacity: 0 }, { opacity: 1 }], { duration: grows ? 340 : DARK, easing: 'ease-out', fill: 'both' });
  if (grows) grow(holder, small, add);
  soon = setTimeout(go, (grows ? GROW : DARK) - AHEAD);
  for (const type of ['wheel', 'touchmove', 'keydown', 'pointerdown']) addEventListener(type, e => { if (e.key === 'Escape') stop(); else if (!/^(Shift|Control|Alt|Meta|Tab)$/.test(e.key || '')) go(); }, { passive: true, signal: over.signal });
}

function grow(holder, small, add) {
  const next = holder.matches('.pager-next'), was = small.getBoundingClientRect(), W = root.clientWidth, H = innerHeight;
  const plate = add('move-plate'), veil = document.createElement('i'); veil.className = 'move-veil';
  const end = { left: 0, top: 0, width: W, height: plate.offsetHeight };
  plate.style.height = `${H}px`;
  const crop = point(getComputedStyle(plate).getPropertyValue('--phone') ? holder.dataset.crop : '50% 42%');
  const time = { duration: GROW, easing: EASE, fill: 'both' }, from = document.timeline.currentTime;
  const move = (e, frames, t = time) => { const m = e.animate(frames, t); m.startTime = from; };
  const lay = (img, fromCrop) => {
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, a = cover(iw, ih, was, fromCrop), b = cover(iw, ih, end, crop);
    Object.assign(img.style, { left: `${b.x}px`, top: `${b.y}px`, width: `${iw * b.k}px`, height: `${ih * b.k}px` });
    move(img, [{ transform: `translate(${a.x - b.x}px, ${a.y - b.y}px) scale(${a.k / b.k})` }, { transform: 'none' }]);
  };
  const first = document.createElement('canvas'); first.width = small.naturalWidth; first.height = small.naturalHeight; first.getContext('2d').drawImage(small, 0, 0);
  const start = next ? crop : [0.5, 0.5];
  lay(first, start); plate.prepend(first);
  const large = new Image(); large.src = new URL(`images/${holder.dataset.head}`, HOME);
  large.decode().then(() => { lay(large, start); veil.before(large); large.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out', fill: 'both' }); }).catch(() => {});
  veil.style.height = `${end.height}px`;
  if (!next) move(veil, [{ opacity: 0 }, { opacity: 1 }], { ...time, easing: 'ease-in-out' });
  plate.append(veil);
  move(plate, [{ clipPath: `inset(${was.top}px ${W - was.right}px ${H - was.bottom}px ${was.left}px)` }, { clipPath: `inset(0px 0px ${H - end.height}px 0px)` }]);
}
addEventListener('pageshow', e => { if (e.persisted) { leaving?.stop(); root.classList.remove('within'); } });

export function arrive() {
  if (!root.classList.contains('within')) return;
  const card = /^#case-/.test(location.hash) && document.getElementById(decodeURIComponent(location.hash.slice(1)));
  const over = () => root.classList.remove('within');
  const place = () => {
    if (!card || !root.classList.contains('within')) return;
    const s = getComputedStyle(card), pin = s.position === 'sticky' ? parseFloat(s.top) : 90;
    card.style.position = 'relative'; card.style.top = '0';
    const y = card.getBoundingClientRect().top + scrollY;
    card.style.position = card.style.top = '';
    scrollTo({ top: y - pin, behavior: 'instant' });
  };
  if (card) { place(); document.fonts?.ready.then(place); addEventListener('load', place, { once: true }); }
  setTimeout(over, 1500);
  for (const type of ['wheel', 'touchmove', 'keydown', 'pointerdown']) addEventListener(type, over, { once: true, passive: true });
}
