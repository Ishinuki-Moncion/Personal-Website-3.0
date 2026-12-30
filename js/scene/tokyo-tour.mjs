import { PLACES, between, flightTime, placeOf } from './tokyo-places.mjs?v=1';
import { JA_FONT, langOf } from './tokyo-timeui.mjs?v=5';

export const WORDS = { en: { group: 'Places in Tokyo', toggle: 'Places', close: 'Close' }, ja: { group: '東京の場所', toggle: '場所', close: '閉じる' } };
export const HOLD = 0.44;
export const SLOW = 0.45;
export const OPEN_WAIT = 8000;
const PHOTO_GAP = 14;

const CSS = `
.t8-places { position: fixed; z-index: var(--z-scrollhud); box-sizing: border-box; font-family: var(--font-display); font-size: var(--label-s, 0.875rem); letter-spacing: 0; color: var(--muted); }
.t8-places[hidden], .t8-row[hidden], body[data-scene-lost] .t8-places { display: none !important; }
.t8-places[data-lang="ja"] { font-family: ${JA_FONT}; letter-spacing: 0.04em; }
.t8-row { display: flex; align-items: stretch; white-space: nowrap; background: rgba(5, 8, 13, 0.94); border: 1px solid var(--line-2); }
.t8-places button { box-sizing: border-box; min-width: 44px; min-height: 44px; padding: 0 9px; font: inherit; letter-spacing: inherit; color: var(--muted); background: transparent; border: 0; position: relative; cursor: pointer; touch-action: manipulation; }
.t8-row button::after { content: ''; position: absolute; left: 9px; right: 9px; bottom: 11px; height: 1px; background: currentColor; opacity: 0; }
.t8-row button:hover { color: var(--signal-ink); }
.t8-row button:hover::after { opacity: 0.5; }
.t8-row button[aria-pressed="true"] { color: var(--cyan); }
.t8-row button[aria-pressed="true"]::after { opacity: 1; box-shadow: var(--glow-signal); }
.t8-row button[aria-busy="true"]::after { opacity: 0.8; }
.t8-places button:focus-visible { outline: 2px solid var(--signal); outline-offset: -4px; box-shadow: var(--glow-signal); }
.t8-places[data-rows="2"] .t8-row { flex-wrap: wrap; justify-content: center; width: 326px; }
.t8-places[data-rows="2"] .t8-row button { padding: 0 6px; }
.t8-places[data-rows="2"] .t8-row button::after { left: 6px; right: 6px; }
.t8-toggle { border: 1px solid var(--line-2) !important; background: var(--panel-bed) !important; }
.t8-toggle:hover { color: var(--signal-ink); border-color: var(--line-3) !important; }
.t8-places[data-fold="1"] .t8-row { position: fixed; display: grid; grid-template-columns: 1fr 1fr; background: rgba(5, 8, 13, 0.97); }
.t8-places[data-fold="1"] .t8-row button { text-align: left; }
.t8-places[data-fold="1"] .t8-row button::after { right: auto; width: 18px; bottom: 9px; }
`;

export function underRing([w, h], ring, left, right, [W, H]) {
  const foot = ring.cy + ring.r + PHOTO_GAP, there = r => r.bottom > foot - 6 && r.top < foot + h + 6, from = Math.max(12, ...left.filter(there).map(r => r.right + 16)), to = Math.min(W - 12, ...right.filter(there).map(r => r.left - 12)) - w;
  return foot + h + 8 > H || from > to ? null : [Math.max(from, Math.min(to, ring.cx - w / 2)), foot];
}

