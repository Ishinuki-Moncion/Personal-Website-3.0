/* The Moon's arithmetic (no imports, so Node's unit tests load it as is): where it stands among the stars and how much
   of it is lit, from formulas alone (no data file, no network).

   Position: the main periodic terms of the lunar theory as tabulated by J. Meeus, "Astronomical Algorithms" (2nd ed.,
   chapter 47, after Chapront's ELP-2000/82): the 32 largest terms in longitude, the 30 largest in latitude and in
   distance, with the additive terms. Geocentric, mean equinox of date. Against the book's worked example and three
   eclipses (tests/unit/scene-moon.test.mjs) it is within 0.01 degree in longitude and latitude: one fiftieth of the
   Moon's own width. Two things are larger than that and are stated, not hidden:
   - geocentric: seen from the Earth's centre. A person on the ground sees the Moon up to 0.95 degree (two Moon widths)
     from there, toward their horizon (parallax). The scene's sky is the Earth's, not one city's.
   - the scene's stars are J2000 positions drawn with no precession (sky-math.mjs: 0.37 degree by 2026). So that the
     Moon stands among the stars AS DRAWN, moonEquatorial() can take its longitude back to J2000 (j2000: true): then
     the Moon and the stars share one frame, and both are that 0.37 degree from the Earth's own.
   Phase: the lit fraction and the direction of the bright limb from the Sun's and the Moon's geocentric places
   (Meeus chapter 48); the Sun from the low-precision formula sky-math.mjs already uses (0.01 degree). */

export const DEG = Math.PI / 180;
const norm360 = d => ((d % 360) + 360) % 360;
/** Julian centuries from J2000 of a UTC instant (ms since 1970), in Terrestrial Time (TT - UTC taken as 69.2 s, right
    to a second from 2017 into the 2030s; a second is 0.0002 degree of the Moon's way). */
export const centuriesTT = msUtc => ((msUtc + 69184) / 86400000 + 2440587.5 - 2451545.0) / 36525;

/* [D, M, M', F, sine coefficient of longitude (1e-6 degree), cosine coefficient of distance (1e-3 km)] */
const LR = [
  [0, 0, 1, 0, 6288774, -20905355], [2, 0, -1, 0, 1274027, -3699111], [2, 0, 0, 0, 658314, -2955968], [0, 0, 2, 0, 213618, -569925],
  [0, 1, 0, 0, -185116, 48888], [0, 0, 0, 2, -114332, -3149], [2, 0, -2, 0, 58793, 246158], [2, -1, -1, 0, 57066, -152138],
  [2, 0, 1, 0, 53322, -170733], [2, -1, 0, 0, 45758, -204586], [0, 1, -1, 0, -40923, -129620], [1, 0, 0, 0, -34720, 108743],
  [0, 1, 1, 0, -30383, 104755], [2, 0, 0, -2, 15327, 10321], [0, 0, 1, 2, -12528, 0], [0, 0, 1, -2, 10980, 79661],
  [4, 0, -1, 0, 10675, -34782], [0, 0, 3, 0, 10034, -23210], [4, 0, -2, 0, 8548, -21636], [2, 1, -1, 0, -7888, 24208],
  [2, 1, 0, 0, -6766, 30824], [1, 0, -1, 0, -5163, -8379], [1, 1, 0, 0, 4987, -16675], [2, -1, 1, 0, 4036, -12831],
  [2, 0, 2, 0, 3994, -10445], [4, 0, 0, 0, 3861, -11650], [2, 0, -3, 0, 3665, 14403], [0, 1, -2, 0, -2689, -7003],
  [2, 0, -1, 2, -2602, 0], [2, -1, -2, 0, 2390, 10056], [1, 0, 1, 0, -2348, 6322], [2, -2, 0, 0, 2236, -9884],
];
/* [D, M, M', F, sine coefficient of latitude (1e-6 degree)] */
const B = [
  [0, 0, 0, 1, 5128122], [0, 0, 1, 1, 280602], [0, 0, 1, -1, 277693], [2, 0, 0, -1, 173237], [2, 0, -1, 1, 55413],
  [2, 0, -1, -1, 46271], [2, 0, 0, 1, 32573], [0, 0, 2, 1, 17198], [2, 0, 1, -1, 9266], [0, 0, 2, -1, 8822],
  [2, -1, 0, -1, 8216], [2, 0, -2, -1, 4324], [2, 0, 1, 1, 4200], [2, 1, 0, -1, -3359], [2, -1, -1, 1, 2463],
  [2, -1, 0, 1, 2211], [2, -1, -1, -1, 2065], [0, 1, -1, -1, -1870], [4, 0, -1, -1, 1828], [0, 1, 0, 1, -1794],
  [0, 0, 0, 3, -1749], [0, 1, -1, 1, -1565], [1, 0, 0, 1, -1491], [0, 1, 1, 1, -1475], [0, 1, 1, -1, -1410],
  [0, 1, 0, -1, -1344], [1, 0, 0, -1, -1335], [0, 0, 3, 1, 1107], [4, 0, 0, -1, 1021], [4, 0, -1, 1, 833],
];

