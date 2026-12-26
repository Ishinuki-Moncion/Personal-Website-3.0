/* T7: the small time and weather control at the Tokyo level ("just a little interaction"). A real range over the 24
 * hours of Tokyo's day (5-minute steps) with five marks (dawn, day, dusk, evening, night: today's times for the Sun's
 * heights the level names, tokyo-light.mjs), three weather buttons and LIVE (Tokyo's real time again). It writes the
 * same state ?time= and ?weather= set (the address is replaced, not pushed; LIVE drops ?time=) and calls onChange at
 * once.
 *
 * PLAY THE DAY, the small button beside LIVE: one press runs Tokyo's 24 hours in DAY_S seconds and ends where it began
 * (LIVE, or the hour that was set); a second press, or any other choice of a time, stops it at the hour on show. The hours
 * round sunrise and sunset pass slowly, deep night fast (dayPace). It runs on the scene's own clock, so pausing the page's
 * motion holds it. Under reduced motion, or with the motion paused, nothing runs: each press goes on to the next of the
 * five marks.
 *
 * Placement: under the level buttons' instrument on the right; where that column is not there (a narrow or portrait
 * window that is not a phone), centred under the ring. On a phone, and in a window too low for the panel (until December
 * 2026 the weather buttons lay below its edge there), it is one button (TIME) under the level buttons that opens a solid
 * panel; Escape in the panel closes it and gives the focus back to the button. Hidden (so out of the Tab
 * order) whenever the level is not shown, and with the scene's context lost. A press on it never reaches the globe's
 * own drag (the controls listen on the window: the press stops here). The site's HUD language: thin cyan lines, mono
 * caps, the site's tokens and its one focus ring; the styles are injected here (one <style>), so css/site.css is
 * untouched.
 *
 * Words: English, or Japanese on the Japanese page (document.documentElement.lang 'ja'). The Japanese labels are not
 * in the page's subset font (its guard reads index.html and ja/index.html only), so on that page the control's words
 * are drawn in the system's Japanese face (JA_FONT); its clock keeps the mono face. */
import { phaseOf, sunElevationJST } from './tokyo-light.mjs?v=4';

/** Every visible or spoken string, by the page's language (the Japanese: short labels, for a native read). */
export const WORDS = {
  en: {
    dawn: 'Dawn', day: 'Day', dusk: 'Dusk', evening: 'Evening', night: 'Night', clear: 'Clear', cloud: 'Cloud', rain: 'Rain',
    group: 'Time and weather in Tokyo', toggle: 'Time', toggleOpen: 'Close', range: 'Time of day in Tokyo', marks: 'Times of day',
    weather: 'Weather', live: 'Live', liveLong: 'Live: Tokyo now', liveSpoken: 'live', play: 'Play the day', stop: 'Stop the day', next: 'Next time of day', sep: ', ',
  },
  ja: {
    dawn: '夜明け', day: '昼', dusk: '夕方', evening: '宵', night: '夜', clear: '晴れ', cloud: '曇り', rain: '雨',
    group: '東京の時刻と天気', toggle: '時刻', toggleOpen: '閉じる', range: '東京の時刻', marks: '時間帯',
    weather: '天気', live: 'ライブ', liveLong: 'ライブ：いまの東京', liveSpoken: 'ライブ', play: '一日を再生', stop: '停止', next: '次の時間帯', sep: '、',
  },
};
export const langOf = (l = document.documentElement.lang) => (/^ja\b/i.test(l || '') ? 'ja' : 'en');
export const MARKS = ['dawn', 'day', 'dusk', 'evening', 'night'];
export const WEATHER_UI = ['clear', 'cloud', 'rain'];
/** The Japanese page's face for the control's words (the system's; no glyphs added to the site's subset). */
export const JA_FONT = 'system-ui, "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Yu Gothic UI", "Yu Gothic", Meiryo, "Noto Sans JP", sans-serif';
const pad2 = n => String(n).padStart(2, '0');
export const clock = h => { const m = Math.round((((h % 24) + 24) % 24) * 60) % 1440; return `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`; };
export { phaseOf };
/** Today's hours for the marks: dawn and dusk at 3 degrees up, evening at 6 under, day 12:00, night 21:00. */
export function markHours(date = new Date()) {
  const at = (el, am) => { let best = null, bd = Infinity; for (let i = 0; i <= 1440; i += 5) { const h = i / 60; if (am ? h > 12 : h < 12) continue; const d = Math.abs(sunElevationJST(h, date) - el); if (d < bd) { bd = d; best = h; } } return best; };
  return { dawn: at(3, true), day: 12, dusk: at(3, false), evening: at(-6, false), night: 21 };
}

/** How long the day plays (seconds). */
export const DAY_S = 20;
/** The day's pace from the hour h0: u (0..1 of the play) to the hours gone by (0..24). The hour round sunrise and sunset passes
    about eight times slower than deep night: in December two thirds of a day are dark, and at an even pace it stood still. */