export function createTour({ city, phone = false, lang = langOf(), still = () => false, rest = () => null, redraw = () => {}, onFly = () => {}, now: time = () => performance.now() }) {
  if (!document.getElementById('t8-places-style')) { const st = document.createElement('style'); st.id = 't8-places-style'; st.textContent = CSS; document.head.appendChild(st); }
  const T = WORDS[lang] || WORDS.en, el = (tag, cls, attrs = {}) => { const e = document.createElement(tag); if (cls) e.className = cls; for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
  let at = 'bay', flight = null, opening = null, asks = 0, fold = phone, shown = false, asked = 0;
  const now = {};
  const root = el('div', 't8-places scene-targets', { 'data-lang': lang }), row = el('div', 't8-row', { role: 'group', 'aria-label': T.group, id: 't8-places-row' }), toggle = el('button', 't8-toggle', { type: 'button', 'aria-expanded': 'false', 'aria-controls': 't8-places-row' });
  root.hidden = true; toggle.textContent = T.toggle;
  const btn = PLACES.map(p => {
    const b = el('button', '', { type: 'button', 'aria-pressed': String(p.id === at), 'data-place': p.id }); b.textContent = p[lang] || p.en;
    b.addEventListener('click', () => { go(p.id); if (fold) setOpen(false, true); });
    const ask = ms => { clearTimeout(asked); asked = setTimeout(() => city.want(p.id, flight?.id || opening), ms); }, not = () => clearTimeout(asked);
    b.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') ask(140); }); b.addEventListener('pointerleave', not);
    b.addEventListener('focus', () => { if (b.matches(':focus-visible')) ask(260); }); b.addEventListener('blur', not);
    row.appendChild(b); return b;
  });
  root.appendChild(row);
  { const g = document.querySelector('.scene-levels'); if (g) g.after(root); else document.body.appendChild(root); }
  for (const ev of ['pointerdown', 'dblclick']) root.addEventListener(ev, e => e.stopPropagation());
  const mark = () => { for (const b of btn) { const on = b.dataset.place === at; b.setAttribute('aria-pressed', String(on)); if (on && flight?.wait) b.setAttribute('aria-busy', 'true'); else b.removeAttribute('aria-busy'); } };

  function setOpen(open, back = false) {
    if (!fold || row.hidden === !open) return;
    if (open) document.querySelector('.t7-time .t7-toggle[aria-expanded="true"]')?.click();
    row.hidden = !open; toggle.setAttribute('aria-expanded', String(open)); toggle.textContent = open ? T.close : T.toggle; if (open) { seat(); place(); city.listOpened?.(); } if (back) toggle.focus();
  }
  toggle.addEventListener('click', () => setOpen(row.hidden));
  const onTime = e => { if (e.target.closest?.('.t7-toggle')) setOpen(false); }; document.addEventListener('click', onTime, true);
  root.addEventListener('focusout', e => { if (fold && e.relatedTarget && !root.contains(e.relatedTarget)) setOpen(false); });
  function setFold(v) { fold = v; toggle.setAttribute('aria-expanded', 'false'); toggle.textContent = T.toggle; if (v) { root.dataset.fold = '1'; root.prepend(toggle); row.hidden = true; } else { delete root.dataset.fold; toggle.remove(); row.hidden = false; row.style.cssText = ''; } }
  setFold(fold);

  root.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.stopPropagation(); if (fold && !row.hidden) setOpen(false, true); else if (at !== 'bay') { go('bay'); (fold ? toggle : btn[0]).focus(); } else { const b = document.querySelector('.scene-levels [data-scene-level="tokyo"]'); if (!b) return; b.focus(); b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); } e.preventDefault(); return; }
    const i = btn.indexOf(document.activeElement), step = { ArrowRight: 1, ArrowDown: fold ? 2 : 1, ArrowLeft: -1, ArrowUp: fold ? -2 : -1 }[e.key]; if (i < 0 || !step) return;
    e.preventDefault(); btn[(i + step + btn.length) % btn.length].focus();
  });
  const onKey = e => {
    if (e.key !== 'Escape' || !shown || root.contains(e.target) || document.querySelector('.lightbox.open, .mobile-menu.open, .t7-time [aria-expanded="true"]')) return;
    if (fold && !row.hidden) { e.stopPropagation(); e.preventDefault(); setOpen(false, true); return; } if (at === 'bay') return;
    const a = document.activeElement; if (a && a !== document.body && a !== document.documentElement && !a.closest?.('.scene-levels, .t7-time')) return;
    e.stopPropagation(); go('bay');
  };
  addEventListener('keydown', onKey, true);

  let timeEl = null, beside = -1, home = null, ref = null, last = { cx: NaN, cy: NaN, r: NaN }, spot = [0, 0], listAt = [0, 0], under = true;
  const boxes = q => [...document.querySelectorAll(q)].map(e => e.getBoundingClientRect()).filter(b => b.width && b.height), within = (a, b, x) => Math.max(a, Math.min(b, x)), copy = L => ({ cx: L.cx, cy: L.cy, r: L.r });
  const room = (w, h, L) => underRing([w, h], L, boxes('.hero-sub, .hero-cta a, .scroll-cue').map(b => ({ right: b.right, top: b.top + scrollY, bottom: b.bottom + scrollY })), boxes('.t7-time, .scene-levels'), [innerWidth, innerHeight]);
  const shift = () => (ref ? [last.cx - ref.cx, under ? last.cy + last.r - ref.cy - ref.r : last.cy - ref.cy] : [0, 0]);
  function fit(L) {
    last = copy(L); ref = phone ? copy(L) : copy(home || L); under = true;
    if (!phone) {
      const open = fold && !row.hidden, css = row.style.cssText; delete root.dataset.fold; row.hidden = false; row.style.cssText = ''; delete root.dataset.rows;
      let at = room(row.offsetWidth, row.offsetHeight, ref); if (!at) { root.dataset.rows = '2'; at = room(row.offsetWidth, row.offsetHeight, ref); }
      if (at) { if (fold) setFold(false); spot = at; return; }
      delete root.dataset.rows; if (!fold) setFold(true); else { root.dataset.fold = '1'; row.hidden = !open; row.style.cssText = css; }
    }
    const w = toggle.offsetWidth || 60, at = phone ? null : room(w, 44, ref); if (at) spot = at;
    else {
      const R = ref, lv = boxes('.scene-levels')[0], tr = boxes('.t7-time .t7-toggle')[0] || lv, margin = lv ? within(8, 24, innerWidth - lv.right) : 12, y = Math.min(tr ? (tr === lv ? tr.bottom + 8 : tr.top) : R.cy - 22, innerHeight - 52), off = Math.max(0, y - R.cy, R.cy - y - 44), left = R.cx - Math.sqrt(Math.max(0, R.r * R.r - off * off));
      under = false; spot = margin + w + 6 <= left ? [margin, y] : tr ? [Math.min(tr.left, innerWidth - 8 - w), Math.min(tr.bottom + 8, innerHeight - 52)] : [within(8, innerWidth - 8 - w, R.cx - w / 2), Math.min(R.cy + R.r + PHOTO_GAP, innerHeight - 52)];
    }
    seat();
  }
  function seat() {
    if (!fold || row.hidden || !ref) return; const [dx, dy] = shift(), foot = last.cy + last.r + PHOTO_GAP; row.style.left = row.style.right = under ? '' : '12px';
    const w = row.offsetWidth, h = row.offsetHeight; let x = 12, y = Math.max(spot[1] + dy + 52, foot);
    if (under) { y = foot - h - 8; x = Math.min(spot[0] + dx + ((toggle.offsetWidth || 60) - w) / 2, Math.min(innerWidth, ...boxes('.t7-time, .scene-levels').filter(b => b.top < foot && b.bottom > y).map(b => b.left)) - 8 - w); }
    listAt = [within(8, Math.max(8, innerWidth - w - 8), x) - dx, within(8, Math.max(8, innerHeight - h - 8), y) - dy];
  }
  function place(L) {
    if (L) last = copy(L); const [dx, dy] = shift(), to = (e, [x, y]) => { e.style.left = `${Math.round(x + dx)}px`; e.style.top = `${Math.round(y + dy)}px`; };
    to(root, spot); if (fold && !row.hidden) to(row, listAt);
  }

  function writeURL() { try { const u = new URL(location.href); if (at === 'bay') u.searchParams.delete('place'); else u.searchParams.set('place', at); history.replaceState(history.state, '', u); } catch {  } }
  function go(id, { quiet = false } = {}) {
    if (!placeOf(id)) return; if (id === at) { if (flight) city.want(id); return; }
    const a = { ...city.eye(), turned: Boolean(flight) }, b = placeOf(id).view || city.viewOf('bay'); at = id; city.want(id); const T = flightTime(a, b); flight = { a, b, id, t: 0, T, v: 1 / T, wait: !city.ready(id) }; mark(); if (!quiet) { writeURL(); onFly(id); } redraw();
  }
  function fly(dt) {
    if (!opening && city.dive?.()) return;
    if (opening && city.ready(opening) === false && time() - asks > OPEN_WAIT) { const id = opening; opening = null; go(id, { quiet: true }); }
    if (opening) { const r = city.ready(opening); if (r !== false) { const id = r ? opening : 'bay'; opening = null; land(id); if (!r) writeURL(); } return; }
    if (!flight) return; const ready = city.ready(flight.id); if (ready === null) { land('bay'); writeURL(); return; }
    if (still()) { if (ready) land(flight.id); return; }
    if (!flight.t && city.setsOut?.() === false) return;
    const full = 1 / flight.T, u0 = flight.t / flight.T, want = (ready || u0 < HOLD - 0.12 ? full : Math.max(0, HOLD - u0) * 1.6) * (u0 < HOLD && city.wayReady?.() === false ? SLOW : 1);
    flight.v = Math.min(want, flight.v + (dt * full) / 0.45); const u = Math.min(1, u0 + flight.v * dt);
    flight.t = u * flight.T; if (flight.wait === ready) { flight.wait = !ready; mark(); }
    if (u >= 1) { land(flight.id); return; }
    city.setFly(between(flight.a, flight.b, u, now), { u, to: flight.id });
  }
  function land(id) { flight = null; at = id; city.land(id); mark(); redraw(); }

  mark();
  return {
    root, go, WORDS: T,
    openOn(id) { if (!placeOf(id)?.view) return; opening = id; asks = time(); city.want(id); setTimeout(redraw, OPEN_WAIT + 60); },
    opens: () => Boolean(opening),
    at: () => at, flying: () => Boolean(flight),
    update(on, k, landed, L, dt) {
      fly(dt);
      const vis = on && k > 0.5 && landed > 0.01; if (vis !== shown) { shown = vis; if (!vis) setOpen(false); root.hidden = !vis; if (vis) { home = rest(); fit(L); place(L); } }
      if (vis) { const q = String(Math.round(Math.min(1, (k - 0.5) * 2) * landed * 100) / 100); if (root.style.opacity !== q) root.style.opacity = q; timeEl ??= document.querySelector('.t7-time'); const b = !timeEl || timeEl.hidden ? 0 : timeEl.dataset.low === '1' ? 2 : 1, h = rest(); if (b !== beside || h !== home) { beside = b; home = h; fit(L); place(L); } else if (last.cx !== L.cx || last.cy !== L.cy || last.r !== L.r) place(L); }
    },
    reset() { if (opening || (at === 'bay' && !flight)) return; flight = null; at = 'bay'; city.land('bay'); mark(); writeURL(); },
    debug: () => ({ at, flying: Boolean(flight), u: flight ? +(flight.t / flight.T).toFixed(3) : null, waiting: Boolean(flight?.wait), fold, open: fold && !row.hidden, shown }),
  };
}
