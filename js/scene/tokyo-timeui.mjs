/* T7: the small time and weather control at the Tokyo level ("just a little interaction"). A real range over the 24
 * hours of Tokyo's day (5-minute steps) with five marks (dawn, day, dusk, evening, night: today's times for the Sun's
 * heights the level names, tokyo-light.mjs), three weather buttons and LIVE (Tokyo's real time again). It writes the
 * same state ?time= and ?weather= set (the address is replaced, not pushed; LIVE drops ?time=) and calls onChange at
 * once; nothing here animates, so reduced motion needs nothing more.
 *
 * Placement: under the level buttons' instrument on the right; where that column is not there (a narrow or portrait
 * window that is not a phone), centred under the ring. On a phone it is one button (TIME) under the level buttons that
 * opens a solid panel; Escape in the panel closes it and gives the focus back to the button. Hidden (so out of the Tab
 * order) whenever the level is not shown, and with the scene's context lost. A press on it never reaches the globe's
 * own drag (the controls listen on the window: the press stops here). The site's HUD language: thin cyan lines, mono
 * caps, the site's tokens and its one focus ring; the styles are injected here (one <style>), so css/site.css is
 * untouched.
 *
 * Words: English, or Japanese on the Japanese page (document.documentElement.lang 'ja'). The Japanese labels are not
 * in the page's subset font (its guard reads index.html and ja/index.html only), so on that page the control's words
 * are drawn in the system's Japanese face (JA_FONT); its clock keeps the mono face. */
import { sunElevationJST } from './tokyo-light.mjs?v=2';

/** Every visible or spoken string, by the page's language (the Japanese: short labels, for a native read). */
export const WORDS = {
  en: {
    dawn: 'Dawn', day: 'Day', dusk: 'Dusk', evening: 'Evening', night: 'Night', clear: 'Clear', cloud: 'Cloud', rain: 'Rain',
    group: 'Time and weather in Tokyo', toggle: 'Time', toggleOpen: 'Close', range: 'Time of day in Tokyo', marks: 'Times of day',
    weather: 'Weather', live: 'Live', liveLong: 'Live: Tokyo now', liveSpoken: 'live', sep: ', ',
  },
  ja: {
    dawn: '夜明け', day: '昼', dusk: '夕方', evening: '宵', night: '夜', clear: '晴れ', cloud: '曇り', rain: '雨',
    group: '東京の時刻と天気', toggle: '時刻', toggleOpen: '閉じる', range: '東京の時刻', marks: '時間帯',
    weather: '天気', live: 'ライブ', liveLong: 'ライブ：いまの東京', liveSpoken: 'ライブ', sep: '、',
  },
};
export const langOf = (l = document.documentElement.lang) => (/^ja\b/i.test(l || '') ? 'ja' : 'en');
export const MARKS = ['dawn', 'day', 'dusk', 'evening', 'night'];
export const WEATHER_UI = ['clear', 'cloud', 'rain'];
/** The Japanese page's face for the control's words (the system's; no glyphs added to the site's subset). */
export const JA_FONT = 'system-ui, "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Yu Gothic UI", "Yu Gothic", Meiryo, "Noto Sans JP", sans-serif';
const pad2 = n => String(n).padStart(2, '0');
export const clock = h => { const m = Math.round((((h % 24) + 24) % 24) * 60) % 1440; return `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`; };
/** The time of day in words, from the Sun's height at that hour today. */
export function phaseOf(h, date = new Date()) {
  const el = sunElevationJST(h, date), am = h < 12;
  if (el > 8) return 'day';
  if (el > 0) return am ? 'dawn' : 'dusk';
  if (el > -9) return am ? 'dawn' : 'evening';
  return 'night';
}
/** Today's hours for the marks: dawn and dusk at 3 degrees up, evening at 6 under, day 12:00, night 21:00. */
export function markHours(date = new Date()) {
  const at = (el, am) => { let best = null, bd = Infinity; for (let i = 0; i <= 1440; i += 5) { const h = i / 60; if (am ? h > 12 : h < 12) continue; const d = Math.abs(sunElevationJST(h, date) - el); if (d < bd) { bd = d; best = h; } } return best; };
  return { dawn: at(3, true), day: 12, dusk: at(3, false), evening: at(-6, false), night: 21 };
}

