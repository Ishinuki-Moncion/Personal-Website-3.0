export const DEG = Math.PI / 180;

export const julianDate = msUtc => msUtc / 86400000 + 2440587.5;

export function gmstDeg(msUtc) {
  const g = (280.46061837 + 360.98564736629 * (julianDate(msUtc) - 2451545.0)) % 360;
  return g < 0 ? g + 360 : g;
}

const wrap180 = d => { let x = ((d + 180) % 360 + 360) % 360 - 180; if (x === -180) x = 180; return x; };

export function starLatLon(ra, dec, gmst) {
  return { lat: dec / DEG, lon: wrap180(ra / DEG - gmst) };
}

export function latLonToVec(lat, lon) {
  const p = (90 - lat) * DEG, q = (lon + 180) * DEG;
  return [-Math.sin(p) * Math.cos(q), Math.cos(p), Math.sin(p) * Math.sin(q)];
}

export function siderealRows(gmst) {
  const c = Math.cos(gmst * DEG), s = Math.sin(gmst * DEG);
  return [[c, 0, -s], [0, 1, 0], [s, 0, c]];
}

export function sunSubpoint(msUtc) {
  const n = julianDate(msUtc) - 2451545.0;
  const L = (280.460 + 0.9856474 * n) * DEG, g = (357.528 + 0.9856003 * n) * DEG;
  const lam = L + (1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * DEG;
  const eps = (23.439 - 0.0000004 * n) * DEG;
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam));
  const dec = Math.asin(Math.sin(eps) * Math.sin(lam));
  return starLatLon(ra, dec, gmstDeg(msUtc));
}

export function inEarthShadow(p, s) {
  const d = p[0] * s[0] + p[1] * s[1] + p[2] * s[2];
  if (d >= 0) return false;
  return Math.hypot(p[0] - s[0] * d, p[1] - s[1] * d, p[2] - s[2] * d) < 1;
}

export const MAG_BRIGHT = -1.5, MAG_FAINT = 5.5;
export const SIZE_PX = [7.0, 2.2];
export const ALPHA = [1.0, 0.62];
const magT = m => Math.min(1, Math.max(0, (m - MAG_BRIGHT) / (MAG_FAINT - MAG_BRIGHT)));
export const magToSize = m => SIZE_PX[0] + (SIZE_PX[1] - SIZE_PX[0]) * Math.pow(magT(m), 0.7);
export const magToAlpha = m => ALPHA[0] + (ALPHA[1] - ALPHA[0]) * Math.pow(magT(m), 0.85);

const hex = h => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
export const STAR_STOPS = [[-0.3, hex('#b4f7ff')], [0.45, hex('#eef2f5')], [1.6, hex('#ffd9a0')]];
export function bvToColor(bv) {
  const S = STAR_STOPS;
  if (bv <= S[0][0]) return S[0][1].slice();
  if (bv >= S[S.length - 1][0]) return S[S.length - 1][1].slice();
  let i = 0; while (bv > S[i + 1][0]) i++;
  const t = (bv - S[i][0]) / (S[i + 1][0] - S[i][0]);
  return S[i][1].map((v, k) => v + (S[i + 1][1][k] - v) * t);
}

