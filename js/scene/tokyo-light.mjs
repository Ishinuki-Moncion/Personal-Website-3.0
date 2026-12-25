/* T7: the Tokyo level's light from ONE state, (the time of day in Tokyo, the weather). Pure: no three.js, no DOM, so
 * the time control (tokyo-timeui.mjs) and tests can drive it. The Sun's direction is not made here: it is the globe's
 * (the same sun the Earth's day and night line and the Japan plate use), turned into the level's frame (tokyo3d.mjs
 * sunLocal) and passed in; this module derives from it, in one place, everything else: the sun's colour and strength,
 * the sky (horizon on the sun's side and away from it, the middle band, the zenith), the atmospheric limb's colour,
 * the clouds (cover, height, colour), the ambient light, the haze, the share of lit windows by use, the street lamps,
 * the wetness and the water's glitter.
 *
 * The five times are named by the Sun's height (round 2): dawn (rising, 0 to 8 degrees up), day, dusk (the golden
 * hour, setting, 0 to 8 up), evening (the blue hour, 4 to 8 under), night. ?time=dawn|dusk|evening resolves to today's
 * clock time with the same fixed-hour sun the globe uses (globe.mjs setSun).
 *
 * Colours are display RGB in 0..1, like the rest of the level. */

export const WEATHERS = ['clear', 'cloud', 'rain'];
const DEG = Math.PI / 180;
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const clamp01 = x => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Piecewise-linear over keys [[x, value]...] (value a number or an rgb array), x ascending. */
export function keyed(keys, x) {
  if (x <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [x1, v1] = keys[i];
    if (x <= x1) {
      const [x0, v0] = keys[i - 1], t = (x - x0) / (x1 - x0);
      return Array.isArray(v0) ? mix(v0, v1, t) : v0 + (v1 - v0) * t;
    }
  }
  return keys[keys.length - 1][1];
}
const K = pairs => pairs.map(([e, h]) => [e, typeof h === 'string' ? hex(h) : h]);

/* ---- the named times: the Sun's height at Tokyo for a JST hour, as the globe's fixed-hour sun puts it */
const TOKYO = { lat: 35.6762, lon: 139.6503 };
export function sunElevationJST(h, date = new Date()) {
  const doy = Math.floor((date.getTime() - Date.UTC(date.getUTCFullYear(), 0, 0)) / 86400000);
  const dec = 23.44 * Math.sin(2 * Math.PI * (doy - 81) / 365.25) * DEG;
  const utc = ((h - 9) % 24 + 24) % 24;
  let sunLon = 180 - utc * 15; sunLon = ((sunLon + 540) % 360) - 180;
  const H = (TOKYO.lon - sunLon) * DEG, p = TOKYO.lat * DEG;
  return Math.asin(Math.sin(p) * Math.sin(dec) + Math.cos(p) * Math.cos(dec) * Math.cos(H)) / DEG;
}
/** The JST hour (morning or afternoon) when the Sun stands at el degrees, today; null when it never does. */
export function timeAtElevation(el, morning, date = new Date()) {
  let best = null, bd = Infinity;
  for (let i = 0; i <= 2400; i++) {
    const h = i / 100;
    if (morning ? h > 12 : h < 12) continue;
    const d = Math.abs(sunElevationJST(h, date) - el);
    if (d < bd) { bd = d; best = h; }
  }
  return bd < 0.5 ? best : null;
}
/** The heights the names stand for: dawn and dusk the golden hour's middle, evening the blue hour's. */
export const NAMED = { dawn: [3, true], dusk: [3, false], evening: [-6, false], blue: [-6, false], morning: [-6, true] };
export function parseLook(query, date = new Date()) {
  const raw = query.get('time');
  let time = null;
  if (raw && NAMED[raw]) time = timeAtElevation(NAMED[raw][0], NAMED[raw][1], date);
  else if (raw != null && raw !== '' && Number.isFinite(Number(raw))) time = ((Number(raw) % 24) + 24) % 24;
  const w = query.get('weather'), b = query.get('bend');
  return { time, named: raw && NAMED[raw] ? raw : null, weather: WEATHERS.includes(w) ? w : 'clear', bend: BENDS[b] != null ? b : BEND };
}
/* ---- round 2: the clouds' light by the sun's elevation (degrees); and how much they show (night: faint) */
const CLOUD_DUSK = K([[-14, '#9a8088'], [-9, '#7a7088'], [-6, '#4a4f72'], [-3, '#9a6e86'], [0, '#ff9a72'], [3, '#ffb27a'], [8, '#ffdcae'], [16, '#fff1d8'], [30, '#fbf8f1']]);
const CLOUD_DAWN = K([[-14, '#9a8088'], [-9, '#7a708a'], [-6, '#565578'], [-3, '#c07a96'], [0, '#ffa08a'], [3, '#ffbc94'], [8, '#ffe0b8'], [16, '#fff2dc'], [30, '#fbf8f1']]);
const CLOUD_A = K([[-14, 0.75], [-6, 0.55], [-2, 0.78], [4, 0.85], [20, 0.80]]);
/** The designed bend's radius (metres) by name; 0 = flat. The level's is BEND (the owner's pick, 2026-11-29); none
    stays for ?sceneDebug=1&bend=none (the flat comparison the tests measure against). */
