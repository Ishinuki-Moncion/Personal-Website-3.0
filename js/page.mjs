import { needle } from './needle.mjs?v=1';
import { arrive } from './moves.mjs?v=1';

const root = document.documentElement, $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const reduced = matchMedia('(prefers-reduced-motion: reduce)'), still = () => reduced.matches || root.dataset.motion === 'paused';
const HANDS = ['wheel', 'touchmove', 'keydown', 'pointerdown'];

arrive();

const names = $$('.nav-links .nav-link[data-sec]'), parts = names.map(a => document.getElementById(a.dataset.sec));
needle($('.nav-links .scale'), names, parts);
needle($('.scale-edge'), null, parts);

$('.nav-burger')?.addEventListener('click', () => {
  let at = 'home';
  for (const s of $$('main > section[id]')) if (s.getBoundingClientRect().top <= innerHeight * 0.4) at = s.id;
  for (const a of $$('.mm-links a')) if (a.getAttribute('href') === `#${at}`) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
});

export function sunOverTokyo(ms) {
  const R = Math.PI / 180, d = ms / 864e5 - 10957.5, g = (357.529 + 0.98560028 * d) * R, L = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * R;
  const e = 23.439 * R, ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L));
  const sidereal = ((18.697374558 + 24.06570982441908 * d) % 24) * 15 * R + 139.6503 * R, lat = 35.6762 * R;
  return Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(sidereal - ra)) / R;
}
const sun = $('[data-sun]');
if (sun) {
  const hour = () => {
    const said = $(root.classList.contains('at-tokyo') ? '.t7-read output' : '.scene-play[data-reads] .reading')?.textContent.match(/^(\d\d):(\d\d)$/);
    return said ? Number(said[1]) + said[2] / 60 : parseFloat(new URLSearchParams(location.search).get('time'));
  };
  let was = NaN;
  const say = () => {
    if (document.hidden || scrollY > innerHeight) return false;
    const h = hour(), now = new Date(), moves = !Object.is(h, was); was = h;
    const v = Math.round(sunOverTokyo(Number.isFinite(h) ? Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) + (h - 9) * 36e5 : now.getTime()));
    const text = `Sun ${v < 0 ? '\u2212' : ''}${Math.abs(v)}°`;
    if (sun.textContent !== text) sun.textContent = text;
    return moves;
  };
  (function look() { setTimeout(look, say() ? 150 : 1000); })();
}

const hero = $('.hero'), h1 = $('.hero h1');
function levels(group) {
  const place = document.createElement('p'); place.className = 'place'; place.setAttribute('aria-hidden', 'true'); h1.after(place);
  let last = null, coming = 0, going = 0;
  const off = () => { clearTimeout(coming); root.classList.remove('placed'); };
  addEventListener('resize', off, { passive: true });
  const come = (word, level) => {
    place.textContent = word; place.dataset.level = level;
    if (getComputedStyle(h1).position !== 'absolute') { place.style.left = `${h1.offsetLeft - parseFloat(getComputedStyle(h1).marginLeft)}px`; place.style.top = `${h1.offsetTop}px`; } else place.style.left = place.style.top = '';
    root.classList.add('placed'); coming = setTimeout(off, 2300);
  };
  for (const type of HANDS) addEventListener(type, () => { if (root.classList.contains('placed')) off(); }, { passive: true });

  const words = $$('.hero-kicker, h1 .line, .hero-sub, .hero-cta a, .hero-foot > *', hero), range = document.createRange();
  const giveWay = () => {
    let away = false;
    if (scrollY > 8 && scrollY < innerHeight) {
      const k = group.getBoundingClientRect(), top = h1.getBoundingClientRect().top;
      const near = (b, line) => b.width > 1 && b.right > k.left - 8 && b.left < k.right + 8 && (line ? Math.max(b.top, top) : b.top) < k.bottom + 64;
      away = words.some(e => { range.selectNodeContents(e); return [...range.getClientRects()].some(b => near(b, e.className === 'line')); });
    }
    root.classList.toggle('keys-away', away);
  };
  addEventListener('scroll', giveWay, { passive: true }); addEventListener('resize', giveWay, { passive: true });

  const REST = 4000; let resting = 0;
  let back = 0;
  const wake = () => {
    if (root.classList.contains('watching')) { root.classList.replace('watching', 'woken'); clearTimeout(back); back = setTimeout(() => root.classList.remove('woken'), 500); }
    clearTimeout(resting);
    if (last === 'tokyo') resting = setTimeout(() => root.classList.toggle('watching', last === 'tokyo' && !still() && scrollY < innerHeight * 0.3), REST);
  };
  for (const type of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll', 'focusin']) addEventListener(type, wake, { passive: true });

  const look = () => {
    const button = $('button[aria-pressed="true"][data-scene-level]', group), level = button?.dataset.sceneLevel;
    if (!level || level === last) return;
    const first = last === null; last = level; off();
    root.classList.toggle('at-tokyo', level === 'tokyo'); clearTimeout(going);
    if (level === 'tokyo') going = setTimeout(() => root.classList.add('name-away'), reduced.matches ? 0 : 560); else root.classList.remove('name-away');
    if (!first && !still() && scrollY < innerHeight * 0.3) coming = setTimeout(come, 850, button.textContent, level);
    wake();
  };
  new MutationObserver(look).observe(group, { subtree: true, attributes: true, attributeFilter: ['aria-pressed'] });
  look();
}
if (hero && h1) {
  const there = () => { const g = $('.scene-levels', hero); if (g) levels(g); return Boolean(g); };
  if (!there()) { const o = new MutationObserver(() => { if (there()) o.disconnect(); }); o.observe(hero, { childList: true }); }
}