const CSS = `
.t7-time { position: fixed; z-index: var(--z-scrollhud); box-sizing: border-box; font-family: var(--font-mono); font-size: var(--step--1);
  letter-spacing: 0.06em; text-transform: uppercase; color: var(--muted); pointer-events: auto; }
.t7-time[hidden], .t7-time-panel[hidden], body[data-scene-lost] .t7-time { display: none !important; }
/* the bed is solid: over the hero's copy (the phone's open panel, the narrow window's panel under the ring) the name
   must not show through it */
.t7-time-panel { box-sizing: border-box; display: grid; gap: 8px; padding: 10px; background: rgba(5, 8, 13, 0.97); border: 1px solid var(--line-2);
  width: 224px; grid-template-columns: minmax(0, 1fr); }
.t7-time-panel > *, .t7-row2, .t7-group { min-width: 0; }
.t7-group button { padding: 0 4px; letter-spacing: 0.04em; }
.t7-row2 { display: grid; gap: 8px; }
.t7-time[data-lang="ja"] { font-family: ${JA_FONT}; letter-spacing: 0.04em; }
.t7-time[data-lang="ja"] output { font-family: var(--font-mono); }
.t7-read { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; min-width: 0; white-space: nowrap; }
.t7-read output { color: var(--cyan); font-size: var(--step--1); letter-spacing: var(--track-label); }
.t7-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.t7-time button { box-sizing: border-box; min-height: 26px; padding: 0 6px; font: inherit; letter-spacing: inherit; text-transform: inherit;
  color: var(--muted); background: transparent; border: 1px solid var(--line-2); cursor: pointer; touch-action: manipulation; }
.t7-time button:hover { color: var(--signal-ink); border-color: var(--line-3); }
.t7-time button[aria-pressed="true"] { color: var(--cyan); border-color: var(--cyan); box-shadow: var(--glow-signal); }
.t7-time button:focus-visible, .t7-time input:focus-visible { box-shadow: var(--glow-signal); }
.t7-group { display: flex; flex-wrap: wrap; gap: 4px; }
.t7-group button { flex: 1 1 auto; }
.t7-track { position: relative; height: 26px; display: flex; align-items: center; min-width: 0; }
.t7-track input { width: 100%; height: 26px; margin: 0; background: transparent; -webkit-appearance: none; appearance: none; cursor: pointer; }
.t7-track input::-webkit-slider-runnable-track { height: 1px; background: var(--line-3); }
.t7-track input::-moz-range-track { height: 1px; background: var(--line-3); }
.t7-track input::-webkit-slider-thumb { -webkit-appearance: none; width: 10px; height: 16px; margin-top: -8px; background: var(--panel-bed); border: 1px solid var(--cyan); box-shadow: var(--glow-signal); }
.t7-track input::-moz-range-thumb { width: 10px; height: 16px; border-radius: 0; background: var(--panel-bed); border: 1px solid var(--cyan); }
.t7-tick { position: absolute; top: 5px; width: 1px; height: 6px; background: var(--line-3); pointer-events: none; }
.t7-toggle { min-width: 44px; min-height: 44px !important; background: var(--panel-bed) !important; }
.t7-time[data-phone="1"] .t7-time-panel { position: fixed; left: 12px; right: 12px; width: auto; }
@media (pointer: coarse) {
  .t7-time button { min-height: 44px; min-width: 44px; }
  .t7-track, .t7-track input { height: 44px; }
  .t7-track input::-webkit-slider-thumb { width: 22px; height: 30px; margin-top: -15px; }
  .t7-track input::-moz-range-thumb { width: 22px; height: 30px; }
  .t7-tick { top: 14px; height: 16px; }
}
`;

