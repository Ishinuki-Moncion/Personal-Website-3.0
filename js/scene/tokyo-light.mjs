export const WEATHERS = ['clear', 'cloud', 'rain', 'snow'];
const DEG = Math.PI / 180;
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const clamp01 = x => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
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

const TOKYO = { lat: 35.6762, lon: 139.6503 };
export function sunElevationJST(h, date = new Date()) {
  const doy = Math.floor((date.getTime() - Date.UTC(date.getUTCFullYear(), 0, 0)) / 86400000);
  const dec = 23.44 * Math.sin(2 * Math.PI * (doy - 81) / 365.25) * DEG;
  const utc = ((h - 9) % 24 + 24) % 24;
  let sunLon = 180 - utc * 15; sunLon = ((sunLon + 540) % 360) - 180;
  const H = (TOKYO.lon - sunLon) * DEG, p = TOKYO.lat * DEG;
  return Math.asin(Math.sin(p) * Math.sin(dec) + Math.cos(p) * Math.cos(dec) * Math.cos(H)) / DEG;
}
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
export const NAMED = { dawn: [3, true], dusk: [3, false], evening: [-6, false], blue: [-6, false], morning: [-6, true] };
export function parseLook(query, date = new Date()) {
  const raw = query.get('time');
  let time = null;
  if (raw && NAMED[raw]) time = timeAtElevation(NAMED[raw][0], NAMED[raw][1], date);
  else if (raw != null && raw !== '' && Number.isFinite(Number(raw))) time = ((Number(raw) % 24) + 24) % 24;
  const w = query.get('weather'), b = query.get('bend');
  return { time, named: raw && NAMED[raw] ? raw : null, weather: WEATHERS.includes(w) ? w : 'clear', bend: BENDS[b] != null ? b : BEND };
}
const CLOUD_DUSK = K([[-14, '#9a8088'], [-9, '#7a7088'], [-6, '#4a4f72'], [-3, '#8c6a80'], [0, '#e09a80'], [3, '#efb690'], [8, '#fbdcb6'], [16, '#fff1d8'], [30, '#fbf8f1']]);
const CLOUD_DAWN = K([[-14, '#9a8088'], [-9, '#7a708a'], [-6, '#5a6088'], [-3, '#a08aa6'], [0, '#e2bcc2'], [3, '#f4d8d2'], [8, '#fdeedd'], [16, '#fff6e8'], [30, '#fbf8f1']]);
const CLOUD_A = K([[-14, 0.75], [-6, 0.55], [-2, 0.60], [4, 0.62], [9, 0.70], [20, 0.80]]);
export const CLOUD_NONE = 0.86, BANDS_AZ = 62;
const cells = (along, across, az = 90) => { const s = Math.sin(az * DEG), c = Math.cos(az * DEG); return [s / along, -c / across, c / along, s / across]; };
export function cloudsAt(el, over = 0) {
  if (over) return { m: cells(4200, 4200), soft: 0.34, lean: 620, top: [2, 3] };
  if (el >= 10.8) return { m: cells(1900, 1900), th: CLOUD_NONE + (0.505 - CLOUD_NONE) * smooth(12, 20, el), soft: 0.17, lean: 620, top: [2, 3] };
  return { m: cells(30000, 5600, BANDS_AZ), th: CLOUD_NONE + (0.46 - CLOUD_NONE) * (1 - smooth(6, 10, el)) * smooth(-9, -2, el), soft: 0.30, lean: 1700, top: [0.16, 0.42] };
}
export const BENDS = { gentle: 60000, none: 0 };
export const BEND = 'gentle';

