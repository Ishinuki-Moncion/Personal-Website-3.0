import { LEVELS, LADDER } from './story.mjs?v=16';

const IGNORE = 'a, button, input, select, textarea, label, summary, [role="button"], [role="link"], [contenteditable], nav, img, picture, video, .shot, .lightbox, .mobile-menu, .deck, .deck-toggle, .scene-levels';
const DRAG_PX = 4;
const DECIDE_PX = 10;
const SIDEWAYS = 1.2;
const TAP_MS = 320, TAP_PX = 30, PINCH = 1.3;
const KEY_STEP = 0.12;
const RING_CLEAR = 22;

export function createControls({ story, globe, overlay, pick = globe.pick, onChange = () => {}, follow = false, glide = () => false }) {
  const FLICK = { span: 90, rest: 60, least: 160, most: 2600, mostY: 900, slow: 2.1, slowY: 3.4, end: 14 };
  let trail = [], fling = null;
  const trace = e => { trail.push([e.timeStamp, e.clientX, e.clientY]); while (trail.length > 2 && e.timeStamp - trail[0][0] > FLICK.span) trail.shift(); };
  function letGo(e) {
    const a = trail[0], b = trail.at(-1); trail = [];
    story.hold(false);
    if (!glide() || !a || a === b || e.timeStamp - b[0] > FLICK.rest || story.viewLevel() !== 'orbit') return;
    const s = Math.max(0.016, (b[0] - a[0]) / 1000), held = (v, most) => Math.max(-most, Math.min(most, v / s));
    const x = held(b[1] - a[1], FLICK.most), y = held(b[2] - a[2], FLICK.mostY) * 0.5;
    if (Math.hypot(x, y) >= FLICK.least) fling = { x, y };
  }
  function update(dt) {
    if (!fling) return;
    if (!glide() || !story.takenOver() || story.viewLevel() !== 'orbit') { fling = null; return; }
    if (!(dt > 0)) return;
    const kx = Math.exp(-dt * FLICK.slow), ky = Math.exp(-dt * FLICK.slowY);
    story.nudge(fling.x * (1 - kx) / FLICK.slow, fling.y * (1 - ky) / FLICK.slowY, true);
    fling.x *= kx; fling.y *= ky;
    if (Math.hypot(fling.x, fling.y) < FLICK.end) fling = null;
  }
  addEventListener('pointerdown', e => { if (!(e.target instanceof Element && e.target.closest('[data-scene-level]'))) fling = null; trail = []; }, { passive: true });
  const frame = document.createElement('div');
  frame.className = 'scene-instrument';
  frame.setAttribute('aria-hidden', 'true');
  document.body.appendChild(frame);
  const group = document.createElement('div');
  group.className = 'scene-levels';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Globe view');
  const help = document.createElement('span');
  help.className = 'sr-only';
  help.id = 'scene-levels-help';
  help.textContent = 'Arrow keys turn or pan the globe, plus and minus change the level, Escape returns to the view of this section.';
  group.appendChild(help);
  const buttons = LADDER.map(level => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.sceneLevel = level;
    b.textContent = LEVELS[level].label;
    b.setAttribute('aria-pressed', 'false');
    b.setAttribute('aria-describedby', help.id);
    b.addEventListener('click', () => { const run = fling && glide() ? fling : null; fling = null; story.takeOver({ level, why: 'button', run }); onChange(); });
    group.appendChild(b);
    return b;
  });
  (document.getElementById('home') || document.body).appendChild(group);
  {
    const b = buttons[LADDER.indexOf('japan')], by = { over: false, focus: false };
    const set = (k, v) => { by[k] = v; globe.point(by.over || by.focus); onChange(); };
    b.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') set('over', true); });
    b.addEventListener('pointerleave', () => set('over', false));
    b.addEventListener('focus', () => set('focus', b.matches(':focus-visible')));
    b.addEventListener('blur', () => set('focus', false));
  }

  function setLevel(level) {
    for (const b of buttons) b.setAttribute('aria-pressed', b.dataset.sceneLevel === level ? 'true' : 'false');
  }
  setLevel(story.level());

  function place(comp, w, h) {
    group.dataset.axis = 'column';
    phone = comp.phone;
    if (!comp.phone) {
      group.style.left = ''; group.style.top = '';
      fits = true;
      show();
      return;
    }
    const gw = group.offsetWidth || 50, gh = group.offsetHeight || 144;
    fits = 2 * comp.r >= gh - 0.5;
    const room = document.documentElement.clientWidth || w;
    const x = Math.min(room - gw, comp.cx + comp.r + RING_CLEAR);
    const y = comp.cy - gh / 2;
    group.style.left = `${Math.round(Math.max(0, x))}px`;
    group.style.top = `${Math.round(Math.max(8, y))}px`;
    show();
  }
  let phone = false, strength = 1, shownK = -1, fits = true;
  function show() {
    const tied = phone || follow;
    const on = !tied || (fits && strength > 0.5);
    const q = !tied ? 1 : on ? Math.max(0.02, Math.round(Math.min(1, (strength - 0.5) * 2) * 100) / 100) : 0;
    if (q === shownK) return;
    shownK = q;
    group.style.visibility = on ? 'visible' : 'hidden';
    group.style.opacity = String(q);
    if (follow) { frame.style.visibility = on ? 'visible' : 'hidden'; frame.style.opacity = String(q); }
  }
  function setStrength(s) { strength = s; show(); }
  function setSection() { show(); }

  group.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key !== 'Tab' && e.key !== 'Shift') fling = null;
    const r = globe.layout.r * KEY_STEP;
    const arrows = { ArrowLeft: [-r, 0], ArrowRight: [r, 0], ArrowUp: [0, -r], ArrowDown: [0, r] };
    if (arrows[e.key]) { e.preventDefault(); story.nudge(...arrows[e.key], false); onChange(); return; }
    if (e.key === '+' || e.key === '=') { e.preventDefault(); story.stepLevel(1); onChange(); return; }
    if (e.key === '-' || e.key === '_') { e.preventDefault(); story.stepLevel(-1); onChange(); return; }
    if (e.key === 'Escape') { story.release(); onChange(); }
  });
  addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !story.takenOver() || group.contains(document.activeElement)) return;
    const a = document.activeElement;
    if (a && a !== document.body && a !== document.documentElement) return;
    if (document.querySelector('.lightbox.open, .mobile-menu.open')) return;
    story.release(); onChange();
  });

  const hasText = el => { for (const n of el.childNodes) if (n.nodeType === 3 && n.nodeValue.trim()) return true; return false; };
  const allowed = t => t instanceof Element && !t.closest(IGNORE) && !hasText(t);
  const onGlobe = (x, y) => (globe.shown ? globe.shown() : globe.fade()) > 0.5 && globe.reveal() > 0.9 && Math.hypot(x - globe.layout.cx, y - globe.layout.cy) <= globe.layout.r;
  const deeperAt = (x, y, why) => {
    const g = pick(x, y);
    if (!g) return false;
    story.stepLevel(1, { ...g, why });
    onChange();
    return true;
  };

  let press = null;
  addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch' || e.button !== 0) return;
    press = allowed(e.target) && onGlobe(e.clientX, e.clientY) ? { id: e.pointerId, x: e.clientX, y: e.clientY, dragging: false } : null;
  }, { passive: true });
  addEventListener('pointermove', e => {
    if (!press || e.pointerId !== press.id) return;
    if (!(e.buttons & 1)) { press = null; story.hold(false); return; }
    const dx = e.clientX - press.x, dy = e.clientY - press.y;
    if (!press.dragging) {
      if (Math.hypot(dx, dy) < DRAG_PX) return;
      press.dragging = true; story.hold(true);
      getSelection()?.removeAllRanges();
    }
    press.x = e.clientX; press.y = e.clientY;
    story.nudge(dx, dy, true, e.clientX, e.clientY); trace(e); onChange();
  }, { passive: true });
  const endPress = e => { if (press && e.pointerId === press.id) { if (press.dragging) { if (e.type === 'pointerup') letGo(e); else story.hold(false); } press = null; } };
  addEventListener('selectstart', e => { if (press) e.preventDefault(); });
  addEventListener('pointerup', endPress, { passive: true });
  addEventListener('pointercancel', endPress, { passive: true });
  let touchedAt = -Infinity;
  addEventListener('dblclick', e => {
    if (e.timeStamp - touchedAt < 500 || !allowed(e.target) || !onGlobe(e.clientX, e.clientY) || overlay?.hitTest(e.clientX, e.clientY)) return;
    deeperAt(e.clientX, e.clientY, 'dblclick');
  });

  const home = document.getElementById('home');
  if (home) home.style.touchAction = 'pan-y';
  const touches = new Map();
  let pinch = null, lastTap = null;
  addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch') return;
    if (!allowed(e.target) || !onGlobe(e.clientX, e.clientY)) return;
    touches.set(e.pointerId, { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: e.timeStamp, mode: null });
    if (touches.size === 2) {
      const [a, b] = [...touches.values()];
      pinch = { d0: Math.hypot(a.x - b.x, a.y - b.y), done: false };
      story.hold(true);
    }
  }, { passive: true });
  addEventListener('pointermove', e => {
    const t = touches.get(e.pointerId);
    if (!t) return;
    const px = t.x, py = t.y;
    t.x = e.clientX; t.y = e.clientY;
    if (pinch) {
      const [a, b] = [...touches.values()];
      const ratio = Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, pinch.d0);
      if (!pinch.done && (ratio > PINCH || ratio < 1 / PINCH)) {
        pinch.done = true;
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, g = ratio > 1 ? pick(mx, my) : null;
        story.stepLevel(ratio > 1 ? 1 : -1, g ? { ...g, why: 'pinch' } : null);
        onChange();
      }
      return;
    }
    if (t.mode === null) {
      const dx = t.x - t.x0, dy = t.y - t.y0;
      if (Math.hypot(dx, dy) < DECIDE_PX) return;
      t.mode = Math.abs(dx) > SIDEWAYS * Math.abs(dy) ? 'turn' : 'page';
      if (t.mode === 'turn') story.hold(true);
    }
    if (t.mode === 'turn') { story.nudge(t.x - px, t.y - py, true, t.x, t.y); trace(e); onChange(); }
  }, { passive: true });
  const endTouch = (e, cancelled) => {
    const t = touches.get(e.pointerId);
    if (!t) return;
    touches.delete(e.pointerId); touchedAt = e.timeStamp;
    if (pinch) { if (touches.size < 2) { pinch = null; story.hold(false); } return; }
    if (t.mode === 'turn') { if (cancelled) story.hold(false); else letGo(e); }
    if (cancelled || t.mode !== null || e.timeStamp - t.t0 > TAP_MS) return;
    if (overlay?.hitTest(t.x, t.y)) { lastTap = null; return; }
    if (lastTap && e.timeStamp - lastTap.t < TAP_MS && Math.hypot(t.x - lastTap.x, t.y - lastTap.y) < TAP_PX) {
      lastTap = null;
      deeperAt(t.x, t.y, 'double-tap');
    } else lastTap = { x: t.x, y: t.y, t: e.timeStamp };
  };
  addEventListener('pointerup', e => endTouch(e, false), { passive: true });
  addEventListener('pointercancel', e => endTouch(e, true), { passive: true });

  return {
    group, buttons, place, setLevel, setSection, setStrength, update,
    debug: () => ({ fling: fling ? { x: Math.round(fling.x), y: Math.round(fling.y) } : null, pressed: buttons.filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.dataset.sceneLevel), touches: touches.size }),
  };
}
