import { OVER } from './look.mjs?v=4';

const IGNORE = 'a, button, input, select, textarea, label, summary, [role="button"], [role="link"], [contenteditable], nav, .lightbox, .mobile-menu, .deck, .deck-toggle';
const TAP_PIN_MS = 5000;
const TAP_SLOP = 10;
const FINGER = 22;
const NEARER = 4;

export function insideRing(b, { cx, cy, r }, x, y, clear, up = false) {
  const x0 = b.x, y0 = b.y, R = r - 10;
  for (let i = 0; i < 3; i++) {
    const far = Math.max(Math.abs(b.y - cy), Math.abs(b.y + b.h - cy)), half = Math.sqrt(Math.max(0, R * R - far * far));
    b.x = Math.max(cx - half, Math.min(cx + half - b.w, x0));
    const gap = Math.max(0, b.x - x, x - b.x - b.w), off = gap < clear ? Math.sqrt(clear * clear - gap * gap) : 3 * (clear - gap);
    b.y = up ? Math.min(y0, y - off - b.h) : Math.max(y0, y + off);
  }
  return b;
}

const LEADER_GAP = 14, HEAD = 8, FOOT = 10;
export const carriesTokyo = (r, phone = false) => r >= (phone ? 60 : 42);
function passesOver(path, x0, x1, y1) {
  let low = -Infinity, k = 0;
  for (let i = 1; i < path.length; i++) for (let j = 0; j <= 4; j++) {
    const p = path[i - 1], q = path[i], x = p.x + (q.x - p.x) * j / 4, y = p.y + (q.y - p.y) * j / 4;
    if (x < x0 || x > x1) continue; low = Math.max(low, Math.min(y, y1)); k = Math.max(k, Math.min(1, (y1 - y) / 10));
  }
  return { low, k };
}
export function besideTokyo(b, w, h, { f, tk, ring, above, below, line = [] }) {
  let dx = tk.x - f.x, dy = tk.y - f.y; const l = Math.hypot(dx, dy);
  if (l < 2) { dx = 0.9; dy = 0.44; } else { dx /= l; dy /= l; }
  let ax = f.x + dx * (f.r + LEADER_GAP), ay = f.y + dy * (f.r + LEADER_GAP);
  if (dx < 0 && ax - w < ring.cx - ring.r) { dx = -dx; ax = f.x + dx * (f.r + LEADER_GAP); }
  b.w = w; b.h = h; b.x = dx >= 0 ? ax : ax - w;
  if (dy >= 0) { const top = above(b.x, b.x + w) + FOOT; ay = top > tk.y + 4 ? Math.min(ay, top - h) : Math.max(ay, below(b.x, b.x + w)); }
  b.y = dy >= 0 ? ay : ay - h;
  const gap = Math.max(0, b.y - f.y, f.y - b.y - h), out = Math.sqrt(Math.max(0, (f.r + 5) ** 2 - gap * gap)); b.x = dx >= 0 ? Math.max(b.x, f.x + out) : Math.min(b.x, f.x - out - w);
  insideRing(b, ring, f.x, f.y, f.r * 0.36, dy < 0);
  if (dy >= 0) { const { low, k } = passesOver(line, b.x, b.x + w, f.y + HEAD + 8); if (k > 0) b.y += k * Math.max(0, low + 4 - HEAD - b.y); }
  const side = tk.x < b.x ? -1 : tk.x > b.x + w ? 1 : 0; b.x0 = tk.x; b.y0 = tk.y;
  if (side) { b.x1 = side < 0 ? b.x - 3 : b.x + w + 3; b.y1 = b.y + h * (side < 0 && dy >= 0 ? 0.31 : 0.67); } else { b.x1 = tk.x; b.y1 = b.y + (dy >= 0 ? 0 : h); }
  return b;
}