/** The Moon's geocentric ecliptic place: { lon, lat } in degrees (mean equinox of date), dist in km. */
export function moonEcliptic(msUtc) {
  const T = centuriesTT(msUtc);
  const Lp = 218.3164477 + 481267.88123421 * T - 0.0015786 * T * T + T * T * T / 538841 - T * T * T * T / 65194000;
  const D = (297.8501921 + 445267.1114034 * T - 0.0018819 * T * T + T * T * T / 545868 - T * T * T * T / 113065000) * DEG;
  const M = (357.5291092 + 35999.0502909 * T - 0.0001536 * T * T + T * T * T / 24490000) * DEG;
  const Mp = (134.9633964 + 477198.8675055 * T + 0.0087414 * T * T + T * T * T / 69699 - T * T * T * T / 14712000) * DEG;
  const F = (93.2720950 + 483202.0175233 * T - 0.0036539 * T * T - T * T * T / 3526000 + T * T * T * T / 863310000) * DEG;
  const A1 = (119.75 + 131.849 * T) * DEG, A2 = (53.09 + 479264.290 * T) * DEG, A3 = (313.45 + 481266.484 * T) * DEG;
  const E = 1 - 0.002516 * T - 0.0000074 * T * T;   // the Sun's anomaly terms shrink with the Earth's orbit's eccentricity
  const eK = m => (m === 0 ? 1 : Math.abs(m) === 1 ? E : E * E);
  let sl = 0, sr = 0, sb = 0;
  for (const [d, m, mp, f, l, r] of LR) {
    const a = d * D + m * M + mp * Mp + f * F, k = eK(m);
    sl += l * k * Math.sin(a); sr += r * k * Math.cos(a);
  }
  for (const [d, m, mp, f, b] of B) sb += b * eK(m) * Math.sin(d * D + m * M + mp * Mp + f * F);
  const L = Lp * DEG;
  sl += 3958 * Math.sin(A1) + 1962 * Math.sin(L - F) + 318 * Math.sin(A2);
  sb += -2235 * Math.sin(L) + 382 * Math.sin(A3) + 175 * Math.sin(A1 - F) + 175 * Math.sin(A1 + F) + 127 * Math.sin(L - Mp) - 115 * Math.sin(L + Mp);
  return { lon: norm360(Lp + sl / 1e6), lat: sb / 1e6, dist: 385000.56 + sr / 1000 };
}

/** Mean obliquity of the ecliptic in degrees. */
export const obliquity = msUtc => 23.4392911 - 0.0130042 * centuriesTT(msUtc);

/** Ecliptic to equatorial, all in degrees: { ra (0..360), dec }. */
export function eclipticToEquatorial(lon, lat, eps) {
  const l = lon * DEG, b = lat * DEG, e = eps * DEG;
  const ra = Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l));
  const dec = Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l));
  return { ra: norm360(ra / DEG), dec: dec / DEG };
}

