import * as THREE from 'three';
import { classifyTier, standsStill, profileOf, floorDemotion, TIER_PROBE_KEY } from '../quality-policy.mjs?v=8';
import { composition, pixelRatioFor, readHeroAnchors, PIXEL_BUDGET, PIXEL_BUDGET_SHARP, STAGE } from './layout.mjs?v=5';
import { createGlobe, INTRO_S, GLSL_GLOBE } from './globe.mjs?v=13';
import { createStars } from './stars.mjs?v=8';
import { createWeather, LIGHTS, MPAD } from './weather.mjs?v=9';
import { LOOK } from './look.mjs?v=4';
import { readShore, shoreAt, LEAVING } from './shore.mjs?v=2';
import { createEye } from './eye.mjs?v=13';
import { createStory, SECTIONS, LEAVE_E, LEVELS, lowWait } from './story.mjs?v=16';
import { wordsAt } from './air.mjs?v=2';
import { createOverlay, besideTokyo, carriesTokyo } from './overlay.mjs?v=7';
import { PHOTO_PLACES, latLonToXYZ } from './data/places.mjs?v=2';
import { sunSubpoint } from './sky-math.mjs?v=1';
import { spring, springStep, springLand, springSet } from './spring.mjs?v=1';
import { visitorOf } from './data/zones.mjs?v=1';

const scriptStart = performance.now();

const LADDER = ['resolution', 'glow', 'dots', 'clouds', 'rain'];
const PROFILES = {
  high: { candidates: 60000, restStars: 2564, ripples: 120, dprCap: 2, beam: true, detail: 'desktop', glow: 'desktop', ladder: LADDER, sharp: true },
  'mobile-rich': { candidates: 22000, restStars: 632, ripples: 56, dprCap: 1.5, beam: true, detail: 'phone', glow: 'phone', ladder: LADDER },
  lite: { candidates: 12000, restStars: 0, ripples: 40, dprCap: 1, beam: false, detail: null, glow: null, ladder: ['rain'] },
};
const GOV = { dprK: 0.75, dprMin: 0.75, glowEvery: 2, dots: 0.65, rain: 0.5 };
const FOOT_DIM = 0.3;
const ARRIVED_KEY = 'scene.next.arrived';
const RING_IN = 0.45;
const RING_OUT = 3;
const HOLD = 0.5;
const RIM = 0.8;
const FOLLOW_YAW = 10.5;
const FOLLOW_PITCH = 7.5;
const FOLLOW_W = 5;
const FOLLOW_EPS = 1e-4;
const FOLLOW_BLEND_S = 0.6;

