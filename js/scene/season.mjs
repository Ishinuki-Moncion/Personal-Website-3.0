const DAY_MS = 86400000, JST_MS = 9 * 3600000, YEAR = 365.25;
const MONTH = [306, 337, 0, 31, 61, 92, 122, 153, 184, 214, 245, 275];
const on = md => MONTH[Number(md.slice(0, 2)) - 1] + Number(md.slice(3)) - 1;
export function dayIn(ms) { const d = new Date(Number(ms) + JST_MS); return MONTH[d.getUTCMonth()] + d.getUTCDate() - 1 + (d.getTime() % DAY_MS + DAY_MS) % DAY_MS / DAY_MS; }
const after = (day, from) => ((day - from) % YEAR + YEAR) % YEAR;
const since = (day, from) => after(day, from - YEAR / 2) - YEAR / 2;
const ease = t => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const comes = (x, a, b, c, d) => (x < b ? ease((x - a) / (b - a)) : 1 - ease((x - c) / (d - c)));
function along(rows, lat, col = 1) {
  let i = 1; while (i < rows.length - 1 && lat > rows[i][0]) i++;
  const a = rows[i - 1], b = rows[i], t = Math.min(1, Math.max(0, (lat - a[0]) / (b[0] - a[0])));
  return a[col] + (b[col] - a[col]) * t;
}

export const CHERRY = [
  [31.6, '03-26', '04-05'],
  [33.6, '03-22', '03-31'],
  [35.7, '03-24', '03-31'],
  [36.6, '04-02', '04-08'],
  [38.3, '04-08', '04-13'],
  [39.7, '04-17', '04-22'],
  [40.8, '04-22', '04-26'],
  [41.8, '04-28', '05-02'],
  [43.1, '05-01', '05-05'],
  [45.4, '05-13', '05-17'],
].map(([lat, first, full]) => [lat, on(first), on(full)]);
export const MAPLE = [
  [31.6, '12-09'], [33.6, '12-03'], [34.7, '12-02'], [35.7, '11-28'], [38.3, '11-20'], [39.7, '11-10'], [40.8, '11-06'], [43.1, '10-28'], [45.4, '10-22'],
].map(([lat, best]) => [lat, on(best)]);
const CHERRY_UP = 0.022, MAPLE_UP = 0.025;
const AIR = [[31.6, 8.7, 28.8], [35.7, 5.4, 26.9], [38.3, 2.0, 24.4], [40.8, -0.9, 23.5], [43.1, -3.2, 22.3], [45.4, -4.3, 19.5]];
const COLDEST = on('01-28'), LAPSE = 0.006;
const SNOW = { pacific: [2.5, -2], japanSea: [5, 0.5], hills: 3, lag: 20, lagUp: 50 };

export function airAt(ms, lat, height = 0) { return air(dayIn(ms), lat, height); }
function air(day, lat, height) {
  const cold = along(AIR, lat, 1), warm = along(AIR, lat, 2);
  return (cold + warm) / 2 - (warm - cold) / 2 * Math.cos(2 * Math.PI * since(day, COLDEST) / YEAR) - LAPSE * height;
}
const treeLine = lat => 2500 - 130 * (Math.min(45.5, Math.max(35, lat)) - 36);

export function seasonAt(ms, lat, height = 0, side = 0) {
  const day = dayIn(ms), h = Math.max(0, height), trees = 1 - ease((h - treeLine(lat) + 300) / 300);
  const first = along(CHERRY, lat, 1) + h * CHERRY_UP, full = along(CHERRY, lat, 2) + h * CHERRY_UP, best = along(MAPLE, lat) - h * MAPLE_UP;
  const f = since(day, full), m = since(day, best), t = air(day - Math.min(SNOW.lag, h / SNOW.lagUp), lat, h);
  const lies = i => SNOW.pacific[i] + (SNOW.japanSea[i] - SNOW.pacific[i] + SNOW.hills * ease(h / 400)) * side, warm = lies(0), cold = lies(1);
  return {
    snow: ease((warm - t) / (warm - cold)),
    blossom: comes(f, first - full, 0, 4, 11) * trees * ease((lat - 29) / 1.5),
    green: comes(f, 6, 24, 45, 75) * trees,
    autumn: comes(m, -20, -4, 5, 18) * trees,
    leaf: ease((after(day, full) - 6) / 18) * (1 - ease((after(day, full) - after(best, full) - 5) / 13)) * trees,
    lamps: day >= on('12-01') && day < on('01-01') ? 1 : 0,
  };
}

const BACKBONE = [[33.3, 130.9], [34.2, 131.3], [34.9, 132.6], [35.2, 133.6], [35.25, 134.5], [35.35, 135.6], [35.6, 136.2], [36.15, 136.8], [36.3, 137.65], [36.6, 138.5], [36.85, 138.95],
  [37.1, 139.7], [37.7, 140.1], [38.3, 140.5], [39.0, 140.75], [39.85, 140.9], [40.6, 140.9], [41.3, 141.0], [42.2, 140.9], [42.9, 141.3], [43.3, 142.7], [43.6, 143.1], [44.0, 144.1], [44.1, 145.1]];
export function seaSide(lat, lon) {
  let near = Infinity, side = 0;
  const kx = Math.cos(lat * Math.PI / 180);
  for (let i = 1; i < BACKBONE.length; i++) {
    const [ay, ax] = BACKBONE[i - 1], [by, bx] = BACKBONE[i], dx = (bx - ax) * kx, dy = by - ay, px = (lon - ax) * kx, py = lat - ay;
    const t = Math.min(1, Math.max(0, (px * dx + py * dy) / (dx * dx + dy * dy))), d = Math.hypot(px - t * dx, py - t * dy);
    if (d < near) { near = d; side = dx * py - dy * px >= 0 ? d : -d; }
  }
  return ease((side + 0.35) / 0.7);
}
