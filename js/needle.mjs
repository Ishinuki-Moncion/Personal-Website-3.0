const root = document.documentElement, reduced = matchMedia('(prefers-reduced-motion: reduce)');
const still = () => reduced.matches || root.dataset.motion === 'paused';
const LINE = 0.4;
const FOLLOW = 7;

export function needle(scale, marks, parts) {
  const hand = scale?.querySelector('.scale-needle');
  if (!hand || !parts.length || parts.some(p => !p)) return;
  let stops = null, x = null, to = 0, before = 0, asked = 0;

  function measure() {
    const width = scale.clientWidth;
    if (!width) { stops = null; return; }
    const from = scale.getBoundingClientRect().left;
    stops = marks
      ? [...marks.map(m => m.getBoundingClientRect().left - from), marks.at(-1).getBoundingClientRect().right - from - 12]
      : [...parts.map((_, i) => ((i + 1) * width) / (parts.length + 1)), width];
  }
  const share = v => Math.max(0, Math.min(1, v));
  function aim() {
    const line = innerHeight * LINE, at = parts.map(p => p.getBoundingClientRect()), most = root.scrollHeight - innerHeight;
    let i = -1;
    while (i + 1 < at.length && at[i + 1].top <= line) i++;
    if (i < 0) { const way = at[0].top + scrollY - line; return stops[0] * share(way > 0 ? scrollY / way : 1); }
    const end = i + 1 < at.length ? at[i + 1].top : Math.max(at[i].bottom, line + 1);
    let read = (line - at[i].top) / Math.max(1, end - at[i].top);
    if (i === at.length - 1) { const from = at[i].top + scrollY - line; read = Math.max(read, (scrollY - from) / Math.max(1, most - from)); }
    return stops[i] + (stops[i + 1] - stops[i]) * share(read);
  }
  function frame(now) {
    asked = 0;
    if (!stops) return;
    to = aim();
    const dt = Math.min(0.05, (now - before) / 1000); before = now;
    x = x === null || still() ? to : x + (to - x) * (1 - Math.exp(-dt * FOLLOW));
    if (Math.abs(to - x) < 0.2) x = to;
    hand.style.setProperty('--at', `${x.toFixed(1)}px`);
    if (x !== to) asked = requestAnimationFrame(frame);
  }
  const move = () => { if (stops && !asked) { before = performance.now(); asked = requestAnimationFrame(frame); } };
  const again = () => { measure(); x = null; move(); };
  addEventListener('scroll', move, { passive: true });
  addEventListener('resize', again, { passive: true });
  document.fonts?.ready.then(again);
  again();
}