export function createTimeUI({ look, phone = false, lang = langOf(), onChange = () => {} }) {
  if (!document.getElementById('t7-time-style')) {
    const st = document.createElement('style'); st.id = 't7-time-style'; st.textContent = CSS; document.head.appendChild(st);
  }
  const T = WORDS[lang] || WORDS.en;
  const marks = markHours();
  const state = { time: look.time ?? null, weather: look.weather || 'clear' };
  const root = document.createElement('section');
  root.className = 't7-time';
  root.dataset.lang = lang;
  if (phone) root.dataset.phone = '1';
  root.setAttribute('aria-label', T.group);
  root.hidden = true;
  const el = (tag, props = {}, kids = []) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (k === 'text') e.textContent = v; else if (k.startsWith('aria') || k === 'role' || k === 'for' || k === 'title') e.setAttribute(k.replace(/^aria([A-Z])/, (_, c) => `aria-${c.toLowerCase()}`), v); else e[k] = v; } kids.forEach(c => e.appendChild(c)); return e; };
  const panel = el('div', { className: 't7-time-panel', id: 't7-time-panel' });
  let toggle = null;
  const setOpen = (open, focusBack = false) => {
    if (!toggle || panel.hidden === !open) return;
    panel.hidden = !open; toggle.setAttribute('aria-expanded', String(open)); toggle.textContent = open ? T.toggleOpen : T.toggle;
    place();
    if (focusBack) toggle.focus();
  };
  if (phone) {
    toggle = el('button', { type: 'button', className: 't7-toggle', text: T.toggle, ariaExpanded: 'false', ariaControls: panel.id });
    root.appendChild(toggle);
    panel.hidden = true;
    toggle.addEventListener('click', () => setOpen(panel.hidden));
    // Escape in the open panel (or on its button) closes it and gives the focus back; the level stays
    root.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) { e.stopPropagation(); setOpen(false, true); } });
  }
  /* T14 (inspection 2026-11-29): an <output> is a polite live region, and LIVE rewrites it on a 10 s tick: a screen
     reader announced the time every minute. The slider's aria-valuetext already says it when asked. */
  const out = el('output', { htmlFor: 't7-time-range', ariaLive: 'off' });
  const phaseEl = el('span');
  const read = el('div', { className: 't7-read' }, [out, phaseEl]);
  const liveB = el('button', { type: 'button', text: T.live, ariaLabel: T.liveLong, ariaPressed: 'false' });
  const range = el('input', { type: 'range', id: 't7-time-range', min: '0', max: '1435', step: '5', ariaLabel: T.range });
  const track = el('div', { className: 't7-track' }, [range]);
  for (const k of MARKS) { const t = el('span', { className: 't7-tick' }); t.style.left = `calc(5px + (100% - 10px) * ${(marks[k] / 24).toFixed(4)})`; t.setAttribute('aria-hidden', 'true'); track.appendChild(t); }
  const markG = el('div', { className: 't7-group', role: 'group', ariaLabel: T.marks });
  const markB = MARKS.map(k => { const b = el('button', { type: 'button', text: T[k], ariaPressed: 'false' }); b.dataset.mark = k; markG.appendChild(b); b.addEventListener('click', () => setTime(marks[k])); return b; });
  const wxG = el('div', { className: 't7-group', role: 'group', ariaLabel: T.weather });
  const wxB = WEATHER_UI.map(k => { const b = el('button', { type: 'button', text: T[k], ariaPressed: 'false' }); b.dataset.weather = k; wxG.appendChild(b); b.addEventListener('click', () => { state.weather = k; commit(); }); return b; });
  panel.append(el('div', { className: 't7-head' }, [read, liveB]), track, el('div', { className: 't7-row2' }, [markG, wxG]));
  root.appendChild(panel);
  document.body.appendChild(root);
  // a press here is the control's: the globe's drag (window listeners) never sees it
  for (const ev of ['pointerdown', 'dblclick']) root.addEventListener(ev, e => e.stopPropagation());

  const hourNow = () => ((Date.now() / 3600000 + 9) % 24 + 24) % 24;
  function render() {
    const h = state.time ?? hourNow(), ph = phaseOf(h);
    out.textContent = clock(h);
    phaseEl.textContent = `${T[ph]} · ${T[state.weather]}`;
    range.value = String(Math.round(h * 12) * 5 % 1440);
    range.setAttribute('aria-valuetext', `${clock(h)}${T.sep}${T[ph]}${state.time == null ? T.sep + T.liveSpoken : ''}`);
    liveB.setAttribute('aria-pressed', String(state.time == null));
    for (const b of markB) b.setAttribute('aria-pressed', String(state.time != null && Math.abs(marks[b.dataset.mark] - state.time) < 1 / 120));
    for (const b of wxB) b.setAttribute('aria-pressed', String(b.dataset.weather === state.weather));
    if (toggle) toggle.setAttribute('aria-label', `${T.group}: ${clock(h)}${T.sep}${T[ph]}${T.sep}${T[state.weather]}`);
  }
  function writeURL() {
    try {
      const u = new URL(location.href);
      if (state.time == null) u.searchParams.delete('time'); else u.searchParams.set('time', (Math.round(state.time * 100) / 100).toString());
      u.searchParams.set('weather', state.weather);
      history.replaceState(history.state, '', u);
    } catch { /* a sandboxed frame: the state still applies */ }
  }
  /* why.time: the visitor chose a time (a mark, the slider or LIVE), not only the weather (next.mjs lets an explicit
     ?sun= go then) */
  /* T11 (inspection 2026-11-29): a drag of the slider fires `input` at every five-minute step (up to 288 a drag), and
     Safari refuses history.replaceState past 100 calls in 30 s (the catch hid it: a shared link could carry an earlier
     time). The slider's steps write the address once it is let go (`change`), or a short while after the last step;
     everything else writes it at once. */
  const URL_WAIT_MS = 400;
  let urlTimer = 0;
  const flushURL = () => { if (urlTimer) { clearTimeout(urlTimer); urlTimer = 0; writeURL(); } };
  function commit(why = {}, { later = false } = {}) {
    render();
    if (later) { clearTimeout(urlTimer); urlTimer = setTimeout(flushURL, URL_WAIT_MS); } else { clearTimeout(urlTimer); urlTimer = 0; writeURL(); }
    onChange({ ...state }, why);
  }
  function setTime(h, opts) { state.time = h == null ? null : ((h % 24) + 24) % 24; commit({ time: true }, opts); }
  range.addEventListener('input', () => setTime(Number(range.value) / 60, { later: true }));
  range.addEventListener('change', flushURL);
  liveB.addEventListener('click', () => setTime(null));
  render();

  /* T1 (inspection 2026-11-29): the layout handed in each frame is the globe's own object, changed in place; keeping it
     compared it with itself, so the control never followed the ring after a rotate or a resize. A copy is kept. */
  let lastLayout = null, shown = false, liveTick = 0;
  function place(L = lastLayout) {
    if (!L) return;
    lastLayout = { cx: L.cx, cy: L.cy, r: L.r };
    const { cx, cy, r } = L;
    if (phone) {
      const lv = document.querySelector('.scene-levels'), b = lv && lv.style.visibility !== 'hidden' ? lv.getBoundingClientRect() : null;
      const x = b && b.width ? b.left : Math.min(innerWidth - 56, cx + r - 44), y = b && b.height ? b.bottom + 8 : cy + r + 10;
      root.style.left = `${Math.round(x)}px`; root.style.top = `${Math.round(y)}px`;
      panel.style.top = `${Math.round(Math.min(innerHeight - 300, y + 52))}px`;
      return;
    }
    if (matchMedia('(min-width: 700px) and (min-aspect-ratio: 1/1)').matches) {
      root.style.left = 'auto'; root.style.right = 'var(--inst-right)';
      root.style.top = 'calc(var(--inst-top) + var(--inst-h) + 12px)';
      return;
    }
    const w = panel.offsetWidth || 224;
    root.style.right = 'auto';
    root.style.left = `${Math.round(Math.max(8, Math.min(innerWidth - w - 8, cx - w / 2)))}px`;
    root.style.top = `${Math.round(cy + r + 16)}px`;
  }
  return {
    root, state, marks, lang,
    /** Every frame: shown at the Tokyo level only (k: the level's strength there), placed by the ring. Hidden, the
        phone's panel closes (the focus, if it was inside, goes back to the page). */
    update(on, k, layout, dt = 0) {
      const vis = on && k > 0.5;
      if (vis !== shown) { shown = vis; if (!vis) setOpen(false); root.hidden = !vis; if (vis) place(layout); }
      if (vis) {
        const q = String(Math.round(Math.min(1, (k - 0.5) * 2) * 100) / 100);
        if (root.style.opacity !== q) root.style.opacity = q;
        if (!lastLayout || layout.cx !== lastLayout.cx || layout.cy !== lastLayout.cy || layout.r !== lastLayout.r) place(layout);
        if (state.time == null && (liveTick += dt) > 10) { liveTick = 0; render(); }
      }
    },
    set(look2) { state.time = look2.time ?? null; state.weather = look2.weather || state.weather; render(); },
    /** For the read-out (__sceneDebug().city.control). */
    debug: () => ({ shown, open: toggle ? !panel.hidden : shown, phone, lang, live: state.time == null, time: state.time, weather: state.weather, label: out.textContent, phase: phaseEl.textContent }),
  };
}