export const BENDS = { gentle: 60000, none: 0 };   // 40 km until December 2026; under the fisheye, which bows the horizon itself, 60 (the owner's pick, 2026-12-24)
export const BEND = 'gentle';

/* ---- the clear sky by the sun's elevation (degrees). Dawn and dusk differ in their colours. */
const ZEN = K([[-18, '#03050c'], [-10, '#08112c'], [-6, '#12286a'], [-3, '#213f86'], [0, '#2c4d92'], [4, '#3559a0'], [10, '#3f6cb6'], [25, '#3a6cc0'], [40, '#2f66bf']]);
const MID_DUSK = K([[-18, '#060a18'], [-10, '#0f1a40'], [-6, '#243d86'], [-3, '#53609a'], [0, '#c4a6a0'], [3, '#d9c3a2'], [8, '#b9cbd0'], [20, '#9cbde0'], [40, '#94b8e4']]);
const MID_DAWN = K([[-18, '#060a18'], [-10, '#101b42'], [-6, '#2b3f88'], [-3, '#6f6aa6'], [0, '#d7b3c0'], [3, '#e8d2c0'], [8, '#c4d4dc'], [20, '#9cbde0'], [40, '#94b8e4']]);
const HOR_DUSK = K([[-18, '#0a0f22'], [-10, '#1b2450'], [-6, '#3a4a8e'], [-3, '#8a6a8a'], [0, '#e8a07a'], [3, '#f2c79a'], [8, '#f0dcc0'], [20, '#d6e0ea'], [40, '#cfdcea']]);
const HOR_DAWN = K([[-18, '#0a0f22'], [-10, '#1d2753'], [-6, '#44538f'], [-3, '#9a7ea0'], [0, '#efb3b8'], [3, '#f5d2b8'], [8, '#f2e2cc'], [20, '#d6e0ea'], [40, '#cfdcea']]);
/* the horizon toward the sun: orange (dusk) or pink-gold (dawn) at the golden hour, a thin warm band in the blue hour */
const SUNSIDE_DUSK = K([[-12, '#1b2450'], [-8, '#6a4a6a'], [-5, '#c8704a'], [-2, '#ff7a3a'], [1, '#ff8c3a'], [4, '#ffab55'], [8, '#ffd59a'], [20, '#e6e8ea']]);
const SUNSIDE_DAWN = K([[-12, '#1d2753'], [-8, '#7a5a80'], [-5, '#e08a8a'], [-2, '#ff9c8c'], [1, '#ffb48a'], [4, '#ffd0a0'], [8, '#ffe4be'], [20, '#e6e8ea']]);
/* round 4 c2: the low Sun gold rather than orange (4 to 8 degrees), the sky's light in the shade cool and darker at the
   golden hour (blue-violet, never the sun's orange), a little cooler by day */