/** The Moon's geocentric right ascension and declination in degrees, and its distance in km. j2000: the longitude is
    taken back by the general precession since J2000 (1.39697 degree a century), so the place is in the frame the
    scene's stars are drawn in (see the header). */
export function moonEquatorial(msUtc, { j2000 = false } = {}) {
  const e = moonEcliptic(msUtc), T = centuriesTT(msUtc);
  const lon = j2000 ? e.lon - (1.396971 * T + 0.0003086 * T * T) : e.lon;
  return { ...eclipticToEquatorial(lon, e.lat, j2000 ? 23.4392911 : obliquity(msUtc)), dist: e.dist };
}

/** The Sun's geocentric place from the Astronomical Almanac's low-precision formula (0.01 degree), in degrees;
    dist in km. The same series as sky-math.mjs sunSubpoint. */
export function sunEquatorial(msUtc, { j2000 = false } = {}) {
  const n = msUtc / 86400000 + 2440587.5 - 2451545.0, T = centuriesTT(msUtc);
  const g = (357.528 + 0.9856003 * n) * DEG;
  let lon = 280.460 + 0.9856474 * n + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g);
  if (j2000) lon -= 1.396971 * T + 0.0003086 * T * T;
  const dist = (1.00014 - 0.01671 * Math.cos(g) - 0.00014 * Math.cos(2 * g)) * 149597870.7;
  return { ...eclipticToEquatorial(norm360(lon), 0, j2000 ? 23.4392911 : 23.439 - 0.0000004 * n), dist, lon: norm360(lon) };
}

/** A unit vector for a right ascension and declination in degrees (x to RA 0, z to the north pole): for angles only. */
const unit = (ra, dec) => [Math.cos(dec * DEG) * Math.cos(ra * DEG), Math.cos(dec * DEG) * Math.sin(ra * DEG), Math.sin(dec * DEG)];
/** The angle between two places on the sky, degrees. */
export function separation(a, b) {
  const u = unit(a.ra, a.dec), v = unit(b.ra, b.dec);
  const c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  return Math.atan2(Math.hypot(c[0], c[1], c[2]), u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / DEG;
}

/** The Moon's phase at an instant: elongation (degrees from the Sun, 0..180), phaseAngle (the angle Sun-Moon-Earth:
    0 full, 180 new), lit (the lit fraction of the disc, 0..1), limb (the position angle of the middle of the bright
    limb, degrees from celestial north through east), waxing (the Moon is east of the Sun), and the Moon's angular
    diameter in degrees. */
export function moonPhase(msUtc) {
  const m = moonEquatorial(msUtc), s = sunEquatorial(msUtc);
  const psi = separation(m, s) * DEG;
  const i = Math.atan2(s.dist * Math.sin(psi), m.dist - s.dist * Math.cos(psi));
  const da = (s.ra - m.ra) * DEG, d0 = s.dec * DEG, d = m.dec * DEG;
  const limb = Math.atan2(Math.cos(d0) * Math.sin(da), Math.sin(d0) * Math.cos(d) - Math.cos(d0) * Math.sin(d) * Math.cos(da));
  const ecl = moonEcliptic(msUtc);
  return {
    elongation: psi / DEG, phaseAngle: i / DEG, lit: (1 + Math.cos(i)) / 2, limb: norm360(limb / DEG),
    waxing: norm360(ecl.lon - s.lon) < 180, diameter: 2 * Math.asin(1737.4 / m.dist) / DEG,
  };
}

/** Is a point of the unit disc lit? x along the direction to the Sun, y across it (x^2 + y^2 <= 1); cosI = the cosine
    of the phase angle. The terminator is half an ellipse of semi-minor axis |cosI|. The shader draws by this rule. */
export const discLit = (x, y, cosI) => x >= -cosI * Math.sqrt(Math.max(0, 1 - y * y));