export function mountScene({ probe = null } = {}) {
  const mount = document.getElementById('scene-root');
  if (!mount) throw new Error('#scene-root is missing');
  const query = new URLSearchParams(location.search);
  const sceneDebug = query.get('sceneDebug') === '1';
  const MOTION_KEY = 'scene.motion';
  let motionAsk = null;
  try { motionAsk = sessionStorage.getItem(MOTION_KEY); } catch {  }
  const mqReduce = matchMedia('(prefers-reduced-motion: reduce)');
  const systemReduced = mqReduce.matches;
  const reduced = systemReduced && motionAsk !== 'play';
  const coarse = matchMedia('(hover: none), (pointer: coarse)').matches;
  const small = matchMedia('(max-width: 760px)').matches;
  const canvas = document.createElement('canvas'); canvas.style.display = 'block'; canvas.style.visibility = 'hidden';
  const software = !canvas.getContext('webgl2', { alpha: true, depth: true, stencil: false, antialias: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true });
  const device = { coarse, small, software, forced: query.get('tier') };
  const tier = classifyTier({
    reduced, ...device,
    probeTier: probe?.tier, probeReason: probe?.reason, probeDemoted: probe?.demoted === true,
    score: Number.isFinite(probe?.score) ? probe.score : null,
  });
  const still = standsStill({ tier, ...device, play: motionAsk === 'play' });
  const profile = PROFILES[profileOf({ tier, ...device })];
  let tokyoLook;
  {
      const raw = query.get('time'), t = Number(raw), w = query.get('weather'), b = sceneDebug ? query.get('bend') : null;
      const NAMED = { dawn: [3, true], dusk: [3, false], evening: [-6, false] };
      let time = raw != null && raw !== '' && Number.isFinite(t) ? ((t % 24) + 24) % 24 : null;
      if (NAMED[raw]) {
        const now = new Date(), doy = Math.floor((now.getTime() - Date.UTC(now.getUTCFullYear(), 0, 0)) / 86400000), R = Math.PI / 180;
        const dec = 23.44 * Math.sin(2 * Math.PI * (doy - 81) / 365.25) * R, lat = 35.6762 * R;
        const elev = h => { let sl = 180 - (((h - 9) % 24 + 24) % 24) * 15; sl = ((sl + 540) % 360) - 180; return Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos((139.6503 - sl) * R)) / R; };
        let bd = Infinity;
        for (let i = 0; i <= 2400; i++) { const h = i / 100; if (NAMED[raw][1] ? h > 12 : h < 12) continue; const d = Math.abs(elev(h) - NAMED[raw][0]); if (d < bd) { bd = d; time = h; } }
      }
      tokyoLook = { time, named: NAMED[raw] ? raw : null, weather: ['clear', 'cloud', 'rain', 'snow'].includes(w) ? w : 'clear', bend: ['gentle', 'none'].includes(b) ? b : 'gentle', day: sceneDebug ? query.get('day') : null, date: sceneDebug ? query.get('date') : null, moonDay: sceneDebug ? query.get('moon') ?? (query.get('day') === 'plain' ? 'off' : query.get('date')) : null, moonAt: sceneDebug ? query.get('moonAt')?.split(',').map(Number) : null };
  }
  const sunHour = tokyoLook.time != null ? (((tokyoLook.time - 9) % 24) + 24) % 24
    : sceneDebug && query.has('sun') && Number.isFinite(Number(query.get('sun'))) ? Number(query.get('sun')) : null;
  let tour = null;
  let pins = null;
  const placeAsked = ['tower', 'shinjuku', 'shibuya', 'ginza', 'station', 'bridge', 'fuji', 'city', 'bay'].includes(query.get('place')) ? query.get('place') : null; let placeGone = !placeAsked;
  let timeUI = null, liveSunT = 1e9, sunHeld = tokyoLook.time == null && sunHour != null;
  const pinnedSun = { time: NaN, until: 0, v: [0, 0, 0] };
  function pinSun(dt) {
    if (!timeUI || sunHeld) return;
    let lat, lon;
    if (tokyoLook.time != null) {
      liveSunT = 1e9;
      const now = Date.now();
      if (tokyoLook.time !== pinnedSun.time || now >= pinnedSun.until) {
        const h = (((tokyoLook.time - 9) % 24) + 24) % 24, today = new Date(now);
        const doy = Math.floor((now - Date.UTC(today.getUTCFullYear(), 0, 0)) / 86400000);
        lat = 23.44 * Math.sin(2 * Math.PI * (doy - 81) / 365.25);
        lon = 180 - (h * 60) / 4; lon = ((lon + 540) % 360) - 180;
        pinnedSun.v = latLonToXYZ(lat, lon); pinnedSun.time = tokyoLook.time;
        pinnedSun.until = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + 1);
      }
      globe.putSun(pinnedSun.v);
      return;
    } else {
      if ((liveSunT += dt) < 30) return;
      liveSunT = 0;
      ({ lat, lon } = sunSubpoint(Date.now()));
    }
    globe.putSun(latLonToXYZ(lat, lon));
  }

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: true, stencil: false, powerPreference: 'high-performance' });
  renderer.setClearColor(new THREE.Color('#05060a'), 1);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.info.autoReset = true;
  renderer.debug.checkShaderErrors = sceneDebug;
  const softGL = (() => {
    try {
      const gl = renderer.getContext(), SOFT = /swiftshader|llvmpipe|softpipe|software|basic render/i;
      let name = String(gl.getParameter(gl.RENDERER) || '');
      if (/^webkit webgl$/i.test(name)) { const x = gl.getExtension('WEBGL_debug_renderer_info'); if (x) name = String(gl.getParameter(x.UNMASKED_RENDERER_WEBGL) || ''); }
      return SOFT.test(name);
    } catch { return false; }
  })();

  const visitor = visitorOf(Intl.DateTimeFormat().resolvedOptions().timeZone);
  const globe = createGlobe({ candidates: profile.candidates, sunHour, footDim: profile.detail ? FOOT_DIM : 0, from: visitor });
  const stars = createStars({
    restCount: profile.restStars,
    earth: globe.earth, camera: globe.camera, uReveal: globe.U.uReveal,
    rest: globe.hero(),
  });
  const weather = createWeather({ ripples: profile.ripples, beam: profile.beam, still });
  const light = 'c';
  weather.setLight(light);
  const CLOUDS_KEY = 'scene.clouds';
  let cloudsOff = query.get('clouds') === '0';
  try {
    const asked = query.get('clouds');
    if (asked === '0' || asked === '1') sessionStorage.setItem(CLOUDS_KEY, asked);
    cloudsOff = sessionStorage.getItem(CLOUDS_KEY) === '0';
  } catch {  }
  const cloudsAgeIgnore = sceneDebug && query.get('cloudsAge') === 'ignore';
  let clouds = null;
  const cloudState = { state: 'off', t: null, ageH: null };
  const AURORA_KEY = 'scene.aurora';
  let auroraOff = query.get('aurora') !== '1';
  try {
    const asked = query.get('aurora');
    if (asked === '0' || asked === '1') sessionStorage.setItem(AURORA_KEY, asked);
    auroraOff = sessionStorage.getItem(AURORA_KEY) !== '1';
  } catch {  }
  let aurora = null;
  const auroraState = { state: 'off' };
  const GLOW_KEY = 'scene.glow', GLOW_DEFAULT = true, GLOW_IN_S = 0.8;
  let glowWanted = query.get('glow') === '1' || (GLOW_DEFAULT && query.get('glow') !== '0');
  try {
    const asked = query.get('glow');
    if (asked === '0' || asked === '1') sessionStorage.setItem(GLOW_KEY, asked);
    const kept = sessionStorage.getItem(GLOW_KEY);
    glowWanted = kept === '1' || (GLOW_DEFAULT && kept !== '0');
  } catch {  }
  let glow = null, glowK = 0;
  const glowState = { state: 'off' };
  const GOVERN_KEY = 'scene.govern';
  let governWanted = sceneDebug ? query.get('govern') === '1' : query.get('govern') !== '0';
  try {
    const asked = query.get('govern');
    if (asked === '0' || asked === '1') sessionStorage.setItem(GOVERN_KEY, asked);
    const kept = sessionStorage.getItem(GOVERN_KEY);
    governWanted = sceneDebug ? kept === '1' : kept !== '0';
  } catch {  }
  let govPlain = false;
  let governor = null, govLevel = 0, govFed = false, govDprK = 1, govCloudsOff = false;
  const ladder = still ? [] : profile.ladder;
  const SHARP_KEY = 'scene.sharp';
  let sharpAsk = query.get('sharp');
  try {
    if (sharpAsk === '0' || sharpAsk === '1' || sharpAsk === 'earn') sessionStorage.setItem(SHARP_KEY, sharpAsk);
    sharpAsk = sessionStorage.getItem(SHARP_KEY);
  } catch {  }
  if (sharpAsk !== '0' && sharpAsk !== '1' && sharpAsk !== 'earn') sharpAsk = null;
  const sharpDefault = sharpAsk === null;
  const sharpUp = !still && profile.sharp && (sharpAsk === 'earn' || sharpAsk === '1' || sharpDefault) ? 1 : 0;
  let sharpNow = Boolean(profile.sharp) && sharpAsk === '1';
  if (sharpNow) govLevel = -sharpUp;
  let sharpLive = sharpNow, sharpVeto = false, sharpWin = { t0: 0, n: 0, slow: 0 }, sharpLiveAt = 0;
  const sharpWanted = () => sharpNow && !sharpVeto && (!sharpDefault || story.viewLevel() === 'tokyo');
  function applyGovernor(level) {
    govLevel = level;
    const taken = name => { const i = ladder.indexOf(name); return i >= 0 && level > i; };
    const sharp = sharpUp === 1 && level < 0;
    if (sharp !== sharpNow) { sharpNow = sharp; needsRatio = true; }
    const dprK = taken('resolution') ? GOV.dprK : 1;
    if (dprK !== govDprK) { govDprK = dprK; needsRatio = true; }
    glow?.setEvery(taken('glow') ? GOV.glowEvery : 1);
    govPlain = taken('glow'); film?.setPlain(govPlain); city?.setPlain(govPlain); mirror?.setEvery(govPlain ? 4 : 2);
    globe.setDensity(taken('dots') ? GOV.dots : 1);
    govCloudsOff = taken('clouds'); clouds?.setOn(!govCloudsOff);
    weather.setDensity(taken('rain') ? GOV.rain : 1);
  }
  function wordsBeside(to = comp.cx - comp.r) {
    const out = [], range = document.createRange();
    for (const end of document.querySelectorAll('#home, #contact')) for (let walk = document.createTreeWalker(end, 4), t = walk.nextNode(); t; t = walk.nextNode()) {
      if (!t.nodeValue.trim() || t.parentElement.closest('.sr-only, .scene-levels, .scene-targets, .place, h1')) continue;
      range.selectNodeContents(t); for (const b of range.getClientRects()) if (b.width > 1 && b.left < to) out.push([b.left, b.top + scrollY, b.right, b.bottom + scrollY]);
    }
    const name = document.querySelector('.hero h1')?.getBoundingClientRect(); for (const l of document.querySelectorAll('.hero h1 .line')) { const b = l.getBoundingClientRect(); out.push([b.left, Math.max(b.top, name.top) + scrollY, b.right, Math.min(b.bottom, name.bottom) + scrollY]); }
    return out;
  }
  const eye = createEye({ globe, detail: Boolean(profile.detail), words: wordsBeside, scrolled: () => scrollY });
  globe.root.add(eye.mesh);
  const when = () => globe.when(tokyoLook.time);
  const tokyoClock = () => new Date(when()).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tokyo' });
  const eyeWords = () => (globe.tokyoIsNight() ? 'Night over Tokyo' : 'Day over Tokyo');
  const statusLine = document.querySelector('.sys-online');
  let statusNight = null;
  const scene = new THREE.Scene();
  const [backdrop, ...rain] = weather.meshes;
  scene.add(backdrop, stars.mesh, stars.water, globe.root, ...rain);

  let drawA = 1, japanA = 0, tokyoA = 0, globeA = 1;
  let shore = { hero: null, close: null }, shoreFrom = 0, shoreK = 1;
  let airRoom = { hero: null, close: null };
  const stage = { k: 1, y: 0, zone: [0, 0], bands: new Float64Array(0), n: 0, moving: [], measures: 0 };
  let losses = 0;
  const mapS = { state: 'waiting', requestedAt: null, landedAt: null, buildMs: null, why: null, plate: 'off', plateFile: null, plateMs: null };
  const cityS = { state: profile.detail ? 'waiting' : 'off', requestedAt: null, landedAt: null, buildMs: null, why: null };
  let map = null, city = null;
  let film = null, tokyoStill = null;
  let mirror = null, mirrorK = 0;
  const stillS = { state: 'waiting', name: null };
  let compiling = null;
  let worldCoast = null;
  const coastWorld = CW => (worldCoast ??= CW.decodeCoastWorld());
  const LAND_IN_S = 0.4; let cityIn = 0;
  const inK = (there, k) => (!there ? 0 : still || paused ? 1 : k * k * (3 - 2 * k));
  let cityUp = false;
  function applyDraw() {
    if (city && !cityUp) cityUp = warmed() && (!placeAsked || cityS.tour === 'failed' || (tour && !tour.opens()));
    const landed = map ? map.landed() : 0, up = tokyoStill ? 1 : inK(cityUp, cityIn);
    globeA = Math.min(1, drawA + japanA * (1 - landed) + tokyoA * (1 - up));
    globe.setFade(globeA * stage.k); eye.setFade(globeA * stage.k);
    if (map) map.setFade(japanA * stage.k);
    if (city) { const a = tokyoA * stage.k * up; city.setFade(a); film.setFade(a); }
    if (tokyoStill) tokyoStill.setFade(tokyoA * stage.k);
    globe.setStandIn(Math.max(map ? japanA * stage.k : 0, tokyoA * stage.k * up));
  }
  const mapFade = () => (map ? map.fade() : 0);
  const settleLevel = () => {
    if (!paused) return;
    if (map && story.viewLevel() === 'japan') map.finish();
    if (city && story.viewLevel() === 'tokyo') city.finish();
  };
  const drawSets = {
    globe: { set(a) { drawA = a; applyDraw(); } },
    japan: { set(a) { japanA = a; applyDraw(); } },
    tokyo: { set(a) { tokyoA = a; applyDraw(); } },
  };
  const DIVE = { sEnd: 4000, plain: [170000, 380000], cityIn: [140000, 50000], mapOut: [5200, 4600], plainOut: [7500, 4600], mask: [6200, 9900], join: [1500000, 40000], hRatio: 1.2, zEnd: 0.7, s3: 0.6, zCap: 9, accel: 0.35, decel: 0.25, v0: 0.3, fogT: 3000, ink: [1.1, 1.8], held: 0.28, tones: 0.35, cityInNight: [30000, 9000] };
  const R_E = 6371000, DIVE_C = { x: -260, y: 440 }, DIVE_MX = 90429.47367026923, DIVE_MY = 110950;
  const DIVE_LL = { lat: 35.66 + DIVE_C.y / DIVE_MY, lon: 139.77 + DIVE_C.x / DIVE_MX };
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const diveRamp = u => {
    const a = DIVE.accel, b = DIVE.decel, w0 = DIVE.v0, v = 1 / (1 - a / 2 - b / 2 + w0 * a / 2);
    u = Math.min(1, Math.max(0, u));
    if (u < a) return v * (w0 * u + (1 - w0) * u * u / (2 * a));
    const at = v * (w0 * a + (1 - w0) * a / 2);
    return u > 1 - b ? 1 - v * (1 - u) * (1 - u) / (2 * b) : at + v * (u - a);
  };
  const diveM0 = () => { const L = globe.layout, ndcR = L.r / (L.h / 2), d0 = 1 / Math.sin(Math.atan(ndcR * Math.tan(11 * Math.PI / 180))); return Math.sqrt((d0 + 1) / (d0 - 1)); };
  let diveFollowZ = null, diveLast = null;
  const tellMap = () => { const to = story.viewLevel() === 'japan'; map?.setHere(to, to && !story.moving(), story.viewLevel() === 'tokyo'); };
  const japanNow = sceneDebug && query.get('date') ? () => Date.parse(`${query.get('date')}T12:00+09:00`) : () => Date.now();
  let year = null; const hangYear = () => { if (year && controls && !year.button.parentNode) controls.group.append(year.button); };
  async function loadYear() { if (!profile.detail || year) return; try { const Y = await import('./japan-year.mjs?v=1'); year = Y.createYear({ set: u => map?.setYear(u), now: japanNow, still: () => still || paused, redraw, onEnd: lightRing }); hangYear(); redraw(); } catch {  } }
  const PLAIN_WAIT = 700, LOW_WAIT = sceneDebug && query.has('lowWait') ? Number(query.get('lowWait')) : 600, lowDone = lowWait(LOW_WAIT);
  const MAP_WAIT = 1500, mapComing = () => mapS.state !== 'failed' && (cityS.state !== 'landed' || performance.now() - cityS.landedAt < MAP_WAIT);
  let plain = null, plainAt = -Infinity, tonesAt = -Infinity; const plainS = { state: 'waiting', made: null };
  const diveOff = () => { map?.setDive(null); city?.setDive(null); plain?.set(); tonesAt = -Infinity; diveFollowZ = null; };
  const diveCtl = {
    here: () => Boolean(map),
    enabled: () => !still && !paused && Boolean(profile.detail) && (Boolean(map) || mapComing()) && cityS.state !== 'failed' && cityS.state !== 'off',
    ready: (fromEarth = false) => Boolean(city) && cityS.state === 'landed' && warmed() && (plainS.state !== 'loading' || performance.now() - cityS.landedAt > PLAIN_WAIT)
      && (!fromEarth || lowDone(city.parts().b.state, performance.now())),
    apply(tau, base) {
      if (tau <= 0 || tau >= 1 || !map) { diveOff(); diveLast = { tau }; return tau >= 1 ? { map: 0, city: 1 } : { map: 1, city: 0 }; }
      const k0 = diveM0(), Lj = Math.log(LEVELS.japan.zoom * k0), Lb = base.lz + Math.log(k0), Le = Math.log(R_E / DIVE.sEnd);
      const L = Lb + (Le - Lb) * diveRamp(tau / DIVE.zEnd);
      const sigma = Math.exp(-L), s = sigma * R_E;
      const pc = globe.poseFor(DIVE_LL.lat, DIVE_LL.lon, base.spin);
      const kc = Math.min(1, (sigma * Math.exp(Lb)) ** 2);
      const spin = pc.spin + (base.spin - pc.spin) * kc, tilt = pc.tilt + (base.tilt - pc.tilt) * kc;
      const mapK = 1 - sm(Math.log(R_E / DIVE.mapOut[0]), Math.log(R_E / DIVE.mapOut[1]), L);
      const plainK = 1 - sm(Math.log(R_E / DIVE.plainOut[0]), Math.log(R_E / DIVE.plainOut[1]), L);
      diveFollowZ = 1 / (k0 * sigma);
      let amber = 0;
      if (mapK > 0) {
        globe.setPose(spin, tilt);
        globe.setZoom(Math.min(DIVE.zCap, diveFollowZ));
        const h = 2 * sigma * sigma / (1 - sigma * sigma);
        const tones = city ? city.diveTones() : null; amber = tones?.amber ?? 0;
        if (!tones) tonesAt = Infinity; else if (tonesAt === Infinity) tonesAt = clock;
        const tonesIn = tones ? sm(0, DIVE.tones, clock - tonesAt) : 0;
        const join = tones ? { k: 0.95 * tonesIn * sm(Math.log(R_E / DIVE.join[0]), Math.log(R_E / DIVE.join[1]), L), land: tones.land, sea: tones.sea, air: tones.air, sun: tones.sun } : null;
        map.setDive({ h, tanL: 1 / Math.sqrt(h * (2 + h)), ink: 1 - sm(Lj + Math.log(DIVE.ink[0]), Lj + Math.log(DIVE.ink[1]), L), ortho: sm(Lj + Math.log(1.05), Lj + Math.log(3), L), join });
        plain?.set({ x: -((spin - pc.spin) * 180 / Math.PI) * DIVE_MX, y: ((tilt - pc.tilt) * 180 / Math.PI) * DIVE_MY, s, tones, k: plainK * stage.k * (1 - sm(Math.log(DIVE.plain[0]), Math.log(DIVE.plain[1]), Math.log(s))) * Math.min(tonesIn, sm(0, DIVE.tones, clock - plainAt)) });
      } else { map.setDive(null); plain?.set(); }
      let cityK = 0;
      if (city) {
        const inAt = i => Math.log(R_E / DIVE.cityIn[i]) + amber * Math.log(DIVE.cityIn[i] / DIVE.cityInNight[i]);
        cityK = sm(inAt(0), inAt(1), L);
        if (city.progress() < 1) city.finish();
        const B = city.diveBase(), kE = 1 / (2 * R_E);
        const tx = DIVE_C.x - ((spin - pc.spin) * 180 / Math.PI) * DIVE_MX, ty = DIVE_C.y + ((tilt - pc.tilt) * 180 / Math.PI) * DIVE_MY;
        const H = DIVE.hRatio * s, k2 = H / (4 * s * s);
        const q = Math.min(1, Math.max(0, (tau - DIVE.s3) / (1 - DIVE.s3))), e = q * q * (3 - 2 * q);
        const lerp = (a, b) => a + (b - a) * e, loglerp = (a, b) => Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * e);
        const hd = ((B.heading + 180) % 360 + 360) % 360 - 180;
        const kT = loglerp(k2, B.bendK + kE), grow = Math.exp(9 * q * q);
        city.setDive({
          tilt: lerp(0, B.tilt), heading: lerp(0, hd), dist: loglerp(H, B.dist), raise: lerp(0, B.raise || 0), half: lerp(Math.atan(1 / DIVE.hRatio) * 180 / Math.PI, B.half), lens: B.lens * sm(0.12, 1, q),
          target: [lerp(tx, B.target[0]), lerp(ty, B.target[1])], bendK: kT - kE,
          mask: [DIVE_C.x, DIVE_C.y, DIVE.mask[0] * grow, DIVE.mask[1] * grow], fogT: DIVE.fogT * Math.exp(12 * q * q),
          roofK: 1 - sm(0.55, 0.98, q), open: plain ? plainK : 0, ball: 1 - sm(0, 0.55, q), follow: sm(0.6, 1, q), labels: sm(0.8, 1, q), lineK: sm(Math.log(R_E / 14000), Math.log(R_E / 5000), L),
        });
      }
      diveLast = { tau: +tau.toFixed(4), s: Math.round(s), zoom: +diveFollowZ.toFixed(2), map: +mapK.toFixed(3), city: +cityK.toFixed(3) };
      return { map: mapK, city: cityK };
    },
  };
  let controls = null;
  const arrivals = [];
  const inRing = (x, y) => [(x - disc.cx) / disc.r, (disc.cy - y) / disc.r];
  let handOn = false;
  const hand = {
    on: () => Boolean(city) && story.viewLevel() === 'tokyo' && !story.diving() && city.fade() > 0.99,
    drag(dx, dy, x, y) { if (!handOn) { city.grab(...inRing(x - dx, y - dy)); handOn = true; } city.drag(...inRing(x, y)); },
    push(dx, dy) { city.push(dx / disc.r, -dy / disc.r); },
    look(x, y) { city.look(...inRing(x, y)); },
    letGo() { if (handOn) { handOn = false; city?.letGo(); } },
  };
  const pickAt = (x, y) => { const g = hand.on() ? city.pick(...inRing(x, y)) : globe.pick(x, y); return g ? { lat: g.lat, lon: g.lon, x, y } : null; };
  const story = createStory({
    globe, eye, drawSets, still, dive: diveCtl, hand,
    onAim(level) { controls?.setLevel(level); lightRing(); },
    onArrive({ level, cause, section }) {
      arrivals.push(`${section}:${level}:${cause}`); if (arrivals.length > 20) arrivals.shift();
      settleLevel();
      if (still || paused) redraw();
    },
  });
  window.__sceneOwnsStateWord = true;

  function lightRing() { if (started && !still && !paused && stage.k > 0.5) weather.pulse(); }
  addEventListener('address:copied', () => { if (started && !still && !paused && stage.k > 0.5 && story.viewLevel() === 'orbit') globe.send(); });
  if (!still) addEventListener('pointerdown', e => {
    if (paused || !started || e.button !== 0 || stage.k <= 0.5 || !(e.target instanceof Element) || e.target.closest('a, button, input, select, textarea, label, nav, img, video, dialog, [role="button"], [contenteditable]')) return;
    if (Math.hypot(e.clientX - disc.cx, e.clientY - disc.cy) > disc.r * 1.02) weather.touch(e.clientX / innerWidth, e.clientY / innerHeight);
  }, { passive: true });

  let W = 1, H = 1, DPR = 1, laidOut = false;
  const asks = () => ({ phone: !matchMedia('(min-width: 700px) and (min-aspect-ratio: 1/1)').matches, tablet: matchMedia('(min-width: 700px) and (orientation: portrait)').matches });
  let comp = composition(innerWidth, innerHeight, null, asks()), copyAt = { right: 0, top: 0, bottom: 0 };
  const buffer = new THREE.Vector2();

  const stageOn = document.documentElement.dataset.scene === 'next';
  const STAGE_DEAD = 3, STAGE_FADE = 64;
  const svhProbe = document.createElement('div');
  Object.assign(svhProbe.style, { position: 'fixed', left: '0', top: '0', width: '0', height: '100svh', visibility: 'hidden', pointerEvents: 'none' });
  mount.appendChild(svhProbe);
  const STAGE_SKIP = '.sr-only, .scene-levels, .scene-targets, .place, script, style, noscript, template, [hidden]';
  const STAGE_MEDIA = 'img, video, .shot';
  function measureStage() {
    const main = document.getElementById('main');
    if (!stageOn || !main) { stage.n = 0; stage.moving = []; return; }
    stage.zone = [comp.cy - comp.r - STAGE.gap, comp.cy + comp.r + STAGE.gap];
    const xFilter = !comp.phone, x0 = comp.cx - comp.r - 12, x1 = comp.cx + comp.r + 12;
    const ENDS = '#home, #contact';
    const close = document.getElementById('contact');
    const closeMargin = close ? parseFloat(getComputedStyle(close).scrollMarginTop) || 0 : 0;
    PRES.closeAt = close ? Math.min(close.getBoundingClientRect().top + scrollY - closeMargin, document.documentElement.scrollHeight - innerHeight) : Infinity;
    const sy = scrollY, spans = [];
    const undo = new Map();
    const unreveal = el => {
      const r = el.closest('[data-reveal]');
      if (!r) return null;
      let u = undo.get(r);
      if (u === undefined) {
        const cs = getComputedStyle(r);
        u = null;
        if (cs.transform && cs.transform !== 'none') {
          const m = new DOMMatrixReadOnly(cs.transform), oy = parseFloat(cs.transformOrigin.split(' ')[1]) || 0;
          const d = Math.abs(m.d) > 1e-3 ? m.d : 1, top0 = r.getBoundingClientRect().top - oy * (1 - d) - m.f, O = top0 + oy;
          u = { d, f: m.f, O };
        }
        undo.set(r, u);
      }
      return u;
    };
    const add = (el, top, bottom, left = -Infinity, right = Infinity) => {
      if (xFilter && (right < x0 || left > x1)) return;
      const u = unreveal(el);
      if (u) { top = u.O + (top - u.f - u.O) / u.d; bottom = u.O + (bottom - u.f - u.O) / u.d; }
      if (bottom - top >= 2) spans.push(top + sy, bottom + sy);
    };
    const range = document.createRange();
    const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      if (!t.nodeValue.trim()) continue;
      const el = t.parentElement;
      if (!el || el.closest(STAGE_SKIP) || el.closest('[data-parallax]') || el.closest('.hero h1')) continue;
      if (xFilter && el.closest(ENDS)) continue;
      range.selectNodeContents(t);
      for (const b of range.getClientRects()) if (b.width >= 2) add(el, b.top, b.bottom, b.left, b.right);
    }
    const sub = main.querySelector('.hero-sub');
    if (sub && !xFilter) { const b = sub.getBoundingClientRect(); add(sub, b.top, b.bottom); }
    const heroName = main.querySelector('.hero h1');
    if (heroName) {
      const b = heroName.getBoundingClientRect(), pad = 0.25 * (parseFloat(getComputedStyle(heroName).fontSize) || 0);
      if (!xFilter) add(heroName, b.top - pad, b.bottom + pad);
    }
    for (const m of main.querySelectorAll(STAGE_MEDIA)) {
      if (m.closest('[data-parallax]') || (xFilter && m.closest(ENDS))) continue;
      const box = m.closest('.clip-reveal, picture') || m, b = box.getBoundingClientRect();
      if (b.width >= 2) add(box, b.top, b.bottom, b.left, b.right);
    }
    const order = [];
    for (let i = 0; i < spans.length; i += 2) order.push(i);
    order.sort((a, b) => spans[a] - spans[b]);
    const bands = [];
    for (const i of order) {
      const t = spans[i], b = spans[i + 1], n = bands.length;
      if (n && t <= bands[n - 1] + 1) bands[n - 1] = Math.max(bands[n - 1], b);
      else bands.push(t, b);
    }
    stage.moving = [];
    for (const el of main.querySelectorAll('[data-parallax]')) {
      const k = mqReduce.matches ? 0 : parseFloat(el.getAttribute('data-parallax')) || 0.1, hgt = el.offsetHeight;
      if (hgt < 2) continue;
      let top = 0;
      for (let e = el; e; e = e.offsetParent) top += e.offsetTop;
      const centre = top + hgt / 2;
      stage.moving.push({ k, top, bottom: top + hgt, centre, half: innerHeight / 2 });
    }
    stage.bands = Float64Array.from(bands);
    stage.n = bands.length / 2;
    { const w = wordsBeside(), on = y => (y < Infinity ? wordsAt(w.map(([l, t, r, b]) => [l, t - y, r, b - y]), comp.cx, comp.cy, comp.r) : null); airRoom = { hero: on(0), close: on(PRES.closeAt) }; }
    shore = readShore(comp, innerHeight, PRES.closeAt, exitWay(innerHeight), still ? 0.5 : LEAVING[1]);
    stage.measures++;
  }
  let measureTimer = 0;
  const scheduleMeasure = () => { clearTimeout(measureTimer); measureTimer = setTimeout(() => { measureStage(); glow?.resize(buffer.x, buffer.y); drawnAs = ''; stageScrolled(); }, 120); };
  function stageAt(y) {
    if (!stage.n && !stage.moving.length) return 1;
    const zt = y + stage.zone[0] + PRES.dy, zb = y + stage.zone[1] + PRES.dy + PRES.dr * 2, B = stage.bands;
    let lo = 0, hi = stage.n;
    while (lo < hi) { const m = (lo + hi) >> 1; if (B[2 * m + 1] <= zt) lo = m + 1; else hi = m; }
    let depth = 0;
    for (let i = lo; i < stage.n && B[2 * i] < zb; i++) depth = Math.max(depth, Math.min(zb - B[2 * i], B[2 * i + 1] - zt));
    for (const m of stage.moving) {
      const d = m.k * (y + m.half - m.centre), top = m.top + d, bottom = m.bottom + d;
      if (bottom > zt && top < zb) depth = Math.max(depth, Math.min(zb - top, bottom - zt));
    }
    const t = Math.min(1, Math.max(0, (depth - STAGE_DEAD) / STAGE_FADE));
    return (1 - t) * (1 - t);
  }
  let labelsRoot = null, labelsK = -1;
  function applyStage() {
    controls?.setStrength(stage.k);
    const q = Math.round(stage.k * 100) / 100;
    if (labelsRoot && q !== labelsK) { labelsK = q; labelsRoot.style.opacity = q < 1 ? String(q) : ''; }
  }
  const PRES = { e: 0, y: scrollY, t: performance.now(), closeAt: Infinity, dy: 0, dr: 0 };
  const CRANE = { projects: 0.36, work: 0.16, gallery: 0.62, about: 0.10 }, CRANE_W = 1.15; let crane = null;
  const craneAt = () => { const hz = comp.horizon + (crane?.x ?? 0) * PRES.e; weather.U.uShift.value = 1 - 2 * hz; stars.setHorizon(hz, H, DPR); };
  const disc = { cx: comp.cx, cy: comp.cy, r: comp.r };
  const EXIT_GROW = 0.4, EXIT_RATE = 9, EXIT_LEAD = 1.08;
  let meetAt = -1, meet = 0;
  function takeRing() {
    if (!stageOn || scrollY >= comp.cy + comp.r + RING_OUT) return;
    rimIn = 1;
    if (!still && !paused) meetAt = clock;
  }
  const alone = () => { canvas.style.opacity = ''; document.documentElement.dataset.ring = 'scene'; };
  function appear() { canvas.style.visibility = ''; if (meetAt < 0) alone(); }
  function handOver() {
    if (meetAt < 0) return;
    const t = paused ? Infinity : clock - meetAt;
    if (t < RING_IN) canvas.style.opacity = (1 - (1 - t / RING_IN) ** 2).toFixed(3); else if (document.documentElement.dataset.ring !== 'scene') alone();
    meet = 1 - smooth(RING_IN, 2 * RING_IN, t); if (meet === 0) meetAt = -1;
  }
  function giveRingBack() { document.documentElement.style.setProperty('--ring-light', (1 - (1 - (LOOK.ring.japan?.[0] ?? 1) ** 0.45) * japanA).toFixed(2)); }
  function placeDisc(e) {
    const own = comp.r * (1 + EXIT_GROW * e), r = own + (comp.r - own) * meet, cy = comp.cy - e * (comp.cy + own + 0.06 * H);
    disc.cx = comp.cx; disc.r = r; disc.cy = cy + (comp.cy - scrollY - cy) * meet;
    PRES.dy = disc.cy - disc.r - (comp.cy - comp.r); PRES.dr = disc.r - comp.r;
    globe.resize({ w: W, h: H, cx: disc.cx, cy: disc.cy, r: disc.r, dpr: DPR });
    weather.place({ w: W, h: H, dpr: DPR, disc: { ...comp, cx: disc.cx, cy: disc.cy, r: disc.r }, horizon: comp.horizon, reflCap: comp.reflCap, imageTop: comp.imageTop });
    craneAt();
  }
  const exitWay = h => Math.max(0.35 * h, (comp.cy + comp.r * (1 + EXIT_GROW) + 0.06 * h) / EXIT_LEAD);
  function presence() {
    const now = performance.now(), dt = Math.min(0.25, Math.max(0, (now - PRES.t) / 1000));
    PRES.t = now;
    PRES.y = still || paused ? scrollY : PRES.y + (scrollY - PRES.y) * (1 - Math.exp(-dt * EXIT_RATE));
    if (Math.abs(scrollY - PRES.y) < 0.5) PRES.y = scrollY;
    const span = exitWay(H);
    const out = Math.min(1, Math.max(0, PRES.y / span));
    const back = Math.min(1, Math.max(0, (PRES.y - (PRES.closeAt - span)) / span));
    let e = 1 - Math.max(1 - out, back);
    if (still) e = e < 0.5 ? 0 : 1;
    const met = meet; handOver();
    if (e !== PRES.e || ((met || meet) && (scrollY || disc.cy !== comp.cy))) { PRES.e = e; placeDisc(e); }
    return 1 - smooth(0.72, 1, e);
  }

  const seenAs = () => `${stage.k.toFixed(3)}|${PRES.e.toFixed(4)}|${PRES.y > PRES.closeAt / 2}|${story.veil().toFixed(3)}|${story.solid().toFixed(3)}|${shoreFrom}`;
  let stageQueued = false, drawnAs = '';
  function stageScrolled() {
    if (!still && !paused) return;
    stage.y = scrollY;
    if (!started || stageQueued || lost) return;
    stageQueued = true;
    requestAnimationFrame(() => { stageQueued = false; if (!lost) { step(0); if (seenAs() !== drawnAs) draw(); } });
  }

  const layouts = { full: 0, ratio: 0 };
  function relayoutIfNeeded() {
    if (needsLayout) { needsLayout = needsRatio = false; layout(); return true; }
    if (needsRatio && laidOut) { needsRatio = false; layout(true); return true; }
    return false;
  }
  function layout(ratioOnly = false) {
    eye.moved();
    const w = ratioOnly ? W : innerWidth, h = ratioOnly ? H : innerHeight;
    layouts[ratioOnly ? 'ratio' : 'full']++;
    sharpLive = sharpWanted();
    const base = sharpLive ? pixelRatioFor(w, h, profile.dprCap, undefined, PIXEL_BUDGET_SHARP, 1) : pixelRatioFor(w, h, profile.dprCap);
    const dpr = govDprK < 1 ? Math.min(base, Math.max(GOV.dprMin, base * govDprK)) : base;
    if (ratioOnly) {
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h);
      renderer.getDrawingBufferSize(buffer);
      glow?.resize(buffer.x, buffer.y);
      globe.resize({ w, h, cx: comp.cx, cy: comp.cy, r: comp.r, dpr });
      globe.U.uRes.value.copy(buffer);
      stars.resize(w, h, dpr, comp.cx, comp.cy);
      stars.setHorizon(comp.horizon, h, dpr); stars.setCopy(copyAt.right, copyAt.top, copyAt.bottom, h, dpr);
      weather.place({ w, h, dpr, disc: comp, horizon: comp.horizon, reflCap: comp.reflCap, imageTop: comp.imageTop });
      weather.U.uRes.value.copy(buffer);
      DPR = dpr;
      disc.cx = comp.cx; disc.cy = comp.cy; disc.r = comp.r; PRES.dy = 0; PRES.dr = 0;
      if (PRES.e > 0) placeDisc(PRES.e);
      return;
    }
    const svh = svhProbe.getBoundingClientRect().height || h;
    const anchors = readHeroAnchors(), is = asks(), { phone } = is;
    comp = composition(w, h, phone ? anchors : null, { stage: stageOn, svh, ...is });
    copyAt = phone ? { right: Infinity, top: comp.cy + comp.r + 6, bottom: h } : { right: comp.cx - comp.r - 96, top: (anchors.kicker?.top ?? 170) - 20, bottom: h * comp.horizon };
    const resized = laidOut && (w !== W || h !== H);
    if (resized) { shore = { hero: null, close: null }; if (stageOn) stage.zone = [comp.cy - comp.r - STAGE.gap, comp.cy + comp.r + STAGE.gap]; scheduleMeasure(); }
    else measureStage();
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h);
    renderer.getDrawingBufferSize(buffer);
    if (!resized) glow?.resize(buffer.x, buffer.y);
    globe.resize({ w, h, cx: comp.cx, cy: comp.cy, r: comp.r, dpr });
    globe.U.uRes.value.copy(buffer);
    stars.resize(w, h, dpr, comp.cx, comp.cy);
    stars.setHorizon(comp.horizon, h, dpr); stars.setCopy(copyAt.right, copyAt.top, copyAt.bottom, h, dpr);
    map?.setScale(comp.r);
    city?.setScale(comp.r);
    weather.place({ w, h, dpr, disc: comp, horizon: comp.horizon, reflCap: comp.reflCap, imageTop: comp.imageTop });
    weather.U.uRes.value.copy(buffer);
    W = w; H = h; DPR = dpr; laidOut = true;
    publishStage();
    controls?.place(comp, w, h);
    disc.cx = comp.cx; disc.cy = comp.cy; disc.r = comp.r; PRES.dy = 0; PRES.dr = 0;
    if (PRES.e > 0) placeDisc(PRES.e);
  }
  function publishStage() {
    const s = document.documentElement.style, px = v => `${Math.round(v * 100) / 100}px`;
    s.setProperty('--stage-cx', px(comp.cx));
    s.setProperty('--stage-cy', px(comp.cy));
    s.setProperty('--stage-r', px(comp.r));
    s.setProperty('--stage-left', px(comp.cx - comp.r));
    s.setProperty('--stage-room', px(document.documentElement.clientWidth - comp.cx - comp.r));
  }

  let arrived = false;
  try { arrived = sessionStorage.getItem(ARRIVED_KEY) === '1'; } catch {  }
  let mode = still || arrived || placeAsked ? 'inside' : 'ring';
  const modeLog = [mode];
  let clock = 0, arrivalAt = -1, assembleAt = -1, rimIn = mode === 'inside' ? 1 : 0;
  const setMode = next => { if (next !== mode) { mode = next; modeLog.push(next); } };
  if (mode === 'inside') { arrived = true; globe.settle(); } else globe.hide();
  const holdRing = sceneDebug && query.get('arrival') === 'hold';
  function startArrival(force = false) {
    if (mode !== 'ring' || (holdRing && force !== true)) return;
    arrivalAt = clock;
    setMode('arriving');
    try { sessionStorage.setItem(ARRIVED_KEY, '1'); } catch {  }
  }
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const tk = { x: 0, y: 0, facing: 0, wx: 0, wy: 0, wz: 0 };
  const EYE_FLASH_MS = 2500;
  let overlay = null, lastNight = null, lastMinute = -1;
  const SCROLL_M = 0.007, PUSH_M = 2.6, LEAN_M = 0.085, GROUND_K = 0.12, PAY_RATE = 5, LEAN_W = FOLLOW_W;
  const SKY_PUSH = 0.09, SKY_SCROLL = 0.005, SKY_SCROLL_MAX = 0.3;
  const motionOn = !still && query.get('motion') !== '0';
  const M = { lean: 0, leanS: spring(0), ptr: 0, travel: 0, owed: 0, vel: 0, lastY: scrollY, lastLz: 0, t: performance.now(), sky: 0, skyM: 0, skyMOwed: 0, skyLz: 0, skyLzOwed: 0 };
  const skyK = motionOn ? Math.max(0, Math.min(4, Number(query.get('skymove') ?? 1) || 0)) : 0;
  if (motionOn) {
    addEventListener('pointermove', e => {
      if (e.pointerType !== 'touch') M.ptr = Math.max(-1, Math.min(1, (e.clientX / Math.max(1, W)) * 2 - 1));
    }, { passive: true });
  }
  function motion() {
    if (!motionOn || paused) return;
    const now = performance.now(), dt = Math.min(0.25, Math.max(0, (now - M.t) / 1000));
    M.t = now;
    const y = scrollY, lz = Math.log(story.baseZoom());
    M.owed += (y - M.lastY) * SCROLL_M + (lz - M.lastLz) * PUSH_M;
    M.skyMOwed += (y - M.lastY) * SCROLL_M; M.skyLzOwed += lz - M.lastLz;
    M.lastY = y; M.lastLz = lz;
    let pay = M.owed * (1 - Math.exp(-dt * PAY_RATE));
    if (Math.abs(M.owed - pay) < 0.002) pay = M.owed;
    M.owed -= pay; M.travel += pay;
    const kPay = 1 - Math.exp(-dt * PAY_RATE);
    let payM = M.skyMOwed * kPay, payLz = M.skyLzOwed * kPay;
    if (Math.abs(M.skyMOwed - payM) < 2e-3) payM = M.skyMOwed;
    if (Math.abs(M.skyLzOwed - payLz) < 2e-4) payLz = M.skyLzOwed;
    M.skyMOwed -= payM; M.skyM += payM; M.skyLzOwed -= payLz; M.skyLz += payLz;
    M.sky = skyK * (SKY_PUSH * M.skyLz + SKY_SCROLL_MAX * Math.tanh(M.skyM * SKY_SCROLL / SKY_SCROLL_MAX));
    { const to = CRANE[story.section()] ?? 0; springStep(crane ??= spring(to), to, CRANE_W, dt); springLand(crane, to, 1e-4, CRANE_W); craneAt(); }
    stars.setMove(M.sky, 0, weather.U.uShift.value);
    M.vel = dt > 0 ? pay / dt : 0;
    const lean = M.ptr * LEAN_M;
    springStep(M.leanS, lean, LEAN_W, dt); springLand(M.leanS, lean, 1e-4, LEAN_W);
    M.lean = M.leanS.x;
    weather.U.uCam.value.set(M.lean, M.travel, Math.exp(-GROUND_K * lz));
    weather.U.uCamV.value = M.vel;
  }
  const DEG = Math.PI / 180;
  const F = { live: false, on: false, x: 0, y: 0, yaw: spring(0), pitch: spring(0), kLin: 1, k: 0, outYaw: 0, outPitch: 0, t: 0 };
  if (!still) {
    addEventListener('pointermove', e => {
      if (e.pointerType !== 'touch') { F.x = e.clientX; F.y = e.clientY; F.live = true; }
    }, { passive: true });
  }
  function follow() {
    if (!F.live || paused) return;
    if (PRES.e >= 1) {
      if (F.on) { F.on = false; springSet(F.yaw, 0); springSet(F.pitch, 0); F.outYaw = F.outPitch = F.k = F.kLin = 0; globe.setFollow(0, 0); }
      return;
    }
    const now = performance.now();
    let dt = 0;
    if (F.on) dt = Math.min(0.25, Math.max(0, (now - F.t) / 1000));
    F.on = true; F.t = now;
    const z = Math.max(1, diveFollowZ ?? globe.zoom());
    const nx = Math.max(-1, Math.min(1, (F.x - disc.cx) / Math.max(1, W / 2)));
    const ny = Math.max(-1, Math.min(1, (disc.cy - F.y) / Math.max(1, H / 2)));
    const ty = nx * FOLLOW_YAW / z, tp = ny * FOLLOW_PITCH / z;
    springStep(F.yaw, ty, FOLLOW_W, dt); springLand(F.yaw, ty, FOLLOW_EPS, FOLLOW_W);
    springStep(F.pitch, tp, FOLLOW_W, dt); springLand(F.pitch, tp, FOLLOW_EPS, FOLLOW_W);
    const handled = story.handled();
    F.kLin = Math.max(0, Math.min(1, F.kLin + (handled ? -dt : dt) / FOLLOW_BLEND_S));
    F.k = smooth(0, 1, F.kLin);
    F.outYaw = F.yaw.x * F.k; F.outPitch = F.pitch.x * F.k;
    globe.setFollow(F.outYaw * DEG, F.outPitch * DEG);
  }
  const RAIN_IN = 2.4, RAIN_OUT = 3.2, RAIN_AWAY = 1.2;
  let rainW = NaN, snowW = NaN;
  const mirrorS = { state: profile.detail ? 'waiting' : 'off' };
  function loadMirror() {
    if (mirrorS.state !== 'waiting') return;
    mirrorS.state = 'loading';
    import('./mirror.mjs?v=2').then(m => {
      mirror = m.createMirror({ renderer, scene, globe, px: m.MIRROR_PX[profile.detail], pad: MPAD, first: (o, target) => (running ? onceUnseen(() => drawUnseen(o, target)) : null) }); mirror.setEvery(govPlain ? 4 : 2);
      mirrorS.state = 'on'; redraw();
    }).catch(() => { mirror = null; mirrorS.state = 'failed'; });
  }
  function step(dt) {
    clock += dt;
    if (rimIn < 1) rimIn = Math.min(1, clock / RING_IN);
    let solid = mode === 'inside' ? 0 : 1;
    if (mode === 'arriving') {
      if (assembleAt < 0 && clock >= Math.max(arrivalAt + HOLD, RING_IN)) { assembleAt = clock; globe.assemble(); }
      if (assembleAt >= 0) {
        const t = clock - assembleAt;
        solid = 1 - smooth(0, INTRO_S, t);
        if (t >= INTRO_S) { setMode('inside'); arrived = true; solid = 0; overlay?.flash('eye', EYE_FLASH_MS); lightRing(); }
      }
    }
    controls?.update(dt);
    if (!placeGone && controls && mode === 'inside') { placeGone = true; if (!profile.detail) story.setStill(true); story.takeOver({ level: 'tokyo', why: 'link' }); if (!profile.detail) story.setStill(paused); }
    story.update(dt); tellMap(); if (year) { year.update(dt, story.viewLevel() === 'japan', mapFade() > 0.02); map?.playing(year.playing()); }
    if (cityUp && cityIn < 1) { cityIn = Math.min(1, cityIn + dt / LAND_IN_S); applyDraw(); }
    if (mapS.state === 'waiting' && (story.viewLevel() === 'japan' || (story.viewLevel() === 'tokyo' && profile.detail))) loadMap('level');
    if (story.viewLevel() === 'tokyo') { if (cityS.state === 'waiting') loadCity('level'); else loadStill(); }
    if (cityS.state === 'waiting' && mapS.state === 'landed' && story.viewLevel() === 'japan' && !story.moving()) loadCity('japan');
    warmCity(dt);
    stage.y = scrollY;
    const pathK = presence();
    if (PRES.e > LEAVE_E) story.leave();
    stage.k = pathK * (stageOn ? stageAt(stage.y) : 1);
    applyDraw();
    eye.mesh.visible = globeA * stage.k > 0.002;
    weather.setStage(stage.k);
    weather.setAway(smooth(0.25, 1, PRES.e));
    const shoreUp = shoreK * (1 - smooth(LEAVING[0], LEAVING[1], PRES.e)), stretch = shoreAt(shore, PRES.y > PRES.closeAt / 2, stage.y, still);
    shoreFrom = shoreUp > 0 && stretch ? Math.round(stretch[0]) : 0; weather.setShore(stretch, shoreUp);
    if (PRES.y > PRES.closeAt / 2) globe.airWords(airRoom.close, scrollY - PRES.closeAt); else globe.airWords(airRoom.hero, scrollY);
    applyStage();
    follow();
    runDay(dt);
    pinSun(dt);
    globe.update(dt);
    pinSun(0);
    if (clouds) clouds.update();
    map?.update(dt, story.viewLevel() === 'japan' ? 1 : 6);
    const landed = story.diving() ? sm(0.92, 1, story.diveTau()) : story.viewLevel() === 'tokyo' ? inK(cityUp, cityIn) : 0;
    if (tour) { tour.update(cityUp && landed > 0, tokyoA * stage.k, landed, globe.layout, dt); if (cityUp && story.viewLevel() !== 'tokyo' && city.fade() < 0.002 && !story.diving()) { tour.reset(); city.forgetPlaces(); } }
    city?.update(dt);
    timeUI?.update(cityUp && landed > 0, tokyoA * stage.k, landed, globe.layout, dt);
    if (aurora) aurora.update(dt);
    planes?.update(dt);
    if (glow) { glowK = still || paused ? 1 : Math.min(1, glowK + dt / GLOW_IN_S); glow.set(stage.k > 0.002, glowK); }
    eye.update(dt, !still && story.eyeDrifts());
    weather.update(dt);
    motion();
    stars.update(dt);
    solid = Math.max(solid, story.solid());
    const e = 1 - Math.pow(1 - rimIn, 3);
    weather.setJapan(japanA);
    weather.setRing(solid * stage.k, RIM * e * stage.k, RING_OUT * DPR);
    {
      const there = story.viewLevel() === 'tokyo' && (city ? city.fade() : tokyoStill ? tokyoStill.fade() : 0) > 0.5 && mapFade() < 0.02, want = there && tokyoLook.weather === 'rain' ? 1 : 0, wantSnow = there && tokyoLook.weather === 'snow' ? 1 : 0;
      if (rainW !== want) {
        const by = dt / (want ? RAIN_IN : there ? RAIN_OUT : RAIN_AWAY);
        rainW = still || paused || Number.isNaN(rainW) ? want : want ? Math.min(1, rainW + by) : Math.max(0, rainW - by); weather.setRain(rainW); city?.setRain(rainW);
      }
      if (city && snowW !== wantSnow) { const by = dt / (wantSnow ? 2 * RAIN_IN : there ? RAIN_OUT : RAIN_AWAY); snowW = still || paused || Number.isNaN(snowW) ? wantSnow : wantSnow ? Math.min(1, snowW + by) : Math.max(0, snowW - by); city.setSnow(snowW); }
    }
    stars.setWater(comp.phone ? 0 : 1);
    stars.setDisc(disc.cx, disc.cy, disc.r, H, DPR, Math.max(solid * stage.k, Math.min(1, globe.reveal() * Math.min(1, globe.fade() + mapFade()))));
    globe.tokyo(tk);
    const qx = (tk.x - disc.cx) / disc.r, qy = -(tk.y - disc.cy) / disc.r;
    weather.setTokyo(qx, qy, smooth(0, 0.35, tk.facing) * globe.fade() * (globe.zoom() > 1.001 ? 1 - smooth(0.95, 1.1, Math.hypot(qx, qy)) : 1));
    weather.setSun(globe.U.uSun.value.x, globe.U.uSun.value.y);
    weather.setWindow(Math.max(city ? city.fade() : 0, tokyoStill ? tokyoStill.fade() : 0));
    if (mirror) { mirrorK = still || paused ? 1 : Math.min(1, mirrorK + dt / 0.5); weather.setMirror(mirror.texture, mirror.px, mirrorK * stage.k); }
    weather.setLit(1 - LIGHTS[light].dim * story.veil());
    const nightNow = globe.tokyoIsNight();
    if (statusLine && nightNow !== statusNight) { statusNight = nightNow; statusLine.textContent = eyeWords(); }
    if (overlay) {
      globe.placeMarks();
      const night = globe.tokyoIsNight();
      const minute = Math.floor(when() / 60000);
      if (night !== lastNight || minute !== lastMinute) { lastNight = night; lastMinute = minute; overlay.names(); }
      overlay.update();
    }
    pins?.update(dt);
    if (pins) map?.calm(pins.names);
  }

  let raf = 0, running = false, lost = false, leaving = false, needsLayout = false, needsRatio = false, last = 0, started = false;
  let fpsEMA = 60, frames = 0, drawCalls = 0, firstFrameAt = null;
  const progCount = () => renderer.info.programs?.length ?? 0;
  const firstDrawn = (o, s, n0) => { if (o && s.programs && s.programs.addedFirstDraw === null && o.mesh.visible) s.programs.addedFirstDraw = progCount() - n0; };
  let filmWas = '', filmAt = -1e9, filmTimer = 0;
  const again = () => { if (still) stillFrame(true); else if (paused) oneFrame(); };
  function drawFilm() {
    if (!film || !city || !city.mesh.visible || lost) return;
    film.grade(city.grade()); const key = city.viewKey();
    if (running) { film.render({ key, raining: city.raining() }); filmWas = ''; return; }
    const now = performance.now(), is = `${key.map(v => v.toFixed(1)).join()}|${city.stamp()}|${disc.r.toFixed(1)}|${canvas.width}|${tokyoLook.weather}`;
    if (is === filmWas && film.held() >= filmSteps) { if (film.place() > 0.05) { clearTimeout(filmTimer); filmTimer = setTimeout(() => { filmWas = ''; again(); }, 160); } return; }
    const quiet = is === filmWas || now - filmAt > 200;
    clearTimeout(filmTimer); filmWas = is; filmAt = now;
    film.render({ key, burst: quiet ? filmSteps : 1 });
    if (!quiet) filmTimer = setTimeout(again, 160);
  }
  let filmSteps = 16;
  function draw() {
    if (leaving) return;
    drawFilm();
    const progsM = progCount();
    if (mirror && stage.k > 0.002) mirror.draw({ map: map && mapFade() > 0.002 ? map.mesh : null, pic: city && city.fade() > 0.002 ? film?.quad : tokyoStill && tokyoStill.fade() > 0.002 ? tokyoStill.mesh : null, now: !running });
    const byMirror = progCount() - progsM, progsG = progCount();
    if (glow) glow.render(!running);
    const progs0 = progCount();
    renderer.render(scene, globe.camera);
    if (compiling && compiling.o.visible) compiling.s.drawnCompiling++;
    firstDrawn(map, mapS, progs0 - byMirror); firstDrawn(city, cityS, progs0 - byMirror);
    firstDrawn(clouds, cloudState, progs0 - byMirror); firstDrawn(aurora, auroraState, progsG - byMirror);
    firstDrawn(planes, planeState, progs0 - byMirror);
    drawCalls = renderer.info.render.calls + (city?.mesh.visible && film ? film.calls() : 0);
    frames++; if (!running) drawnAs = seenAs();
    if (firstFrameAt === null) { appear(); firstFrameAt = performance.now(); starsAtFirstFrame = stars.count; scheduleDetail(); scheduleRestStars(); scheduleLate(); loadMirror(); loadClouds(); loadAurora(); loadGlow(); loadPlanes(); loadGovernor(); }
  }
  function loadGovernor() {
    if (still || !governWanted || governor || !ladder.length) return;
    import('./governor.mjs?v=4').then(m => { governor = m.createGovernor({ levels: ladder.length + sharpUp, onFloor: govFloor, onCrawl: govCrawl }); governor.reset(govLevel + sharpUp); governor.start(performance.now()); }).catch(() => { governor = null; });
  }
  let govDemoted = null;
  function govFloor(fps) {
    if (govDemoted) return;
    const rec = floorDemotion(tier, fps);
    if (!rec) return;
    govDemoted = rec;
    try { sessionStorage.setItem(TIER_PROBE_KEY, JSON.stringify(rec)); } catch {  }
  }
  function govCrawl(fps) { govFloor(fps); if (motionAsk !== 'play') setPaused(true, true, story.viewLevel() !== 'orbit'); }
  function glowSources() {
    return [{ mesh: backdrop, key: 'ring', blend: 'add' }, ...globe.glow.sources(), aurora && { mesh: aurora.mesh, key: 'aurora', blend: 'add' }];
  }
  function loadGlow() {
    if (!profile.glow || !glowWanted || glowState.state !== 'off') return;
    glowState.state = 'loading';
    import('./glow.mjs?v=2').then(async m => {
      const g = m.createGlow({ renderer, scene, camera: globe.camera, sources: glowSources, body: globe.glow.body, profile: profile.glow, w: buffer.x, h: buffer.y });
      if (!g) { glowState.state = 'unsupported'; return; }
      await g.prepare();
      if (lost) { g.dispose(); glowState.state = 'off'; return; }
      renderer.getDrawingBufferSize(buffer); g.resize(buffer.x, buffer.y);
      while (aurora && !g.warmed(aurora.mesh)) await g.warm({ mesh: aurora.mesh, key: 'aurora', blend: 'add' });
      g.adopt();
      if (lost) { g.dispose(); glowState.state = 'off'; return; }
      g.setEvery(governor && ladder.indexOf('glow') >= 0 && govLevel > ladder.indexOf('glow') ? GOV.glowEvery : 1);
      glow = g; glowState.state = 'on'; redraw();
    }).catch(() => { glow = null; glowState.state = 'failed'; });
  }
  function loadAurora() {
    if (!profile.detail || auroraOff || auroraState.state !== 'off') return;
    auroraState.state = 'loading';
    import('./aurora.mjs?v=8').then(async m => {
      const a = m.createAurora({ globe, still });
      await warmLayer(a.mesh, auroraState);
      while (glow && !glow.warmed(a.mesh)) { await glow.warm({ mesh: a.mesh, key: 'aurora', blend: 'add' }); auroraState.programs.warm = progCount(); }
      aurora = a; aurora.update(0); auroraState.state = 'on'; glow?.adopt(); redraw();
    }).catch(() => { aurora = null; auroraState.state = 'off'; });
  }
  let planes = null; const planeState = { state: 'off' };
  function loadPlanes() {
    if (still || planeState.state !== 'off') return;
    planeState.state = 'loading';
    import('./planes.mjs?v=4').then(async m => { const p = m.createPlanes({ globe }); await warmLayer(p.mesh, planeState); planes = p; planeState.state = 'on'; redraw(); }).catch(() => { planes = null; planeState.state = 'failed'; });
  }
  async function warmLayer(mesh, s, extra = null) {
    mesh.visible = false;
    if (typeof renderer.compileAsync === 'function') {
      await Promise.race([Promise.all([Promise.resolve().then(() => renderer.compileAsync(mesh, globe.camera, scene)).catch(() => {}), extra ? Promise.resolve().then(extra).catch(() => {}) : null]), later(1500)]);
    }
    s.programs = { warm: progCount(), addedFirstDraw: null };
  }
  function loadClouds() {
    if (!profile.detail || cloudsOff || cloudState.state !== 'off') return;
    cloudState.state = 'loading';
    Promise.all([fetch(new URL('../../images/live/clouds.json', import.meta.url).href).then(r => (r.ok ? r.json() : null)), import('./clouds-data.mjs?v=1')])
      .then(([doc, D]) => {
        const read = D.readClouds(doc, Date.now(), { ignoreAge: cloudsAgeIgnore });
        Object.assign(cloudState, { state: read.state === 'on' ? 'loading' : read.state, t: read.t, ageH: read.ageH });
        if (read.state !== 'on') return null;
        return import('./clouds.mjs?v=10').then(m => m.createClouds({ globe, data: read })).then(async c => { await warmLayer(c.mesh, cloudState); clouds = c;    clouds.setOn(!govCloudsOff); clouds.update(); cloudState.state = 'on'; map?.setClouds(c.field); redraw(); watchCloudsAge(D, doc); });
      })
      .catch(() => { clouds = null; if (cloudState.state === 'loading') cloudState.state = 'missing'; });
  }
  let cloudsStale = false;
  function watchCloudsAge(D, doc) {
    if (cloudsAgeIgnore) return;
    let timer = 0;
    const check = () => {
      if (cloudsStale || !clouds) return;
      const read = D.readClouds(doc, Date.now());
      cloudState.ageH = read.ageH;
      if (read.state === 'on') return;
      cloudsStale = true; clearInterval(timer); document.removeEventListener('visibilitychange', onVis);
      cloudState.state = 'stale';
      clouds.setOn(false); map?.setClouds(null);
      clouds = null;
      redraw();
    };
    const onVis = () => { if (!document.hidden) check(); };
    document.addEventListener('visibilitychange', onVis);
    timer = setInterval(check, 3_600_000);
  }

  const detailState = { state: profile.detail ? 'waiting' : 'off', requestedAt: null, landedAt: null, framesAtLanded: null };
  function scheduleDetail() {
    if (!profile.detail || detailState.state !== 'waiting') return;
    detailState.state = 'scheduled';
    const go = () => { loadDetailNow(); };
    if (typeof requestIdleCallback === 'function') requestIdleCallback(go, { timeout: 1500 }); else setTimeout(go, 250);
  }
  async function loadDetailNow() {
    detailState.state = 'loading';
    detailState.requestedAt = Math.round(performance.now());
    try {
      const D = await import('./detail.mjs?v=4');
      const mods = await D.loadDetail();
      detailState.state = 'building';
      const pause = D.slicer(6), rest = async () => { const p = pause(); if (p) await p; };
      const dots = await D.buildFineDots(mods, { phone: profile.detail === 'phone', relief: globe.relief, pause });
      await rest();
      const landTex = await D.buildLandTexture(mods, { pause });
      await rest();
      const coast = D.buildCoastSegments(mods, { world: coastWorld(mods.coastW) });
      await rest();
      let lit = null;
      if (profile.glow && glowWanted) { const w = D.pixelsOf(mods.lightsW), j = D.pixelsOf(mods.lightsJ); if (w && j) lit = D.buildLitDots(dots, w, j); await rest(); }
      globe.setDetail({ dots, landTex, coast, lightsW: mods.lightsW, lightsJ: mods.lightsJ, lit }, { fade: !still && !paused });
      glow?.adopt();
      detailState.state = 'landed';
      detailState.landedAt = Math.round(performance.now());
      detailState.framesAtLanded = frames;
      redraw();
    } catch {
      detailState.state = 'failed';
      loadCities();
    }
  }
  const late = { controls: 'waiting', cities: 'waiting' };
  function loadControls() {
    if (late.controls !== 'waiting') return;
    late.controls = 'loading';
    import('./controls.mjs?v=17').then(m => {
      controls = m.createControls({ story, globe, overlay, pick: pickAt, onChange: redraw, follow: true, glide: () => !still && !paused });
      controls.place(comp, W, H);
      controls.setLevel(story.viewLevel());
      controls.setSection(story.section());
      controls.setStrength(stage.k);
      const intent = () => { loadMap('intent'); loadCity('intent'); loadStill(); };
      controls.group.addEventListener('pointerover', intent, { once: true, passive: true });
      controls.group.addEventListener('focusin', intent, { once: true });
      hangYear();
      const toTokyo = controls.buttons.find(b => b.dataset.sceneLevel === 'tokyo');
      for (const [e, on] of [['pointerenter', true], ['pointerleave', false], ['focus', true], ['blur', false]]) toTokyo?.addEventListener(e, () => map?.ask(on), { passive: true });
      controls.group.addEventListener('click', e => { const to = e.target.closest?.('[data-scene-level]')?.dataset.sceneLevel; if (to && to !== 'orbit' && story.viewLevel() === 'orbit') globe.send(to); }, true);
      late.controls = 'loaded';
      loadEarthDay();
    }, () => { late.controls = 'failed'; });
  }
  let earthDay = null;
  const runDay = dt => earthDay?.update(dt, story.level() === 'orbit' && story.viewLevel() === 'orbit' && arrived && stage.k > 0.5, stage.k > 0.002);
  function loadEarthDay() {
    import('./earth-day.mjs?v=1').then(m => { earthDay = m.createEarthDay({ globe, clock: tokyoClock, still: () => still || paused, onEnd: lightRing, redraw }); controls.group.append(earthDay.button); runDay(0); }).catch(() => {});
  }
  function loadCities() {
    if (late.cities !== 'waiting') return;
    late.cities = 'loading';
    import('./data/cities.mjs?v=1').then(m => { globe.setCities(m.cities()); late.cities = 'loaded'; redraw(); }, () => { late.cities = 'failed'; });
  }
  const MAP_SLICE_MS = 8;
  async function mapSteps(it, into = mapS) {
    let t0 = performance.now(), work = 0, r = it.next();
    into.buildSlices = 1; into.buildMaxSliceMs = 0;
    const lap = () => { const dt = performance.now() - t0; work += dt; into.buildMaxSliceMs = Math.max(into.buildMaxSliceMs, Math.round(dt * 10) / 10); return dt; };
    while (!r.done) {
      if (performance.now() - t0 > MAP_SLICE_MS) { lap(); into.buildSlices++; await later(0); t0 = performance.now(); }
      r = it.next();
    }
    lap();
    into.stepMs = Math.round(work);
    return r.value;
  }
  async function loadMap(why) {
    if (mapS.state !== 'waiting') return;
    mapS.state = 'loading'; mapS.why = why;
    mapS.requestedAt = Math.round(performance.now());
    try {
      const [J, CW, LJ] = await Promise.all([
        import('./japan.mjs?v=7'),
        profile.detail ? import('./data/coast-world.mjs?v=2').catch(() => null) : null,
        profile.detail ? import('./data/land-japan.mjs?v=1').catch(() => null) : null,
        sceneDebug && query.get('hand') ? import('./japan-hands-all.mjs?v=2').catch(() => null) : null,
      ]);
      const built = await mapSteps(J.buildMapSteps({ world: CW ? coastWorld(CW) : null, relief: globe.relief, wash: !profile.detail }));
      await later(0);
      const t0 = performance.now();
      const m = J.createJapanMap({ THREE, globe, GLSL: GLSL_GLOBE, still, built, tile: LJ, landTexture: Boolean(profile.detail), detail: profile.detail, season: sceneDebug ? query.get('season') : null,
        ...(sceneDebug && query.get('hand') ? { hand: query.get('hand') } : {}),
        now: japanNow, go: () => story.takeOver({ level: 'tokyo', why: 'mark' }), intent: () => { loadCity('intent'); loadStill(); }, redraw,
      });
      mapS.meshMs = Math.round(performance.now() - t0);
      mapS.buildMs = mapS.stepMs + mapS.meshMs;
      m.setScale(comp.r);
      m.setFade(0);
      scene.add(m.mesh);
      if (typeof renderer.compileAsync === 'function') {
        compiling = { o: m.mesh, s: mapS }; mapS.drawnCompiling = 0;
        await Promise.race([Promise.resolve().then(() => renderer.compileAsync(m.mesh, globe.camera, scene)).catch(() => {}), new Promise(r => setTimeout(r, 1500))]);
        compiling = null;
      }
      mapS.programs = { warm: progCount(), addedFirstDraw: null };
      { const own = []; m.mesh.traverse(o => { if (o.isMesh && o.material) own.push(o); }); for (const o of own) await onceUnseen(() => drawUnseen(o, null)); await mirror?.meet(m.mesh); }
      map = m;
      settleLevel();
      if (clouds) map.setClouds(clouds.field);
      map.update(0);
      applyDraw();
      mapS.state = 'landed';
      mapS.landedAt = Math.round(performance.now());
      redraw();
      loadGround();
    } catch {
      mapS.state = 'failed';
      map = null;
    }
  }
  const plateSettled = () => { const tau = story.diveTau(); return !story.moving() && (tau < 1e-4 || tau > 1 - 1e-4); };
  const later = t => new Promise(r => setTimeout(r, t));
  const twoFrames = () => Promise.race([new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))), later(250)]);
  const STRIP_MS = 5;
  async function toChip(t, img, on) {
    if (typeof ImageBitmap !== 'function' || !(img instanceof ImageBitmap)) { renderer.initTexture(t); return null; }
    const whole = new THREE.Texture(img), box = new THREE.Box2(), at = new THREE.Vector2(), read = { strips: 0, longestMs: 0 }; let rows = 128;
    t.source.dataReady = false; renderer.initTexture(t);
    for (let y = 0; y < img.height && on();) {
      const n = Math.min(rows, img.height - y), t0 = performance.now(); box.min.set(0, y); box.max.set(img.width, y + n); at.set(0, y);
      t.generateMipmaps = y + n === img.height; renderer.copyTextureToTexture(whole, t, box, at); y += n;
      const ms = performance.now() - t0; read.strips++; read.longestMs = Math.max(read.longestMs, +ms.toFixed(1)); rows = Math.min(1024, Math.max(64, Math.round(n * STRIP_MS / Math.max(0.5, ms))));
      if (y < img.height) await Promise.race([new Promise(r => requestAnimationFrame(r)), later(100)]);
    }
    return read;
  }
  async function loadGround() {
    if (!profile.detail || !map || mapS.plate !== 'off' || lost) return;
    mapS.plate = 'loading';
    const t0 = performance.now(), m = map, gl = renderer.getContext(), tex = {}, was = losses, away = () => losses !== was;
    const again = () => { for (const t of Object.values(tex)) t.dispose(); if (map !== m) return; m.clearGround(); mapS.plate = 'off'; loadGround(); };
    try {
      const G = await import('./japan-ground.mjs?v=1'), pics = await G.loadPictures(profile.detail); m.groundIs('near');
      for (let i = 0; i < 16 && gl.getError() !== gl.NO_ERROR; i++) {  }
      for (const k of pics.names) {
        const img = await pics.open(k);
        while (map === m && !away() && !plateSettled()) await later(100);
        if (away()) { img.close?.(); return again(); }
        if (k === 'land') pics.size = [img.width, img.height];
        tex[k] = m.groundTexture(img); (mapS.strips ??= {})[k] = await toChip(tex[k], img, () => map === m && !away());
        if (sceneDebug && query.get('plate') === 'refuse') gl.texParameteri(gl.TEXTURE_2D, 0x7fff, 0);
        await twoFrames(); img.close?.();
      }
      if (away()) return again();
      const err = gl.getError();
      mapS.plateFile = pics.files().join(' '); mapS.plateMs = Math.round(performance.now() - t0);
      if (map !== m || err !== gl.NO_ERROR) {
        for (const t of Object.values(tex)) t.dispose();
        if (map === m) { mapS.plate = 'refused'; mapS.plateErr = err; m.groundIs('none'); settleLevel(); redraw(); }
        return;
      }
      await mapSteps(m.seasonSteps(), mapS.season = {}); if (map !== m) return; if (away()) return again();
      m.setGround(tex, { size: pics.size, shadows: profile.detail !== 'phone' });
      const o = m.moving()?.mesh; if (o) {
        if (typeof renderer.compileAsync === 'function') await Promise.race([Promise.resolve().then(() => renderer.compileAsync(o, globe.camera, scene)).catch(() => {}), later(1500)]);
        await onceUnseen(() => drawUnseen(o, null)); await mirror?.meet(o);
      }
      if (away()) return again();
      mapS.plate = 'landed'; loadYear();
      settleLevel();
      redraw();
    } catch (e) {
      if (away()) return again();
      if (!map?.ground()) for (const t of Object.values(tex)) t.dispose();
      mapS.plate = 'failed'; if (sceneDebug) mapS.plateErr = String(e).slice(0, 200);
      if (map === m) { m.groundIs('none'); settleLevel(); redraw(); }
    }
  }
  const WARM_GAP = 0.12, HEAVY = 3, QUIET_MS = 400, QUIET_WAIT = 8;
  let pointerAt = -Infinity, quietFor = 0;
  addEventListener('pointermove', () => { pointerAt = performance.now(); }, { passive: true });
  let warmRT = null, warmQ = null, warmIn = 0;
  const cityTextures = new Set(), unseen = [];
  const onceUnseen = draw => (running ? new Promise(done => { unseen.push({ draw, done }); setTimeout(done, 1000); }) : Promise.resolve());
  const warmed = () => still || paused || (!!warmQ && warmQ.length === 0);
  function warmCity(dt) {
    warmIn -= dt;
    const going = story.viewLevel() === 'tokyo';
    if (unseen.length && !(going && !diveCtl.enabled() && (warmIn > 0 || story.moving() || (city && city.progress() < 1)))) {
      const first = unseen.shift(); try { first.draw(); } catch {  } first.done(); warmIn = WARM_GAP; sharpLiveAt = last;
      return;
    }
    if (!city || cityS.state !== 'landed' || still || paused) return;
    if (!warmQ) {
      const meshes = [];
      film.level.traverse(o => {
        if (o.isMesh || o.isPoints || o.isLine) meshes.push(o);
        const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
        for (const m of ms) for (const u of Object.values(m.uniforms || {})) if (u?.value?.isTexture) cityTextures.add(u.value);
      });
      const weight = o => o.material.fragmentShader?.length ?? 0;
      warmQ = [...meshes.sort((a, b) => weight(b) - weight(a)).map(o => () => drawUnseen(o)), ...film.passes(), () => drawUnseen(film.quad, null)].map((draw, i) => ({ draw, heavy: i < HEAVY }));
      cityS.warm = { meshes: warmQ.length, textures: cityTextures.size, uploads: 0, drawn: 0 };
      mirror?.meet(film.quad);
    }
    if (plainS.made && (story.diveTau() < DIVE.held || story.diveTau() > 1 - 1e-4)) {
      const p = plainS.made; plainS.made = null; cityTextures.add(p.texture); warmQ.push({ draw: () => { drawUnseen(p.mesh, null); plain = p; plainAt = story.diving() ? clock : -Infinity; plainS.state = 'landed'; }, heavy: false }); mirror?.meet(p.mesh);
    }
    if (!going && (warmIn > 0 || story.moving() || (mapFade() > 0.002 && map.progress() < 1))) return;
    for (let n = Math.max(1, Math.floor(dt * 60)); n > 0; n--) { const did = warmOne(going, dt); if (did) sharpLiveAt = last; warmIn = did === 'heavy' ? WARM_GAP : 0; if (did !== 'light') return; }
  }
  function warmOne(going, dt) {
    for (const t of cityTextures) if (t.version > 0 && renderer.properties.get(t).__version !== t.version) { renderer.initTexture(t); cityS.warm.uploads++; return 'light'; }
    if (!going && warmQ[0]?.heavy && performance.now() - pointerAt < QUIET_MS && quietFor < QUIET_WAIT) { quietFor += dt; return null; }
    const next = going && warmQ.length && !warmQ.at(-1).heavy ? warmQ.pop() : warmQ.shift();
    if (!next) return null;
    next.draw(); cityS.warm.drawn++;
    return next.heavy ? 'heavy' : 'light';
  }
  const warmTarget = () => (warmRT ??= new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, format: THREE.RGBAFormat }));
  function compileInto(target, o) {
    const was = renderer.getRenderTarget();
    try { renderer.setRenderTarget(target); return renderer.compileAsync(o, globe.camera).catch(() => {}); } catch { return null; } finally { renderer.setRenderTarget(was); }
  }
  function drawUnseen(o, target = warmTarget()) {
    const was = renderer.getRenderTarget(), vis = o.visible, n0 = progCount(), kids = o.children.map(c => c.visible), auto = renderer.autoClear;
    o.visible = true; for (const c of o.children) c.visible = false;
    renderer.autoClear = Boolean(target); renderer.setRenderTarget(target);
    renderer.render(o, globe.camera);
    renderer.setRenderTarget(was); renderer.autoClear = auto;
    o.visible = vis; o.children.forEach((c, i) => { c.visible = kids[i]; });
    if (cityS.programs) cityS.programs.addedUnseen += progCount() - n0;
  }
  const primeCity = o => new Promise(res => {
    try { drawUnseen(o); } catch {  }
    let done = false; const go = () => { if (!done) { done = true; res(); } };
    requestAnimationFrame(go); setTimeout(go, 100);
  });
  async function loadCity(why) {
    if (cityS.state !== 'waiting') return;
    cityS.state = 'loading'; cityS.why = why;
    cityS.requestedAt = Math.round(performance.now());
    askPlain();
    try {
      const [T3, F3] = await Promise.all([import('./tokyo3d.mjs?v=7'), import('./tokyo-film.mjs?v=4')]);
      const t0 = performance.now();
      film ??= F3.createFilm({ renderer, scene, U: globe.U }); filmSteps = F3.STEPS;
      if (!film) throw new Error('no half-float picture to draw on');
      film.setPlain(govPlain);
      const camPick = sceneDebug ? T3.CAMS3D[query.get('tokyoCam')] : null;
      cityS.look = { ...tokyoLook };
      const lod2 = profile.detail === 'desktop' && !comp.phone && !(sceneDebug && query.get('lod2') === '0');
      const c = await T3.createTokyoCity({ THREE, globe, still, cam: camPick || null, follow: F, phone: !!comp.phone, holdDraw: () => mapFade() > 0.02, look: tokyoLook, lod2, prime: still ? null : primeCity, compile: still ? null : o => compileInto(warmTarget(), o), patch: still ? null : (img, tex, x, y) => renderer.copyTextureToTexture(new THREE.DataTexture(img.data, img.width, img.height), tex, null, new THREE.Vector2(x, y)), softGL, redraw: () => { settleLevel(); redraw(); }, busy:() => (story.diving() && !story.diveHeld()) || (!still && story.viewLevel() !== 'tokyo') });
      cityS.buildMs = Math.round(performance.now() - t0);
      c.setScale(comp.r);
      c.setFade(0);
      film.level.add(c.mesh);
      if (typeof renderer.compileAsync === 'function') {
        compiling = { o: c.mesh, s: cityS }; cityS.drawnCompiling = 0;
        await Promise.race([Promise.all([compileInto(warmTarget(), film.level), ...film.compile(o => compileInto(warmTarget(), o), globe.camera)]), new Promise(r => setTimeout(r, 1500))]);
        compiling = null;
      }
      cityS.programs = { warm: progCount(), addedUnseen: 0, addedFirstDraw: null };
      city = c; city.setPlain(govPlain); city.setRain(rainW || 0);
      if (still) city.finish();
      settleLevel();
      city.update(0);
      applyDraw();
      cityS.state = 'landed';
      cityS.landedAt = Math.round(performance.now());
      {
        cityS.timeUI = 'loading';
        const ui = import('./tokyo-timeui.mjs?v=5'); ui.then(m => {
          timeUI = m.createTimeUI({
            look: tokyoLook, weathers: c.weathers(tokyoLook.weather), phone: !!comp.phone, still: () => still || paused,
            onPick: lightRing,
            onChange(s, why = {}) { if (why.time) sunHeld = false; tokyoLook.time = s.time; tokyoLook.weather = s.weather; cityS.look = { ...tokyoLook }; liveSunT = 1e9; c.setLook(s); pinSun(0); redraw(); },
          });
          cityS.timeUI = 'on';
          redraw();
        }, () => { cityS.timeUI = 'failed'; });
        cityS.tour = 'loading';
        ui.catch(() => {}).then(() => import('./tokyo-tour.mjs?v=1')).then(m => {
          tour = m.createTour({ city: c, phone: !!comp.phone, still: () => still || paused, rest: () => comp, redraw, onFly: lightRing });
          if (placeAsked && placeAsked !== 'bay') tour.openOn(placeAsked); cityS.tour = 'on'; redraw();
        }, () => { cityS.tour = 'failed'; redraw(); });
      }
      redraw();
    } catch (e) {
      cityS.state = 'failed';
      if (sceneDebug) cityS.error = String(e).slice(0, 300);
      city = null;
      loadStill();
    }
  }
  async function askPlain() {
    if (still || plainS.state !== 'waiting') return;
    plainS.state = 'loading';
    try {
      const m = await import('./tokyo-plain.mjs?v=2'), p = await m.createPlain({ THREE, U: globe.U });
      scene.add(p.mesh);
      if (typeof renderer.compileAsync === 'function') await Promise.race([renderer.compileAsync(p.mesh, globe.camera, scene).catch(() => {}), later(1500)]);
      plainS.made = p;
    } catch { plainS.state = 'failed'; }
  }
  async function loadStill() {
    if (stillS.state !== 'waiting' || (cityS.state !== 'off' && cityS.state !== 'failed')) return;
    stillS.state = 'loading';
    try {
      const m = await import('./tokyo-still.mjs?v=3'), hour = tokyoLook.time ?? ((Date.now() / 3600000 + 9) % 24 + 24) % 24;
      const t = await m.createTokyoStill({ U: globe.U, hour });
      scene.add(t.mesh); tokyoStill = t; stillS.state = 'landed'; stillS.name = t.name;
      applyDraw(); redraw();
    } catch { stillS.state = 'failed'; }
  }
  function loadPins() { import('./photo-pins.mjs?v=2').then(m => { pins = m.createPins({ globe, story, city: () => (cityUp ? city : null), still: () => still || paused, comp: () => comp, strength: () => stage.k, words: () => wordsBeside(comp.cx), turnTo, redraw });
    for (const b of document.querySelectorAll('[data-scene-target^="area:"]')) b.hidden = true;
    redraw(); }).catch(() => {}); }
  function labelView() {
    const at = { x: 0, y: 0 }, room = { left: 0, top: STAGE.top, right: 0, bottom: 0 }; let laid = -1, frame = null;
    const now = {
      get line() { return globe.lineSeen(); }, get out() { return globe.lineOut(); }, get orbit() { return globe.orbitSeen(); }, get tall() { return eye.reach().y; }, get city() { return globe.lineStart(); }, get rate() { return globe.rate(); },
      get tokyo() { return tokyoBox.on ? tokyoBox : null; }, get frame() { return frame; }, get you() { return overlay.boxOf('you'); }, get pins() { return pins ? pins.boxes().map(([x, y, r, b]) => ({ x, y, w: r - x, h: b - y })) : []; }, lineAt: t => globe.lineAt(t, at), land: globe.landAt, ring: disc, room,
    };
    return whole => {
      const is = layouts.full * 2 + (controls ? 1 : 0);
      if (laid !== is) {
        laid = is; const b = overlay.side(); frame = b ? { x: b.left, y: b.top, w: b.right - b.left, h: b.bottom - b.top } : null;
        room.left = comp.cx - comp.r + 8; room.right = document.documentElement.clientWidth - 12; room.bottom = H - 60;
      }
      return whole ? { ...now } : now;
    };
  }
  function loadVisitor(view) {
    if (!visitor) return;
    import('./visitor.mjs?v=3').then(m => { overlay.add(m.visitorLabel({ visitor, view, still, now: when, shown: () => !comp.phone && arrived && globe.footprint().here > 0.5 })); redraw(); }).catch(() => {});
  }
  function loadPointed(view) {
    import('./pointed.mjs?v=3').then(m => { overlay.add(m.pointedLabel({ where: m.cityPlaces(globe), view, shown: () => arrived && stage.k > 0.5 && globe.footprint().here > 0.5, turnTo: (lat, lon) => turnTo(lat, lon, 'city'), hold: globe.hold, own: visitor?.name ?? null, clockNow: when })); redraw(); }).catch(() => {});
  }
  function scheduleLate() {
    loadControls();
    if (overlay) { const view = labelView(); loadVisitor(view); loadPointed(view); }
    loadPins();
    if (!profile.detail) loadCities();
  }
  let restRedraws = 0, starsAtFirstFrame = null;
  function scheduleRestStars() {
    if (!(profile.restStars > 0)) return;
    const go = () => stars.loadRest({
      reduced: still || paused,
      onLanded() { if (still) { const f0 = frames; redraw(); restRedraws += frames - f0; } else redraw(); },
    });
    if (typeof requestIdleCallback === 'function') requestIdleCallback(go, { timeout: 1500 }); else setTimeout(go, 120);
  }
  function frame(now) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    const elapsed = Math.max(0, (now - last) / 1000); last = now;
    if (elapsed > 0) fpsEMA += (Math.min(1 / elapsed, 240) - fpsEMA) * 0.04;
    if (sharpWanted() !== sharpLive) { needsRatio = true; sharpWin = { t0: now, n: 0, slow: 0 }; }
    else if (sharpLive && elapsed > 0 && elapsed < 0.25) {
      sharpWin.n++;
      if (now - sharpWin.t0 >= 250) {
        const fps = sharpWin.n * 1000 / (now - sharpWin.t0);
        sharpWin.slow = fps < 50 ? sharpWin.slow + 1 : 0;
        sharpWin.t0 = now; sharpWin.n = 0;
        if (sharpWin.slow >= 2 && now - sharpLiveAt > 1500) { sharpVeto = true; needsRatio = true; }
      }
    }
    { const was = sharpLive; if (relayoutIfNeeded() && sharpLive && !was) sharpLiveAt = now; }
    step(Math.min(elapsed, 0.05));
    draw();
    if (governor && !govFed) { const change = governor.frame(now); if (change) applyGovernor(change.level - sharpUp); }
  }
  function start() {
    if (still || paused || running || lost || leaving || !started || document.hidden) return;
    running = true;
    last = performance.now();
    M.t = F.t = PRES.t = last;
    governor?.start(last);
    raf = requestAnimationFrame(frame);
  }
  function stop() { running = false; cancelAnimationFrame(raf); raf = 0; }
  let stillKey = '';
  function stillFrame(force = false) {
    if (lost) return;
    layout();
    const key = `${canvas.width}x${canvas.height}/${comp.cx.toFixed(1)},${comp.cy.toFixed(1)},${comp.r.toFixed(1)},${comp.horizon.toFixed(4)}`;
    if (!force && key === stillKey) return;
    stillKey = key; step(0); draw();
  }

  let focusTimer = 0;
  window.__sceneWarp = () => startArrival();
  window.__sceneFocus = id => {
    if (typeof id !== 'string') return;
    story.focus(id);
    controls?.setSection(story.section());
    clearTimeout(focusTimer); focusTimer = setTimeout(scheduleMeasure, 1200);
  };
  window.__scanPlace = () => {};
  function sectionInView() {
    let active = 'home';
    for (const id of [...document.querySelectorAll('section[id]')].map(e => e.id).filter(i => i in SECTIONS)) {
      const s = id !== 'home' && document.getElementById(id);
      if (s && s.getBoundingClientRect().top <= innerHeight * 0.4) active = id;
    }
    return scrollY < 80 ? 'home' : active;
  }

  let lastTurn = null;
  let redrawQueued = false;
  const redraw = () => {
    if (still && started) { stillFrame(true); return; }
    if (!paused || redrawQueued) return;
    redrawQueued = true;
    requestAnimationFrame(() => { if (paused) oneFrame(); redrawQueued = false; });
  };
  let paused = !still && motionAsk === 'paused';
  function oneFrame() {
    if (lost || !started) return;
    relayoutIfNeeded();
    step(0); draw();
  }
  const motionBtn = document.querySelector('.motion-toggle');
  function syncMotion() {
    const on = still || paused;
    const root = document.documentElement, held = paused || (still && !systemReduced);
    if ((root.dataset.motion === 'paused') !== held) {
      if (held) root.dataset.motion = 'paused'; else delete root.dataset.motion;
      document.dispatchEvent(new CustomEvent('motion:change', { detail: { paused: held } }));
    }
    if (!motionBtn) return;
    motionBtn.hidden = false;
    motionBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    motionBtn.dataset.cursor = on ? 'play' : 'pause';
  }
  function setPaused(v, keep = true, show = true) {
    if (still || v === paused) return;
    paused = v;
    if (keep) {
      motionAsk = v ? 'paused' : 'play'; bySystem = false;
      try { sessionStorage.setItem(MOTION_KEY, motionAsk); } catch {  }
    }
    story.setStill(v);
    settleLevel();
    if (v) { stop(); if (show) oneFrame(); } else start();
    syncMotion();
  }
  let bySystem = false;
  mqReduce.addEventListener?.('change', event => {
    if (still) return;
    if (event.matches) { if (!paused && motionAsk !== 'play') { setPaused(true, false); bySystem = true; } }
    else if (bySystem) { bySystem = false; setPaused(false, false); }
    if (paused) oneFrame();
  });
  motionBtn?.addEventListener('click', () => {
    if (!started) return;
    if (!still) { setPaused(!paused); return; }
    try { sessionStorage.setItem(MOTION_KEY, 'play'); } catch { return; }
    location.reload();
  });
  function turnTo(lat, lon, why) {
    lastTurn = { lat: +lat.toFixed(3), lon: +lon.toFixed(3), why };
    if (story.isFree()) globe.turnTo(lat, lon, { cut: still || paused });
    else story.takeOver({ lat, lon, why });
    redraw();
  }
  let hoverMark = null, focusMark = null;
  const tokyoBox = { on: false, x: 0, y: 0, w: 0, h: 0, x0: 0, y0: 0, x1: 0, y1: 0 };
  const markHover = () => globe.setHover(focusMark ?? hoverMark);
  function mountOverlay() {
    const eyePos = { x: 0, y: 0, hit: 16, pad: 14, live: false };
    const targets = [{
      key: 'eye',
      pos() {
        const s = eye.onScreen(); eyePos.x = s.x; eyePos.y = s.y; eyePos.live = eye.alpha() > 0.05;
        eyePos.hit = eye.reach().x * 0.7; eyePos.pad = eye.reach().x + 6;
        return eyePos;
      },
      lines: () => ['Eye', eyeWords()],
      tone: () => (globe.tokyoIsNight() ? 'event' : 'signal'),
      name: () => `The eye, a satellite: ${globe.tokyoIsNight() ? 'night' : 'day'} over Tokyo. Turn the Earth to the point under it`,
      activate() { const g = eye.under(); turnTo(g.lat, g.lon, 'eye'); },
    }];
    const screens = globe.placeMarks();
    globe.marks.forEach((mk, i) => {
      const n = mk.files.length, photos = `${n} photo${n > 1 ? 's' : ''}`;
      const p = { x: 0, y: 0, hit: 12, live: false };
      targets.push({
        key: `area:${mk.area}`,
        pos() { const s = screens[i]; p.x = s.x; p.y = s.y; p.hit = Math.max(12, s.r + 6); p.live = !pins && s.facing > 0.15 && s.inLens && globe.reveal() > 0.9 && globe.fade() > 0.5; return p; },
        lines: () => [mk.name, `Area · ${photos}`],
        name: () => `${mk.name}: the area of ${n} photograph${n > 1 ? 's' : ''}. Turn the Earth to it`,
        focus(on) {
          focusMark = on ? mk.id : null; markHover();
          if (on) turnTo(mk.lat, mk.lon, 'place');
          globe.hold(on);
        },
        activate() { turnTo(mk.lat, mk.lon, 'place'); },
      });
    });
    const tokyoPos = { x: 0, y: 0, hit: 0, live: false };
    targets.push({
      key: 'tokyo', button: false, bare: true, leader: true,
      pos() { tokyoPos.x = tk.x; tokyoPos.y = tk.y; return tokyoPos; },
      always: () => { const f = globe.footprint(); return (tokyoBox.on = f.place > 0.5 && carriesTokyo(f.r, comp.phone) && tk.facing > 0.3 && arrived); },
      place(w, h) {
        besideTokyo(tokyoBox, w, h, { f: globe.footprint(), tk, ring: disc, above: eye.above, below: eye.below, line: globe.lineSeen() });
        tokyoBox.gap = eye.before(tokyoBox.x0, tokyoBox.y0, tokyoBox.x1, tokyoBox.y1);
        return tokyoBox;
      },
      lines: () => ['Tokyo', tokyoClock()],
      tone: () => 'event',
      name: () => 'Tokyo',
      activate() {},
    });
    overlay = createOverlay({
      targets, idle: () => started && !running,
      onHover(key) { const i = targets.findIndex(t => t.key === key) - 1; hoverMark = i >= 0 ? globe.marks[i].id : null; markHover(); if (still) redraw(); },
    });
    lastNight = globe.tokyoIsNight();
    labelsRoot = document.querySelector('.scene-labels');
    setInterval(() => { if (!running && !document.hidden) overlay.names(); }, 5000);
  }

  if (sceneDebug) {
    window.__sceneDebugArrive = () => startArrival(true);
    window.__sceneDebugSat = on => { eye.show(on); redraw(); return eye.debug(); };
    window.__sceneDebugShore = k => { shoreK = k; redraw(); return { ...shore }; };
    window.__sceneDebugDive = t => { const on = story.pinDive(t); redraw(); return on; };
    window.__sceneDebugDiveNow = () => [+story.diveTau().toFixed(4), cityS.state, city ? city.lod2().state : null];
    window.__sceneDebug = () => ({
      engine: 'next', quality: still ? 'reduced' : tier, tier, reduced, lite: tier === 'lite', still, paused, systemReduced,
      plain: { state: plainS.state, share: plain ? plain.share() : 0 },
      pins: pins ? pins.debug() : null,
      diveView: { last: diveLast, map: map?.dive ? map.dive() : null, enabled: diveCtl.enabled(), ready: diveCtl.ready() },
      dpr: Math.min(globalThis.devicePixelRatio || 1, profile.dprCap), rendererDpr: renderer.getPixelRatio(),
      renderPath: 'direct', fps: Math.round(fpsEMA), drawCalls, frames, running, programs: renderer.info.programs?.length ?? null,
      dots: globe.count, candidates: globe.candidates, ripples: weather.ripples, rain: +weather.rain().toFixed(3), water: { ...weather.waterDebug(), picture: { state: mirrorS.state, ...(mirror ? mirror.debug() : {}) } }, stars: stars.count,
      beam: profile.beam, software, mode, arrived, modeLog: [...modeLog], section: story.section(), light: { ...weather.lightDebug(), veil: 0 },
      ...story.debug(), arrivals: [...arrivals], controls: controls?.debug() ?? null, late: { ...late }, cities: globe.citiesSet(), clouds: { ...cloudState, programs: cloudState.programs ? { ...cloudState.programs } : null, lines: clouds ? clouds.lines() : 0, zoomK: clouds ? +clouds.zoomK().toFixed(3) : 0, buildMs: clouds ? clouds.buildMs : null },
      aurora: { ...(aurora ? (({ dark, zoomK }) => ({ state: auroraState.state, dark, zoomK }))(aurora.debug()) : { state: auroraState.state, dark: 0, zoomK: 0 }), programs: auroraState.programs ? { ...auroraState.programs } : null },
      planes: { state: planeState.state, count: planes?.count ?? 0, visible: planes?.mesh.visible ?? false, share: planes ? +planes.share().toFixed(3) : 0, programs: planeState.programs ? { ...planeState.programs } : null },
      governor: governor ? (g => ({ ...g, level: g.level - sharpUp, changes: g.changes.map(c => ({ ...c, level: c.level - sharpUp, from: c.from - sharpUp })), wanted: governWanted, ladder: [...ladder], taken: ladder.slice(0, Math.max(0, govLevel)), dprK: govDprK, drawn: weather.drawn(), cloudsOff: govCloudsOff, demoted: govDemoted ? { ...govDemoted } : null }))(governor.debug())
        : { wanted: governWanted, level: govLevel, state: 'off', ladder: [...ladder] },
      sharp: { has: Boolean(profile.sharp), ask: sharpAsk, earns: sharpUp === 1, on: sharpNow, live: sharpLive, veto: sharpVeto, budget: sharpLive ? PIXEL_BUDGET_SHARP : PIXEL_BUDGET },
      layouts: { ...layouts },
      glow: { state: glowState.state, wanted: glowWanted, ...(glow ? glow.debug() : {}) },
      canvas: [canvas.width, canvas.height], pixels: canvas.width * canvas.height, pixelBudget: sharpLive ? PIXEL_BUDGET_SHARP : PIXEL_BUDGET,
      presence: { e: +PRES.e.toFixed(4), y: Math.round(PRES.y), closeAt: Math.round(PRES.closeAt), disc: { cx: Math.round(disc.cx), cy: Math.round(disc.cy), r: Math.round(disc.r) }, line: [disc.cx, disc.cy, disc.r + RING_OUT].map(v => +v.toFixed(2)), meet: +meet.toFixed(3) },
      stageBands: (() => { const out = [], zt = scrollY + stage.zone[0] + PRES.dy, zb = scrollY + stage.zone[1] + PRES.dy + PRES.dr * 2; for (let i = 0; i < stage.n && out.length < 8; i++) if (stage.bands[2 * i + 1] > zt && stage.bands[2 * i] < zb) out.push([Math.round(stage.bands[2 * i]), Math.round(stage.bands[2 * i + 1])]); return { zone: [Math.round(zt), Math.round(zb)], in: out, moving: stage.moving.map(m => [Math.round(m.top), Math.round(m.bottom), m.k]) }; })(),
      stage: { strength: +stage.k.toFixed(4), zone: stage.zone.map(v => +v.toFixed(1)), phone: comp.phone, y: stage.y, bands: stage.n, measures: stage.measures },
      viewport: [W, H], layout: { cx: Math.round(comp.cx), cy: Math.round(comp.cy), r: Math.round(comp.r), phone: comp.phone, horizon: +comp.horizon.toFixed(3) },
      firstFrameMs: firstFrameAt === null ? null : Math.round(firstFrameAt - scriptStart),
      firstFrameAt: firstFrameAt === null ? null : Math.round(firstFrameAt),
      eye: { ...eye.debug(), label: overlay?.debug().eye ?? null },
      places: PHOTO_PLACES.map(p => ({ ...p })),
      marks: globe.placeMarks().map((s, i) => ({ area: s.area, name: globe.marks[i].name, region: globe.marks[i].region, files: [...globe.marks[i].files], x: +s.x.toFixed(1), y: +s.y.toFixed(1), r: +s.r.toFixed(2), facing: +s.facing.toFixed(3) })),
      labels: overlay?.debug() ?? null, labelSizeReads: overlay ? overlay.sizeReads() : null,
      view: (() => { const f = globe.facing(); return { lat: +f.lat.toFixed(3), lon: +f.lon.toFixed(3) }; })(),
      turn: globe.turning(), lastTurn,
      sky: { ...stars.debug(), restRedraws, atFirstFrame: starsAtFirstFrame },
      motion: { on: motionOn, lean: +M.lean.toFixed(4), travel: +M.travel.toFixed(3), owed: +M.owed.toFixed(3), vel: +M.vel.toFixed(2), pointer: +M.ptr.toFixed(3),
        sky: +M.sky.toFixed(5), skyOwed: +(Math.abs(M.skyMOwed) * SKY_SCROLL + Math.abs(M.skyLzOwed) * SKY_PUSH).toFixed(5), skyK },
      follow: { on: F.on, k: +F.k.toFixed(3) || 0, yaw: +F.outYaw.toFixed(3) || 0, pitch: +F.outPitch.toFixed(3) || 0 },
      lens: (() => { const v = globe.view(); return { dist: +v.dist.toFixed(5), fov: +v.fov.toFixed(3), limbPx: +v.limbPx.toFixed(2), ringPx: +v.ringPx.toFixed(2), round: globe.round().map(k => +k.toFixed(5)) }; })(),
      day: earthDay?.debug() ?? null, carried: globe.carried(),
      sun: (() => { const g = globe.geoOf(globe.U.uSun.value); return { lat: +g.lat.toFixed(3), lon: +g.lon.toFixed(3) }; })(),
      tokyo: { x: +tk.x.toFixed(1), y: +tk.y.toFixed(1), facing: +tk.facing.toFixed(3), world: [tk.wx, tk.wy, tk.wz].map(v => +v.toFixed(5)), markPx: +globe.tokyoMarkPx().toFixed(2) },
      dotsDrawn: globe.dotsDrawn(), japanBoxDots: globe.japanBoxDots(), detail: { ...detailState, ...globe.detail(), lit: globe.glow.lit() },
      visitor: visitor ? { ...visitor, line: globe.lineSeen().length, city: { ...globe.lineStart() }, spot: overlay?.target('you')?.debug().spot ?? null } : null,
      amberLine: globe.lineSeen().map(p => [+p.x.toFixed(1), +p.y.toFixed(1)]),
      footprint: (() => { const f = globe.footprint(); return { x: +f.x.toFixed(1), y: +f.y.toFixed(1), r: +f.r.toFixed(2), alpha: +f.alpha.toFixed(3), drawn: f.alpha > 0.002 }; })(),
      japan: (() => {
        const j = globe.japan(), s = map?.stats;
        return {
          x: +j.x.toFixed(1), y: +j.y.toFixed(1), off: +j.off.toFixed(4),
          state: mapS.state, why: mapS.why, plate: { state: mapS.plate, file: mapS.plateFile, ms: mapS.plateMs, err: mapS.plateErr ?? null, strips: mapS.strips ?? null, ...(map?.ground() ?? {}) }, alpha: +mapFade().toFixed(4), share: +japanA.toFixed(4), globeAlpha: +globe.fade().toFixed(4),
          visible: map?.mesh.visible ?? false, instances: map?.count ?? 0, drawnCompiling: mapS.drawnCompiling ?? null,
          coastLines: s?.coastLines ?? 0, coastStrokes: s?.coastStrokes ?? 0, mist: s?.mist ?? 0, washTriangles: s?.washTriangles ?? 0, dabs: s?.dabs ?? 0, peaks: s?.peaks ?? 0, peaksShown: map ? map.peaks() : false,
          stations: s?.stations ?? 0, roadPieces: s?.roadPieces ?? 0, seals: s?.seals ?? 0,
          neighbourLines: s?.neighbourLines ?? 0, worldLines: s?.worldLines ?? 0, nearPeaks: s?.nearPeaks ?? 0, fuji: s?.fuji ?? 0,
          roads: s?.roads ?? 0, airRoutes: s?.airRoutes ?? 0, lights: map ? map.lights() : [], paper: map ? map.paper() : null,
          currents: s?.currents ?? 0, currentNames: s?.currentNames ?? 0, compass: s?.compass ?? 0, flow: map ? +map.flow().toFixed(3) : 0,
          cloudWash: map ? map.clouds() : null, compassAt: map ? map.compassAt() : null,
          season: map ? map.season() : null, seasonIs: map ? map.seasonIs() : null, traffic: map ? map.traffic() : null, invite: map ? map.invite() : null, front: map ? map.front() : null, round: map ? map.round() : null, year: year ? { ...year.debug(), of: map ? +map.year().toFixed(5) : 0, light: map ? +map.yearLight().toFixed(3) : 0 } : null, drifters: map ? map.drifters() : 0, driftClock: map ? +map.driftClock().toFixed(3) : 0,
          drawn: map ? +map.progress().toFixed(3) : 0, drawing: map?.drawing() ?? false, draws: map?.draws() ?? 0, light: map ? +map.light().toFixed(4) : -1, labels: map ? map.labels() : [],
          scale: map ? +map.scale().toFixed(3) : null, requestedAt: mapS.requestedAt, landedAt: mapS.landedAt, buildMs: mapS.buildMs,
          programs: mapS.programs ? { ...mapS.programs } : null,
          build: { slices: mapS.buildSlices ?? null, maxSliceMs: mapS.buildMaxSliceMs ?? null, stepMs: mapS.stepMs ?? null, meshMs: mapS.meshMs ?? null },
        };
      })(),
      city: (() => {
        const s = city?.stats;
        return {
          state: cityS.state, why: cityS.why, error: cityS.error ?? null, alpha: city ? +city.fade().toFixed(4) : 0, share: +tokyoA.toFixed(4), globeAlpha: +globe.fade().toFixed(4),
          visible: city?.mesh.visible ?? false, drawnCompiling: cityS.drawnCompiling ?? null, camera: city ? city.camera.name : null, lines: s?.lines ?? 0, trains: s?.trains ?? 0, cars: s?.cars ?? 0, primary: s?.primary ?? 0,
          drawn: city ? +city.progress().toFixed(3) : 0, drawing: city?.drawing() ?? false, draws: city?.draws() ?? 0,
          clock: city ? +city.clock().toFixed(3) : 0, trainsAt: city ? city.trains(6) : [], labels: city ? city.labels() : [], phone: city ? city.phone() : false, night: city ? city.night() : null,
          scale: city ? +city.scale().toFixed(3) : null, requestedAt: cityS.requestedAt, landedAt: cityS.landedAt, buildMs: cityS.buildMs, warm: cityS.warm ? { ...cityS.warm } : null,
          programs: cityS.programs ? { ...cityS.programs } : null,
          parts: city?.parts ? JSON.parse(JSON.stringify(city.parts())) : null, timing: s?.timing ? JSON.parse(JSON.stringify(s.timing)) : null, landmarks: s?.landmarks ?? [],
          time: tokyoLook.time == null ? null : +tokyoLook.time.toFixed(3), named: tokyoLook.named, live: tokyoLook.time == null, weather: tokyoLook.weather, bend: tokyoLook.bend,
          light: city?.light ? city.light() : null, moon: city?.moon ? city.moon() : null, movers: city?.movers ? city.movers() : null,
          lod2: city?.lod2 ? city.lod2() : null,
          turned: city?.turned ? city.turned() : null, film: film ? film.debug() : null, still: { ...stillS, alpha: tokyoStill ? +tokyoStill.fade().toFixed(4) : 0 }, trees: s?.trees ?? 0, kit: s?.kit ?? null, patched: s?.patched ?? [],
          dive: city?.dive ? city.dive() : null,
          control: { state: cityS.timeUI ?? 'off', ...(timeUI ? timeUI.debug() : {}) },
          places: { state: cityS.tour ?? 'off', ...(tour ? tour.debug() : {}), stand: city?.stand ? city.stand() : null, flight: city?.flying ? city.flying() : null, sets: city?.sets ? city.sets() : [] },
        };
      })(),
      pose: (() => { const p = globe.pose(), h = globe.hero(); return { spin: +p.spin.toFixed(4), tilt: +p.tilt.toFixed(4), heroSpin: +h.spin.toFixed(4), heroTilt: +h.tilt.toFixed(4) }; })(),
    });
    let fedClock = 0;
    window.__sceneGovernorFeed = (fps, seconds) => {
      if (!governor) return null;
      if (!govFed) { govFed = true; governor.reset(govLevel + sharpUp); fedClock = 0; governor.start(0); }
      const end = fedClock + seconds * 1000;
      while (fedClock < end) {
        const lv = governor.level() - sharpUp, per = Array.isArray(fps) ? fps : fps && fps.levels;
        const f = per ? (lv < 0 ? (fps.sharp ?? per[0]) : per[Math.min(lv, per.length - 1)]) : fps;
        fedClock += 1000 / f;
        const change = governor.frame(fedClock);
        if (change) applyGovernor(change.level - sharpUp);
      }
      relayoutIfNeeded();
      draw();
      return window.__sceneDebug().governor;
    };
    window.__sceneDebugSun = hour => { globe.setSun(((hour % 24) + 24) % 24); redraw(); };
    window.__sceneDebugAir = (k, haze) => { globe.setAir(k, haze); redraw(); return { rise: globe.U.uRise.value.toArray().map(v => +v.toFixed(3)), k: globe.U.uAirK.value }; };
    window.__sceneDebugProject = (lat, lon) => {
      const p = new THREE.Vector3(...globe.earthPoint(lat, lon)).applyMatrix4(globe.earth.matrixWorld), o = (map && story.viewLevel() === 'japan' ? map.place : globe.project)(p, { x: 0, y: 0 });
      return { x: +o.x.toFixed(1), y: +o.y.toFixed(1), facing: +p.clone().normalize().dot(globe.camera.position.clone().sub(p).normalize()).toFixed(3) };
    };
    window.__sceneDebugLandIn = (x0, y0, x1, y1) => globe.tileDotsIn(x0, y0, x1, y1);
    window.__sceneDebugCloudWash = on => { map?.setClouds(on && clouds ? clouds.field : null); redraw(); return map ? map.clouds().on : null; };
    window.__sceneDebugRun = (seconds, dt = 1 / 30) => {
      let worst = 0;
      for (let t = 0; t < seconds; t += dt) { step(dt); worst = Math.max(worst, globe.japan().off); }
      if (!still) draw();
      return +worst.toFixed(4);
    };
  }

  layout();
  step(0);
  eye.park();
  mountOverlay();
  step(0);
  mount.appendChild(canvas);
  { const first = sectionInView(); if (first !== 'home') { story.focus(first); controls?.setSection(story.section()); } }
  if (typeof ResizeObserver === 'function') {
    const main = document.getElementById('main');
    if (main) new ResizeObserver(scheduleMeasure).observe(main);
  }
  addEventListener('scroll', stageScrolled, { passive: true });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; losses++; map?.clearGround(); if (mapS.plate === 'landed') mapS.plate = 'off'; stop(); giveRingBack(); document.body.setAttribute('data-scene-lost', ''); });
  canvas.addEventListener('webglcontextrestored', () => { lost = false; if (mapS.plate === 'refused' && mapS.plateErr === 0x9242) mapS.plate = 'off'; loadGround(); filmWas = ''; film?.reset(); document.body.removeAttribute('data-scene-lost'); if (still) { if (started) stillFrame(true); } else if (paused) oneFrame(); else start(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else { leaving = false; start(); } });
  if (navigator.userAgentData) addEventListener('beforeunload', () => { leaving = true; stop(); setTimeout(() => { leaving = false; start(); redraw(); }, 4000); });
  const relayout = () => { if (still) { if (started) stillFrame(); } else { needsLayout = true; if (paused) oneFrame(); } };
  addEventListener('resize', relayout, { passive: true });
  const watchRatio = () => {
    const mq = matchMedia(`(resolution: ${globalThis.devicePixelRatio || 1}dppx)`);
    const onChange = () => { mq.removeEventListener?.('change', onChange); relayout(); watchRatio(); };
    mq.addEventListener?.('change', onChange);
  };
  watchRatio();
  document.fonts?.ready?.then(() => { relayout(); });
  if (!still) {
    if (mode === 'ring') {
      if (document.body.hasAttribute('data-booting')) document.addEventListener('boot:done', startArrival, { once: true });
      else startArrival();
    }
  }
  const begin = () => {
    if (started) return;
    started = true;
    story.setStill(paused);
    takeRing();
    if (still) stillFrame(); else if (paused) oneFrame(); else start();
    syncMotion();
  };
  const precompile = typeof renderer.compileAsync === 'function'
    ? Promise.resolve().then(() => renderer.compileAsync(scene, globe.camera)).catch(() => {})
    : Promise.resolve();
  Promise.race([precompile, new Promise(resolve => setTimeout(resolve, 1500))]).then(begin);
  return { renderer, still, tier };
}
