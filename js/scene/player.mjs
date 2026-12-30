export const SIGN = { play: 'M0 0l9 5-9 5z', stop: 'M0 0h3v10H0zM6 0h3v10H6z' };
export const HOME_S = 1.8, LEAVE_S = 1.2;
const share = v => Math.min(1, Math.max(0, v));
export function playedAt(t, seconds) {
  const a = 0.07, b = 0.10, k = share(t / seconds), v = 1 / (1 - a / 2 - b / 2);
  return k < a ? v * k * k / (2 * a) : k > 1 - b ? 1 - v * (1 - k) ** 2 / (2 * b) : v * (k - a / 2);
}
export function homeAt(u, k) { const left = 1 - share(k) ** 2 * (3 - 2 * share(k)); return u <= 0.5 ? u * left : 1 - (1 - u) * left; }
export const stepFrom = (u, steps) => { const n = Math.floor(u * steps + 1e-6) + 1; return n >= steps ? 0 : n / steps; };

export function createPlayer({ plays, seconds, steps, words, reading, set, still = () => false, onEnd = () => {}, redraw = () => {}, lang = /^ja\b/i.test(document.documentElement.lang) ? 'ja' : 'en' }) {
  const NS = 'http://www.w3.org/2000/svg', W = words[lang] ?? words.en, button = document.createElement('button'), svg = document.createElementNS(NS, 'svg'), sign = document.createElementNS(NS, 'path'), name = document.createElement('span'), read = document.createElement('span');
  button.type = 'button'; button.className = 'scene-play'; button.dataset.plays = plays; button.toggleAttribute('data-off', true); name.className = 'words'; read.className = 'reading'; name.textContent = W.play;
  svg.setAttribute('viewBox', '0 0 9 10'); svg.setAttribute('aria-hidden', 'true'); svg.append(sign); button.append(svg, name, read);
  let mode = 'rest', t = 0, from = 0, way = HOME_S, u = 0, shown = false, face = '', said = null, called = '', stepped = false;
  const put = v => { u = v; set(v); }, end = () => { mode = 'rest'; t = 0; listen(false); put(0); };
  function home(cut, s = HOME_S) { if (mode === 'rest') return; if (cut || !u) end(); else if (mode !== 'home') { mode = 'home'; from = u; t = 0; way = s; } }
  button.addEventListener('click', () => {
    if (still()) { put(stepFrom(u, steps)); stepped = true; mode = u ? 'held' : 'rest'; }
    else if (mode === 'play') home(false);
    else { mode = 'play'; t = 0; }
    listen(mode !== 'rest'); look(); redraw();
  });
  const onKey = e => { if (e.key !== 'Escape' || !u || document.querySelector('.lightbox.open, .mobile-menu.open')) return; e.stopPropagation(); home(still()); look(); redraw(); };
  let hears = false;
  function listen(on) { if (on !== hears) { hears = on; document[on ? 'addEventListener' : 'removeEventListener']('keydown', onKey, true); } }
  function look() {
    const quiet = still(), f = mode === 'play' ? 'stop' : 'play', on = quiet || mode === 'play', r = on ? reading() : '', n = quiet ? `${W.next}, ${r}` : W[f];
    if (f !== face) { face = f; sign.setAttribute('d', SIGN[f]); }
    if (r !== said) { said = r; read.textContent = r; button.toggleAttribute('data-reads', on); }
    if (n !== called) { called = n; button.setAttribute('aria-label', n); }
    button.toggleAttribute('data-on', mode === 'play' || mode === 'held');
  }
  look();
  return {
    button,
    update(dt, on, seen = true) {
      if (on !== shown) { shown = on; button.toggleAttribute('data-off', !on); }
      if (mode === 'play' && still()) { mode = 'held'; stepped = false; }
      else if (mode === 'held' && !still()) { if (stepped) home(false); else mode = 'play'; }
      if (!on) home(still() || !seen, LEAVE_S);
      if (dt > 0 && mode === 'play') { t += dt; if (t < seconds) put(playedAt(t, seconds)); else { end(); onEnd(); } }
      else if (dt > 0 && mode === 'home') { t += dt; if (t < way) put(homeAt(from, t / way)); else end(); }
      if (on) look();
    },
    playing: () => mode === 'play',
    debug: () => ({ mode, u: +u.toFixed(5), shown, reads: said, name: called }),
  };
}
