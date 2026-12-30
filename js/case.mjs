import { needle } from './needle.mjs?v=1';
import { arrive } from './moves.mjs?v=1';

const root = document.documentElement, go = () => root.classList.add('go');
for (const type of ['wheel', 'touchmove', 'keydown', 'pointerdown']) addEventListener(type, go, { once: true, passive: true });
let paused = false; try { paused = sessionStorage.getItem('scene.motion') === 'paused'; } catch {  }
if (paused) root.dataset.motion ??= 'paused';
if (scrollY > 40 || paused) go();

const head = document.querySelector('.packet-nav'), first = document.querySelectorAll('.tc :is(.packet-kicker, .tc-ad, .tc-chapters)');
const top = () => { const y = head.getBoundingClientRect().bottom + 64; root.classList.toggle('off-top', scrollY > 0 && [...first].some(e => e.getBoundingClientRect().top < y)); };
addEventListener('scroll', top, { passive: true }); addEventListener('resize', top, { passive: true }); top();

const row = document.querySelector('.packet-contents'), names = [...row.querySelectorAll('a')];
needle(row.querySelector('.scale'), names, names.map(a => document.getElementById(a.getAttribute('href').slice(1))));
arrive();