export function dayPace(h0, date = new Date()) {
  const N = 288, c = [0];
  for (let i = 0; i < N; i++) { const el = sunElevationJST((h0 + (i + 0.5) / 12) % 24, date); c.push(c[i] + 0.30 + 2.3 * Math.exp(-(((el + 1) / 8) ** 2)) + (el > 0 ? 0.45 : 0)); }
  return u => { const w = Math.min(1, Math.max(0, u)) * c[N]; let i = 1; while (i < N && c[i] < w) i++; return (i - 1 + (w - c[i - 1]) / (c[i] - c[i - 1])) / 12; };
}
const FACE = { play: 'M0 0l9 5-9 5z', stop: 'M0 0h3v10H0zM6 0h3v10H6z' };

const CSS = `
.t7-time { position: fixed; z-index: var(--z-scrollhud); box-sizing: border-box; font-family: var(--font-display); font-size: var(--label-xs);
  line-height: 1.29; color: var(--muted); pointer-events: auto; }
.t7-time[hidden], .t7-time-panel[hidden], body[data-scene-lost] .t7-time { display: none !important; }
/* the bed is solid: over the hero's copy (the phone's open panel, the narrow window's panel under the ring) the name
   must not show through it */
.t7-time-panel { box-sizing: border-box; display: grid; gap: 8px; padding: 10px; background: rgba(5, 8, 13, 0.97); border: 1px solid var(--line-2);
  width: 224px; grid-template-columns: minmax(0, 1fr); }
.t7-time-panel > *, .t7-row2, .t7-group { min-width: 0; }
.t7-group button { padding: 0 4px; }
.t7-row2 { display: grid; gap: 8px; }
.t7-time[data-lang="ja"] { font-family: ${JA_FONT}; letter-spacing: 0.04em; }
.t7-time[data-lang="ja"] output { font-family: var(--font-mono); }
.t7-read { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; min-width: 0; white-space: nowrap; }
.t7-read output { color: var(--cyan); font-family: var(--font-mono); font-size: var(--label-s); line-height: 1.2; }
.t7-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.t7-two { display: flex; gap: 4px; }
.t7-time .t7-play { width: 26px; padding: 0; display: grid; place-items: center; }   /* square, so that EVENING · CLEAR keeps the head's 8 px; on touch the 44 px below */
.t7-play svg { width: 9px; height: 10px; fill: currentColor; }
.t7-time button { box-sizing: border-box; min-height: 26px; padding: 0 6px; font: inherit; letter-spacing: inherit; text-transform: inherit;
  color: var(--muted); background: transparent; border: 1px solid var(--line-2); cursor: pointer; touch-action: manipulation; }
.t7-time button:hover { color: var(--signal-ink); border-color: var(--line-3); }
.t7-time button[aria-pressed="true"], .t7-play[data-on] { color: var(--cyan); border-color: var(--cyan); box-shadow: var(--glow-signal); }
.t7-time button:focus-visible, .t7-time input:focus-visible { box-shadow: var(--glow-signal); }
.t7-group { display: flex; flex-wrap: wrap; gap: 4px; }
.t7-group button { flex: 1 1 auto; }   /* the phone's panel spans the screen: all five in one row */
.t7-time:not([data-phone="1"]) .t7-group button { flex-basis: 30%; }   /* three to a row: in small letters four fitted, and Night stood alone on the next */
.t7-track { position: relative; height: 26px; display: flex; align-items: center; min-width: 0; }
.t7-track input { width: 100%; height: 26px; margin: 0; background: transparent; -webkit-appearance: none; appearance: none; cursor: pointer; }
.t7-track input::-webkit-slider-runnable-track { height: 1px; background: var(--line-3); }
.t7-track input::-moz-range-track { height: 1px; background: var(--line-3); }
.t7-track input::-webkit-slider-thumb { -webkit-appearance: none; width: 10px; height: 16px; margin-top: -8px; background: var(--panel-bed); border: 1px solid var(--cyan); box-shadow: var(--glow-signal); }
.t7-track input::-moz-range-thumb { width: 10px; height: 16px; border-radius: 0; background: var(--panel-bed); border: 1px solid var(--cyan); }
.t7-tick { position: absolute; top: 5px; width: 1px; height: 6px; background: var(--line-3); pointer-events: none; }
.t7-toggle { min-width: 44px; min-height: 44px !important; background: var(--panel-bed) !important; }
.t7-time[data-phone="1"] .t7-time-panel { position: fixed; left: 12px; right: 12px; width: auto; }
/* a low window: the panel would run past its bottom edge, so it folds into the button, as on a phone, as wide as the level buttons' frame; it
   opens upward from there, over the level buttons, and leaves the ring in full view (the owner, 24 December 2026: "Use TIME button") */
.t7-time[data-low="1"] .t7-toggle { width: var(--inst-total); }
.t7-time[data-low="1"] .t7-time-panel { position: absolute; right: 0; bottom: calc(100% + 8px); }
@media (pointer: coarse) {
  .t7-time button { min-height: 44px; min-width: 44px; }
  .t7-time-panel { width: 240px; }   /* a tablet: room for the longest reading beside two 44 px buttons (the phone's panel spans the screen) */
  .t7-track, .t7-track input { height: 44px; }
  .t7-track input::-webkit-slider-thumb { width: 22px; height: 30px; margin-top: -15px; }
  .t7-track input::-moz-range-thumb { width: 22px; height: 30px; }
  .t7-tick { top: 14px; height: 16px; }
}
`;

