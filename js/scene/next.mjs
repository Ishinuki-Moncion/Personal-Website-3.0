/* "Scene next", step 1: the composed hero (docs/rebuild/prototypes/hero/) in ONE WebGL context.
   The site's one scene (the older engine and its address switch were removed on 2026-11-30).
   js/scene-bootstrap.mjs owns __SCENE_STATUS, scene:ready and
   body[data-scene="unavailable"]; anything thrown here lands there.

   One renderer, one canvas, no post-processing. One scene drawn in this order:
     1. backdrop (opaque, full screen): night sky, the still black water with the ring in it, the floor grid under
        it, the projector's beam, the ring's dark body, line and halo (weather.mjs)
     2. starfield (additive)
     3. globe (additive): body with graticule and limb (writes depth), land dots and city lights,
        atmosphere, markers, ticks, arc, halo sprites, Tokyo halo rings, orbit ring
     4. the rain's rings and splashes on the water (additive)
   The study stacked two canvases and screen-blended the rain canvas over the globe canvas. Here the
   backdrop reproduces that blend over the void in its last line and paints the ring's body itself;
   the globe meshes that cross the ring and the floor are screen-blended over it, the small Tokyo
   pieces and the rain are additive (globe.mjs says why, with the measurement).

   The arrival (D16, "Ring, then Earth"): the first frames are the pure ring over the water; when the
   boot finishes (window.__sceneWarp, the boot's existing call) or at once when the boot is skipped,
   the Earth assembles inside it over INTRO_S and the scene settles with the globe inside the ring.
   Once per tab session. Under prefers-reduced-motion: the settled state as one still frame.

   Step 1b adds the eye (eye.mjs: one satellite on the existing orbit ring, the only thing that moves by
   itself), the photo-area marks, and their labels and keyboard buttons (overlay.mjs).

   Step F1b replaces the random starfield with the real sky (stars.mjs: the catalogue's stars where they stand at the
   scene's clock, turning only with the Earth's pose) and draws the eye larger, lit by
   the real sun (eye.mjs).

   Step 2 adds the journey (story.mjs: each section moves the view to its level, the state word names it, the
   veil keeps the copy brighter than the scene) and the controls (controls.mjs: the visitor can take over;
   the wheel and vertical swipes always stay the page's). */
import * as THREE from 'three';
import { classifyTier, standsStill, profileOf, floorDemotion, TIER_PROBE_KEY } from '../quality-policy.mjs?v=7';
import { composition, isPhone, pixelRatioFor, readHeroAnchors, PIXEL_BUDGET, PIXEL_BUDGET_SHARP, STAGE } from './layout.mjs?v=4';
import { createGlobe, INTRO_S, GLSL_GLOBE } from './globe.mjs?v=11';
import { createStars } from './stars.mjs?v=6';
import { createWeather, LIGHTS, MPAD } from './weather.mjs?v=7';
import { readShore, shoreAt, LEAVING } from './shore.mjs?v=1';   // R11
import { createEye } from './eye.mjs?v=11';
import { createOverlay, insideRing } from './overlay.mjs?v=5';
import { createStory, SECTIONS, LEAVE_E, LEVELS, lowWait } from './story.mjs?v=14';
import { PHOTO_PLACES, latLonToXYZ } from './data/places.mjs?v=2';
import { sunSubpoint } from './sky-math.mjs?v=1';   // T7 round 3: the time control's LIVE sun
import { spring, springStep, springLand, springSet } from './spring.mjs?v=1';   // M3
import { visitorOf } from './data/zones.mjs?v=1';   // where the amber line starts

const scriptStart = performance.now();

/* Tiers differ by counts and pixel ratio only. Stars (F1b): every tier has the 288 brightest in the first view;
   restStars more load after it (high: all 2,564 to magnitude 5.5; phones stop at 4.5, the first 632; lite none,
   and it requests nothing). */
/* Tiers differ by counts and pixel ratio only. high = the study's desktop look; mobile-rich = its
   phone counts at 1.5x; lite = fewer dots, no beam, 1x. Every tier also obeys the pixel budget. */
/* F1a: detail = the Earth's detail loaded after the first view (detail.mjs): 'desktop' the 0.5-degree world, 'phone'
   a 1-degree world; both with the Japan tile, the coasts and the night-light images. The lite tier loads none. */
/* GP1: glow = the glow pass's profile (glow.mjs GLOW_PROFILES); the lite tier has none.
   GV4: ladder = what the speed governor may take away when frames drop, in this order, one step at a time. */
const LADDER = ['resolution', 'glow', 'dots', 'clouds', 'rain'];
const PROFILES = {
  high: { candidates: 60000, restStars: 2564, ripples: 120, dprCap: 2, beam: true, detail: 'desktop', glow: 'desktop', ladder: LADDER, sharp: true },
  'mobile-rich': { candidates: 22000, restStars: 632, ripples: 56, dprCap: 1.5, beam: true, detail: 'phone', glow: 'phone', ladder: LADDER },
  lite: { candidates: 12000, restStars: 0, ripples: 40, dprCap: 1, beam: false, detail: null, glow: null, ladder: ['rain'] },
};
/* GV4: what each step saves. The resolution: three quarters of the pixel ratio (never under 0.75 of a css px). The glow:
   its source and blur redrawn every second frame, and at Tokyo no bloom and no shadows. The dots: 65% of the fine set (GitHub's globe: 0.65). The clouds:
   the contour lines out. The rain: half the rings and splashes. */
const GOV = { dprK: 0.75, dprMin: 0.75, glowEvery: 2, dots: 0.65, rain: 0.5 };
const FOOT_DIM = 0.3;    // the land outside the eye's footprint dims by this much at most (not on lite)
const ARRIVED_KEY = 'scene.next.arrived';
const RING_IN = 0.45;    // s: the ring comes up from the first frame
const HOLD = 0.5;        // s after the arrival starts: the pure ring alone, before the Earth assembles
const RIM = 0.8;         // the ring's strength (the study's default)
/* T2a, the cursor follow (the owner's original site): the Earth looks at the mouse or pen, turning so its face moves
   toward the cursor, on top of where the story points it (follow(), in mountScene). */
/* The amount is the owner's (2026-11-27): 3.5 and 2.5 degrees "feels too little"; he chose three times that on a real screen. */
const FOLLOW_YAW = 10.5;     // degrees of turn (left-right) at orbit with the cursor half a viewport from the Earth's centre
const FOLLOW_PITCH = 7.5;    // degrees of tilt (up-down) at orbit, the same way; both are divided by the zoom below orbit
/* M3: the follow and the floor's lean are critically damped springs (spring.mjs): the Earth starts after the cursor
   gently and turns round without a corner, and it is nine tenths of the way after 0.78 s, as the lerp it replaces
   (rate 3 a second) was after 0.77 s. One frequency for both, so the Earth and the floor answer the pointer together. */
const FOLLOW_W = 5;          // 1/s: the spring's natural frequency, the floor's lean too (LEAN_W)
const FOLLOW_EPS = 1e-4;     // degrees: nearer its target than this it lands on it exactly, so the scene comes to rest
const FOLLOW_BLEND_S = 0.6;  // s: it fades out under a drag and back in after the drag's take-over, over this long

