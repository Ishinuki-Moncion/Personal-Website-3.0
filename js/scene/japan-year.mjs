import { createPlayer } from './player.mjs?v=1';

export const YEAR = { seconds: 20, steps: 12, days: 365.25 };
export const HOUR = 10.7;
const DEG = Math.PI / 180, TAU = 2 * Math.PI, sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const LIGHT_S = 1.4, LEAVE_S = 0.45;
export const glide = (k, dt, playing, stays) => Math.min(1, Math.max(0, k + (playing ? dt / LIGHT_S : -dt / (stays ? LIGHT_S : LEAVE_S))));
export const momentAt = (ms, u) => ms + u * YEAR.days * 86400000;
export const declination = ms => { const d = new Date(ms); return 23.44 * DEG * Math.sin(TAU * ((ms - Date.UTC(d.getUTCFullYear(), 0, 0)) / 86400000 - 81) / 365.25); };
export function sunAt(s, u, k, ms, out = [0, 0, 0]) {
  if (!u && !k) { out[0] = s[0]; out[1] = s[1]; out[2] = s[2]; return out; }
  const dec = Math.asin(Math.max(-1, Math.min(1, s[1]))) + declination(momentAt(ms, u)) - declination(ms), q = Math.atan2(s[2], -s[0]), to = (135 + (12 - HOUR) * 15 + 180) * DEG;
  const way = ((to - q + Math.PI) % TAU + TAU) % TAU - Math.PI, at = q + way * sm(0, 1, k);
  out[0] = -Math.cos(dec) * Math.cos(at); out[1] = Math.sin(dec); out[2] = Math.cos(dec) * Math.sin(at); return out;
}
export const monthOf = (ms, lang = 'en') => new Intl.DateTimeFormat(lang, { month: 'long', timeZone: 'Asia/Tokyo' }).format(ms);

export const WORDS = { en: { play: 'Play the year', stop: 'Stop the year', next: 'Next month' }, ja: { play: '一年を再生', stop: '停止', next: '次の月' } };
export function createYear({ set, now = () => Date.now(), still, redraw, onEnd }) {
  const lang = /^ja\b/i.test(document.documentElement.lang) ? 'ja' : 'en'; let u = 0, read = '', of = NaN;
  const reading = () => { const m = Math.floor(momentAt(now(), u) / 43200000); if (m !== of) { of = m; read = monthOf(momentAt(now(), u), lang); } return read; };
  return createPlayer({ plays: 'year', seconds: YEAR.seconds, steps: YEAR.steps, words: WORDS, reading, set: v => { u = v; set(v); }, still, redraw, onEnd, lang });
}