const ZEN_DUSK = K([[-18, '#03050c'], [-10, '#08112c'], [-6, '#12286a'], [-3, '#29407c'], [0, '#3d4f78'], [4, '#4d6084'], [10, '#4a70a8'], [17, '#3e6cb8'], [25, '#3a6cc0'], [40, '#2f66bf']]);
const ZEN_DAWN = K([[-18, '#03050c'], [-10, '#08112c'], [-6, '#142b68'], [-3, '#314f86'], [0, '#5b7ba6'], [4, '#7c9bc0'], [10, '#6890c4'], [17, '#4674bf'], [25, '#3a6cc0'], [40, '#2f66bf']]);
const MID_DUSK = K([[-18, '#060a18'], [-10, '#0f1a40'], [-6, '#243d86'], [-3, '#53609a'], [0, '#b89aa0'], [3, '#c9a9a6'], [8, '#bcc4cc'], [20, '#9cbde0'], [40, '#94b8e4']]);
const MID_DAWN = K([[-18, '#060a18'], [-10, '#101b42'], [-6, '#2b3f88'], [-3, '#8a86ae'], [0, '#cdb4c4'], [3, '#dcc6cd'], [8, '#c9d5de'], [20, '#9cbde0'], [40, '#94b8e4']]);
const HOR_DUSK = K([[-18, '#0a0f22'], [-10, '#1b2450'], [-6, '#3a4a8e'], [-3, '#8a6a8a'], [0, '#e8a07a'], [3, '#f2c79a'], [8, '#f0dcc0'], [20, '#d6e0ea'], [40, '#cfdcea']]);
const HOR_DAWN = K([[-18, '#0a0f22'], [-10, '#1d2753'], [-6, '#44538f'], [-3, '#8d8bac'], [0, '#c3bccb'], [3, '#d3d2da'], [8, '#dde2e6'], [20, '#d6e0ea'], [40, '#cfdcea']]);
const SUNSIDE_DUSK = K([[-12, '#1b2450'], [-8, '#6a4a6a'], [-5, '#c8704a'], [-2, '#ff7a3a'], [1, '#ff8c3a'], [4, '#ffab55'], [8, '#ffd59a'], [20, '#e6e8ea']]);
const SUNSIDE_DAWN = K([[-12, '#1d2753'], [-8, '#6f5f8a'], [-5, '#c08a9c'], [-2, '#eeaaa4'], [1, '#fbc6b0'], [4, '#fddcc4'], [8, '#fdead2'], [20, '#e6e8ea']]);
const SUN_DUSK = K([[-1, '#ff5a1e'], [1, '#ff7c30'], [4, '#ff9838'], [8, '#ffaa4e'], [12, '#ffc678'], [18, '#ffe4bc'], [30, '#fff3e2']]);
const SUN_DAWN = K([[-1, '#ff9a80'], [1, '#ffb294'], [4, '#ffcda8'], [8, '#ffdcb8'], [12, '#ffe6ca'], [18, '#ffeed8'], [30, '#fff3e2']]);
const AMB_DUSK = K([[-18, '#141a2c'], [-10, '#1c2444'], [-6, '#2a3a74'], [-2, '#454f88'], [2, '#5c6596'], [6, '#727fae'], [10, '#8f9cc2'], [20, '#a9b6cf'], [40, '#b4c0d6']]);
const AMB_DAWN = K([[-18, '#141a2c'], [-10, '#1c2444'], [-6, '#2c3f76'], [-2, '#4c5f94'], [2, '#6c81a8'], [6, '#8295b8'], [10, '#949fc4'], [20, '#a9b6cf'], [40, '#b4c0d6']]);
const WINVIS = [[-6, 1.0], [-1, 0.9], [2, 0.72], [5, 0.5], [9, 0.24], [16, 0.12]];
const POOLS = [[-16, 1.0], [-12, 0.92], [-8, 0.62], [-5, 0.32], [-2, 0.12], [3, 0.03], [6, 0.0]];
const LIMB = K([[-18, '#2f8f9a'], [-8, '#3a7fb8'], [-3, '#8aa6d8'], [2, '#cfe0f4'], [20, '#e2eefc']]);
const OVC_ZEN = K([[-18, '#0b0c10'], [-8, '#111319'], [-3, '#3a3b46'], [2, '#62666f'], [12, '#8e96a1'], [35, '#a1a9b3']]);
const OVC_HOR = K([[-18, '#1a1c21'], [-8, '#202228'], [-3, '#55525a'], [2, '#827d80'], [12, '#aeb3b8'], [35, '#c2c6ca']]);
const OVC_AMB = K([[-18, '#16181e'], [-8, '#1b1d25'], [-2, '#43464f'], [4, '#767e8c'], [15, '#a3adbb'], [35, '#b6c0cd']]);

const WORK = [[0, 0.16], [3, 0.07], [6, 0.1], [8, 0.35], [12, 0.45], [16, 0.55], [17, 0.75], [19, 0.85], [21, 0.72], [23, 0.4], [24, 0.16]];
const HOME = [[0, 0.32], [2, 0.14], [4, 0.07], [5.5, 0.12], [7, 0.32], [9, 0.18], [15, 0.2], [16.5, 0.45], [18, 0.7], [19.5, 0.82], [22, 0.8], [23.5, 0.5], [24, 0.32]];
const SHOP = [[0, 0.35], [2, 0.18], [6, 0.12], [9.5, 0.35], [11, 0.85], [20, 0.95], [22.5, 0.7], [24, 0.35]];