/* r4 c3: 4 to 12 degrees a little deeper gold (the lit faces at 16:00 had read cream beside the reference's gold) */
const SUN = K([[-1, '#ff5a1e'], [1, '#ff7c30'], [4, '#ff9838'], [8, '#ffaa4e'], [12, '#ffc678'], [18, '#ffe4bc'], [30, '#fff3e2']]);
const AMB = K([[-18, '#141a2c'], [-10, '#1c2444'], [-6, '#2a3a74'], [-2, '#454f88'], [2, '#5c6596'], [6, '#727fae'], [10, '#8f9cc2'], [20, '#a9b6cf'], [40, '#b4c0d6']]);
/* round 4 c2: how much the lit windows show against the daylight, by the Sun's height (the first ones from about
   16:00, the golden hour's 4 to 5 degrees), and the lamp pools on the ground (dim at 17:00, full by about 18:00) */
const WINVIS = [[-6, 1.0], [-1, 0.9], [2, 0.72], [5, 0.5], [9, 0.24], [16, 0.12]];
const POOLS = [[-16, 1.0], [-12, 0.92], [-8, 0.62], [-5, 0.32], [-2, 0.12], [3, 0.03], [6, 0.0]];
/* the limb's colour on the curved horizon (round 2): pale blue by day, the sunset's on the sun's side, faint cyan by night */
const LIMB = K([[-18, '#2f8f9a'], [-8, '#3a7fb8'], [-3, '#8aa6d8'], [2, '#cfe0f4'], [20, '#e2eefc']]);
/* overcast: a grey deck; by night lit warm from below by the city */
/* round 3: by night a darker NEUTRAL deck (it had been one orange-brown lid); the city's glow is added only low down,
   in the shader */
const OVC_ZEN = K([[-18, '#0b0c10'], [-8, '#111319'], [-3, '#3a3b46'], [2, '#62666f'], [12, '#8e96a1'], [35, '#a1a9b3']]);
const OVC_HOR = K([[-18, '#1a1c21'], [-8, '#202228'], [-3, '#55525a'], [2, '#827d80'], [12, '#aeb3b8'], [35, '#c2c6ca']]);
const OVC_AMB = K([[-18, '#16181e'], [-8, '#1b1d25'], [-2, '#43464f'], [4, '#767e8c'], [15, '#a3adbb'], [35, '#b6c0cd']]);   // round 4 c2: a cool soft light, not flat grey

/* lit windows by use, the share of panes lit at a JST hour */
const WORK = [[0, 0.16], [3, 0.07], [6, 0.1], [8, 0.35], [12, 0.45], [16, 0.55], [17, 0.75], [19, 0.85], [21, 0.72], [23, 0.4], [24, 0.16]];
const HOME = [[0, 0.32], [2, 0.14], [4, 0.07], [5.5, 0.12], [7, 0.32], [9, 0.18], [15, 0.2], [16.5, 0.45], [18, 0.7], [19.5, 0.82], [22, 0.8], [23.5, 0.5], [24, 0.32]];
const SHOP = [[0, 0.35], [2, 0.18], [6, 0.12], [9.5, 0.35], [11, 0.85], [20, 0.95], [22.5, 0.7], [24, 0.35]];

/* round 3: the traffic on the roads by the hour (the share of the cars' pool that drives): thin before dawn, heavy
   at the two rush hours */
const TRAFFIC = [[0, 0.38], [2, 0.18], [3.5, 0.12], [5, 0.25], [6.5, 0.6], [8, 1.0], [9.5, 0.82], [12, 0.72], [16, 0.8], [18, 1.0], [19.5, 0.85], [21, 0.66], [23, 0.5], [24, 0.38]];
export const trafficAt = h => keyed(TRAFFIC, ((h % 24) + 24) % 24);

/** Tokyo's hour (0..24, JST) for a time in ms. */
export const hourJST = ms => ((ms / 3600000 + 9) % 24 + 24) % 24;
/** The globe's fixed-hour sun is set in UTC hours: a JST hour as one. */
export const utcOfJST = h => (((h - 9) % 24) + 24) % 24;

