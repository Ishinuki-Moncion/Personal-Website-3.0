export const MAX_AGE_H = 9;
export const FUTURE_SLACK_H = 1;
export const CLOUDS_URL = 'images/live/clouds.json';

export function readClouds(doc, now, { ignoreAge = false } = {}) {
  const miss = reason => ({ state: 'missing', t: null, ageH: null, w: 0, h: 0, jpg: null, reason });
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return miss('not an object');
  if (doc.v !== 1) return miss('unknown version');
  if (typeof doc.t !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z$/.test(doc.t)) return miss('t is not an ISO UTC time');
  const tm = Date.parse(doc.t);
  if (!Number.isFinite(tm)) return miss('t does not parse');
  const { w, h, jpg } = doc;
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 16 || h < 8 || w > 4096 || h > 2048 || w !== 2 * h) return miss('w and h are not a 2:1 picture');
  if (typeof jpg !== 'string' || jpg.length < 100 || !/^[A-Za-z0-9+/]+={0,2}$/.test(jpg) || !jpg.startsWith('/9j/')) return miss('jpg is not a base64 JPEG');
  const ageH = (now - tm) / 3_600_000;
  const fresh = ageH <= MAX_AGE_H && ageH >= -FUTURE_SLACK_H;
  return { state: fresh || ignoreAge ? 'on' : 'stale', t: doc.t, ageH: +ageH.toFixed(2), w, h, jpg, reason: fresh ? null : 'age' };
}