export function mountScene({ probe = null } = {}) {
  const mount = document.getElementById('scene-root');
  if (!mount) throw new Error('#scene-root is missing');
  const query = new URLSearchParams(location.search);
  const sceneDebug = query.get('sceneDebug') === '1';
  /* P6 >>> the pause control (index.html .motion-toggle): the scene's motion can be paused and played, kept for the
     tab in sessionStorage['scene.motion'] ('paused' | 'play'). A visitor who prefers reduced motion gets the still
     scene by default, as before; pressing play is their own choice for this tab (the page loads again with the
     running scene). Paused, the scene draws a frame only when the page itself changes it (a scroll, a resize, a
     level button, something that has just loaded): nothing moves by itself. */
  const MOTION_KEY = 'scene.motion';
  let motionAsk = null;
  try { motionAsk = sessionStorage.getItem(MOTION_KEY); } catch { /* privacy modes: nothing is kept */ }
  const mqReduce = matchMedia('(prefers-reduced-motion: reduce)');
  const systemReduced = mqReduce.matches;
  const reduced = systemReduced && motionAsk !== 'play';
  /* <<< P6 */
  const coarse = matchMedia('(hover: none), (pointer: coarse)').matches;
  const small = matchMedia('(max-width: 760px)').matches;
  /* Is the browser going to draw this in software? It says so itself: asked for a context that must not be slow it refuses,
     and gives one when asked again without that, as three.js does below on this same canvas. A context given at once is the
     one three.js then finds there, so there is never a second. Asked with three.js's own attributes. */
  const canvas = document.createElement('canvas'); canvas.style.display = 'block';
  const software = !canvas.getContext('webgl2', { alpha: true, depth: true, stencil: false, antialias: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true });
  const device = { coarse, small, software, forced: query.get('tier') };
  const tier = classifyTier({
    reduced, ...device,
    probeTier: probe?.tier, probeReason: probe?.reason, probeDemoted: probe?.demoted === true,
    score: Number.isFinite(probe?.score) ? probe.score : null,
  });
  const still = standsStill({ tier, ...device, play: motionAsk === 'play' });
  const profile = PROFILES[profileOf({ tier, ...device })];
  /* T7: the Tokyo level's look (tokyo3d.mjs): ?time=<0..24, Tokyo hours>|dawn|dusk|evening pins the time (it drives the
     globe's own sun, so the Earth's day and night line and the Japan plate follow; none: Tokyo's time now) and
     ?weather=clear|cloud|rain the weather (none: clear). They are the visitor's switches: the time control writes them
     so a link carries its state. The designed bend is gentle; only ?sceneDebug=1 reads ?bend=gentle|none. */
  let tokyoLook;
  {
      const raw = query.get('time'), t = Number(raw), w = query.get('weather'), b = sceneDebug ? query.get('bend') : null;
      /* round 2: ?time=dawn|dusk|evening name the Sun's height (golden hour rising or setting at 3 degrees up, the blue
         hour at 6 under), solved for today with the globe's own fixed-hour sun (the same as tokyo-light.mjs
         timeAtElevation, kept here so nothing is fetched before TOKYO is asked for) */
      const NAMED = { dawn: [3, true], dusk: [3, false], evening: [-6, false] };
      let time = raw != null && raw !== '' && Number.isFinite(t) ? ((t % 24) + 24) % 24 : null;
      if (NAMED[raw]) {
        const now = new Date(), doy = Math.floor((now.getTime() - Date.UTC(now.getUTCFullYear(), 0, 0)) / 86400000), R = Math.PI / 180;
        const dec = 23.44 * Math.sin(2 * Math.PI * (doy - 81) / 365.25) * R, lat = 35.6762 * R;
        const elev = h => { let sl = 180 - (((h - 9) % 24 + 24) % 24) * 15; sl = ((sl + 540) % 360) - 180; return Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos((139.6503 - sl) * R)) / R; };
        let bd = Infinity;
        for (let i = 0; i <= 2400; i++) { const h = i / 100; if (NAMED[raw][1] ? h > 12 : h < 12) continue; const d = Math.abs(elev(h) - NAMED[raw][0]); if (d < bd) { bd = d; time = h; } }
      }
      tokyoLook = { time, named: NAMED[raw] ? raw : null, weather: ['clear', 'cloud', 'rain'].includes(w) ? w : 'clear', bend: ['gentle', 'none'].includes(b) ? b : 'gentle' };
  }
  const sunHour = tokyoLook.time != null ? (((tokyoLook.time - 9) % 24) + 24) % 24
    : sceneDebug && query.has('sun') && Number.isFinite(Number(query.get('sun'))) ? Number(query.get('sun')) : null;
  /* T7 round 3: the time control (tokyo-timeui.mjs) moves the globe's own sun: pinned to a Tokyo hour with the globe's
     fixed-hour form (globe.mjs setSun), or LIVE (the almanac's, once every 30 s). Written into globe.sun in place,
     before the globe and the city read it; nothing before the control has landed. An explicit ?sun= (debug: tests and
     captures pin the Sun with it) holds until the visitor picks a time in the control (a mark, the slider) or presses
     LIVE: the control's LIVE state on mounting never moves a pinned Sun (sunHeld). */
  let timeUI = null, liveSunT = 1e9, sunHeld = tokyoLook.time == null && sunHour != null;
  /* C9: a pinned time's sun, kept until the time asked for or the (UTC) date changes; it is still written into globe.sun
     at each call (the globe's update sets its own between the two calls a frame) */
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
      const p = pinnedSun.v; globe.sun.set(p[0], p[1], p[2]).normalize();
      return;
    } else {
      if ((liveSunT += dt) < 30) return;
      liveSunT = 0;
      ({ lat, lon } = sunSubpoint(Date.now()));
    }
    const p = latLonToXYZ(lat, lon); globe.sun.set(p[0], p[1], p[2]).normalize();
  }

  // ---------------------------------------------------------------- renderer (throws without WebGL2: the bootstrap reports it)
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: true, stencil: false, powerPreference: 'high-performance' });
  renderer.setClearColor(new THREE.Color('#05060a'), 1);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;   // the scene's shaders write the screen's values themselves; said so, one program serves the canvas and the water's small picture (mirror.mjs)
  renderer.info.autoReset = true;
  /* Z2 (inspection REMEASURE-1): three r187 checks a program the first time it is used (WebGLProgram getUniforms:
     getProgramInfoLog, both getShaderInfoLog, LINK_STATUS; about 100 ms on a level's first entry) while
     debug.checkShaderErrors is on, its default. Off for visitors; ?sceneDebug=1 (the tests, the captures) keeps it.
     So a shader error reaches the console only in debug runs (nothing here sets debug.onShaderError or reads
     renderer.diagnostics, which the check alone fills). */
  renderer.debug.checkShaderErrors = sceneDebug;
  /* Z1 (inspection T9): does a software rasteriser draw (SwiftShader, llvmpipe, Microsoft Basic Render)? Only there may
     the city's build slices grow with slow frames (tokyo3d.mjs sliceBudget). The plain RENDERER first (Firefox gives the
     real name there); the unmasked one only where RENDERER is the masked "WebKit WebGL" (Chromium, Safari). */
  const softGL = (() => {
    try {
      const gl = renderer.getContext(), SOFT = /swiftshader|llvmpipe|softpipe|software|basic render/i;
      let name = String(gl.getParameter(gl.RENDERER) || '');
      if (/^webkit webgl$/i.test(name)) { const x = gl.getExtension('WEBGL_debug_renderer_info'); if (x) name = String(gl.getParameter(x.UNMASKED_RENDERER_WEBGL) || ''); }
      return SOFT.test(name);
    } catch { return false; }
  })();

  /* The amber line starts at the city the visitor's time zone is named after (data/zones.mjs), or, in Japan and where the list has none, at Dallas. */
  const visitor = visitorOf(Intl.DateTimeFormat().resolvedOptions().timeZone);
  const globe = createGlobe({ candidates: profile.candidates, sunHour, footDim: profile.detail ? FOOT_DIM : 0, from: visitor });
  const stars = createStars({
    restCount: profile.restStars,
    earth: globe.earth, camera: globe.camera, uReveal: globe.U.uReveal,
    rest: globe.hero(),   // the sky is the room's: it stays put when the Earth turns
  });
  const weather = createWeather({ ripples: profile.ripples, beam: profile.beam, still });
  /* T2, the middle sections' light (weather.mjs LIGHTS): the cyan, the owner's choice of 2026-11-28. The trial's
     ?light=a|b|0 and its sessionStorage['scene.light'] are gone, and with them the copy's veil: the cyan's veil scale
     is 0, so no light left could draw it. */
  const light = 'c';
  weather.setLight(light);
  /* CL2, the live clouds (clouds.mjs, clouds-data.mjs): on at the Earth when images/live/clouds.json is fresh (MAX_AGE_H),
     loaded after the first frame on the tiers that load the detail (never on lite). ?clouds=0 turns them off for the
     tab (sessionStorage['scene.clouds'] = '0'; ?clouds=1 back on); ?sceneDebug=1&cloudsAge=ignore shows an old file. */
  const CLOUDS_KEY = 'scene.clouds';
  let cloudsOff = query.get('clouds') === '0';
  try {
    const asked = query.get('clouds');
    if (asked === '0' || asked === '1') sessionStorage.setItem(CLOUDS_KEY, asked);
    cloudsOff = sessionStorage.getItem(CLOUDS_KEY) === '0';
  } catch { /* privacy modes: the address alone chooses */ }
  const cloudsAgeIgnore = sceneDebug && query.get('cloudsAge') === 'ignore';
  let clouds = null;
  const cloudState = { state: 'off', t: null, ageH: null };
  /* EB2, the aurora (aurora.mjs, aurora-math.mjs): on at the Earth, loaded after the first frame on the tiers that load
     the detail (never on lite), beside the clouds. ?aurora=0 turns it off for the tab (sessionStorage['scene.aurora'] =
     '0'; ?aurora=1 back on). A failure to load leaves the scene as it was, silently. */
  const AURORA_KEY = 'scene.aurora';
  let auroraOff = query.get('aurora') === '0';
  try {
    const asked = query.get('aurora');
    if (asked === '0' || asked === '1') sessionStorage.setItem(AURORA_KEY, asked);
    auroraOff = sessionStorage.getItem(AURORA_KEY) === '0';
  } catch { /* privacy modes: the address alone chooses */ }
  let aurora = null;
  const auroraState = { state: 'off' };
  /* GP1 >>> the glow pass (glow.mjs): selective bloom over the ring's hot line, the city lights, the aurora, Tokyo's
     point and the arc. On by default, loaded after the first frame on the tiers that load the detail (never on lite)
     and faded in over GLOW_IN_S. ?glow=0 turns it off for the tab (sessionStorage['scene.glow'] = '0'; ?glow=1 on). */
  const GLOW_KEY = 'scene.glow', GLOW_DEFAULT = true, GLOW_IN_S = 0.8;
  let glowWanted = query.get('glow') === '1' || (GLOW_DEFAULT && query.get('glow') !== '0');
  try {
    const asked = query.get('glow');
    if (asked === '0' || asked === '1') sessionStorage.setItem(GLOW_KEY, asked);
    const kept = sessionStorage.getItem(GLOW_KEY);
    glowWanted = kept === '1' || (GLOW_DEFAULT && kept !== '0');
  } catch { /* privacy modes: the address alone chooses */ }
  let glow = null, glowK = 0;
  const glowState = { state: 'off' };
  /* <<< GP1 */
  /* GV4 >>> the live speed governor (governor.mjs, pure and unit tested): it watches the frames this visitor's device
     really draws and, when they drop under 50 a second for two and a half seconds, takes one thing away (the tier's
     ladder, above); it gives it back only after ten good seconds, and settles after two reversals. Loaded after the
     first frame; never under reduced motion (one still frame has no rate). ?govern=0 turns it off for the tab
     (sessionStorage['scene.govern'] = '0'; ?govern=1 on). Under ?sceneDebug=1 it is OFF unless ?govern=1 is given:
     the tests read sizes and counts that a step of the governor would change on a busy machine. */
  const GOVERN_KEY = 'scene.govern';
  let governWanted = sceneDebug ? query.get('govern') === '1' : query.get('govern') !== '0';
  try {
    const asked = query.get('govern');
    if (asked === '0' || asked === '1') sessionStorage.setItem(GOVERN_KEY, asked);
    const kept = sessionStorage.getItem(GOVERN_KEY);
    governWanted = sceneDebug ? kept === '1' : kept !== '0';
  } catch { /* privacy modes: the address alone chooses */ }
  let govPlain = false;   // the glow's step at the Tokyo level: no bloom, no shadows
  let governor = null, govLevel = 0, govFed = false, govDprK = 1, govCloudsOff = false;
  const ladder = still ? [] : profile.ladder;
  /* P7 >>> the sharp level (the site audit, 2.3). The pixel budget was a ceiling set in advance: 3.2 million pixels
     whatever the machine could do, so on a Retina laptop the scene was drawn 1.3 to 1.6 times softer than the page's
     own text, and under one drawn pixel a css pixel on a 27-inch or an ultrawide. The desktop tier now has one level
     ABOVE the ladder's top, level -1: the device's own ratio (2 at most) inside PIXEL_BUDGET_SHARP, and never under
     one drawn pixel a css pixel. The governor starts at level 0, today's budget, exactly as before, and steps up to
     the sharp level only after its ten good seconds; a device that then drops frames is stepped back to today's
     budget (its ordinary rules: two reversals and it stays). So no first frame costs more than it did.
     IT IS OFF UNLESS ASKED FOR, for now: ?sharp=earn lets the governor earn it as described, ?sharp=1 starts on it,
     ?sharp=0 puts it away again (kept for the tab: sessionStorage['scene.sharp']). Why not by default yet: at the
     Tokyo level the extra pixels do more than sharpen. Many more of the city's lit windows resolve, so the city
     grows visibly brighter at the step (the track's note has the crops), a look nobody has looked at and passed.
     To make it the default, treat a missing choice as 'earn' on the line that sets sharpUp below.
     Under reduced motion (the still scene) nothing earns it; it is there only with ?sharp=1. Phones keep their
     budget. */
  const SHARP_KEY = 'scene.sharp';
  let sharpAsk = query.get('sharp');
  try {
    if (sharpAsk === '0' || sharpAsk === '1' || sharpAsk === 'earn') sessionStorage.setItem(SHARP_KEY, sharpAsk);
    sharpAsk = sessionStorage.getItem(SHARP_KEY);
  } catch { /* privacy modes: the address alone chooses */ }
  if (sharpAsk !== '0' && sharpAsk !== '1' && sharpAsk !== 'earn') sharpAsk = null;
  /* T7 points2: with no choice made, the desktop tier EARNS it, at the Tokyo level only (where the window grids and
     edges gain the most: about 2.3 ms a frame on the owner's laptop); measured at 21:00 the city's mean brightness is
     the same with and without it (the old trial's jump is gone). Given back at once (sharpVeto, for the session) when
     two quarter-second windows running drop under 50 fps. ?sharp=1 and ?sharp=earn keep their old meaning (every level). */
  const sharpDefault = sharpAsk === null;
  const sharpUp = !still && profile.sharp && (sharpAsk === 'earn' || sharpAsk === '1' || sharpDefault) ? 1 : 0;   // the governor's levels above the ladder's top
  let sharpNow = Boolean(profile.sharp) && sharpAsk === '1';
  if (sharpNow) govLevel = -sharpUp;
  let sharpLive = sharpNow, sharpVeto = false, sharpWin = { t0: 0, n: 0, slow: 0 }, sharpLiveAt = 0;
  /** The sharp level as drawn: earned by default at the Tokyo level only, never after a veto. */
  const sharpWanted = () => sharpNow && !sharpVeto && (!sharpDefault || story.viewLevel() === 'tokyo');
  /* <<< P7 */
  /** Put the scene at a level of the ladder: everything up to it taken away, everything past it given back
      (level -1, where the tier has it: the sharp level on top of everything). */
  function applyGovernor(level) {
    govLevel = level;
    const taken = name => { const i = ladder.indexOf(name); return i >= 0 && level > i; };
    const sharp = sharpUp === 1 && level < 0;
    if (sharp !== sharpNow) { sharpNow = sharp; needsRatio = true; }   // P7 (T13: the pixel ratio only)
    const dprK = taken('resolution') ? GOV.dprK : 1;
    if (dprK !== govDprK) { govDprK = dprK; needsRatio = true; }
    glow?.setEvery(taken('glow') ? GOV.glowEvery : 1);
    govPlain = taken('glow'); film?.setPlain(govPlain); city?.setPlain(govPlain); mirror?.setEvery(govPlain ? 4 : 2);
    globe.setDensity(taken('dots') ? GOV.dots : 1);
    govCloudsOff = taken('clouds'); clouds?.setOn(!govCloudsOff);
    weather.setDensity(taken('rain') ? GOV.rain : 1);
  }
  /* <<< GV4 */
  const eye =createEye({ globe, detail: tier !== 'lite' });   // lite: a point and its label
  globe.root.add(eye.mesh);
  /* Step L1: the eye's words for Tokyo, one source for its label and for the page's status line. */
  const eyeWords = () => (globe.tokyoIsNight() ? 'Night over Tokyo' : 'Day over Tokyo');
  const statusLine = document.querySelector('.sys-online');
  let statusNight = null;
  const scene = new THREE.Scene();
  const [backdrop, ...rain] = weather.meshes;
  scene.add(backdrop, stars.mesh, stars.water, globe.root, ...rain);

  // ---------------------------------------------------------------- step 2: the journey (story.mjs) and the controls (controls.mjs)
  /* The orbit level's draw set is the globe, the eye and the marks; the Japan and Tokyo stand-ins share it until
     steps 3 and 4 give them their own. The ring level draws none. */
  /* Step L2: the journey's share (drawA) is multiplied by the stage's strength (stage.k, below) wherever it is set. */
  /* LV1: the Japan level has its own draw set, the ink map (japan.mjs), loaded the first time the visitor heads for that
     level or shows the intent to (loadMap). Until it has landed (or if it fails) the hologram stands in for it: the
     globe takes the map's share too. */
  /* LV2: the Tokyo level has its own draw set too, the city of light (tokyo.mjs), by the same rule, on the tiers that
     load the Earth's detail only: on the lite tier it never loads and the hologram stands in for it (as today). */
  let drawA = 1, japanA = 0, tokyoA = 0, globeA = 1;
  let shore = { hero: null, close: null }, shoreFrom = 0, shoreK = 1;   // R11: the far shore (weather.mjs setShore): its room at the two ends (measureStage); shoreFrom: where its lights begin at this scroll (seenAs); shoreK: a test's share of its light
  const stage = { k: 1, y: 0, zone: [0, 0], bands: new Float64Array(0), n: 0, moving: [], measures: 0 };
  const mapS = { state: 'waiting', requestedAt: null, landedAt: null, buildMs: null, why: null, plate: 'off', plateFile: null, plateMs: null };
  const cityS = { state: profile.detail ? 'waiting' : 'off', requestedAt: null, landedAt: null, buildMs: null, why: null };
  let map = null, city = null;
  /* The Tokyo level is drawn on a film of its own (tokyo-film.mjs), developed into the ring by one quad. Where the city itself
     is not drawn (the lite tier, or a device with no half-float picture) a still of its opening view stands there instead
     (tokyo-still.mjs), fetched by the same rule: on the intent or the first need. */
  let film = null, tokyoStill = null;
  let mirror = null, mirrorK = 0;   // the picture of what is in the ring, for the water (loadMirror, below)
  const stillS = { state: 'waiting', name: null };
  let compiling = null;   // { o, s }: the level whose programs compileAsync is linking (draw() counts frames that drew it)
  /* Z1 (inspection E11): the world coast ({ coords, offsets }, read only by both) decoded once a page, by whichever of the
     Earth's detail and the Japan map needs it first */
  let worldCoast = null;
  const coastWorld = CW => (worldCoast ??= CW.decodeCoastWorld());
  /* What has landed does not take the hologram's place from one picture to the next: it comes in over LAND_IN_S seconds (at once where no time runs). */
  const LAND_IN_S = 0.4; let mapIn = 0, cityIn = 0;
  const inK = (there, k) => (!there ? 0 : still || paused ? 1 : k * k * (3 - 2 * k));
  let cityUp = false;     // the city may be seen: everything it draws has been drawn once unseen (warmCity). Until then the hologram stands in for it
  function applyDraw() {
    if (city && !cityUp) cityUp = warmed();
    const landed = inK(Boolean(map), mapIn), up = tokyoStill ? 1 : inK(cityUp, cityIn);
    globeA = Math.min(1, drawA + japanA * (1 - landed) + tokyoA * (1 - up));
    globe.setFade(globeA * stage.k); eye.setFade(globeA * stage.k);
    if (map) map.setFade(japanA * stage.k * landed);
    if (city) { const a = tokyoA * stage.k * up; city.setFade(a); film.setFade(a); }
    if (tokyoStill) tokyoStill.setFade(tokyoA * stage.k);
    globe.setStandIn(Math.max(japanA * stage.k * landed, tokyoA * stage.k * up));
  }
  const mapFade = () => (map ? map.fade() : 0);
  /* P6b: paused, a level is never left half-drawn. The Japan map draws itself in (its ink, then its plate and its
     names) on the frame loop, and paused there is no loop: asked for while paused, it showed blank paper. So while
     paused the map at the Japan level is given its finished state before the frame is drawn. */
  const settleLevel = () => {
    if (!paused) return;
    if (map && story.viewLevel() === 'japan') map.finish();
    if (city && story.viewLevel() === 'tokyo') city.finish();   // the city's fade-up from its lights, the same
  };
  const drawSets = {
    globe: { set(a) { drawA = a; applyDraw(); } },
    japan: { set(a) { japanA = a; applyDraw(); } },
    tokyo: { set(a) { tokyoA = a; applyDraw(); } },
  };
  /* T7 THE DIVE between the JAPAN and TOKYO levels (story.mjs runs its progress tau; this is its picture). One scale
     carries the whole way: s, the ground distance (m) from the ring's centre to its edge as the centre's own scale
     reads it. Seen straight down with the limb on the ring, a ball of any radius maps the ground at distance g to
     the ring radius u / (1 + u^2 / 4) (u = g / s), so the ink globe (the paper cast from the ring: japan.mjs setDive)
     and the city (a camera straight down at 1.2 s over a ground bent to radius s / 0.6: tokyo3d.mjs setDive) draw the
     same picture at the same s, the map's Tokyo under the city's own. s falls from the Japan level's frame to
     DIVE.sEnd on a ramp (gathering speed, then easing into the landing) over the first zEnd of tau, the globe's
     centre drifting onto the city's centre as the square of the scale (so Tokyo glides to the middle); the city fades
     in over cityIn as a disc (mask, inside the baked ground) on the zooming map, which stays round it until the city's
     own cap fills the ring (mapOut); from s3 the city's camera comes down and turns to the level's own camera, its
     ball relaxing to the level's bend, the flat lens growing into the level's fisheye (only once the map has gone: until then
     both draw through the flat one, or their pictures would part), the haze, the flat roofs (unbuilt blocks seen from high above), the cursor's
     follow and the names coming back to the level's own as it lands. */
  const DIVE = { sEnd: 4000, plain: [170000, 380000], cityIn: [140000, 50000], mapOut: [5200, 4600], plainOut: [7500, 4600], mask: [6200, 9900], join: [1500000, 40000], hRatio: 1.2, zEnd: 0.7, s3: 0.6, zCap: 9, accel: 0.35, decel: 0.25, v0: 0.3, fogT: 3000, ink: [1.1, 1.8], held: 0.28, tones: 0.35 };   // held: a fall that waits for the city waits above this tau (story.mjs DIVE_HOLD); tones: see apply; plainOut: the plain goes with the map, but begins earlier: its lights went out in a frame or two by night (from 12000 on the wards stand in the dark too long)
  const R_E = 6371000, DIVE_C = { x: -260, y: 440 }, DIVE_MX = 90429.47367026923, DIVE_MY = 110950;   // the baked ground's centre (tokyo.mjs ground metres; diveBase() says the same)
  const DIVE_LL = { lat: 35.66 + DIVE_C.y / DIVE_MY, lon: 139.77 + DIVE_C.x / DIVE_MX };
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  /* the zoom's ramp over its share of tau: from v0 of its top speed at once (it moves from the first frame), gathering
     speed over accel, steady, then easing to rest over decel */
  const diveRamp = u => {
    const a = DIVE.accel, b = DIVE.decel, w0 = DIVE.v0, v = 1 / (1 - a / 2 - b / 2 + w0 * a / 2);
    u = Math.min(1, Math.max(0, u));
    if (u < a) return v * (w0 * u + (1 - w0) * u * u / (2 * a));
    const at = v * (w0 * a + (1 - w0) * a / 2);
    return u > 1 - b ? 1 - v * (1 - u) * (1 - u) / (2 * b) : at + v * (u - a);
  };
  /** The globe's magnification at orbit (globe.mjs placeCamera m0), from the ring's layout. */
  const diveM0 = () => { const L = globe.layout, ndcR = L.r / (L.h / 2), d0 = 1 / Math.sin(Math.atan(ndcR * Math.tan(11 * Math.PI / 180))); return Math.sqrt((d0 + 1) / (d0 - 1)); };
  let diveFollowZ = null, diveLast = null;
  /* Who presses TOKYO first of all falls into a finished city: the low buildings and their ground are built while the fall waits over Japan, and once nothing else is missing it waits for them too, LOW_WAIT ms at the
     most (story.mjs lowWait). Built after the fall, the near shore landed as painted roofs and turned into its true ground up to 0.7 s after the picture had come to rest. */
  const PLAIN_WAIT = 700, LOW_WAIT = sceneDebug && query.has('lowWait') ? Number(query.get('lowWait')) : 600, lowDone = lowWait(LOW_WAIT);
  /* A first visitor who presses TOKYO at once falls too: a map that is still coming is a reason to wait before Japan (the hologram stands there), as long as the city is not in either and MAP_WAIT ms
     longer at the most; without it there is no fall, and the city took the globe's place in one picture. */
  const MAP_WAIT = 1500, mapComing = () => mapS.state !== 'failed' && (cityS.state !== 'landed' || performance.now() - cityS.landedAt < MAP_WAIT);
  let plain = null, plainAt = -Infinity, tonesAt = -Infinity; const plainS = { state: 'waiting', made: null };   // the land round the city, over the map and under it, from DIVE.plain[1] down (tokyo-plain.mjs)
  const diveOff = () => { map?.setDive(null); city?.setDive(null); plain?.set(); tonesAt = -Infinity; diveFollowZ = null; };
  const diveCtl = {
    here: () => Boolean(map),
    enabled: () => !still && !paused && Boolean(profile.detail) && (Boolean(map) || mapComing()) && cityS.state !== 'failed' && cityS.state !== 'off',
    ready: (fromEarth = false) => Boolean(city) && cityS.state === 'landed' && warmed() && (plainS.state !== 'loading' || performance.now() - cityS.landedAt > PLAIN_WAIT)   // with the land it falls over, if that is not long in coming
      && (!fromEarth || lowDone(city.parts().b.state, performance.now())),
    apply(tau, base) {
      if (tau <= 0 || tau >= 1 || !map) { diveOff(); diveLast = { tau }; return tau >= 1 ? { map: 0, city: 1 } : { map: 1, city: 0 }; }
      const k0 = diveM0(), Lj = Math.log(LEVELS.japan.zoom * k0), Lb = base.lz + Math.log(k0), Le = Math.log(R_E / DIVE.sEnd);
      const L = Lb + (Le - Lb) * diveRamp(tau / DIVE.zEnd);
      const sigma = Math.exp(-L), s = sigma * R_E;
      // the globe: its centre onto the city's as the square of the scale; the map until the city's cap fills the ring
      const pc = globe.poseFor(DIVE_LL.lat, DIVE_LL.lon, base.spin);
      const kc = Math.min(1, (sigma * Math.exp(Lb)) ** 2);
      const spin = pc.spin + (base.spin - pc.spin) * kc, tilt = pc.tilt + (base.tilt - pc.tilt) * kc;
      const mapK = 1 - sm(Math.log(R_E / DIVE.mapOut[0]), Math.log(R_E / DIVE.mapOut[1]), L);
      const plainK = 1 - sm(Math.log(R_E / DIVE.plainOut[0]), Math.log(R_E / DIVE.plainOut[1]), L);
      diveFollowZ = 1 / (k0 * sigma);
      if (mapK > 0) {
        globe.setPose(spin, tilt);
        globe.setZoom(Math.min(DIVE.zCap, diveFollowZ));
        const h = 2 * sigma * sigma / (1 - sigma * sigma);
        /* T7 points: the join: from DIVE.join[0] to [1] (ground metres to the ring's edge) the map takes the city's ground tones
           (points2: over the whole zoom from the Japan level's frame, so no moment reads as a cut; shaded as a ball) */
        const tones = city ? city.diveTones() : null;
        /* a city that comes while the fall waits for it: its ground's tones, and the land round it, come in over DIVE.tones seconds, not in one frame (there when the fall began, they are simply there) */
        if (!tones) tonesAt = Infinity; else if (tonesAt === Infinity) tonesAt = clock;
        const tonesIn = tones ? sm(0, DIVE.tones, clock - tonesAt) : 0;
        const join = tones ? { k: 0.95 * tonesIn * sm(Math.log(R_E / DIVE.join[0]), Math.log(R_E / DIVE.join[1]), L), land: tones.land, sea: tones.sea, air: tones.air, sun: tones.sun } : null;
        map.setDive({ h, tanL: 1 / Math.sqrt(h * (2 + h)), ink: 1 - sm(Lj + Math.log(DIVE.ink[0]), Lj + Math.log(DIVE.ink[1]), L), ortho: sm(Lj + Math.log(1.05), Lj + Math.log(3), L), join });
        plain?.set({ x: -((spin - pc.spin) * 180 / Math.PI) * DIVE_MX, y: ((tilt - pc.tilt) * 180 / Math.PI) * DIVE_MY, s, tones, k: plainK * stage.k * (1 - sm(Math.log(DIVE.plain[0]), Math.log(DIVE.plain[1]), Math.log(s))) * Math.min(tonesIn, sm(0, DIVE.tones, clock - plainAt)) });
      } else { map.setDive(null); plain?.set(); }
      let cityK = 0;
      if (city) {
        cityK = sm(Math.log(R_E / DIVE.cityIn[0]), Math.log(R_E / DIVE.cityIn[1]), L);
        if (city.progress() < 1) city.finish();   // the dive is the city's entrance: no draw-in from its lights
        const B = city.diveBase(), kE = 1 / (2 * R_E);
        // straight down over the globe's own centre (the city's centre until the drift has closed), north up
        const tx = DIVE_C.x - ((spin - pc.spin) * 180 / Math.PI) * DIVE_MX, ty = DIVE_C.y + ((tilt - pc.tilt) * 180 / Math.PI) * DIVE_MY;
        const H = DIVE.hRatio * s, k2 = H / (4 * s * s);
        const q = Math.min(1, Math.max(0, (tau - DIVE.s3) / (1 - DIVE.s3))), e = q * q * (3 - 2 * q);
        const lerp = (a, b) => a + (b - a) * e, loglerp = (a, b) => Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * e);
        const hd = ((B.heading + 180) % 360 + 360) % 360 - 180;
        const kT = loglerp(k2, B.bendK + kE), grow = Math.exp(9 * q * q);
        city.setDive({
          tilt: lerp(0, B.tilt), heading: lerp(0, hd), dist: loglerp(H, B.dist), half: lerp(Math.atan(1 / DIVE.hRatio) * 180 / Math.PI, B.half), lens: B.lens * sm(0.12, 1, q),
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
  /* The open layout. The owner, 2026-11-26: "The globe seems to be the main focus like this design. Maybe the
     globe is just there in the beginning and the end ... its just very weird to have everything to the left."
     The Earth is the opening and the closing shot: leaving the hero it passes up and out, growing as it comes
     (the visitor flies on under it); the sections between have the room alone and the page's full width; at
     the close it comes back down the same way. Its place follows a smoothed scroll position (presence, below);
     its strength also obeys the stage's rule, on every screen: never over the page's content. */
  /* THE HAND at the Tokyo level: a place of the page to a place of the ring (ring radii from its centre, y up), and the city
     turns under it (tokyo3d.mjs). Only while the level is at rest there: in the fall the globe keeps it, as it always did. */
  const inRing = (x, y) => [(x - disc.cx) / disc.r, (disc.cy - y) / disc.r];
  let handOn = false;
  const hand = {
    on: () => Boolean(city) && story.viewLevel() === 'tokyo' && !story.diving() && city.fade() > 0.99,
    drag(dx, dy, x, y) { if (!handOn) { city.grab(...inRing(x - dx, y - dy)); handOn = true; } city.drag(...inRing(x, y)); },
    push(dx, dy) { city.push(dx / disc.r, -dy / disc.r); },
    look(x, y) { city.look(...inRing(x, y)); },
    letGo() { if (handOn) { handOn = false; city?.letGo(); } },
  };
  /** What stands under a point of the page: { lat, lon, x, y }, through the lens that draws the level; null in the sky. */
  const pickAt = (x, y) => { const g = hand.on() ? city.pick(...inRing(x, y)) : globe.pick(x, y); return g ? { lat: g.lat, lon: g.lon, x, y } : null; };
  const story = createStory({
    globe, eye, drawSets, still, dive: diveCtl, hand,
    onAim(level) { controls?.setLevel(level); lightRing(); },
    onArrive({ level, cause, section }) {
      arrivals.push(`${section}:${level}:${cause}`); if (arrivals.length > 20) arrivals.shift();
      settleLevel();                   // P6b: paused, the level arrived at is shown finished
      if (still || paused) redraw();   // P6: paused, a cut (a level button, the take-over lapsing) is drawn at once
    },
  });
  /* effects.js leaves the page's boxed state word to the scene, and the scene announces nothing: the journey
     keeps one view from the hero to the close, so no section arrives at a level of its own */
  window.__sceneOwnsStateWord = true;

  /* R4: one ring of light runs out over the water when the visitor arrives and when the level, the hour or the weather changes. Never by itself, and not
     while the ring is away or the scene stands still. R9: a press on the water, where nothing else is, sends one small ripple out from there. */
  function lightRing() { if (started && !still && !paused && stage.k > 0.5) weather.pulse(); }
  if (!still) addEventListener('pointerdown', e => {
    if (paused || !started || e.button !== 0 || stage.k <= 0.5 || !(e.target instanceof Element) || e.target.closest('a, button, input, select, textarea, label, nav, img, video, dialog, [role="button"], [contenteditable]')) return;
    if (Math.hypot(e.clientX - disc.cx, e.clientY - disc.cy) > disc.r * 1.02) weather.touch(e.clientX / innerWidth, e.clientY / innerHeight);
  }, { passive: true });

  // ---------------------------------------------------------------- composition and size
  let W = 1, H = 1, DPR = 1, laidOut = false;
  let comp = composition(innerWidth, innerHeight), copyAt = { right: 0, top: 0, bottom: 0 };
  const buffer = new THREE.Vector2();

  // ---------------------------------------------------------------- the stage
  /* Where the Earth stands (at the hero and the close), its STRENGTH, 0 to 1, follows the page: 1 while no text of the page (nor a photograph) is inside the stage's
     zone, the disc's box and a gap above and below it; going to 0 as the nearest copy moves into the zone from
     below or still sits in it from above. Over STAGE_FADE px of scroll, on a curve that is under a half by the time
     copy reaches the disc itself (24 px into the zone). The page's boxes are read at layout (on resize, when the
     fonts are ready, when #main changes size, as the gallery's photographs get theirs, and after a section's
     reveals): per frame the strength is arithmetic on scrollY over those page offsets, no DOM read. Everything of
     the disc follows it: the Earth, the ring and its body, the eye, the scene's labels, the level buttons, the disc's
     light on the water, and the stars' mask behind the disc; the sky and the water stay.
     It is a function of the scroll position, so it needs no easing and is the same under reduced motion. */
  const stageOn = document.documentElement.dataset.scene === 'next';
  const STAGE_DEAD = 3, STAGE_FADE = 64;
  const svhProbe = document.createElement('div');   // the stylesheet's svh, which the stage's radius is made of
  Object.assign(svhProbe.style, { position: 'fixed', left: '0', top: '0', width: '0', height: '100svh', visibility: 'hidden', pointerEvents: 'none' });
  mount.appendChild(svhProbe);
  const STAGE_SKIP = '.sr-only, .scene-levels, .scene-targets, script, style, noscript, template, [hidden]';
  const STAGE_MEDIA = 'img, video, .shot';   // photographs (the gallery's are buttons with a background image)
  function measureStage() {
    const main = document.getElementById('main');
    if (!stageOn || !main) { stage.n = 0; stage.moving = []; return; }
    stage.zone = [comp.cy - comp.r - STAGE.gap, comp.cy + comp.r + STAGE.gap];
    /* on desktop only what stands in the disc's own columns can be under it: the hero's and the close's copy keep
       to the left of the ring */
    /* (the disc at rest: as it leaves it grows wider than this, but by then it has risen clear of the copy beside it).
       The two ends' own copy is left out altogether there: the hero and the close are composed with their copy
       left of the ring (tests/browser/scene-open.spec.mjs holds that for the close), and the hero's name cannot be measured
       by its letters while its entrance scrambles them (a wide scramble counted as under the disc, and the Earth
       stayed hidden on the hero). */
    const xFilter = !comp.phone, x0 = comp.cx - comp.r - 12, x1 = comp.cx + comp.r + 12;
    const ENDS = '#home, #contact';
    const close = document.getElementById('contact');
    /* the close is complete where an anchor jump to Contact lands: the section's top less its scroll margin (64 to
       96 px on desktop, 0 on phones), so a jump from the nav finds the Earth in its place, not a tenth out */
    const closeMargin = close ? parseFloat(getComputedStyle(close).scrollMarginTop) || 0 : 0;
    PRES.closeAt = close ? Math.min(close.getBoundingClientRect().top + scrollY - closeMargin, document.documentElement.scrollHeight - innerHeight) : Infinity;
    const sy = scrollY, spans = [];
    /* where a box is laid out, not where a reveal paints it mid-way (translate 28 px, scale 0.94): undo the
       transform of its [data-reveal] ancestor, read once per element */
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
    const sub = main.querySelector('.hero-sub');   // the hero's sentence is drawn by a pseudo element
    if (sub && !xFilter) { const b = sub.getBoundingClientRect(); add(sub, b.top, b.bottom); }
    /* The hero's name, by its own box (the review of this step). Its lines are set at line-height 0.82, so the
       glyphs stand outside their line boxes, and its entrance gives each letter a box of its own while it
       scrambles: measured letter by letter in the middle of that, the band came out short (WebKit, 360 x 640:
       the Earth at 0.004 of its strength with the name over its centre). The element keeps two lines' height
       from the start (its min-height); a quarter of the type size more at each end covers the glyphs. */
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
    /* one sorted list of disjoint bands: what lies where down the page */
    const order = [];
    for (let i = 0; i < spans.length; i += 2) order.push(i);
    order.sort((a, b) => spans[a] - spans[b]);
    const bands = [];
    for (const i of order) {
      const t = spans[i], b = spans[i + 1], n = bands.length;
      if (n && t <= bands[n - 1] + 1) bands[n - 1] = Math.max(bands[n - 1], b);
      else bands.push(t, b);
    }
    /* a parallax element (the About portrait and its tag) drifts with the scroll by its speed, through the CSS
       timeline or effects.js, both the same line: translateY = speed * (scrollY + innerHeight / 2 - its laid-out
       centre). It is one moving band: its laid-out box, read back from the painted one at this scroll position. */
    stage.moving = [];
    for (const el of main.querySelectorAll('[data-parallax]')) {
      const k = mqReduce.matches ? 0 : parseFloat(el.getAttribute('data-parallax')) || 0.1, hgt = el.offsetHeight;   // the page's own motion follows the system's preference, whatever the scene was asked
      if (hgt < 2) continue;
      /* its laid-out place from the offsets, which no transform moves (the drift may not have been applied yet:
         effects.js writes it on the first scroll, a scroll timeline once it has resolved) */
      let top = 0;
      for (let e = el; e; e = e.offsetParent) top += e.offsetTop;
      const centre = top + hgt / 2;
      stage.moving.push({ k, top, bottom: top + hgt, centre, half: innerHeight / 2 });
    }
    stage.bands = Float64Array.from(bands);
    stage.n = bands.length / 2;
    shore = readShore(comp, innerHeight, PRES.closeAt, exitWay(innerHeight));   // R11: where the far shore's lights may stand, at the hero and at the close
    stage.measures++;
  }
  let measureTimer = 0;
  /* C4: and the glow's targets, which a change of the viewport's size leaves to this debounce (layout). What was measured again is drawn again (drawnAs) */
  const scheduleMeasure = () => { clearTimeout(measureTimer); measureTimer = setTimeout(() => { measureStage(); glow?.resize(buffer.x, buffer.y); drawnAs = ''; stageScrolled(); }, 120); };
  /** The stage's strength with the page scrolled to y (arithmetic only). */
  function stageAt(y) {
    if (!stage.n && !stage.moving.length) return 1;
    const zt = y + stage.zone[0] + PRES.dy, zb = y + stage.zone[1] + PRES.dy + PRES.dr * 2, B = stage.bands;   // the zone travels with the disc
    let lo = 0, hi = stage.n;   // the first band that ends below the zone's top (the bands are disjoint: their ends are sorted too)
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
  /** The page's side of the strength: the level buttons and the scene's labels (DOM writes only when it changes). */
  function applyStage() {
    controls?.setStrength(stage.k);
    const q = Math.round(stage.k * 100) / 100;
    if (labelsRoot && q !== labelsK) { labelsK = q; labelsRoot.style.opacity = q < 1 ? String(q) : ''; }
  }
  /* Where the Earth is, 0 (in its place) to 1 (gone above the top). */
  const PRES = { e: 0, y: scrollY, t: performance.now(), closeAt: Infinity, dy: 0, dr: 0 };
  const disc = { cx: comp.cx, cy: comp.cy, r: comp.r };
  const EXIT_GROW = 0.4, EXIT_RATE = 9, EXIT_LEAD = 1.08;
  function placeDisc(e) {
    const r = comp.r * (1 + EXIT_GROW * e);
    disc.cx = comp.cx; disc.r = r; disc.cy = comp.cy - e * (comp.cy + r + 0.06 * H);
    PRES.dy = disc.cy - disc.r - (comp.cy - comp.r); PRES.dr = disc.r - comp.r;
    globe.resize({ w: W, h: H, cx: disc.cx, cy: disc.cy, r: disc.r, dpr: DPR });
    weather.place({ w: W, h: H, dpr: DPR, disc: { ...comp, cx: disc.cx, cy: disc.cy, r: disc.r }, horizon: comp.horizon, reflCap: comp.reflCap, imageTop: comp.imageTop });
  }
  /** The scroll its way out takes, on a page h px high: a little less than the distance it has to go, so it stays ahead of the page. */
  const exitWay = h => Math.max(0.35 * h, (comp.cy + comp.r * (1 + EXIT_GROW) + 0.06 * h) / EXIT_LEAD);
  /** Move the Earth to where the scroll puts it; returns its share from the path alone (it fades as it goes). */
  function presence() {
    const now = performance.now(), dt = Math.min(0.25, Math.max(0, (now - PRES.t) / 1000));
    PRES.t = now;
    PRES.y = still || paused ? scrollY : PRES.y + (scrollY - PRES.y) * (1 - Math.exp(-dt * EXIT_RATE));   // P6: paused, it is where the scroll puts it
    if (Math.abs(scrollY - PRES.y) < 0.5) PRES.y = scrollY;
    const span = exitWay(H);
    const out = Math.min(1, Math.max(0, PRES.y / span));
    const back = Math.min(1, Math.max(0, (PRES.y - (PRES.closeAt - span)) / span));
    let e = 1 - Math.max(1 - out, back);
    if (still) e = e < 0.5 ? 0 : 1;   // reduced motion: there or not, no travel
    if (e !== PRES.e) { PRES.e = e; placeDisc(e); }
    return 1 - smooth(0.72, 1, e);
  }

  /* Reduced motion: a scroll draws the still frame again when it changes something in it, and only then: most of the page has the
     Earth away and nothing in the room to change, and a scroll asks every frame (drawn in software a picture takes 0.07 to 0.4 s).
     seenAs: what a scroll can change in it: the strength, the Earth there or gone, which end of the page, the section's light, where the shore's lights begin.
     (Not where the page was measured again: there it is always drawn, scheduleMeasure.) */
  const seenAs = () => `${stage.k.toFixed(3)}|${PRES.e.toFixed(4)}|${PRES.y > PRES.closeAt / 2}|${story.veil().toFixed(3)}|${story.solid().toFixed(3)}|${shoreFrom}`;
  let stageQueued = false, drawnAs = '';
  function stageScrolled() {
    if (!still && !paused) return;
    stage.y = scrollY;
    if (!started || stageQueued || lost) return;
    stageQueued = true;
    requestAnimationFrame(() => { stageQueued = false; if (!lost) { step(0); if (seenAs() !== drawnAs) draw(); } });
  }

  /* T13 = C5 (inspection 2026-11-29): the sharp level switches at every press to or from Tokyo on a desktop that earned
     it, and the governor's resolution step changes the ratio too. Neither changes the viewport, the composition or the
     page, so those ask for the pixel ratio only (needsRatio): the same calls with the same arguments as a full layout
     on the same viewport, less the page's reads and writes (the svh probe, the composition, the stage's measuring, the
     stage's variables, the level buttons, the scales that follow the composition). */
  const layouts = { full: 0, ratio: 0 };
  /** The layout a flag asks for, if any; true when one ran. A full layout covers a ratio change. */
  function relayoutIfNeeded() {
    if (needsLayout) { needsLayout = needsRatio = false; layout(); return true; }
    if (needsRatio && laidOut) { needsRatio = false; layout(true); return true; }
    return false;
  }
  function layout(ratioOnly = false) {
    const w = ratioOnly ? W : innerWidth, h = ratioOnly ? H : innerHeight;
    layouts[ratioOnly ? 'ratio' : 'full']++;
    sharpLive = sharpWanted();   // T7 points2
    const base = sharpLive ? pixelRatioFor(w, h, profile.dprCap, undefined, PIXEL_BUDGET_SHARP, 1) : pixelRatioFor(w, h, profile.dprCap);   // P7
    const dpr = govDprK < 1 ? Math.min(base, Math.max(GOV.dprMin, base * govDprK)) : base;   // GV4: the governor's resolution step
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
    const anchors = readHeroAnchors(), phone = isPhone(w, h);
    comp = composition(w, h, phone ? anchors : null, { stage: stageOn, svh });
    /* the hero's words, for the stars, which keep clear of them (R5): beside the ring, from the kicker down to the horizon; on a phone all that lies under the ring */
    copyAt = phone ? { right: Infinity, top: comp.cy + comp.r + 6, bottom: h } : { right: comp.cx - comp.r - 96, top: (anchors.kicker?.top ?? 170) - 20, bottom: h * comp.horizon };
    /* C4 (inspection 2026-11-29): a window drag resizes every frame. The canvas follows each frame, but the page's text
       (measureStage) and the glow's targets (disposed and allocated again) wait for the drag to end, behind the
       measuring's own debounce (scheduleMeasure, 120 ms), which then also draws the paused or still scene again.
       Meanwhile the stage's zone follows the disc and the glow's blur is drawn into its old targets. */
    const resized = laidOut && (w !== W || h !== H);
    if (resized) { shore = { hero: null, close: null }; if (stageOn) stage.zone = [comp.cy - comp.r - STAGE.gap, comp.cy + comp.r + STAGE.gap]; scheduleMeasure(); }
    else measureStage();
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h);
    renderer.getDrawingBufferSize(buffer);
    if (!resized) glow?.resize(buffer.x, buffer.y);   // GP1
    globe.resize({ w, h, cx: comp.cx, cy: comp.cy, r: comp.r, dpr });
    globe.U.uRes.value.copy(buffer);
    stars.resize(w, h, dpr, comp.cx, comp.cy);
    stars.setHorizon(comp.horizon, h, dpr); stars.setCopy(copyAt.right, copyAt.top, copyAt.bottom, h, dpr);
    eye.setPhone(comp.phone);
    map?.setScale(comp.r);
    city?.setScale(comp.r);
    weather.place({ w, h, dpr, disc: comp, horizon: comp.horizon, reflCap: comp.reflCap, imageTop: comp.imageTop });
    weather.U.uRes.value.copy(buffer);
    W = w; H = h; DPR = dpr; laidOut = true;
    publishStage();
    controls?.place(comp, w, h);
    disc.cx = comp.cx; disc.cy = comp.cy; disc.r = comp.r; PRES.dy = 0; PRES.dr = 0;
    if (PRES.e > 0) placeDisc(PRES.e);   // a resize while the Earth is away keeps it away
  }
  /* Step L1: where the ring stands, for the page (css/site.css keeps its copy left of --stage-left). The same
     composition the scene draws with, so the page and the scene cannot disagree; until this first runs, the
     stylesheet computes the same numbers from the viewport. */
  function publishStage() {
    const s = document.documentElement.style, px = v => `${Math.round(v * 100) / 100}px`;
    s.setProperty('--stage-cx', px(comp.cx));
    s.setProperty('--stage-cy', px(comp.cy));
    s.setProperty('--stage-r', px(comp.r));
    s.setProperty('--stage-left', px(comp.cx - comp.r));
    s.setProperty('--stage-room', px(document.documentElement.clientWidth - comp.cx - comp.r));   // right of the ring, scrollbar excluded
  }

  // ---------------------------------------------------------------- the arrival: ring, then Earth
  let arrived = false;
  try { arrived = sessionStorage.getItem(ARRIVED_KEY) === '1'; } catch { /* privacy modes: arrive every load */ }
  let mode = still || arrived ? 'inside' : 'ring';
  const modeLog = [mode];
  let clock = 0, arrivalAt = -1, assembleAt = -1, rimIn = mode === 'inside' ? 1 : 0;
  const setMode = next => { if (next !== mode) { mode = next; modeLog.push(next); } };
  if (mode === 'inside') { arrived = true; globe.settle(); } else globe.hide();
  /* ?sceneDebug=1&arrival=hold keeps the pure ring until __sceneDebugArrive() (captures, tests). */
  const holdRing = sceneDebug && query.get('arrival') === 'hold';
  function startArrival(force = false) {
    if (mode !== 'ring' || (holdRing && force !== true)) return;
    arrivalAt = clock;
    setMode('arriving');
    try { sessionStorage.setItem(ARRIVED_KEY, '1'); } catch { /* the arrival simply runs again next load */ }
  }
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const tk = { x: 0, y: 0, facing: 0, wx: 0, wy: 0, wz: 0 };
  const EYE_FLASH_MS = 2500;               // the eye's label, once, at the end of the arrival
  let overlay = null, lastNight = null, lastMinute = -1;
  /* The floor moves with the camera (design 16; the owner, 2026-11-26: "everything moves with the scroll and mouse
     besides the floor and water and reflection. feels grounded and static"). The floor used to have a camera of its
     own that listened to nothing, and a grid that drifted by a clock. Now it has three causes and nothing idle:
       the level    going down pushes the camera in (PUSH_M metres for each e-fold of magnification: 3.3 m to Japan)
                    and brings the ground a little closer (GROUND_K);
       the scroll   the ground travels SCROLL_M metres for each css px scrolled and comes back exactly when the page
                    does: the ground is owed an exact distance and pays it off smoothly, which is the inertia;
       the pointer  the camera leans LEAN_M metres either way round the globe: the near ground shifts about 12 px on
                    a 1440 px screen, the far ground less, the globe not at all, the stars never. Mouse and pen only.
     Timed by the clock, not by scene steps (those are capped at 50 ms a frame, which is what made the stars' fade
     crawl on a slow renderer). Off under reduced motion; ?motion=0 turns it off for comparison. */
  const SCROLL_M = 0.007, PUSH_M = 2.6, LEAN_M = 0.085, GROUND_K = 0.12, PAY_RATE = 5, LEAN_W = FOLLOW_W;
  /* TRIAL (the owner, 2026-11-26: "Should the stars and the background galaxy move in the same direction as the
     floor. backwards and forwards? have that space movement feeling"). The stars become the farthest layer of the
     same camera move: going forward (down a level, down the page) they spread from the floor's vanishing point,
     going back they close in, and they return exactly. A star's share is its nearness (stars.mjs: bright = near):
     SKY_PUSH of its distance from the vanishing point for each e-fold of magnification (15% at Tokyo for the
     brightest), SKY_SCROLL for each metre of ground at first, easing toward SKY_SCROLL_MAX in all however long
     the page is (tanh: a long page must not thin the sky out). Doubled on the owner's word after the first
     trial ("Make it stronger"). Paid off with the floor, so the two move as one. Never the
     pointer, never the Earth's turning. ?skymove=0 turns it off; ?skymove=2 doubles it, to judge the amount. */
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
    const y = scrollY, lz = Math.log(story.baseZoom());   // T7 dive: the base's zoom (the dive's own stays inside the ring)
    M.owed += (y - M.lastY) * SCROLL_M + (lz - M.lastLz) * PUSH_M;
    M.skyMOwed += (y - M.lastY) * SCROLL_M; M.skyLzOwed += lz - M.lastLz;   // the sky's own two followers: metres scrolled, e-folds pushed
    M.lastY = y; M.lastLz = lz;
    let pay = M.owed * (1 - Math.exp(-dt * PAY_RATE));
    if (Math.abs(M.owed - pay) < 0.002) pay = M.owed;          // the last two millimetres at once: it comes to rest
    M.owed -= pay; M.travel += pay;
    const kPay = 1 - Math.exp(-dt * PAY_RATE);
    let payM = M.skyMOwed * kPay, payLz = M.skyLzOwed * kPay;
    if (Math.abs(M.skyMOwed - payM) < 2e-3) payM = M.skyMOwed;
    if (Math.abs(M.skyLzOwed - payLz) < 2e-4) payLz = M.skyLzOwed;
    M.skyMOwed -= payM; M.skyM += payM; M.skyLzOwed -= payLz; M.skyLz += payLz;
    M.sky = skyK * (SKY_PUSH * M.skyLz + SKY_SCROLL_MAX * Math.tanh(M.skyM * SKY_SCROLL / SKY_SCROLL_MAX));
    stars.setMove(M.sky, 0, weather.U.uShift.value);
    M.vel = dt > 0 ? pay / dt : 0;
    const lean = M.ptr * LEAN_M;
    springStep(M.leanS, lean, LEAN_W, dt); springLand(M.leanS, lean, 1e-4, LEAN_W);   // M3: lands exactly, so the scene comes to rest
    M.lean = M.leanS.x;
    weather.U.uCam.value.set(M.lean, M.travel, Math.exp(-GROUND_K * lz));
    weather.U.uCamV.value = M.vel;
  }
  /* T2a: the Earth looks at the cursor (FOLLOW_*, top of the file). Measured from the Earth's centre on screen and
     normalised by half the viewport; below orbit the angles are divided by the zoom (the magnification of the ground
     under the viewer), so the face shifts about as far on screen at Japan and Tokyo as at orbit. A turn of the Earth's
     group about the screen's own axes (globe.setFollow), outside the story's pose: the story's targets and the
     stars' rest pose never see it; the orbit ring and the eye do not hang from it. A spring, as the floor's lean
     (M3, spring.mjs), landing exactly, so the scene still comes to rest. A drag has priority: under its take-over the strength (k)
     goes to 0, and comes back over FOLLOW_BLEND_S once the take-over lapses or is released.
     Nothing at all on touch (a finger has no resting place), under reduced motion (no listener) and before any
     mouse or pen has moved: F.live stays false and the frame returns at once. While the Earth is away (presence.e
     at 1) it is zeroed once and then skipped; it blends back in when the Earth returns. */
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
    const z = Math.max(1, diveFollowZ ?? globe.zoom());   // T7 dive: the follow at the dive's true zoom (none as it goes down)
    const nx = Math.max(-1, Math.min(1, (F.x - disc.cx) / Math.max(1, W / 2)));
    const ny = Math.max(-1, Math.min(1, (disc.cy - F.y) / Math.max(1, H / 2)));   // up is positive
    const ty = nx * FOLLOW_YAW / z, tp = ny * FOLLOW_PITCH / z;
    springStep(F.yaw, ty, FOLLOW_W, dt); springLand(F.yaw, ty, FOLLOW_EPS, FOLLOW_W);       // M3
    springStep(F.pitch, tp, FOLLOW_W, dt); springLand(F.pitch, tp, FOLLOW_EPS, FOLLOW_W);
    const handled = story.handled();
    F.kLin = Math.max(0, Math.min(1, F.kLin + (handled ? -dt : dt) / FOLLOW_BLEND_S));
    F.k = smooth(0, 1, F.kLin);
    F.outYaw = F.yaw.x * F.k; F.outPitch = F.pitch.x * F.k;
    globe.setFollow(F.outYaw * DEG, F.outPitch * DEG);
  }
  const RAIN_IN = 2.4, RAIN_OUT = 3.2, RAIN_AWAY = 1.2;   // s: it begins, it ends, it is left behind with Tokyo
  let rainW = NaN;   // how hard it rains (step)
  /* The picture of what is in the ring, for the water (mirror.mjs): asked for once the first frame has been drawn, on the tiers that load the Earth's
     detail; it comes up in half a second. Without it (the lite tier, or if it fails) the water mirrors the ring's line and halo alone. */
  const mirrorS = { state: profile.detail ? 'waiting' : 'off' };
  function loadMirror() {
    if (mirrorS.state !== 'waiting') return;
    mirrorS.state = 'loading';
    import('./mirror.mjs?v=1').then(m => {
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
    controls?.update(dt);   // a flick runs on before the journey takes its step
    story.update(dt);
    if ((map && mapIn < 1) || (cityUp && cityIn < 1)) { if (map) mapIn = Math.min(1, mapIn + dt / LAND_IN_S); if (cityUp) cityIn = Math.min(1, cityIn + dt / LAND_IN_S); applyDraw(); }
    if (mapS.state === 'waiting' && (story.viewLevel() === 'japan' || (story.viewLevel() === 'tokyo' && profile.detail))) loadMap('level');   // LV1: first need, at the latest (the fall to Tokyo needs it too)
    if (story.viewLevel() === 'tokyo') { if (cityS.state === 'waiting') loadCity('level'); else loadStill(); }   // LV2: the same for Tokyo
    /* T7 points: the city is asked for once the Japan level has landed too (its map in), so the first dive finds it built,
       compiled and on the GPU instead of loading it during the zoom; meanwhile it is warmed while unseen (warmCity) */
    if (cityS.state === 'waiting' && mapS.state === 'landed' && story.viewLevel() === 'japan' && !story.moving()) loadCity('japan');
    warmCity(dt);
    stage.y = scrollY;
    const pathK = presence();
    if (PRES.e > LEAVE_E) story.leave();   // LV1: the Earth has left: a held level ends, and the Earth returns at orbit
    stage.k = pathK * (stageOn ? stageAt(stage.y) : 1);
    applyDraw();
    eye.mesh.visible = globeA * stage.k > 0.002;   // at 0 the Earth is not drawn at all (the globe hides its own meshes)
    weather.setStage(stage.k);
    weather.setAway(smooth(0.25, 1, PRES.e));   // the room's own light as the Earth goes
    const shoreUp = shoreK * (1 - smooth(LEAVING[0], LEAVING[1], PRES.e)), stretch = shoreAt(shore, PRES.y > PRES.closeAt / 2, stage.y, still);   // R11: gone before the page's next words reach the horizon, and behind none that does
    shoreFrom = shoreUp > 0 && stretch ? Math.round(stretch[0]) : 0; weather.setShore(stretch, shoreUp);
    applyStage();
    follow();                // T2a: before the globe composes its pose for this frame
    pinSun(dt);              // T7 round 3: the time control's sun (before the globe and the city read it)
    globe.update(dt);
    pinSun(0);
    if (clouds) clouds.update();   // CL2: the zoom fade
    map?.setBound(story.viewLevel() === 'japan');
    map?.update(dt, story.viewLevel() === 'japan' ? 1 : 6);         // (it draws itself in for who comes to see it; under a fall, six times as fast)   LV1: after the globe has posed the Earth (the follow included): the map is fixed to it
    city?.update(dt);        // LV2: the city's own camera, turned a little by the same follow
    /* T7: the time control. It comes with the landing and goes as the take-off begins (landed: the last twelfth of the dive, where the level's own names come too): the city's share alone is whole
       from the join with the map on, 90 km up, and the control stood there two seconds before there was a city to time */
    const landed = story.diving() ? sm(0.92, 1, story.diveTau()) : story.viewLevel() === 'tokyo' ? inK(cityUp, cityIn) : 0;   // (on a scene that stands still a level is a cut, and the control stands there with it)
    timeUI?.update(cityUp && landed > 0, tokyoA * stage.k, landed, globe.layout, dt);
    if (aurora) aurora.update(dt); // EB2: its clock and the zoom fade
    planes?.update(dt);
    if (glow) { glowK = still || paused ? 1 : Math.min(1, glowK + dt / GLOW_IN_S); glow.set(stage.k > 0.002, glowK); }   // GP1: nothing glows while the Earth and the ring are away
    eye.update(dt, !still && story.eyeDrifts());
    weather.update(dt);
    motion();
    stars.update(dt);
    solid = Math.max(solid, story.solid());   // the ring level brings the ring's dark body back (contact)
    const e = 1 - Math.pow(1 - rimIn, 3);
    weather.setRing(solid * stage.k, RIM * e * stage.k, 3 * DPR * (1 - solid));   // L2: the ring and its body go with the stage
    /* ONE RAIN (the owner, 24 December 2026: "Yes, one rain"). It falls inside the ring, at Tokyo, when the weather is rain; nothing falls through the room, which
       shows it on the water round the ring's foot (weather.mjs setRain). The Earth, Japan and the sections are dry whatever the weather is set to; it stays set, so it
       rains again on the way back. It has a beginning and an end (R3): the first drops one by one and the mirror breaking over RAIN_IN, the last ones and the mirror
       healing over RAIN_OUT; and who leaves Tokyo leaves it before the next level is reached. */
    {
      const there = story.viewLevel() === 'tokyo' && (city ? city.fade() : tokyoStill ? tokyoStill.fade() : 0) > 0.5 && mapFade() < 0.02, want = there && tokyoLook.weather === 'rain' ? 1 : 0;
      if (rainW !== want) {
        const by = dt / (want ? RAIN_IN : there ? RAIN_OUT : RAIN_AWAY);
        rainW = still || paused || Number.isNaN(rainW) ? want : want ? Math.min(1, rainW + by) : Math.max(0, rainW - by); weather.setRain(rainW); city?.setRain(rainW);
      }
    }
    stars.setWater(comp.phone ? 0 : 1);
    /* the disc is opaque wherever the Earth is drawn in it (it fills the disc at every level) or the ring's body is */
    /* LV1: the Earth is the hologram and the map together (the map is drawn on the same black ball) */
    stars.setDisc(disc.cx, disc.cy, disc.r, H, DPR, Math.max(solid * stage.k, Math.min(1, globe.reveal() * Math.min(1, globe.fade() + mapFade()))));
    globe.tokyo(tk);
    const qx = (tk.x - disc.cx) / disc.r, qy = -(tk.y - disc.cy) / disc.r;
    weather.setTokyo(qx, qy, smooth(0, 0.35, tk.facing) * globe.fade() * (globe.zoom() > 1.001 ? 1 - smooth(0.95, 1.1, Math.hypot(qx, qy)) : 1));
    weather.setSun(globe.U.uSun.value.x, globe.U.uSun.value.y);   // F1a: the ring lifts on the sun's side
    weather.setWindow(Math.max(city ? city.fade() : 0, tokyoStill ? tokyoStill.fade() : 0));   // Tokyo is seen as through a window: nothing of the room in its night sky
    if (mirror) { mirrorK = still || paused ? 1 : Math.min(1, mirrorK + dt / 0.5); weather.setMirror(mirror.texture, mirror.px, mirrorK * stage.k); }
    /* T2: the look has no boxes behind the text (the owner saw them as shadows). The section's light comes down evenly
       instead, by the section's own veil value (story.mjs SECTIONS) times the cyan's dim. */
    weather.setLit(1 - LIGHTS[light].dim * story.veil());
    /* the status line under the hero (aria-hidden, as before) says what the eye says about Tokyo */
    const nightNow = globe.tokyoIsNight();
    if (statusLine && nightNow !== statusNight) { statusNight = nightNow; statusLine.textContent = eyeWords(); }
    if (overlay) {
      globe.placeMarks();
      const night = globe.tokyoIsNight();
      const minute = Math.floor(Date.now() / 60000);   // F1a: Tokyo's label carries the JST clock
      if (night !== lastNight || minute !== lastMinute) { lastNight = night; lastMinute = minute; overlay.names(); }
      overlay.update();
    }
  }

  // ---------------------------------------------------------------- loop
  let raf = 0, running = false, lost = false, needsLayout = false, needsRatio = false, last = 0, started = false;
  let fpsEMA = 60, frames = 0, drawCalls = 0, firstFrameAt = null;
  /* Z3 (inspection, the link wait): three's programs, counted where a level's are warmed (s.programs.warm, after its
     compileAsync) and where they are first used: the first frame that draws the level (addedFirstDraw) and its draws into
     the 1 px warm target (addedUnseen, the city). A program added there was not warmed: its link is waited for in that
     frame. Debug read-out japan.programs, city.programs. */
  const progCount = () => renderer.info.programs?.length ?? 0;
  const firstDrawn = (o, s, n0) => { if (o && s.programs && s.programs.addedFirstDraw === null && o.mesh.visible) s.programs.addedFirstDraw = progCount() - n0; };
  /* The Tokyo level's film, before the frame that shows it. Running: a frame a frame. Not running (paused, or the still scene): it
     is drawn only when something in it is different, whole and smooth at once (STEPS draws); while the page moves it about
     (a scroll, paused) one rough draw a time, and the smooth one when that has stopped. */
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
    drawFilm();
    const progsM = progCount();   // the water's picture draws a level first: a program it had to link counts as the level's first frame's
    if (mirror && stage.k > 0.002) mirror.draw({ map: map && mapFade() > 0.002 ? map.mesh : null, pic: city && city.fade() > 0.002 ? film?.quad : tokyoStill && tokyoStill.fade() > 0.002 ? tokyoStill.mesh : null, now: !running });
    const byMirror = progCount() - progsM, progsG = progCount();   // E7: before the glow, which draws the aurora's twin
    if (glow) glow.render(!running);   // GP1: the glow's source and its blur, before the frame they are laid over (a frame outside the loop, paused or still, never reuses an older blur)
    const progs0 = progCount();
    renderer.render(scene, globe.camera);
    if (compiling && compiling.o.visible) compiling.s.drawnCompiling++;   // a level drawn while its programs compile (must stay 0)
    firstDrawn(map, mapS, progs0 - byMirror); firstDrawn(city, cityS, progs0 - byMirror);
    firstDrawn(clouds, cloudState, progs0 - byMirror); firstDrawn(aurora, auroraState, progsG - byMirror);   // E7
    firstDrawn(planes, planeState, progs0 - byMirror);
    drawCalls = renderer.info.render.calls + (city?.mesh.visible && film ? film.calls() : 0);
    frames++; if (!running) drawnAs = seenAs();
    if (firstFrameAt === null) { firstFrameAt = performance.now(); starsAtFirstFrame = stars.count; scheduleDetail(); scheduleRestStars(); scheduleLate(); loadMirror(); loadClouds(); loadAurora(); loadGlow(); loadPlanes(); loadGovernor(); }
  }
  /* GV4: the governor, after the first frame, once. */
  function loadGovernor() {
    if (still || !governWanted || governor || !ladder.length) return;
    /* P7: where the tier has the sharp level the governor has one more level, on top; its own level 0 is that one */
    import('./governor.mjs?v=3').then(m => { governor = m.createGovernor({ levels: ladder.length + sharpUp, onFloor: govFloor, onCrawl: govCrawl }); governor.reset(govLevel + sharpUp); governor.start(performance.now()); }).catch(() => { governor = null; });
  }
  /* C1: slow at the floor of the ladder, under the tier's bar (quality-policy.mjs floorDemotion): the ladder could not
     rescue this machine, so the demotion is kept for the tab where js/gpu-probe.mjs reads it, and the next load starts
     lite (classifyTier: probeDemoted). Written once; this page keeps its floor. */
  let govDemoted = null;
  function govFloor(fps) {
    if (govDemoted) return;
    const rec = floorDemotion(tier, fps);
    if (!rec) return;
    govDemoted = rec;
    try { sessionStorage.setItem(TIER_PROBE_KEY, JSON.stringify(rec)); } catch { /* privacy modes: this page keeps its floor; the next load finds out again */ }
  }
  /* Under a frame a second the page answers nothing at all: the demotion is kept and the scene stands still at once, as if paused. The button plays it
     again, and then it is the visitor's choice; the tab's next page is light and paused. At the Earth the picture just drawn stays: another would hold
     the page for seconds more. */
  function govCrawl(fps) { govFloor(fps); if (motionAsk !== 'play') setPaused(true, true, story.viewLevel() !== 'orbit'); }
  /* GP1 >>> the glow pass, after the first frame, once. Its programs are compiled off the frame (prepare) before it is
     switched on. A failure, or a GPU that cannot draw to half-float targets, leaves the scene as it was, silently. */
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
      while (aurora && !g.warmed(aurora.mesh)) await g.warm({ mesh: aurora.mesh, key: 'aurora', blend: 'add' });   // E7: its twin compiled off the frame too
      g.adopt();   // whatever arrived while it compiled (the fine dots, the aurora); after the last wait, for a still scene never takes in what landed during one
      if (lost) { g.dispose(); glowState.state = 'off'; return; }
      g.setEvery(governor && ladder.indexOf('glow') >= 0 && govLevel > ladder.indexOf('glow') ? GOV.glowEvery : 1);   // GV4
      glow = g; glowState.state = 'on'; redraw();
    }).catch(() => { glow = null; glowState.state = 'failed'; });
  }
  /* <<< GP1 */
  /* EB2: the aurora, after the first frame, once, on the tiers that load the detail. */
  function loadAurora() {
    if (!profile.detail || auroraOff || auroraState.state !== 'off') return;
    auroraState.state = 'loading';
    import('./aurora.mjs?v=6').then(async m => {
      const a = m.createAurora({ globe, still });
      await warmLayer(a.mesh, auroraState);   // E7
      /* and its glow twin, against the glow's source target, if the glow is on by now (one that lands later warms it in
         loadGlow); nothing awaits between the last check and taking it in */
      while (glow && !glow.warmed(a.mesh)) { await glow.warm({ mesh: a.mesh, key: 'aurora', blend: 'add' }); auroraState.programs.warm = progCount(); }
      aurora = a; aurora.update(0); auroraState.state = 'on'; glow?.adopt(); redraw();
    }).catch(() => { aurora = null; auroraState.state = 'off'; });
  }
  /* The planes in and out of Tokyo (planes.mjs), after the first frame, once, on every tier; none in the still scene, where nothing moves. */
  let planes = null; const planeState = { state: 'off' };
  function loadPlanes() {
    if (still || planeState.state !== 'off') return;
    planeState.state = 'loading';
    import('./planes.mjs?v=2').then(async m => { const p = m.createPlanes({ globe }); await warmLayer(p.mesh, planeState); planes = p; planeState.state = 'on'; redraw(); }).catch(() => { planes = null; planeState.state = 'failed'; });
  }
  /* E7 (inspection 2026-11-29): the clouds' and the aurora's programs were linked at their first draw, which can fall in
     the move back to the Earth (landed while the visitor was at Japan). As the map's and the city's: compiled off the
     frame while hidden (nothing updates them before they are taken in, so they stay hidden), the aurora's glow twin
     against the glow's source target too, and the program count kept for the read-out (programs.addedFirstDraw: the
     programs the first frame that draws it added, which must stay 0). */
  async function warmLayer(mesh, s, extra = null) {
    mesh.visible = false;
    if (typeof renderer.compileAsync === 'function') {
      await Promise.race([Promise.all([Promise.resolve().then(() => renderer.compileAsync(mesh, globe.camera, scene)).catch(() => {}), extra ? Promise.resolve().then(extra).catch(() => {}) : null]), later(1500)]);
    }
    s.programs = { warm: progCount(), addedFirstDraw: null };
  }
  /* CL2: the live clouds, after the first frame, once, on the tiers that load the detail. Missing, malformed or stale:
     nothing is drawn and nothing is logged; the file is not asked for again. */
  function loadClouds() {
    if (!profile.detail || cloudsOff || cloudState.state !== 'off') return;
    cloudState.state = 'loading';
    Promise.all([fetch(new URL('../../images/live/clouds.json', import.meta.url).href).then(r => (r.ok ? r.json() : null)), import('./clouds-data.mjs?v=1')])
      .then(([doc, D]) => {
        const read = D.readClouds(doc, Date.now(), { ignoreAge: cloudsAgeIgnore });
        Object.assign(cloudState, { state: read.state === 'on' ? 'loading' : read.state, t: read.t, ageH: read.ageH });
        if (read.state !== 'on') return null;
        /* LV1d: the Japan level's ink globe washes the same field in (if the map has landed; else loadMap passes it on) */
        return import('./clouds.mjs?v=8').then(m => m.createClouds({ globe, data: read })).then(async c => { await warmLayer(c.mesh, cloudState); clouds = c;   /* E7 */ clouds.setOn(!govCloudsOff); clouds.update(); cloudState.state = 'on'; map?.setClouds(c.field); redraw(); watchCloudsAge(D, doc); });
      })
      .catch(() => { clouds = null; if (cloudState.state === 'loading') cloudState.state = 'missing'; });
  }
  /* E8 (inspection 2026-11-29): the age was read once, at load; a tab left open showed old weather as today's (which
     clouds-data.mjs forbids). It is read again when the tab comes back and every hour: stale, the layer goes off for
     the page (the Earth's and the Japan map's), and nothing is asked for again. */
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
      clouds = null;   // nothing turns it on again (the governor's step back, a Japan map landing later)
      redraw();
    };
    const onVis = () => { if (!document.hidden) check(); };
    document.addEventListener('visibilitychange', onVis);
    timer = setInterval(check, 3_600_000);
  }

  // ---------------------------------------------------------------- F1a: the Earth's detail, after the first view
  /* Nothing of it is requested before the first frame. Once that frame is drawn and the page is idle, detail.mjs
     fetches the data and builds the fine set in slices (none holds the main thread long); the globe cross-fades to it
     over DETAIL_S (the still frame: at once, then one redraw). Any failure leaves the scene as it was, silently. */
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
      const coast = D.buildCoastSegments(mods, { world: coastWorld(mods.coastW) });   // Z1 (E11): the decode shared with the Japan map
      await rest();
      /* GP1: the dots a night light can reach, for the glow's source (null where the images cannot be read: the glow
         then draws every dot, as it would without this) */
      let lit = null;
      if (profile.glow && glowWanted) { const w = D.pixelsOf(mods.lightsW), j = D.pixelsOf(mods.lightsJ); if (w && j) lit = D.buildLitDots(dots, w, j); await rest(); }
      globe.setDetail({ dots, landTex, coast, lightsW: mods.lightsW, lightsJ: mods.lightsJ, lit }, { fade: !still && !paused });
      glow?.adopt();   // GP1: the fine dots' lights join the glow
      detailState.state = 'landed';
      detailState.landedAt = Math.round(performance.now());
      detailState.framesAtLanded = frames;
      redraw();
    } catch {
      detailState.state = 'failed';   // the scene stays as it is today; nothing is logged
      loadCities();                   // and gets the city table's lights, as the lite tier has them
    }
  }
  /* F1 review: the first view's diet. Neither the controls (4.5 KB gzipped) nor the city table (9.8 KB) is needed
     to draw the first frame, so both load straight after it. The controls: always. The city table: on the lite
     tier, which keeps it; on the other tiers only if the detail, which carries the real night lights, fails. */
  const late = { controls: 'waiting', cities: 'waiting' };
  function loadControls() {
    if (late.controls !== 'waiting') return;
    late.controls = 'loading';
    import('./controls.mjs?v=15').then(m => {
      controls = m.createControls({ story, globe, overlay, pick: pickAt, onChange: redraw, follow: true, glide: () => !still && !paused });
      controls.place(comp, W, H);
      controls.setLevel(story.viewLevel());
      controls.setSection(story.section());
      controls.setStrength(stage.k);
      /* LV1: a pointer over the level buttons, or focus on them, is the intent: the map loads then, so it is ready
         before the press's move reaches its midpoint */
      const intent = () => { loadMap('intent'); loadCity('intent'); loadStill(); };
      controls.group.addEventListener('pointerover', intent, { once: true, passive: true });
      controls.group.addEventListener('focusin', intent, { once: true });
      late.controls = 'loaded';
    }, () => { late.controls = 'failed'; });
  }
  function loadCities() {
    if (late.cities !== 'waiting') return;
    late.cities = 'loading';
    import('./data/cities.mjs?v=1').then(m => { globe.setCities(m.cities()); late.cities = 'loaded'; redraw(); }, () => { late.cities = 'failed'; });
  }
  /* LV1: the Japan level's ink map (japan.mjs, its data and the Japan coast: about 20 KB gzipped, the coast shared
     with the detail where that has loaded it). Requested on the visitor's intent or first need, never before, on
     every tier; built in one go (a few ms), its program compiled off the frame where the driver can. Any failure
     leaves the hologram standing in for it, silently. */
  /* Z3 (inspection E4): the map's build (japan.mjs buildMapSteps) run in slices of MAP_SLICE_MS, a pause between them so
     the frames go on (at 4x CPU it had been one 140 ms task 0.09 s after the JAPAN press). The debug read-out: the
     slices, the longest, and the work in all of them. */
  const MAP_SLICE_MS = 8;
  async function mapSteps(it) {
    let t0 = performance.now(), work = 0, r = it.next();
    mapS.buildSlices = 1; mapS.buildMaxSliceMs = 0;
    const lap = () => { const dt = performance.now() - t0; work += dt; mapS.buildMaxSliceMs = Math.max(mapS.buildMaxSliceMs, Math.round(dt * 10) / 10); return dt; };
    while (!r.done) {
      if (performance.now() - t0 > MAP_SLICE_MS) { lap(); mapS.buildSlices++; await later(0); t0 = performance.now(); }
      r = it.next();
    }
    lap();
    mapS.stepMs = Math.round(work);
    return r.value;
  }
  async function loadMap(why) {
    if (mapS.state !== 'waiting') return;
    mapS.state = 'loading'; mapS.why = why;
    mapS.requestedAt = Math.round(performance.now());
    try {
      /* LV1c: on the tiers that load the Earth's detail, the ink globe also draws the world coast beyond the Japan box and
         washes the land from the Japan tile: the same two modules (and URLs) the detail loads, so nothing more is
         fetched; the lite tier loads neither */
      const [J, CW, LJ] = await Promise.all([
        import('./japan.mjs?v=5'),
        profile.detail ? import('./data/coast-world.mjs?v=2').catch(() => null) : null,
        profile.detail ? import('./data/land-japan.mjs?v=1').catch(() => null) : null,
      ]);
      /* Z1 (inspection E4, E11): the world coast decoded once a page (shared with the detail); the lite wash's ear-clipping
         only where it is drawn (no land texture: the lite tier). Z3 (E4): built in steps, the frame given back between
         slices (mapSteps), then the mesh in a task of its own */
      const built = await mapSteps(J.buildMapSteps({ world: CW ? coastWorld(CW) : null, relief: globe.relief, wash: !profile.detail }));
      await later(0);
      const t0 = performance.now();
      /* LV1b: ?sceneDebug=1&season=spring|summer|autumn|winter picks the drifters (renders, tests); else Japan's date */
      const m = J.createJapanMap({ THREE, globe, GLSL: GLSL_GLOBE, still, built, tile: LJ, landTexture: Boolean(profile.detail), season: sceneDebug ? query.get('season') : null,
      });   // JP1: no clouds at the Japan level (the ?jclouds trial is gone)
      mapS.meshMs = Math.round(performance.now() - t0);
      mapS.buildMs = mapS.stepMs + mapS.meshMs;   // the work, not the wall time across the slices
      m.setScale(comp.r);
      m.setFade(0);
      scene.add(m.mesh);
      if (typeof renderer.compileAsync === 'function') {
        /* Z1 (inspection C2): compiled while it stays hidden. three r187's compile() gathers the materials of hidden objects
           too (traverse, not traverseVisible); shown here, the running loop drew it at fade 0 and linked its programs in
           one frame, the stall the asynchronous compile is for */
        compiling = { o: m.mesh, s: mapS }; mapS.drawnCompiling = 0;
        await Promise.race([Promise.resolve().then(() => renderer.compileAsync(m.mesh, globe.camera, scene)).catch(() => {}), new Promise(r => setTimeout(r, 1500))]);
        compiling = null;
      }
      mapS.programs = { warm: progCount(), addedFirstDraw: null };   // Z3: the count after the warm-up
      { const own = []; m.mesh.traverse(o => { if (o.isMesh && o.material) own.push(o); }); for (const o of own) await onceUnseen(() => drawUnseen(o, null)); await mirror?.meet(m.mesh); }   // each pipeline in a frame of its own (THE FIRST DRAW, below), then the water's
      map = m;
      settleLevel();   // P6b
      if (clouds) map.setClouds(clouds.field);   // LV1d: today's clouds, when the Earth level has them (fresh): never fetched twice
      map.update(0);
      applyDraw();
      mapS.state = 'landed';
      mapS.landedAt = Math.round(performance.now());
      redraw();
      loadPlate();
    } catch {
      mapS.state = 'failed';
      map = null;
    }
  }
  /* JP1: the Japan level's map plate (tools/build-japan-plate.mjs), on the tiers with the detail only (the lite tier keeps
     the procedural map); AVIF, else the JPEG. Until it lands the level shows the procedural paper; then the plate fades
     in (japan.mjs). A failed load changes nothing, silently.
     Z2 (inspection E3, E2). The size: the 2048 px picture on the phone profile, the 4096 one everywhere else, as on the
     live site. (The inspection's E3 gave an ordinary-density desktop the 2048 one, on the count that it holds 29.2
     texels a degree against the 26.5 device px a degree drawn at 1440 x 900: taken back before release, 2026-11-30. The
     2048 picture is the phone's drawing; on a desktop its coast reads heavier and softer than the live site's, and
     KYOTO's name stood on 12 to 23 px of its edge against 3. mapS.plateNeed keeps the measure for the read-out.)
     The decode: createImageBitmap from the fetched file (off the main thread; colour conversion off, as the
     texture's NoColorSpace upload asked of the <img>), else the <img> as before (no createImageBitmap, or it refused the
     file). The upload: only once the scene has settled (no move, the dive at rest at either end); whether WebGL took the
     pixels is read two frames later (a getError straight after the upload waited for it), and the plate is drawn only then. */
  const PLATE_PX_DEG = 0.095;
  const plateSize = () => {
    mapS.plateNeed = +(PLATE_PX_DEG * comp.r * renderer.getPixelRatio()).toFixed(1);   // device px a degree at the level (debug read-out)
    return profile.detail === 'phone' ? 2048 : 4096;
  };
  const plateSettled = () => { const tau = story.diveTau(); return !story.moving() && (tau < 1e-4 || tau > 1 - 1e-4); };
  const later = t => new Promise(r => setTimeout(r, t));
  const twoFrames = () => Promise.race([new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))), later(250)]);
  async function loadPlate() {
    if (!profile.detail || !map || mapS.plate !== 'off') return;
    mapS.plate = 'loading';
    const t0 = performance.now(), size = plateSize();
    const url = ext => new URL(`../../images/plate/japan-plate-${size}.${ext}`, import.meta.url).href;
    const image = ext => new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onerror = () => reject(new Error('plate'));
      img.onload = () => (typeof img.decode === 'function' ? img.decode().then(() => resolve(img), () => resolve(img)) : resolve(img));
      img.src = url(ext);
    });
    const bitmap = async ext => {
      const res = await fetch(url(ext));
      if (!res.ok) throw new Error('plate');
      const blob = await res.blob();
      try { return await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); } catch { return image(ext); }   // refused: the <img> (the file from the cache)
    };
    const decode = typeof createImageBitmap === 'function' ? bitmap : image;
    try {
      let img, ext = 'avif';
      try { img = await decode(ext); } catch { ext = 'jpg'; img = await decode(ext); }
      while (map && !plateSettled()) await later(100);   // never during a move: the upload is one long call
      if (!map) { img.close?.(); return; }
      /* JP2: a decoded picture can still be refused by WebGL (an AVIF of odd height was, "texSubImage2D: bad image data");
         then the procedural map stays. ?sceneDebug=1&plate=refuse adds a real GL error after the upload, so the fallback
         can be seen working (tests). */
      const gl = renderer.getContext(), m = map;
      for (let i = 0; i < 16 && gl.getError() !== gl.NO_ERROR; i++) { /* drain errors that are not the plate's */ }
      const tex = m.plateTexture(img);
      renderer.initTexture(tex);
      if (sceneDebug && query.get('plate') === 'refuse') gl.texParameteri(gl.TEXTURE_2D, 0x7fff, 0);
      await twoFrames();
      const err = gl.getError();
      mapS.plateFile = `japan-plate-${size}.${ext}`; mapS.plateMs = Math.round(performance.now() - t0);
      if (map !== m || err !== gl.NO_ERROR) {
        tex.dispose(); img.close?.();
        if (map === m) { mapS.plate = 'refused'; mapS.plateErr = err; redraw(); }
        return;
      }
      m.setPlate(img, tex);
      mapS.plate = 'landed';
      settleLevel();   // P6b: the plate too
      if (sceneDebug) window.__sceneDebugPlateBlank = on => { const r = map?.debugBlankPlate(on); redraw(); return r ?? null; };
      redraw();
    } catch {
      mapS.plate = 'failed';
    }
  }
  /* TOKYO 3D: the Tokyo level's city (tokyo3d.mjs: PLATEAU's buildings for eight wards in two files coloured by their
     use, the true ground and water of data/tokyo-ground.bin.gz, the streets, rail lines and names of data/tokyo-map.mjs
     through tokyo.mjs, the light of one (time, weather) state, tokyo-light.mjs, and what moves, tokyo-movers.mjs), on
     the tiers that load the detail only, by the Japan map's rule: requested on the intent or the first need, never
     before; the ground and the first file (the tall blocks) are decoded and built in slices, the city lands, and on the
     desktop the second (the low buildings) follows; any failure leaves the hologram standing in, silently.
     ?sceneDebug=1&tokyoCam=bay|near picks a camera (renders). */
  /* THE FIRST DRAW of a program is where the driver builds its pipeline, and the page's frames wait for it: cold, 10 to 190 ms a
     program (docs/rebuild/measure/tokyo-r1-2026-12/programs.mjs). So whatever a level brings is drawn once unseen before it is
     shown, one thing at a time and by itself. The map's own, asked for by its load (loadMap). The city's while nothing moves: at orbit
     after the intent, or at Japan once the map has drawn itself in: the HEAVY ones first (the ground, the walls, the kit: 190, 110
     and 45 ms), WARM_GAP seconds between two, then the light ones (10 to 35 ms) a frame each. If the visitor is on the way to
     Tokyo already the light ones go first, so the flight is not held up at its start, and nothing of the city is shown before
     all are done: the dive waits for it short of the hand-over (diveCtl.ready), and a plain move has the hologram stand in
     (cityUp). Its pictures go up the same way, so the frames that show it meet nothing for the first time. The sharper drawing is
     judged by its frames only from a second and a half after the last of them (sharpLiveAt): these waits say nothing about it. */
  const WARM_GAP = 0.12, HEAVY = 3;
  let warmRT = null, warmQ = null, warmIn = 0;
  const cityTextures = new Set(), unseen = [];   // unseen: { draw, done }, asked for by a load (the map's): one a frame, at once
  const onceUnseen = draw => (running ? new Promise(done => { unseen.push({ draw, done }); setTimeout(done, 1000); }) : Promise.resolve());   // (a page that stops running meanwhile does not wait for it)
  const warmed = () => still || paused || (!!warmQ && warmQ.length === 0);
  function warmCity(dt) {
    warmIn -= dt;
    const going = story.viewLevel() === 'tokyo';
    /* the map's: at once, the fall waits for it; but if the visitor goes to Tokyo without a fall, when the city there has come up and stands */
    if (unseen.length && !(going && !diveCtl.enabled() && (warmIn > 0 || story.moving() || (city && city.progress() < 1)))) {
      const first = unseen.shift(); try { first.draw(); } catch { /* drawn with the scene instead */ } first.done(); warmIn = WARM_GAP; sharpLiveAt = last;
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
      mirror?.meet(film.quad);   // and the level's one quad for the water
    }
    /* the land under the fall goes up with them; come later than they, before a fall or while one waits, or after it, never into the middle of one */
    if (plainS.made && (story.diveTau() < DIVE.held || story.diveTau() > 1 - 1e-4)) {
      const p = plainS.made; plainS.made = null; cityTextures.add(p.texture); warmQ.push({ draw: () => { drawUnseen(p.mesh, null); plain = p; plainAt = story.diving() ? clock : -Infinity; plainS.state = 'landed'; }, heavy: false }); mirror?.meet(p.mesh);
    }
    if (!going && (warmIn > 0 || story.moving() || (mapFade() > 0.002 && map.progress() < 1))) return;
    /* one a frame; a slow machine does as many as it would have at 60 frames a second, or the city would wait seconds for them */
    for (let n = Math.max(1, Math.floor(dt * 60)); n > 0; n--) { const did = warmOne(going); if (did) sharpLiveAt = last; warmIn = did === 'heavy' ? WARM_GAP : 0; if (did !== 'light') return; }
  }
  /** The next thing of the city's done once, unseen: a picture put on the GPU, or a draw. Returns its weight ('light', 'heavy'), or null when all is done. */
  function warmOne(going) {
    for (const t of cityTextures) if (t.version > 0 && renderer.properties.get(t).__version !== t.version) { renderer.initTexture(t); cityS.warm.uploads++; return 'light'; }
    const next = going && warmQ.length && !warmQ.at(-1).heavy ? warmQ.pop() : warmQ.shift();
    if (!next) return null;
    next.draw(); cityS.warm.drawn++;
    return next.heavy ? 'heavy' : 'light';
  }
  const warmTarget = () => (warmRT ??= new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, format: THREE.RGBAFormat }));   // the film's own kind of picture
  /** Z3: compileAsync with a render target set, as a draw into it would set it (null where it cannot start). */
  function compileInto(target, o) {
    const was = renderer.getRenderTarget();
    try { renderer.setRenderTarget(target); return renderer.compileAsync(o, globe.camera).catch(() => {}); } catch { return null; } finally { renderer.setRenderTarget(was); }
  }
  /** One object by itself (not what hangs from it) drawn where nobody sees it, whatever its visibility: into a 1 px picture of the
      film's kind, or (target null) on the page's own canvas at a strength of 0, before the frame is drawn over it. */
  function drawUnseen(o, target = warmTarget()) {
    const was = renderer.getRenderTarget(), vis = o.visible, n0 = progCount(), kids = o.children.map(c => c.visible), auto = renderer.autoClear;
    o.visible = true; for (const c of o.children) c.visible = false;
    renderer.autoClear = Boolean(target); renderer.setRenderTarget(target);
    renderer.render(o, globe.camera);
    renderer.setRenderTarget(was); renderer.autoClear = auto;
    o.visible = vis; o.children.forEach((c, i) => { c.visible = kids[i]; });
    if (cityS.programs) cityS.programs.addedUnseen += progCount() - n0;   // Z3: must stay 0 (the warm target's variants compiled with the city)
  }
  /* T7 points: the city's later meshes (the low buildings, each chunk of the detailed models) are put on the GPU one a
     frame before they are added, so the landing's builds do not upload 15 MB in one frame */
  const primeCity = o => new Promise(res => {
    try { drawUnseen(o); } catch { /* drawn with the scene instead */ }
    let done = false; const go = () => { if (!done) { done = true; res(); } };
    requestAnimationFrame(go); setTimeout(go, 100);
  });
  async function loadCity(why) {
    if (cityS.state !== 'waiting') return;
    cityS.state = 'loading'; cityS.why = why;
    cityS.requestedAt = Math.round(performance.now());
    askPlain();
    try {
      const [T3, F3] = await Promise.all([import('./tokyo3d.mjs?v=5'), import('./tokyo-film.mjs?v=2')]);
      const t0 = performance.now();
      film ??= F3.createFilm({ renderer, scene, U: globe.U }); filmSteps = F3.STEPS;
      if (!film) throw new Error('no half-float picture to draw on');
      film.setPlain(govPlain);
      const camPick = sceneDebug ? T3.CAMS3D[query.get('tokyoCam')] : null;
      cityS.look = { ...tokyoLook };
      /* r4 l2: the detailed models about Tokyo Station on the desktop tier only (never the phone's, never lite, which
         has no city); ?sceneDebug=1&lod2=0 leaves them out */
      const lod2 = profile.detail === 'desktop' && !comp.phone && !(sceneDebug && query.get('lod2') === '0');
      const c = await T3.createTokyoCity({ THREE, globe, still, cam: camPick || null, follow: F, phone: !!comp.phone, holdDraw: () => mapFade() > 0.02, look: tokyoLook, lod2, prime: still ? null : primeCity, softGL, redraw: () => { settleLevel(); redraw(); }, busy:() => (story.diving() && !story.diveHeld()) || (!still && story.viewLevel() !== 'tokyo') });   // no draw-in over the Japan ink (T7 points: loaded at the Japan level, the low buildings and the models wait for the landing in Tokyo)
      cityS.buildMs = Math.round(performance.now() - t0);
      c.setScale(comp.r);
      c.setFade(0);
      film.level.add(c.mesh);
      if (typeof renderer.compileAsync === 'function') {
        compiling = { o: c.mesh, s: cityS }; cityS.drawnCompiling = 0;   // Z1 (inspection T4): compiled hidden, as the map
        /* the city is drawn on the film only, so its programs are compiled for that alone, off the frame, with a picture of
           the film's own kind set as the draw sets it (three keys a program by its target's output: compiled for the canvas
           as well, every one was linked twice, for a target that never showed it); and the film's own passes with it */
        await Promise.race([Promise.all([compileInto(warmTarget(), film.level), ...film.compile(o => compileInto(warmTarget(), o), globe.camera)]), new Promise(r => setTimeout(r, 1500))]);
        compiling = null;
      }
      cityS.programs = { warm: progCount(), addedUnseen: 0, addedFirstDraw: null };   // Z3: the count after the warm-up
      city = c; city.setPlain(govPlain); city.setRain(rainW || 0);
      if (still) city.finish();
      settleLevel();   // P6b
      city.update(0);
      applyDraw();
      cityS.state = 'landed';
      cityS.landedAt = Math.round(performance.now());
      /* T7: the time and weather control, at the Tokyo level only, beside the level buttons (a phone: one button) */
      {
        cityS.timeUI = 'loading';
        import('./tokyo-timeui.mjs?v=4').then(m => {
          timeUI = m.createTimeUI({
            look: tokyoLook, phone: !!comp.phone, still: () => still || paused,
            onPick: lightRing,
            onChange(s, why = {}) { if (why.time) sunHeld = false; tokyoLook.time = s.time; tokyoLook.weather = s.weather; cityS.look = { ...tokyoLook }; liveSunT = 1e9; c.setLook(s); pinSun(0); redraw(); },
          });
          cityS.timeUI = 'on';
          redraw();
        }, () => { cityS.timeUI = 'failed'; });
      }
      redraw();
    } catch (e) {
      cityS.state = 'failed';
      if (sceneDebug) cityS.error = String(e).slice(0, 300);
      city = null;
      loadStill();
    }
  }
  /* the plain round the city, for the fall alone: asked for with the city and after its files, so that a visitor who presses TOKYO before the city is in, and falls the moment it is, falls over it
     too. Compiled by itself; put up with the city's own things (warmCity). The fall waits for it PLAIN_WAIT ms at the most. A failure changes nothing */
  async function askPlain() {
    if (still || plainS.state !== 'waiting') return;
    plainS.state = 'loading';
    try {
      const m = await import('./tokyo-plain.mjs?v=1'), p = await m.createPlain({ THREE, U: globe.U });
      scene.add(p.mesh);
      if (typeof renderer.compileAsync === 'function') await Promise.race([renderer.compileAsync(p.mesh, globe.camera, scene).catch(() => {}), later(1500)]);
      plainS.made = p;
    } catch { plainS.state = 'failed'; }
  }
  /* the still of the opening view, only where the city itself is not drawn: once, on the intent or the first need */
  async function loadStill() {
    if (stillS.state !== 'waiting' || (cityS.state !== 'off' && cityS.state !== 'failed')) return;
    stillS.state = 'loading';
    try {
      const m = await import('./tokyo-still.mjs?v=2'), hour = tokyoLook.time ?? ((Date.now() / 3600000 + 9) % 24 + 24) % 24;
      const t = await m.createTokyoStill({ U: globe.U, hour });
      scene.add(t.mesh); tokyoStill = t; stillS.state = 'landed'; stillS.name = t.name;
      applyDraw(); redraw();
    } catch { stillS.state = 'failed'; }   // the hologram goes on standing in
  }
  /** What a label on the globe stands among, for those that find their own place (visitor.mjs, pointed.mjs). */
  function labelView() {
    const at = { x: 0, y: 0 }, room = { left: 0, top: STAGE.top, right: 0, bottom: 0 }; let laid = -1, frame = null;
    const now = {   // worked out as it is asked for: between two looks round a frame needs only what its label hangs from
      get line() { return globe.lineSeen(); }, get out() { return globe.lineOut(); }, get orbit() { return globe.orbitSeen(); }, get city() { return globe.lineStart(); }, get rate() { return globe.rate(); },
      get tokyo() { return tokyoBox.on ? tokyoBox : null; }, get frame() { return frame; }, get you() { return overlay.boxOf('you'); }, lineAt: t => globe.lineAt(t, at), land: globe.landAt, ring: disc, room,
    };
    return whole => {
      const is = layouts.full * 2 + (controls ? 1 : 0);
      if (laid !== is) {   // where the page's own things stand, read once a layout, and once the level buttons are there
        laid = is; const b = document.querySelector('.scene-instrument')?.getBoundingClientRect(); frame = b?.width ? { x: b.x, y: b.y, w: b.width, h: b.height } : null;
        room.left = comp.cx - comp.r + 8; room.right = document.documentElement.clientWidth - 12; room.bottom = H - 60;
      }
      return whole ? { ...now } : now;   // (the spread reads each once)
    };
  }
  /* The visitor's own clock by the amber line (visitor.mjs), after the first frame, for a visitor whose zone names a city; a phone has no room for it, and
     draws the line alone. A failure leaves the line without a label. */
  function loadVisitor(view) {
    if (!visitor) return;
    import('./visitor.mjs?v=2').then(m => { overlay.add(m.visitorLabel({ visitor, view, still, shown: () => !comp.phone && arrived && globe.footprint().here > 0.5 })); redraw(); }).catch(() => {});
  }
  /* E11: the city pointed at, its name and its time (pointed.mjs), after the first frame, at the Earth; on a phone by a tap. A failure leaves the globe as it was. */
  function loadPointed(view) {
    import('./pointed.mjs?v=1').then(m => { overlay.add(m.pointedLabel({ where: m.cityPlaces(globe), view, shown: () => arrived && stage.k > 0.5 && globe.footprint().here > 0.5, turnTo: (lat, lon) => turnTo(lat, lon, 'city'), hold: globe.hold, own: visitor?.name ?? null })); redraw(); }).catch(() => {});
  }
  function scheduleLate() {
    loadControls();
    if (overlay) { const view = labelView(); loadVisitor(view); loadPointed(view); }
    if (!profile.detail) loadCities();
  }
  /* F1b: the fainter stars load after the first frame, when the page is idle; they fade in (stars.mjs), or under
     reduced motion land at once with exactly one redraw. */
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
    /* T7 points2: the sharp level follows the level (on at Tokyo, off elsewhere) and is given back at once when it
       drops frames: two quarter-second windows in a row under 50 fps (a pause over 250 ms is not counted) */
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
    if (governor && !govFed) { const change = governor.frame(now); if (change) applyGovernor(change.level - sharpUp); }   // GV4 (P7: the governor's level 0 is the scene's top level)
  }
  function start() {
    if (still || paused || running || lost || !started || document.hidden) return;
    running = true;
    last = performance.now();   // never lerp across a pause
    M.t = F.t = PRES.t = last;  // C3: nor the floor's motion, the follow or the Earth's place (their own clocks)
    governor?.start(last);      // GV4: a pause is not a slow frame; it warms up again
    raf = requestAnimationFrame(frame);
  }
  function stop() { running = false; cancelAnimationFrame(raf); raf = 0; }
  /* Reduced motion: one still frame, drawn again only when the picture would differ (a resize, a
     re-wrap that moves the phone composition, a restored context). */
  let stillKey = '';
  function stillFrame(force = false) {
    if (lost) return;
    layout();
    const key = `${canvas.width}x${canvas.height}/${comp.cx.toFixed(1)},${comp.cy.toFixed(1)},${comp.r.toFixed(1)},${comp.horizon.toFixed(4)}`;
    if (!force && key === stillKey) return;
    stillKey = key; step(0); draw();
  }

  // ---------------------------------------------------------------- hooks (the boot calls __sceneWarp; effects.js calls __sceneFocus)
  let focusTimer = 0;
  window.__sceneWarp = () => startArrival();
  window.__sceneFocus = id => {
    if (typeof id !== 'string') return;
    story.focus(id);
    controls?.setSection(story.section());
    /* the section's reveals land in about a second: measure again then */
    clearTimeout(focusTimer); focusTimer = setTimeout(scheduleMeasure, 1200);
  };
  window.__scanPlace = () => {};
  /** The section in view, by effects.js's own rule (it only reports changes, and it may have run before the scene). */
  function sectionInView() {
    let active = 'home';
    /* in their order on the page, not the table's (2026-12-18: the order changed; the last section above the line wins) */
    for (const id of [...document.querySelectorAll('section[id]')].map(e => e.id).filter(i => i in SECTIONS)) {
      const s = id !== 'home' && document.getElementById(id);
      if (s && s.getBoundingClientRect().top <= innerHeight * 0.4) active = id;
    }
    return scrollY < 80 ? 'home' : active;
  }

  // ---------------------------------------------------------------- the eye and the photo areas: labels, buttons, turns
  let lastTurn = null;
  /* C12 (inspection 2026-11-29): paused, one change of the page often asks twice (a level press: the story's arrival,
     then the controls' onChange), and each drew the whole frame. The asks are gathered into one frame, the next one
     the browser paints; an ask made while that frame is drawn is already in it. */
  let redrawQueued = false;
  const redraw = () => {
    if (still && started) { stillFrame(true); return; }
    if (!paused || redrawQueued) return;
    redrawQueued = true;
    requestAnimationFrame(() => { if (paused) oneFrame(); redrawQueued = false; });
  };
  /* P6 >>> */
  let paused = !still && motionAsk === 'paused';
  /** Paused: one frame, now, with no time gone by (the page changed something). */
  function oneFrame() {
    if (lost || !started) return;
    relayoutIfNeeded();
    step(0); draw();
  }
  const motionBtn = document.querySelector('.motion-toggle');
  function syncMotion() {
    const on = still || paused;
    /* the page's own loops and its ads follow the same switch: css/site.css holds them under
       html[data-motion="paused"], js/own-ads.mjs and js/app.js hear motion:change. Only a PAUSE sets it, not the
       still scene of a visitor who prefers reduced motion: for them the page's own reduced-motion rules already
       hold every loop, and each ad must be told to run to show its finished still (tests/browser/own-ads.spec.mjs).
       A scene that stands still because it is drawn in software has no such rules behind it: the page holds with it. */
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
  /** keep: the visitor's own press is remembered for the tab; a pause the system's setting asked for is not. */
  function setPaused(v, keep = true, show = true) {
    if (still || v === paused) return;
    paused = v;
    if (keep) {
      motionAsk = v ? 'paused' : 'play'; bySystem = false;
      try { sessionStorage.setItem(MOTION_KEY, motionAsk); } catch { /* not kept: it still holds for this page */ }
    }
    story.setStill(v);
    settleLevel();   // P6b
    if (v) { stop(); if (show) oneFrame(); } else start();
    syncMotion();
  }
  /* the reduced-motion setting switched while the page is open: on, the running scene holds still at once (measured
     before this: 64 frames in the half second after); off again, it plays again if the setting was what held it.
     A visitor who pressed play in this tab keeps their choice. (A scene that STARTED still stays the still scene.) */
  let bySystem = false;
  mqReduce.addEventListener?.('change', event => {
    if (still) return;
    if (event.matches) { if (!paused && motionAsk !== 'play') { setPaused(true, false); bySystem = true; } }
    else if (bySystem) { bySystem = false; setPaused(false, false); }
    if (paused) oneFrame();   // the page's own drift (data-parallax) follows the setting
  });
  motionBtn?.addEventListener('click', () => {
    if (!started) return;   // a scene that failed part-way never began: the page's own handler has the control (js/app.js)
    if (!still) { setPaused(!paused); return; }
    /* the still scene of a visitor who prefers reduced motion: playing it is their choice for this tab, and the
       running scene is built differently from the still one, so the page loads again with it */
    try { sessionStorage.setItem(MOTION_KEY, 'play'); } catch { return; }
    location.reload();
  });
  /* <<< P6 */
  function turnTo(lat, lon, why) {
    lastTurn = { lat: +lat.toFixed(3), lon: +lon.toFixed(3), why };
    if (story.isFree()) globe.turnTo(lat, lon, { cut: still || paused });   // reduced motion, and paused: a cut, never a travel
    else story.takeOver({ lat, lon, why });                      // away from the hero, a turn is a take-over
    redraw();
  }
  let hoverMark = null, focusMark = null;
  const tokyoBox = { on: false, x: 0, y: 0, w: 0, h: 0, x0: 0, y0: 0, x1: 0, y1: 0 };   // Tokyo's label as it stands (the visitor's stands by it)
  const markHover = () => globe.setHover(focusMark ?? hoverMark);
  function mountOverlay() {
    const eyePos = { x: 0, y: 0, hit: 16, pad: 14, live: false };
    const targets = [{
      key: 'eye',
      pos() {
        const s = eye.onScreen(); eyePos.x = s.x; eyePos.y = s.y; eyePos.live = eye.alpha() > 0.05;
        eyePos.hit = eye.halfSpan() + 4; eyePos.pad = eye.halfSpan() + 6;   // the drawn glyph is 32 css px (24 on phones)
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
        pos() { const s = screens[i]; p.x = s.x; p.y = s.y; p.hit = Math.max(12, s.r + 6); p.live = s.facing > 0.15 && s.inLens && globe.reveal() > 0.9 && globe.fade() > 0.5; return p; },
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
    /* F1a (design 14.2): Tokyo is one small point; its label stands outside the eye's footprint at the end of a short
       leader line, on the side away from the footprint's centre (over the sea east of Japan in the rest pose). It
       says what the live scene's callout says for Tokyo: its name and the JST clock. Not a control: no button. */
    const tokyoPos = { x: 0, y: 0, hit: 0, live: false };
    const LEADER_GAP = 14;
    targets.push({
      key: 'tokyo', button: false, bare: true, leader: true,
      pos() { tokyoPos.x = tk.x; tokyoPos.y = tk.y; return tokyoPos; },
      /* It stands only where the footprint is big enough to carry it: on a desktop from 50 css px of radius, a window about 600 px high (December
         2026: it was 60, which left it out of a low laptop window, 1366 x 657, and the visitor's clock there without Tokyo's). On a phone the
         footprint is about 42 px across and the label was larger than the thing it names, over the globe. */
      always: () => { const f = globe.footprint(); return (tokyoBox.on = f.place > 0.5 && f.r >= (comp.phone ? 60 : 50) && tk.facing > 0.3 && arrived); },
      place(w, h) {
        const f = globe.footprint();
        let dx = tk.x - f.x, dy = tk.y - f.y; const l = Math.hypot(dx, dy);
        if (l < 2) { dx = 0.9; dy = 0.44; } else { dx /= l; dy /= l; }
        /* phones: the level buttons hold the right edge beside the globe, so the label hangs straight below the
           footprint (over the sea south of Japan), centred under it; its top edge is the point nearest the centre */
        if (comp.phone) { dx = 0; dy = 1; }
        let ax = f.x + dx * (f.r + LEADER_GAP);
        const ay = f.y + dy * (f.r + LEADER_GAP);
        /* Step L1, review: left of the ring is the copy of the hero and the close. With Japan near the left limb
           the side away from the footprint's centre is the left, and the label stood in that copy, on a heading
           at 1024 x 768. There it stands on the other side of the footprint, over the globe. */
        if (!comp.phone && dx < 0 && ax - w < comp.cx - comp.r) { dx = -dx; ax = f.x + dx * (f.r + LEADER_GAP); }
        tokyoBox.x = comp.phone ? ax - w / 2 : (dx >= 0 ? ax : ax - w); tokyoBox.y = dy >= 0 ? ay : ay - h;
        tokyoBox.w = w; tokyoBox.h = h;
        if (!comp.phone) insideRing(tokyoBox, disc, f.x, f.y, f.r / 2, dy < 0);   // in a low window, and where Japan is turned toward the edge
        tokyoBox.x0 = tk.x; tokyoBox.y0 = tk.y; tokyoBox.x1 = comp.phone ? ax : Math.max(tokyoBox.x, Math.min(tokyoBox.x + w, tk.x)); tokyoBox.y1 = tokyoBox.y + (dy >= 0 ? 0 : h);   // the leader goes to the label's nearest point
        return tokyoBox;
      },
      lines: () => ['Tokyo', `Base: JST ${new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tokyo' })}`],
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
    setInterval(() => { if (!running && !document.hidden) overlay.names(); }, 5000);   // the labels' clocks go on where no frame is drawn: paused, and in the still scene
  }

  if (sceneDebug) {
    window.__sceneDebugArrive = () => startArrival(true);
    window.__sceneDebugShore = k => { shoreK = k; redraw(); return { ...shore }; };   // R11: the far shore's light, as a share of what it is
    /* T7 dive: hold the dive at tau (0..1) while a JAPAN <-> TOKYO move runs (renders, a later test); null lets it go on */
    window.__sceneDebugDive = t => { const on = story.pinDive(t); redraw(); return on; };
    window.__sceneDebugDiveNow = () => [+story.diveTau().toFixed(4), cityS.state, city ? city.lod2().state : null];   // cheap, per frame (clips)
    window.__sceneDebug = () => ({
      engine: 'next', quality: still ? 'reduced' : tier, tier, reduced, lite: tier === 'lite', still, paused, systemReduced,
      plain: { state: plainS.state, share: plain ? plain.share() : 0 },
      diveView: { last: diveLast, map: map?.dive ? map.dive() : null, enabled: diveCtl.enabled(), ready: diveCtl.ready() },   // T7 dive (the story's own: dive)
      dpr: Math.min(globalThis.devicePixelRatio || 1, profile.dprCap), rendererDpr: renderer.getPixelRatio(),
      renderPath: 'direct', fps: Math.round(fpsEMA), drawCalls, frames, running, programs: renderer.info.programs?.length ?? null,
      dots: globe.count, candidates: globe.candidates, ripples: weather.ripples, rain: +weather.rain().toFixed(3), water: { ...weather.waterDebug(), picture: { state: mirrorS.state, ...(mirror ? mirror.debug() : {}) } }, stars: stars.count,
      beam: profile.beam, software, mode, arrived, modeLog: [...modeLog], section: story.section(), light: { ...weather.lightDebug(), veil: 0 },
      ...story.debug(), arrivals: [...arrivals], controls: controls?.debug() ?? null, late: { ...late }, cities: globe.citiesSet(), clouds: { ...cloudState, programs: cloudState.programs ? { ...cloudState.programs } : null, lines: clouds ? clouds.lines() : 0, zoomK: clouds ? +clouds.zoomK().toFixed(3) : 0, buildMs: clouds ? clouds.buildMs : null },
      aurora: { ...(aurora ? (({ dark, zoomK }) => ({ state: auroraState.state, dark, zoomK }))(aurora.debug()) : { state: auroraState.state, dark: 0, zoomK: 0 }), programs: auroraState.programs ? { ...auroraState.programs } : null },   // E7
      planes: { state: planeState.state, count: planes?.count ?? 0, visible: planes?.mesh.visible ?? false, share: planes ? +planes.share().toFixed(3) : 0, programs: planeState.programs ? { ...planeState.programs } : null },
      governor: governor ? (g => ({ ...g, level: g.level - sharpUp, changes: g.changes.map(c => ({ ...c, level: c.level - sharpUp, from: c.from - sharpUp })), wanted: governWanted, ladder: [...ladder], taken: ladder.slice(0, Math.max(0, govLevel)), dprK: govDprK, drawn: weather.drawn(), cloudsOff: govCloudsOff, demoted: govDemoted ? { ...govDemoted } : null }))(governor.debug())
        : { wanted: governWanted, level: govLevel, state: 'off', ladder: [...ladder] },   // GV4 (P7: level -1 is the sharp level)
      sharp: { has: Boolean(profile.sharp), ask: sharpAsk, earns: sharpUp === 1, on: sharpNow, live: sharpLive, veto: sharpVeto, budget: sharpLive ? PIXEL_BUDGET_SHARP : PIXEL_BUDGET },   // P7 (T7 points2: live = drawn sharp now)
      layouts: { ...layouts },   // T13: full layouts, and the pixel ratio's alone
      glow: { state: glowState.state, wanted: glowWanted, ...(glow ? glow.debug() : {}) },   // GP1
      canvas: [canvas.width, canvas.height], pixels: canvas.width * canvas.height, pixelBudget: sharpLive ? PIXEL_BUDGET_SHARP : PIXEL_BUDGET,
      presence: { e: +PRES.e.toFixed(4), y: Math.round(PRES.y), closeAt: Math.round(PRES.closeAt), disc: { cx: Math.round(disc.cx), cy: Math.round(disc.cy), r: Math.round(disc.r) } },
      stageBands: (() => { const out = [], zt = scrollY + stage.zone[0] + PRES.dy, zb = scrollY + stage.zone[1] + PRES.dy + PRES.dr * 2; for (let i = 0; i < stage.n && out.length < 8; i++) if (stage.bands[2 * i + 1] > zt && stage.bands[2 * i] < zb) out.push([Math.round(stage.bands[2 * i]), Math.round(stage.bands[2 * i + 1])]); return { zone: [Math.round(zt), Math.round(zb)], in: out, moving: stage.moving.map(m => [Math.round(m.top), Math.round(m.bottom), m.k]) }; })(),
      stage: { strength: +stage.k.toFixed(4), zone: stage.zone.map(v => +v.toFixed(1)), phone: comp.phone, y: stage.y, bands: stage.n, measures: stage.measures },
      viewport: [W, H], layout: { cx: Math.round(comp.cx), cy: Math.round(comp.cy), r: Math.round(comp.r), phone: comp.phone, horizon: +comp.horizon.toFixed(3) },
      firstFrameMs: firstFrameAt === null ? null : Math.round(firstFrameAt - scriptStart),
      firstFrameAt: firstFrameAt === null ? null : Math.round(firstFrameAt),
      eye: { ...eye.debug(), label: overlay?.debug().eye ?? null },
      places: PHOTO_PLACES.map(p => ({ ...p })),
      marks: globe.placeMarks().map((s, i) => ({ area: s.area, name: globe.marks[i].name, region: globe.marks[i].region, files: [...globe.marks[i].files], x: +s.x.toFixed(1), y: +s.y.toFixed(1), r: +s.r.toFixed(2), facing: +s.facing.toFixed(3) })),
      labels: overlay?.debug() ?? null, labelSizeReads: overlay ? overlay.sizeReads() : null,   // C11
      view: (() => { const f = globe.facing(); return { lat: +f.lat.toFixed(3), lon: +f.lon.toFixed(3) }; })(),
      turn: globe.turning(), lastTurn,
      sky: { ...stars.debug(), restRedraws, atFirstFrame: starsAtFirstFrame },
      motion: { on: motionOn, lean: +M.lean.toFixed(4), travel: +M.travel.toFixed(3), owed: +M.owed.toFixed(3), vel: +M.vel.toFixed(2), pointer: +M.ptr.toFixed(3),
        sky: +M.sky.toFixed(5), skyOwed: +(Math.abs(M.skyMOwed) * SKY_SCROLL + Math.abs(M.skyLzOwed) * SKY_PUSH).toFixed(5), skyK },
      follow: { on: F.on, k: +F.k.toFixed(3) || 0, yaw: +F.outYaw.toFixed(3) || 0, pitch: +F.outPitch.toFixed(3) || 0 },
      lens: (() => { const v = globe.view(); return { dist: +v.dist.toFixed(5), fov: +v.fov.toFixed(3), limbPx: +v.limbPx.toFixed(2), ringPx: +v.ringPx.toFixed(2) }; })(),
      sun: (() => { const g = globe.geoOf(globe.U.uSun.value); return { lat: +g.lat.toFixed(3), lon: +g.lon.toFixed(3) }; })(),
      tokyo: { x: +tk.x.toFixed(1), y: +tk.y.toFixed(1), facing: +tk.facing.toFixed(3), world: [tk.wx, tk.wy, tk.wz].map(v => +v.toFixed(5)), markPx: +globe.tokyoMarkPx().toFixed(2) },
      // F1a
      dotsDrawn: globe.dotsDrawn(), japanBoxDots: globe.japanBoxDots(), detail: { ...detailState, ...globe.detail(), lit: globe.glow.lit() },
      visitor: visitor ? { ...visitor, line: globe.lineSeen().length, city: { ...globe.lineStart() }, spot: overlay?.target('you')?.debug().spot ?? null } : null,   // null: the line comes from Dallas
      amberLine: globe.lineSeen().map(p => [+p.x.toFixed(1), +p.y.toFixed(1)]),   // as it is seen: no label stands on it
      footprint: (() => { const f = globe.footprint(); return { x: +f.x.toFixed(1), y: +f.y.toFixed(1), r: +f.r.toFixed(2), alpha: +f.alpha.toFixed(3), drawn: f.alpha > 0.002 }; })(),
      /* Japan's centre on screen (F1a), and LV1's ink map: its state, its alpha as drawn (the draw set's share times the
         stage's strength), the hologram's alpha, what it holds, and its draw-in (drawn: 1 once done; draws: how many
         times it has run this page, never more than 1) */
      japan: (() => {
        const j = globe.japan(), s = map?.stats;
        return {
          x: +j.x.toFixed(1), y: +j.y.toFixed(1), off: +j.off.toFixed(4),
          state: mapS.state, why: mapS.why, plate: { state: mapS.plate, file: mapS.plateFile, ms: mapS.plateMs, err: mapS.plateErr ?? null, need: mapS.plateNeed ?? null, ...(map?.plate?.() ?? {}) }, alpha: +mapFade().toFixed(4), share: +japanA.toFixed(4), globeAlpha: +globe.fade().toFixed(4),
          visible: map?.mesh.visible ?? false, instances: map?.count ?? 0, drawnCompiling: mapS.drawnCompiling ?? null,
          coastLines: s?.coastLines ?? 0, coastStrokes: s?.coastStrokes ?? 0, mist: s?.mist ?? 0, washTriangles: s?.washTriangles ?? 0, dabs: s?.dabs ?? 0, peaks: s?.peaks ?? 0, peaksShown: map ? map.peaks() : false,
          stations: s?.stations ?? 0, roadPieces: s?.roadPieces ?? 0, seals: s?.seals ?? 0,
          /* LV1c: the ink globe: the neighbours' and the world's coast lines, the neighbours' peaks, Fuji, the roads and air
             routes, every line's light, and what the paper is */
          neighbourLines: s?.neighbourLines ?? 0, worldLines: s?.worldLines ?? 0, nearPeaks: s?.nearPeaks ?? 0, fuji: s?.fuji ?? 0,
          roads: s?.roads ?? 0, airRoutes: s?.airRoutes ?? 0, lights: map ? map.lights() : [], paper: map ? map.paper() : null,
          /* LV1d: the sea (the currents' lines, their drift clock, the compass) and today's clouds as wash */
          currents: s?.currents ?? 0, currentNames: s?.currentNames ?? 0, compass: s?.compass ?? 0, flow: map ? +map.flow().toFixed(3) : 0,
          cloudWash: map ? map.clouds() : null, compassAt: map ? map.compassAt() : null,
          season: map ? map.season() : null, drifters: map ? map.drifters() : 0, driftClock: map ? +map.driftClock().toFixed(3) : 0,
          drawn: map ? +map.progress().toFixed(3) : 0, drawing: map?.drawing() ?? false, draws: map?.draws() ?? 0, light: map ? +map.light().toFixed(4) : -1, labels: map ? map.labels() : [],
          scale: map ? +map.scale().toFixed(3) : null, requestedAt: mapS.requestedAt, landedAt: mapS.landedAt, buildMs: mapS.buildMs,
          programs: mapS.programs ? { ...mapS.programs } : null,   // Z3: warmed, and added by the first frame that draws it (must stay 0)
          build: { slices: mapS.buildSlices ?? null, maxSliceMs: mapS.buildMaxSliceMs ?? null, stepMs: mapS.stepMs ?? null, meshMs: mapS.meshMs ?? null },   // Z3 (E4): the build's steps
        };
      })(),
      /* LV2: the Tokyo level's city: its state, its alpha as drawn, the hologram's, what it holds, its draw-in (draws:
         never more than 1 a page), its clock, a few trains' places, the names */
      city: (() => {
        const s = city?.stats;
        return {
          state: cityS.state, why: cityS.why, error: cityS.error ?? null, alpha: city ? +city.fade().toFixed(4) : 0, share: +tokyoA.toFixed(4), globeAlpha: +globe.fade().toFixed(4),
          visible: city?.mesh.visible ?? false, drawnCompiling: cityS.drawnCompiling ?? null, camera: city ? city.camera.name : null, lines: s?.lines ?? 0, trains: s?.trains ?? 0, cars: s?.cars ?? 0, primary: s?.primary ?? 0,
          drawn: city ? +city.progress().toFixed(3) : 0, drawing: city?.drawing() ?? false, draws: city?.draws() ?? 0,
          clock: city ? +city.clock().toFixed(3) : 0, trainsAt: city ? city.trains(6) : [], labels: city ? city.labels() : [], phone: city ? city.phone() : false, night: city ? city.night() : null,
          scale: city ? +city.scale().toFixed(3) : null, requestedAt: cityS.requestedAt, landedAt: cityS.landedAt, buildMs: cityS.buildMs, warm: cityS.warm ? { ...cityS.warm } : null,   // T7 points
          programs: cityS.programs ? { ...cityS.programs } : null,   // Z3: warmed, and added by the unseen draws and the first frame (both must stay 0)
          parts: city?.parts ? JSON.parse(JSON.stringify(city.parts())) : null, timing: s?.timing ? JSON.parse(JSON.stringify(s.timing)) : null, landmarks: s?.landmarks ?? [],
          /* T7: the look (time: a pinned Tokyo hour or null for now; named: dawn|dusk|evening when asked so), the light
             it gives (city.light()), the movers, the time control */
          time: tokyoLook.time == null ? null : +tokyoLook.time.toFixed(3), named: tokyoLook.named, live: tokyoLook.time == null, weather: tokyoLook.weather, bend: tokyoLook.bend,
          light: city?.light ? city.light() : null, movers: city?.movers ? city.movers() : null,
          lod2: city?.lod2 ? city.lod2() : null,   // r4 l2: the detailed models (tokyo3d.mjs)
          turned: city?.turned ? city.turned() : null, film: film ? film.debug() : null, still: { ...stillS, alpha: tokyoStill ? +tokyoStill.fade().toFixed(4) : 0 }, trees: s?.trees ?? 0, kit: s?.kit ?? null, patched: s?.patched ?? [],
          dive: city?.dive ? city.dive() : null,   // T7 dive: the city's camera on the dive (null: the level's own)
          control: { state: cityS.timeUI ?? 'off', ...(timeUI ? timeUI.debug() : {}) },
        };
      })(),
      pose: (() => { const p = globe.pose(), h = globe.hero(); return { spin: +p.spin.toFixed(4), tilt: +p.tilt.toFixed(4), heroSpin: +h.spin.toFixed(4), heroTilt: +h.tilt.toFixed(4) }; })(),
    });
    /** GV4: a scripted run of the governor: `seconds` of frames at fps (a number, or one per level: the device's
        speed at each level of the ladder) on a clock of its own. The real frames stop feeding it from then on.
        Returns its debug state. */
    let fedClock = 0;
    window.__sceneGovernorFeed = (fps, seconds) => {
      if (!governor) return null;
      if (!govFed) { govFed = true; governor.reset(govLevel + sharpUp); fedClock = 0; governor.start(0); }
      const end = fedClock + seconds * 1000;
      while (fedClock < end) {
        /* P7: a number, one per level of the ladder, or { sharp, levels } with the speed at the sharp level too */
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
    /** The Earth's sun put at a UTC hour, as ?sun= pins it (the tests' three hours on one page, a clip of a day). A live sun takes over again within a minute. */
    window.__sceneDebugSun = hour => { globe.setSun(((hour % 24) + 24) % 24); redraw(); };
    /** E2: a point of the Earth on screen: { x, y } in css px and how much it faces the viewer (> 0 on the near side). */
    window.__sceneDebugProject = (lat, lon) => {
      const p = new THREE.Vector3(...globe.earthPoint(lat, lon)).applyMatrix4(globe.earth.matrixWorld), o = globe.project(p, { x: 0, y: 0 });
      return { x: +o.x.toFixed(1), y: +o.y.toFixed(1), facing: +p.clone().normalize().dot(globe.camera.position.clone().sub(p).normalize()).toFixed(3) };
    };
    /** Tile dots facing the viewer inside a screen rectangle (css px); null before the detail lands. */
    window.__sceneDebugLandIn = (x0, y0, x1, y1) => globe.tileDotsIn(x0, y0, x1, y1);
    /** LV1d: the Japan level's drawn clouds on (the Earth level's field, if it has one) or off, and one redraw (tests). */
    window.__sceneDebugCloudWash = on => { map?.setClouds(on && clouds ? clouds.field : null); redraw(); return map ? map.clouds().on : null; };
    /** Run the scene's own clock forward by `seconds` in `dt` steps (no drawing) and report Japan's largest offset from
        the disc's centre, in disc radii: the rest-pose test reads scene time, never the wall clock. */
    window.__sceneDebugRun = (seconds, dt = 1 / 30) => {
      let worst = 0;
      for (let t = 0; t < seconds; t += dt) { step(dt); worst = Math.max(worst, globe.japan().off); }
      if (!still) draw();
      return +worst.toFixed(4);
    };
  }

  // ---------------------------------------------------------------- go: size, mount, compile, then the first frame
  layout();
  step(0);
  eye.park();          // the eye starts (and under reduced motion stays) at the point of its ring nearest Tokyo
  mountOverlay();
  step(0);
  mount.appendChild(canvas);
  { const first = sectionInView(); if (first !== 'home') { story.focus(first); controls?.setSection(story.section()); } }   // a page opened (or restored) below the hero
  if (typeof ResizeObserver === 'function') {
    const main = document.getElementById('main');
    if (main) new ResizeObserver(scheduleMeasure).observe(main);
  }
  addEventListener('scroll', stageScrolled, { passive: true });
  /* P5: while the context is lost the page shows the scene's still in its place and hides the scene's labels
     (css/site.css body[data-scene-lost]) */
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; stop(); document.body.setAttribute('data-scene-lost', ''); });
  canvas.addEventListener('webglcontextrestored', () => { lost = false; filmWas = ''; film?.reset(); document.body.removeAttribute('data-scene-lost'); if (still) { if (started) stillFrame(true); } else if (paused) oneFrame(); else start(); });   // P6: paused, the restored canvas gets its one frame
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else start(); });
  const relayout = () => { if (still) { if (started) stillFrame(); } else { needsLayout = true; if (paused) oneFrame(); } };
  addEventListener('resize', relayout, { passive: true });
  /* C7: a window dragged between a Retina screen and a 1x one changes the pixel ratio with no resize. A query for
     today's ratio reports the change; it is asked again for the new ratio each time. */
  const watchRatio = () => {
    const mq = matchMedia(`(resolution: ${globalThis.devicePixelRatio || 1}dppx)`);
    const onChange = () => { mq.removeEventListener?.('change', onChange); relayout(); watchRatio(); };
    mq.addEventListener?.('change', onChange);
  };
  watchRatio();
  document.fonts?.ready?.then(() => { relayout(); });   // the copy may re-wrap once the fonts land: the phone composition reads it
  if (!still) {
    if (mode === 'ring') {
      if (document.body.hasAttribute('data-booting')) document.addEventListener('boot:done', startArrival, { once: true });
      else startArrival();   // the boot was skipped or is over: arrive now
    }
  }
  /* Compile every program in parallel before the first frame (KHR_parallel_shader_compile where the
     driver has it), bounded and fail-open, as the live scene does. three r187 compiles hidden objects
     too, so the globe (hidden while the page arrives as the pure ring) is linked here, not mid-arrival:
     __sceneDebug().programs is the same while the ring is held and after the Earth has assembled
     (15 since step 1b: the eye is one more; 16 from step 2 to the light's choice, with the copy's veil, now gone). */
  const begin = () => {
    if (started) return;
    started = true;
    story.setStill(paused);
    if (still) stillFrame(); else if (paused) oneFrame(); else start();
    syncMotion();   // P6: the control appears with the scene
  };
  const precompile = typeof renderer.compileAsync === 'function'
    ? Promise.resolve().then(() => renderer.compileAsync(scene, globe.camera)).catch(() => {})
    : Promise.resolve();
  Promise.race([precompile, new Promise(resolve => setTimeout(resolve, 1500))]).then(begin);
  return { renderer, still, tier };
}