/** The level's light. sun: [east, north, up] unit vector (the globe's); hour: JST; weather: clear | cloud | rain. */
export function lightState(sun, hour, weather = 'clear', out = {}) {
  const el = Math.asin(Math.max(-1, Math.min(1, sun[2]))) / DEG;
  const dawn = hour < 12 ? 1 : 0;
  const over = weather === 'clear' ? 0 : 1, rain = weather === 'rain' ? 1 : 0;
  let zen = keyed(ZEN, el), mid = mix(keyed(MID_DUSK, el), keyed(MID_DAWN, el), dawn), hor = mix(keyed(HOR_DUSK, el), keyed(HOR_DAWN, el), dawn);
  let sunside = mix(keyed(SUNSIDE_DUSK, el), keyed(SUNSIDE_DAWN, el), dawn), amb = keyed(AMB, el);
  let twi = Math.exp(-(((el - 0.5) / 7) ** 2));                   // how much the sun's side differs from the rest
  let sunK = smooth(-1.0, 2.5, el), sunC = keyed(SUN, el);
  let limb = keyed(LIMB, el);
  if (el > -8 && el < 10) limb = mix(limb, sunside, 0.35 * Math.exp(-(((el - 0) / 5) ** 2)));
  // clouds: clear = a few thin high clouds; cloud = a textured deck; rain = darker and lower
  let cloud = over ? (rain ? 0.97 : 0.86) : 0.22,   // round 2: clear = scattered (0.32 read as a broken deck)
      cloudH = rain ? 1800 : over ? 2600 : 9000;
  /* round 2: the clouds lit by the Sun's colour: white-gold by day, orange and pink low (dawn pinker), rose then dark
     blue-grey through the blue hour, faint at night (the shader adds the city's warm light from under them) */
  let cloudLit = mix(keyed(CLOUD_DUSK, el), keyed(CLOUD_DAWN, el), dawn);
  let cloudA = keyed(CLOUD_A, el);
  if (over) {
    const dim = rain ? 0.72 : 1;
    zen = keyed(OVC_ZEN, el).map(v => v * dim); hor = keyed(OVC_HOR, el).map(v => v * dim); mid = mix(zen, hor, 0.5);
    sunside = mix(hor, sunside, 0.12); amb = keyed(OVC_AMB, el).map(v => v * (rain ? 0.82 : 1));
    sunK = 0; twi *= 0.2; limb = mix(hor, limb, 0.3);
    cloudLit = mix(hor, cloudLit, 0.18 * smooth(-6, 4, el));
    cloudA = 0.97;
  }
  const day = smooth(-7, 8, el), dark = 1 - day;
  const lamps = 1 - smooth(-1, 8, over ? el - 3 : el);            // on as the sun goes down (earlier under cloud); prod: on in the golden hour
  out.el = el; out.day = day; out.dark = dark; out.dawn = dawn;
  out.sunK = sunK; out.sunCol = sunC; out.zen = zen; out.mid = mid; out.hor = hor; out.sunside = sunside; out.amb = amb;
  out.twi = twi; out.limb = limb;
  out.cloud = cloud; out.cloudH = cloudH; out.cloudLit = cloudLit; out.cloudA = cloudA;
  out.cityGlow = over ? 1.8 : 1.0;
  // the haze's strength (its colour is the light's own: tokyo-relight.mjs airC)
  out.hazeK = rain ? 2.2 : over ? 1.4 : 1.0;
  out.win = [keyed(WORK, hour), keyed(HOME, hour), keyed(SHOP, hour)];
  out.lamps = lamps;
  out.pools = keyed(POOLS, over ? el - 3 : el);   // round 4 c2: the pools follow the darkness (earlier under cloud, as the lamps)
  out.winVis = keyed(WINVIS, over ? el - 4 : el);
  out.traffic = trafficAt(hour) * (rain ? 0.85 : 1);
  out.wet = rain ? 1 : 0;
  out.glitter = over ? 0 : sunK;
  out.rain = rain; out.over = over;
  out.exposure = 1;
  return out;
}

/** The time of day in words, from the Sun's height at that hour today: the time control's own word and the still's name. */
export function phaseOf(h, date = new Date()) {
  const el = sunElevationJST(h, date), am = h < 12;
  return el > 8 ? 'day' : el > 0 ? (am ? 'dawn' : 'dusk') : el > -9 ? (am ? 'dawn' : 'evening') : 'night';
}