/** onPick(): the visitor has picked another hour or weather (a mark, the weather, LIVE, the slider let go): once, and never for a picking that
    changes nothing, for the slider on its way, or for the playing day. */
export function createTimeUI({ look, phone = false, lang = langOf(), onChange = () => {}, onPick = () => {}, still = () => false }) {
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
  let low = false, tall = 0;   // low: the panel is folded into its button for want of room; tall: its height, measured once
  const toggle = el('button', { type: 'button', className: 't7-toggle', text: T.toggle, ariaExpanded: 'false', ariaControls: panel.id });
  const setOpen = (open, focusBack = false) => {
    if (!(phone || low) || panel.hidden === !open) return;
    panel.hidden = !open; toggle.setAttribute('aria-expanded', String(open)); toggle.textContent = open ? T.toggleOpen : T.toggle;
    document[open ? 'addEventListener' : 'removeEventListener']('keydown', onKey, true);
    place();
    if (focusBack) toggle.focus();
  };
  // Escape closes the open panel and gives the focus back to its button; the level stays. Heard wherever the focus is: Safari gives a pressed button none
  const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false, true); } };
  if (phone) root.appendChild(toggle);   // elsewhere it comes and goes with the room (place)
  panel.hidden = phone;
  toggle.addEventListener('click', () => setOpen(panel.hidden));
  // in a low window it lies over the level buttons: when the focus goes on to them, it closes, so that nothing with the focus is covered
  root.addEventListener('focusout', e => { if (low && e.relatedTarget && !root.contains(e.relatedTarget)) setOpen(false); });
  /* T14 (inspection 2026-11-29): an <output> is a polite live region, and LIVE rewrites it on a 10 s tick: a screen
     reader announced the time every minute. The slider's aria-valuetext already says it when asked. */
  const out = el('output', { htmlFor: 't7-time-range', ariaLive: 'off' });
  const phaseEl = el('span');
  const read = el('div', { className: 't7-read' }, [out, phaseEl]);
  const liveB = el('button', { type: 'button', text: T.live, ariaLabel: T.liveLong, ariaPressed: 'false' });
  const playB = el('button', { type: 'button', className: 't7-play' });   // its name says what a press does now (play, stop, next): no pressed state beside it
  { const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 9 10'); svg.setAttribute('aria-hidden', 'true'); svg.appendChild(document.createElementNS(NS, 'path')); playB.appendChild(svg); }
  let playing = null;   // { h: the hour it began at, t: seconds played, back: the state's own time before it, at: its pace }
  let face = '';
  /** Asked every frame, written only when it changes. */
  const playFace = () => {
    const f = playing ? 'stop' : still() ? 'next' : 'play'; if (f === face) return; face = f;
    playB.querySelector('path').setAttribute('d', playing ? FACE.stop : FACE.play); playB.toggleAttribute('data-on', !!playing); playB.setAttribute('aria-label', T[f]);
  };
  /** The day stops where it is (nothing is written to the address until the visitor chooses, or it has come round). */
  const stopDay = () => { if (!playing) return; playing = null; playFace(); };
  playB.addEventListener('click', () => {
    if (still()) { const h = state.time ?? hourNow(); setTime(MARKS.map(k => marks[k]).find(m => m > h + 0.05) ?? marks.dawn); playFace(); return; }
    if (playing) { stopDay(); writeURL(); return; }
    const h = state.time ?? hourNow(); playing = { h, t: 0, back: state.time, at: dayPace(h) }; playFace();
  });
  /** One step of the playing day (the scene's own clock). */
  function playOn(dt) {
    if (!playing) return;
    if (still()) { stopDay(); return; }
    playing.t += dt; const u = Math.min(1, playing.t / DAY_S), end = u >= 1;
    state.time = end ? playing.back : (playing.h + playing.at(u)) % 24;
    if (end) stopDay();
    render(); onChange({ ...state }, { time: true, playing: !end });
  }
  const range = el('input', { type: 'range', id: 't7-time-range', min: '0', max: '1435', step: '5', ariaLabel: T.range });
  const track = el('div', { className: 't7-track' }, [range]);
  for (const k of MARKS) { const t = el('span', { className: 't7-tick' }); t.style.left = `calc(5px + (100% - 10px) * ${(marks[k] / 24).toFixed(4)})`; t.setAttribute('aria-hidden', 'true'); track.appendChild(t); }
  const markG = el('div', { className: 't7-group', role: 'group', ariaLabel: T.marks });
  const markB = MARKS.map(k => { const b = el('button', { type: 'button', text: T[k], ariaPressed: 'false' }); b.dataset.mark = k; markG.appendChild(b); b.addEventListener('click', () => { stopDay(); setTime(marks[k]); picked(); }); return b; });
  const wxG = el('div', { className: 't7-group', role: 'group', ariaLabel: T.weather });
  const wxB = WEATHER_UI.map(k => { const b = el('button', { type: 'button', text: T[k], ariaPressed: 'false' }); b.dataset.weather = k; wxG.appendChild(b); b.addEventListener('click', () => { state.weather = k; commit(); picked(); }); return b; });
  panel.append(el('div', { className: 't7-head' }, [read, el('div', { className: 't7-two' }, [playB, liveB])]), track, el('div', { className: 't7-row2' }, [markG, wxG]));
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
    toggle.setAttribute('aria-label', `${T.group}: ${clock(h)}${T.sep}${T[ph]}${T.sep}${T[state.weather]}`);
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
  range.addEventListener('input', () => { stopDay(); setTime(Number(range.value) / 60, { later: true }); });
  range.addEventListener('change', () => { flushURL(); picked(); });
  liveB.addEventListener('click', () => { stopDay(); setTime(null); picked(); });
  const chosen = () => `${state.time == null ? 'live' : state.time.toFixed(3)}/${state.weather}`;
  let last = chosen();
  function picked() { const now = chosen(); if (now !== last) { last = now; onPick(); } }
  render(); playFace();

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
      const under = gap => { root.style.top = `calc(var(--inst-top) + var(--inst-h) + ${gap}px)`; };
      root.style.left = 'auto'; root.style.right = 'var(--inst-right)'; under(12);
      if (!root.hidden) {   // 12 px under the level buttons, or as little as 2 where that lets the whole panel stand; where it cannot, it folds
        if (!tall) { const was = panel.hidden; panel.hidden = false; tall = panel.offsetHeight; panel.hidden = was; }
        const room = innerHeight - (root.getBoundingClientRect().top - 12) - tall, fold = room < 2;
        if (!fold && room < 16) under(Math.max(2, room - 4));
        if (fold !== low) { setOpen(false); low = fold; if (low) { root.dataset.low = '1'; root.prepend(toggle); } else { delete root.dataset.low; toggle.remove(); } panel.hidden = low; }
      }
      return;
    }
    const w = panel.offsetWidth || 224;
    root.style.right = 'auto';
    root.style.left = `${Math.round(Math.max(8, Math.min(innerWidth - w - 8, cx - w / 2)))}px`;
    root.style.top = `${Math.round(cy + r + 16)}px`;
  }
  return {
    root, state, marks, lang,
    /** Every frame: shown at the Tokyo level only (k: the level's strength there; landed: 0 to 1, how far the visitor has landed there), placed by the ring. Hidden, the
        phone's panel closes (the focus, if it was inside, goes back to the page). */
    update(on, k, landed, layout, dt = 0) {
      /* the level is left: its hour as it was, once the city is out of sight (put back at the press, the light jumped from dawn to night in one picture, the city in full view) */
      if (playing && !on && k < 0.004) { state.time = playing.back; stopDay(); render(); onChange({ ...state }, { time: true }); }
      const vis = on && k > 0.5 && landed > 0.01;
      if (vis !== shown) { shown = vis; if (!vis) setOpen(false); root.hidden = !vis; if (vis) place(layout); }
      if (vis) {
        const q = String(Math.round(Math.min(1, (k - 0.5) * 2) * landed * 100) / 100);
        if (root.style.opacity !== q) root.style.opacity = q;
        if (!lastLayout || layout.cx !== lastLayout.cx || layout.cy !== lastLayout.cy || layout.r !== lastLayout.r) place(layout);
        playOn(dt); playFace();
        if (state.time == null && (liveTick += dt) > 10) { liveTick = 0; render(); }
      }
    },
    set(look2) { state.time = look2.time ?? null; state.weather = look2.weather || state.weather; render(); },
    /** For the read-out (__sceneDebug().city.control). */
    debug: () => ({ playing: playing ? +(playing.t / DAY_S).toFixed(3) : null, shown, open: shown && !panel.hidden, phone, low, lang, live: state.time == null, time: state.time, weather: state.weather, label: out.textContent, phase: phaseEl.textContent }),
  };
}