export function createOverlay({ targets, onHover = () => {}, idle = () => false }) {
  const root = document.createElement('div');
  root.className = 'scene-labels';
  root.setAttribute('aria-hidden', 'true'); for (const k in OVER) root.style.setProperty(k, OVER[k]);
  Object.assign(root.style, { position: 'fixed', inset: '0', pointerEvents: 'none', zIndex: 'var(--z-content)', overflow: 'hidden' });
  const sceneRoot = document.getElementById('scene-root');
  (sceneRoot?.parentNode || document.body).insertBefore(root, sceneRoot ? sceneRoot.nextSibling : null);

  const group = document.createElement('div');
  group.className = 'sr-only scene-targets';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'On the globe');
  (document.getElementById('home') || document.body).appendChild(group);

  const make = t => {
    const label = document.createElement('div');
    label.dataset.sceneLabel = t.key;
    Object.assign(label.style, { position: 'absolute', left: '0', top: '0', opacity: '0', visibility: 'hidden', willChange: 'transform' });
    label.toggleAttribute('data-bare', Boolean(t.bare));
    label.toggleAttribute('data-fades', Boolean(t.fades));
    const l1 = document.createElement('span'), l2 = document.createElement('span');
    label.append(l1, l2);
    let leader = null;
    if (t.place && t.leader) {
      leader = document.createElement('div');
      leader.dataset.sceneLeader = t.key;
      Object.assign(leader.style, { position: 'absolute', left: '0', top: '0', width: '0', transformOrigin: '0 50%', opacity: '0', visibility: 'hidden' });
      root.appendChild(leader);
    }
    root.appendChild(label);
    let button = null;
    if (t.button !== false) {
      button = document.createElement('button');
      button.type = 'button';
      button.dataset.sceneTarget = t.key;
      group.appendChild(button);
    }
    let slider = null;
    if (t.steps) {
      slider = document.createElement('input');
      Object.assign(slider, { type: 'range', min: '0', max: String(t.steps.count - 1), step: '1', value: '0' });
      slider.dataset.sceneTarget = t.key;
      slider.setAttribute('aria-label', t.steps.label);
      group.appendChild(slider);
    }
    return { t, label, l1, l2, button, slider, leader, hover: false, focus: false, pin: 0, flash: 0, shown: false, ringed: false, right: false, x: NaN, y: NaN, lk: '', text: '', w: -1, h: -1 };
  };
  const state = targets.map(make);
  let sizeReads = 0, side;
  const sideNow = () => { for (const q of ['.scene-instrument', '.scene-levels']) { const e = document.querySelector(q), b = e?.getBoundingClientRect(); if (b?.width) return getComputedStyle(e).visibility === 'hidden' ? null : withPlay(b); } return null; };
  const withPlay = b => { const p = document.querySelector('.scene-play:not([data-off])')?.getBoundingClientRect(); return p?.width ? { left: Math.min(b.left, p.left), top: b.top, right: Math.max(b.right, p.right), bottom: Math.max(b.bottom, p.bottom) } : b; };
  const forgetSizes = () => { for (const s of state) s.w = -1; side = undefined; };
  addEventListener('resize', forgetSizes, { passive: true });
  document.fonts?.addEventListener?.('loadingdone', forgetSizes);
  document.fonts?.ready?.then(forgetSizes);
  const byKey = Object.fromEntries(state.map(s => [s.t.key, s]));
  function add(t) { const s = make(t); state.push(s); byKey[t.key] = s; wire(s); names(); }

  function names() {
    for (const s of state) {
      const lines = s.t.lines();
      const text = lines.join('\n');
      if (s.slider) s.slider.setAttribute('aria-valuetext', s.t.steps.says(Number(s.slider.value)));
      if (s.t.find && !lines[0]) continue;
      if (text !== s.text) {
        s.text = text; s.w = -1;
        s.l1.textContent = lines[0]; s.l2.textContent = lines[1] || '';
        s.label.dataset.tone = s.t.tone?.() === 'event' ? 'event' : 'signal';
      }
      if (!s.button) continue;
      const name = s.t.name();
      if (s.button.textContent !== name) s.button.textContent = name;
    }
  }
  function render(s) {
    const show = s.hover || s.focus || s.pin > 0 || s.flash > 0 || s.t.always?.() === true;
    if (!show && !s.shown) return;
    let w = s.w, h = s.h;
    if (show && w < 0) {
      sizeReads++;
      w = s.label.offsetWidth; h = s.label.offsetHeight;
      if (w > 0) { s.w = w; s.h = h; }
    }
    const q = show && s.t.place ? s.t.place(w, h) : null, seen = show && !(s.t.place && !q);
    if (seen !== s.shown) {
      s.shown = seen; if (!s.t.place) side = undefined;
      s.label.style.opacity = seen ? '1' : '0';
      s.label.style.visibility = seen ? 'visible' : 'hidden';
      s.label.dataset.visible = seen ? 'true' : 'false';
      if (s.leader) { s.leader.style.opacity = seen ? '1' : '0'; s.leader.style.visibility = seen ? 'visible' : 'hidden'; }
    }
    if (s.focus !== s.ringed) { s.ringed = s.focus; s.label.toggleAttribute('data-focus', s.focus); }
    if (!seen) return;
    let x, y;
    if (q) {
      x = Math.round(q.x); y = Math.round(q.y);
      if (Boolean(q.right) !== s.right) { s.right = Boolean(q.right); s.label.style.textAlign = s.right ? 'right' : ''; }
      if (s.leader) {
        const len = Math.hypot(q.x1 - q.x0, q.y1 - q.y0), ang = Math.atan2(q.y1 - q.y0, q.x1 - q.x0);
        const lk = `${q.x0.toFixed(1)},${q.y0.toFixed(1)},${len.toFixed(1)},${ang.toFixed(3)}`;
        const cut = q.gap ? q.gap.map(k => (k * len).toFixed(1)).join('px ') : '';
        if (cut !== s.cut) { s.cut = cut; const [a, b] = cut.split(' '); s.leader.style.maskImage = s.leader.style.webkitMaskImage = cut ? `linear-gradient(90deg, #000 ${a}, #0000 ${a} ${b}px, #000 ${b}px)` : ''; }
        if (lk !== s.lk) { s.lk = lk; s.leader.style.width = `${len.toFixed(1)}px`; s.leader.style.transform = `translate(${q.x0.toFixed(1)}px, ${q.y0.toFixed(1)}px) rotate(${ang.toFixed(4)}rad)`; }
      }
    } else {
      const p = s.t.pos();
      const pad = p.pad ?? 14;
      x = p.x + pad; y = p.y - h - 10;
      if (x + w > innerWidth - 8) x = p.x - w - pad;
      if (y < 8) y = p.y + 12;
      if (side === undefined) side = sideNow();
      if (side && x + w > side.left - 8 && x < side.right + 8 && y + h > side.top - 8 && y < side.bottom + 8) { x = side.left - 8 - w; if (y < p.y) y = p.y - h - Math.max(10, pad - 4); }
      x = Math.round(Math.max(8, x)); y = Math.round(Math.max(8, Math.min(innerHeight - h - 8, y)));
    }
    if (x !== s.x || y !== s.y) { s.x = x; s.y = y; s.label.style.transform = `translate(${x}px, ${y}px)`; }
  }
  const ptr = { x: 0, y: 0, on: false };
  function roam(s) {
    const now = performance.now(), was = s.which;
    s.hover = s.t.find(ptr.on && !hovered ? ptr : null, now);
    if (s.focus && !s.hover && !s.pin) s.t.steps.back(now);
    s.which = s.t.which(); if (s.which !== was) names();
  }
  function update() { for (const s of state) { if (s.t.find) roam(s); render(s); } }

  const timers = new Map();
  function setTimed(s, field, msValue) {
    clearTimeout(timers.get(s.t.key + field));
    s[field] = 1; render(s);
    timers.set(s.t.key + field, setTimeout(() => { s[field] = 0; render(s); }, msValue));
  }
  const flash = (key, msValue) => { const s = byKey[key]; if (s) setTimed(s, 'flash', msValue); };

  function wire(s) {
    if (s.button) {
      s.button.addEventListener('focus', () => { s.focus = true; s.t.focus?.(true); render(s); });
      s.button.addEventListener('blur', () => { s.focus = false; s.t.focus?.(false); render(s); });
      s.button.addEventListener('click', () => s.t.activate());
    }
    if (s.slider) {
      const c = s.slider, go = () => { s.t.steps.go(Number(c.value), performance.now()); names(); update(); };
      c.addEventListener('focus', () => { s.focus = true; c.value = String(s.t.steps.first()); go(); });
      c.addEventListener('input', go);
      c.addEventListener('blur', () => { s.focus = false; s.t.steps.leave(performance.now()); render(s); });
    }
  }
  for (const s of state) wire(s);

  const allowed = target => {
    if (!(target instanceof Element)) return false;
    if (target.closest(IGNORE)) return false;
    if (target === document.body || target === document.documentElement || target.id === 'main') return true;
    return Boolean(target.closest('#home'));
  };
  function hit(x, y, reach = 0) {
    let best = null, bestD = Infinity;
    for (const s of state) {
      const p = s.t.pos();
      if (!p.live) continue;
      const d = Math.hypot(x - p.x, y - p.y);
      if (d <= Math.max(p.hit, reach) && d < bestD) { best = s; bestD = d; }
    }
    return best;
  }
  function tapped(x, y, now) {
    const on = hit(x, y); if (on) return on;
    const s = hit(x, y, least), p = s?.t.pos();
    return state.find(o => o.t.tap?.(x, y, now, p ? Math.hypot(x - p.x, y - p.y) - NEARER : Infinity)) ?? s;
  }
  let hovered = null, rested = 0, least = 0;
  const downs = new Map();
  function setHovered(s) {
    if (s === hovered) return;
    if (hovered) { hovered.hover = false; render(hovered); }
    hovered = s;
    if (s) { s.hover = true; render(s); }
    onHover(s ? s.t.key : null);
  }
  addEventListener('pointermove', e => {
    const d = downs.get(e.pointerId); if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > TAP_SLOP) d.ok = false;
    if (e.pointerType === 'touch') return;
    const here = allowed(e.target);
    ptr.x = e.clientX; ptr.y = e.clientY; ptr.on = here && !e.buttons;
    if (e.pointerType === 'mouse') setHovered(here ? hit(e.clientX, e.clientY) : null);
    if (idle()) { update(); clearTimeout(rested); rested = setTimeout(update, 150); }
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { ptr.on = false; if (idle()) update(); });
  addEventListener('pointerup', e => { if (e.pointerType !== 'touch') ptr.on = allowed(e.target); }, { passive: true });
  addEventListener('click', e => {
    if ((e.pointerType && e.pointerType !== 'mouse') || !allowed(e.target)) return;
    const s = hit(e.clientX, e.clientY);
    if (s) s.t.activate();
  });
  addEventListener('pointerdown', e => {
    least = e.pointerType === 'touch' ? FINGER : 0;
    ptr.on = false; for (const s of state) s.t.press?.();
    if (e.pointerType === 'mouse') return;
    downs.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp, ok: allowed(e.target) });
  }, { passive: true });
  addEventListener('pointercancel', e => downs.delete(e.pointerId), { passive: true });
  addEventListener('pointerup', e => {
    const d = downs.get(e.pointerId);
    downs.delete(e.pointerId);
    if (!d || !d.ok || Math.hypot(e.clientX - d.x, e.clientY - d.y) > TAP_SLOP || e.timeStamp - d.t > 600) return;
    const s = tapped(e.clientX, e.clientY, performance.now());
    for (const o of state) if (o !== s && o.pin) { o.pin = 0; render(o); }
    if (!s) return;
    if (s.t.find) names();
    if (s.pin) s.t.activate();
    setTimed(s, 'pin', TAP_PIN_MS);
  }, { passive: true });

  names();
  return {
    update, flash, names, add, root, group,
    hitTest: (x, y) => { const s = tapped(x, y, null); return s && !s.t.tap ? s.t.key : null; },
    debug: () => Object.fromEntries(state.map(s => [s.t.key, { shown: s.shown, focus: s.focus, hover: s.hover, text: s.text.split('\n'), size: [s.w, s.h] }])),
    target: key => byKey[key]?.t ?? null,
    boxOf: key => { const s = byKey[key]; return s?.shown ? s : null; },
    side: sideNow,
    sizeReads: () => sizeReads,
  };
}