const TRAFFIC = [[0, 0.38], [2, 0.18], [3.5, 0.12], [5, 0.25], [6.5, 0.6], [8, 1.0], [9.5, 0.82], [12, 0.72], [16, 0.8], [18, 1.0], [19.5, 0.85], [21, 0.66], [23, 0.5], [24, 0.38]];
export const trafficAt = h => keyed(TRAFFIC, ((h % 24) + 24) % 24);

export const hourJST = ms => ((ms / 3600000 + 9) % 24 + 24) % 24;
export const utcOfJST = h => (((h - 9) % 24) + 24) % 24;

export function lightState(sun, hour, weather = 'clear', out = {}) {
  const el = Math.asin(Math.max(-1, Math.min(1, sun[2]))) / DEG;
  const dawn = hour < 12 ? 1 : 0;
  const over = weather === 'clear' ? 0 : 1, rain = weather === 'rain' ? 1 : 0;
  let zen = keyed(dawn ? ZEN_DAWN : ZEN_DUSK, el), mid = mix(keyed(MID_DUSK, el), keyed(MID_DAWN, el), dawn), hor = mix(keyed(HOR_DUSK, el), keyed(HOR_DAWN, el), dawn);
  let sunside = mix(keyed(SUNSIDE_DUSK, el), keyed(SUNSIDE_DAWN, el), dawn), amb = keyed(dawn ? AMB_DAWN : AMB_DUSK, el);
  let twi = Math.exp(-(((el - 0.5) / 7) ** 2));
  let sunK = smooth(-1.0, 2.5, el), sunC = keyed(dawn ? SUN_DAWN : SUN_DUSK, el);
  let limb = keyed(LIMB, el);
  if (el > -8 && el < 10) limb = mix(limb, sunside, 0.35 * Math.exp(-(((el - 0) / 5) ** 2)));
  let cloud = over ? (rain ? 0.97 : 0.86) : 0.22,
      cloudH = rain ? 1800 : over ? 2600 : 9000;
  let cloudLit = mix(keyed(CLOUD_DUSK, el), keyed(CLOUD_DAWN, el), dawn);
  let cloudA = keyed(CLOUD_A, el);
  const form = cloudsAt(el, over);
  if (over) {
    const dim = rain ? 0.72 : 1;
    zen = keyed(OVC_ZEN, el).map(v => v * dim); hor = keyed(OVC_HOR, el).map(v => v * dim); mid = mix(zen, hor, 0.5);
    sunside = mix(hor, sunside, 0.12); amb = keyed(OVC_AMB, el).map(v => v * (rain ? 0.82 : 1));
    sunK = 0; twi *= 0.2; limb = mix(hor, limb, 0.3);
    cloudLit = mix(hor, cloudLit, 0.18 * smooth(-6, 4, el));
    cloudA = 0.97;
  }
  const day = smooth(-7, 8, el), dark = 1 - day;
  const lamps = 1 - (dawn && !over ? smooth(-5, 2, el) : smooth(-1, 8, over ? el - 3 : el));
  out.el = el; out.day = day; out.dark = dark; out.dawn = dawn;
  out.sunK = sunK; out.sunCol = sunC; out.zen = zen; out.mid = mid; out.hor = hor; out.sunside = sunside; out.amb = amb;
  out.twi = twi; out.limb = limb;
  out.cloud = cloud; out.cloudH = cloudH; out.cloudLit = cloudLit; out.cloudA = cloudA;
  out.cloudTh = over ? 0.58 - 0.34 * cloud : form.th; out.cloudForm = form;
  out.cityGlow = over ? 1.8 : 1.0;
  out.hazeK = rain ? 2.2 : weather === 'snow' ? 1.9 : over ? 1.4 : 1.0 + 0.30 * dawn * twi;
  out.win = [keyed(WORK, hour), keyed(HOME, hour), keyed(SHOP, hour)];
  out.lamps = lamps;
  out.pools = keyed(POOLS, over ? el - 3 : el);
  out.winVis = keyed(WINVIS, over ? el - 4 : el);
  out.traffic = trafficAt(hour) * (rain ? 0.85 : weather === 'snow' ? 0.6 : 1);
  out.wet = rain ? 1 : 0;
  out.glitter = over ? 0 : sunK;
  out.rain = rain; out.over = over;
  out.exposure = 1;
  return out;
}

export function phaseOf(h, date = new Date()) {
  const el = sunElevationJST(h, date), am = h < 12;
  return el > 8 ? 'day' : el > 0 ? (am ? 'dawn' : 'dusk') : el > -9 ? (am ? 'dawn' : 'evening') : 'night';
}
