/* The journey (design 2026-11-26, section 5; plan, step 2): each section of the page names a level and a view,
   and arriving at a section moves the camera there. In the open layout (SECTIONS, below) every section names
   the hero's own view, so scrolling moves nothing; the levels are the visitor's to choose (the controls).

   LEVELS are named things. Each has a zoom and its own draw set; a move cross-fades the draw sets at its
   midpoint (the dominant level switches when the move is half done, and every draw set eases to its share).
   Until steps 3 and 4 land, Japan and Tokyo are the orbit level's draw set seen from lower down: the camera
   descends and its lens widens, so the Earth stays a ball in the ring at every level (globe.mjs, placeCamera).
   They will get draw sets of their own there, drawn on the globe, and nothing else here changes. The ring level
   has no draw set: the Earth, the eye and the marks fade out, and the ring's dark body comes back (the
   arrival's pure ring); the rain and the floor stay.

   A move: a turn, then the descent (or the climb, then the turn), eased, about 1.5 s. Every channel is a
   two-stage critically damped spring (an S-shaped ease with continuous velocity), so a new section in the
   middle of a move retargets it from where it is, at the speed it has: nothing jumps. Reduced motion: every
   change is a cut (no travel, no cross-fade).

   The eye guides: in each move it travels along its ring to the point in front of the Earth, over the place
   the view faces; it drifts only when nothing asks it to move (the hero). The ring level: it is gone with the Earth.

   Taking over (controls.mjs): the visitor can change the level and turn or pan the view. A level reached by a
   button, a double-click, a pinch or the keyboard STAYS (LV1, 2026-11-28): it ends only when the visitor presses
   another level or EARTH, presses Escape, or scrolls the Earth away (next.mjs calls leave() once presence.e passes
   LEAVE_E), and then the view is back at the section's own by the time the Earth returns. No timer returns it. A
   take-over at the section's own level (a drag or a turn at orbit) still lapses after IDLE_MS with no input, and the
   view eases back to the section's own; a drag below orbit lapses for the cursor follow only (handled()). At the Tokyo
   level the hand turns the city's own view (hand, below; tokyo3d.mjs), not the globe out of sight behind it.

   Copy always wins: a section's veil value (SECTIONS) lowers the middle sections' light evenly under its text
   (next.mjs, weather.mjs setLit); the hero is the approved composition and is left as it is. (The copy's veil pass,
   createVeil, went with the light trial: the chosen cyan never drew it.) */
import { TOKYO, DALLAS, latLonToXYZ, xyzToLatLon } from './data/places.mjs?v=2';
import { EYE_PERIOD_S } from './eye.mjs?v=11';

export const IDLE_MS = 4000;
/** The Earth's presence (next.mjs, presence.e: 0 in its place, 1 gone) past which a held level ends. */
export const LEAVE_E = 0.5;
const LZ_FULL = Math.log(8);

/** The levels. depth orders the three the visitor can choose (orbit, japan, tokyo); no section names the ring now (it stays for the arrival's look and a caller's own table). */
export const LEVELS = {
  ring: { name: 'ring', depth: -1, zoom: 1, draw: null, word: null },
  orbit: { name: 'orbit', depth: 0, zoom: 1, draw: 'globe', word: 'Orbit', label: 'Earth' },
  japan: { name: 'japan', depth: 1, zoom: 5.0, draw: 'japan', word: 'Japan', label: 'Japan', place: { lat: 38.2, lon: 137.9 } },
  /* LV2: Tokyo has its own draw set (the city, next.mjs); where it is not loaded (the lite tier) the hologram stands in */
  tokyo: { name: 'tokyo', depth: 2, zoom: 5.4, draw: 'tokyo', word: 'Tokyo', label: 'Tokyo', place: { lat: TOKYO.lat, lon: TOKYO.lon } },
};
export const LADDER = ['orbit', 'japan', 'tokyo'];

/* The sections (the open layout: the Earth is the opening and the closing shot). level: the view's level; look:
   where the Earth faces; eye: front (over the place), drift (the hero) or gone; veil: how much the scene dims
   under the copy (0 on the hero: the approved composition). The sections between keep the hero's view and
   level, so nothing of the scene changes while the Earth is out of sight (a change of level would push the
   floor); the close is the hero's own view again, Tokyo's light facing the visitor. */
const HERO_VIEW = { level: 'orbit', look: 'hero', eye: 'drift' };
export const SECTIONS = {
  /* veil 0.4, not 1: with the Earth gone there is only the room's low light under the copy, and a full veil cut
     dark boxes out of the glow along the horizon. Projects takes 0.75: its rows carry small muted lines (14 px on
     phones) that stood on the horizon's glow at 4.04:1 with 0.4 and 4.45:1 with 0.6 (qa:contrast, 2026-11-27).
     0.85 since 2026-11-28: with the cyan light the value lowers the section's light evenly (no boxes), and 0.75
     left that line at exactly 4.50:1 */
  home: { ...HERO_VIEW, veil: 0 }, about: { ...HERO_VIEW, veil: 0.4 }, work: { ...HERO_VIEW, veil: 0.4 },
  gallery: { ...HERO_VIEW, veil: 0.4 }, projects: { ...HERO_VIEW, veil: 0.85 }, contact: { ...HERO_VIEW, veil: 0 },
};
const SECTIONS_TABLE = SECTIONS;   // createStory's own SECTIONS shadows the export
const wrapPi = a => Math.atan2(Math.sin(a), Math.cos(a));
const OMEGA_EYE = (2 * Math.PI) / EYE_PERIOD_S;

/* One channel: two critically damped stages in series (a follows the target, b follows a; b is the output).
   Closed form per stage, so any dt is stable. */
function channel(x = 0, w = 8) { return { a: x, av: 0, b: x, bv: 0, w }; }
/* C9: one stage's result is written into this pair (no array a call: a dozen channels step every frame) */
const ST = { x: 0, v: 0 };
function stage(x, v, target, w, dt) {
  const d = x - target, e = Math.exp(-w * dt), k = v + w * d;
  ST.x = target + (d + k * dt) * e; ST.v = (v - w * k * dt) * e;
  return ST;
}
function stepChannel(c, target, dt) {
  stage(c.a, c.av, target, c.w, dt); c.a = ST.x; c.av = ST.v;
  stage(c.b, c.bv, c.a, c.w, dt); c.b = ST.x; c.bv = ST.v;
}
function setChannel(c, x, v = 0) { c.a = x; c.b = x; c.av = v; c.bv = v; }
const settled = (c, target, eps) => Math.abs(c.b - target) < eps && Math.abs(c.a - target) < eps && Math.abs(c.bv) < eps * 6;

/* T7, THE DIVE (the owner, 2026-11-29: "from japan view to tokyo top down view (where it looks like we are zooming into
   tokyo from japan view, this needs to still retain the spherical) to as a visitor sees now view"). Between the JAPAN
   and TOKYO levels the view travels: one progress, tau (0 the Japan level's frame, 1 the Tokyo level's own view), whose
   picture is next.mjs's (createDive: the map zooming about Tokyo on the ball, the city taking over at the same scale as
   a cap on the ball, then the view coming down and turning to the level's camera). tau moves at DIVE_S for the whole
   way, its speed eased in and out over DIVE_LAG (so a press in the middle turns it round with no snap); the picture's
   own easing is in the path. The story's channels (the base) wait at the Japan level's frame while the dive needs
   them there, and follow the level's own targets where the picture no longer depends on them. EARTH to TOKYO: the
   ordinary move to the Japan level's frame, the dive starting as it nears it (no stop); TOKYO to EARTH: the dive back,
   the ordinary climb leaving as the zoom opens out (DIVE_RELEASE). Under reduced motion, paused, on the lite tier, or
   with no map or city (dive.enabled()), the move is the plain one as before. */
export const DIVE_S = 2.6, DIVE_LAG = 0.12, DIVE_SOFT = 0.07;
/** tau where the base may leave the Japan frame (the zoom's share of the picture is over), and where, going up, it is let go. */
export const DIVE_BASE_FREE = 0.62, DIVE_RELEASE = 0.12;
/** While the city is not ready, tau waits short of the hand-over (the map still zooming, slowly). */
export const DIVE_HOLD = 0.27;
/* EARTH and TOKYO: one move past Japan, not two. The dive starts while the first zoom still runs (DIVE_NEAR, in e-folds of the scale short of the Japan frame: waiting for that zoom to come to rest,
   the scale all but stood still there), and Japan is passed as the Earth's hologram, down and up: whole until tau PASS[0], gone at PASS[1], where the land round Tokyo has come in. The dark map in
   between is for the visitor who stops at Japan. A dive from the Earth that waits for the city waits where the hologram is still whole (PASS[0]). A jump turned round to Japan, or a climb from it on to the Earth, changes over within PASS_LAG seconds or two. */
export const DIVE_NEAR = 0.95, PASS = [0.10, 0.28], PASS_LAG = 0.12;
/** How a fall from the Earth waits over Japan for the city's low buildings (next.mjs diveCtl.ready). It is asked from the moment nothing else is missing, and says yes when they are in, when their file is still on
    its way (a slow line: not worth a wait), or when `most` ms have gone by. A yes is not taken back: a file that came a moment later would stop the fall in the air. */
export const lowWait = most => { let since = null, yes = false; return (state, now) => { since ??= now; return (yes ||= state !== 'building' || now - since > most); }; };
const passing = tau => { const x = Math.min(1, Math.max(0, (tau - PASS[0]) / (PASS[1] - PASS[0]))); return 1 - x * x * (3 - 2 * x); };
/* A descent turns first and then zooms, but only for a turn one can see (radians: 9 degrees). Held back for the one or two degrees of the Earth's sway, nothing at all moved in the first half
   second after JAPAN or TOKYO was pressed. */
export const TURN_FIRST = 0.16;
export const diveStage = tau => (tau <= 0 ? 'japan' : tau >= 1 ? 'tokyo' : tau < 0.3 ? 'zoom' : tau < 0.6 ? 'handover' : 'landing');

export function createStory({ globe, eye, drawSets, still = false, onArrive = () => {}, onAim = () => {}, sections = null, dive = null, hand = null }) {
  const SECTIONS = sections || SECTIONS_TABLE;   // a caller (a unit test) may pass a table of its own
  const routeMid = (() => {
    const a = latLonToXYZ(DALLAS.lat, DALLAS.lon), b = latLonToXYZ(TOKYO.lat, TOKYO.lon);
    return xyzToLatLon(a[0] + b[0], a[1] + b[1], a[2] + b[2]);
  })();
  let stillNow = still;            // P6: the pause control makes a running scene cut, as a still one does
  const p0 = globe.pose();
  const C = {
    spin: channel(p0.spin, 9), tilt: channel(p0.tilt, 9), lz: channel(0, 8.5),
    eye: channel(eye.angle(), 7.5), solid: channel(0, 7.5), veil: channel(0, 8),
  };
  /* each draw set starts at its share of the orbit level, where every page starts (with a second draw set, starting
     every set at 1 left the map's share at 1 on the hero under reduced motion, which never steps it) */
  const alpha = Object.fromEntries(Object.keys(drawSets).map(k => [k, channel(LEVELS.orbit.draw === k ? 1 : 0, 9)]));
  const alphaKeys = Object.keys(alpha), share = {};   // C9: walked and written every frame, made once
  // the target view
  const T = { spin: p0.spin, tilt: p0.tilt, lz: 0, eye: 'drift', solid: 0, veil: 0, level: 'orbit', free: true };
  let section = 'home', dominant = 'orbit';
  let free = true;                 // the hero at rest: the globe's own idle turn and the eye's drift
  let move = null;                 // { cause, to, D0, switched, gateTurn, gateZoom }
  let takenOver = false, holding = false, idleTimer = 0;
  let handOn = false;              // T2a: this take-over began with a hand on the globe (a drag); the cursor follow stands down for it
  const stats = { moves: 0, cuts: 0, retargets: 0, userTurn: 0, lastPick: null, lastMoveS: null };
  /* T7 dive: on while the view is on the dive's path (moving on it, or resting at its Tokyo end); tau its progress, v its
     speed (tau a second), goal where it heads, wait how long it has waited for the city, hold whether the base is held */
  const DV = { pass: 0, held: false, on: false, tau: 0, v: 0, goal: 0, wait: 0, hold: false, base: { spin: 0, tilt: 0, lz: 0 }, shares: null };
  const japanFrame = () => { const p = lookAt('japan'); return { spin: p.spin, tilt: p.tilt, lz: Math.log(LEVELS.japan.zoom) }; };
  const diveWanted = () => Boolean(dive) && !stillNow && dive.enabled() && (T.level === 'tokyo' || DV.tau > 1e-6);

  // ---------------------------------------------------------------- views
  function lookAt(look) {
    if (look === 'hero') { const h = globe.hero(); return { spin: C.spin.b + wrapPi(h.spin - C.spin.b), tilt: h.tilt }; }
    if (look === 'stay') return { spin: C.spin.b, tilt: C.tilt.b };
    let g = null;
    if (look === 'route') g = routeMid;
    else if (look === 'night') { const s = globe.sun; g = xyzToLatLon(-s.x, -s.y, -s.z); }   // the antisolar point
    else if (LEVELS[look]?.place) g = LEVELS[look].place;
    else if (look && Number.isFinite(look.lat)) g = look;
    return g ? globe.poseFor(g.lat, g.lon, C.spin.b) : { spin: C.spin.b, tilt: C.tilt.b };
  }
  /* onAim: the level asked for has changed, at the press and not when the picture of it takes over (that is `dominant`): the buttons show where the visitor is going, at once, and a jump past
     Japan never lights JAPAN */
  let aimed = 'orbit';
  const aim = () => { if (T.level !== aimed) { aimed = T.level; onAim(aimed); } };
  function sectionView(id) {
    const s = SECTIONS[id] || SECTIONS.home, L = LEVELS[s.level];
    const p = lookAt(s.look);
    Object.assign(T, { spin: p.spin, tilt: p.tilt, lz: Math.log(L.zoom), eye: s.eye, solid: L.draw ? 0 : 1, veil: s.veil, level: L.name, free: s.look === 'hero' });
    aim();
  }
  const eyeTarget = () => { const f = eye.frontAngle(); return C.eye.b + wrapPi(f - C.eye.b); };
  const turnDist = () => Math.hypot(wrapPi(T.spin - C.spin.b), T.tilt - C.tilt.b);
  const distance = () => turnDist() + Math.abs(T.lz - C.lz.b) / LZ_FULL + Math.abs(T.solid - C.solid.b);
  /** T7 dive: EARTH to TOKYO, until the dive has started the base aims at the Japan frame (update, below); else at T. */
  const diveAim = () => (DV.on && T.level === 'tokyo' && DV.tau <= 0 ? japanFrame() : null);
  const aimDist = () => { const a = diveAim(); return a ? Math.hypot(wrapPi(a.spin - C.spin.b), a.tilt - C.tilt.b) : turnDist(); };

  // ---------------------------------------------------------------- moves and cuts
  function leaveFree() {
    if (!free) return;
    free = false;
    const p = globe.pose();
    setChannel(C.spin, p.spin); setChannel(C.tilt, p.tilt);
    setChannel(C.eye, eye.angle(), -OMEGA_EYE);   // it was drifting: carry its speed into the move
    globe.drive(true);
  }
  function setDominant(level) {
    dominant = level;
  }
  function apply() {
    globe.setPose(C.spin.b, C.tilt.b);
    globe.setZoom(Math.exp(C.lz.b));
    if (T.eye === 'front' || (T.eye === 'gone' && !free)) eye.setAngle(C.eye.b);
    for (const k of alphaKeys) share[k] = Math.min(1, Math.max(0, alpha[k].b));
    if (DV.on && dive) {
      /* T7 dive: the picture of tau (it poses the globe itself where the map shows); the map's share is the Japan level's
         times the dive's map, the city's the Japan level's times the dive's city (the draw sets' channels hold the Japan
         level's shares for the whole dive) */
      const b = DV.tau < DIVE_BASE_FREE ? { spin: C.spin.b, tilt: C.tilt.b, lz: C.lz.b } : japanFrame();   // past the zoom the picture is the Japan frame's, whatever the base does
      const r = dive.apply(DV.tau, b, T.level === 'tokyo');
      DV.shares = r;
      if (share.tokyo != null) share.tokyo = Math.min(1, share.tokyo + (share.japan ?? 0) * r.city);
      if (share.japan != null) share.japan *= r.map;
      const g = DV.pass * passing(DV.tau), earth = LEVELS.orbit.draw;
      if (g > 0) { share.japan *= 1 - g; share[earth] = Math.max(share[earth], g); }
    }
    for (const k of alphaKeys) drawSets[k].set(share[k]);
  }
  /** The level whose draw set the channels hold: on the dive's path, the Japan level's (the dive splits it). */
  const alphaLevel = () => (DV.on && (T.level === 'tokyo' || DV.tau > DIVE_RELEASE) && (dominant === 'japan' || dominant === 'tokyo') ? 'japan' : dominant);
  function cut(cause) {
    leaveFree();
    move = null;
    setChannel(C.spin, T.spin); setChannel(C.tilt, T.tilt); setChannel(C.lz, T.lz);
    setChannel(C.solid, T.solid); setChannel(C.veil, T.veil);
    if (T.eye === 'front') setChannel(C.eye, eyeTarget());
    else if (T.eye === 'drift' && T.free) eye.park();   // reduced motion: the eye's one place is over Tokyo
    setDominant(T.level);
    /* T7 dive: a cut lands it at its end (paused: whole, at once); at the Tokyo end it stays on (its picture is the
       level's own view), anywhere else it is over */
    if (DV.on) { DV.tau = T.level === 'tokyo' ? 1 : 0; DV.v = 0; DV.goal = DV.tau; DV.hold = false; DV.on = DV.tau > 0; if (!DV.on) diveOver(false); }
    for (const [k, c] of Object.entries(alpha)) setChannel(c, LEVELS[alphaLevel()].draw === k ? 1 : 0);
    stats.cuts++;
    apply();
    if (T.free && !takenOver) { free = true; globe.drive(false); }
    onArrive({ level: dominant, cause, section });
  }
  function startMove(cause) {
    if (stillNow) { cut(cause); return; }
    leaveFree();
    if (move) stats.retargets++;
    stats.moves++;
    const D0 = distance();
    const descend = T.lz > C.lz.b + 1e-3, climb = T.lz < C.lz.b - 1e-3;
    /* T7 dive: on its path from now (a dive in flight stays on it whatever is pressed: it turns round or carries on) */
    /* Tokyo reached without the dive (a first visit whose map was not in, a page that was paused): it stands at the dive's far end all the same. TOKYO pressed again used to start the
       whole dive from Japan, and the way back was a cross-fade in place of the climb. */
    if (!DV.on && dominant === 'tokyo' && dive?.enabled()) {
      DV.on = true; DV.tau = DV.goal = 1; DV.v = 0;
      for (const [k, c] of Object.entries(alpha)) setChannel(c, LEVELS.japan.draw === k ? 1 : 0);
    }
    if (!DV.on && diveWanted()) {
      DV.on = true; DV.wait = 0;
      // the draw sets' channels hold the Japan level's shares: from the Japan level that is where they are already
      for (const [k, c] of Object.entries(alpha)) if (dominant === 'japan') setChannel(c, LEVELS.japan.draw === k ? 1 : 0, 0);
    }
    /* the turn gate is measured to the pose the base actually turns to (aimDist): EARTH to TOKYO on the dive's path that
       is the Japan frame, not the Tokyo level's own pose (measured to that, a turn that starts nearer Tokyo than 1/0.6 of
       the Japan frame's offset never passed the gate: the zoom held at 1, the dive waited for the frame for ever) */
    const turn0 = aimDist();
    move = { t: 0, cause, to: T.level, D0, switched: dominant === T.level, gateZoom: descend && turn0 > TURN_FIRST, gateTurn: climb, turn0, lz0: C.lz.b };
  }
  /* A dive that is over takes its picture with it: a last apply at tau 0 is what tells the map, the city's camera and the cursor's lean to draw the levels' own again. A climb used to
     end without it, and until the next dive Japan's map stood at half its size under its names, the Earth hardly leaned to the pointer, and the unseen city was drawn on. */
  function diveOver(toT) { dive.apply(0, { spin: C.spin.b, tilt: C.tilt.b, lz: C.lz.b }, toT); }
  /* T7 dive: one step of tau toward its goal, and the base's own targets while the dive needs it at the Japan frame.
     Returns the base's targets ({ spin, tilt, lz, gates }) for this frame. */
  function stepDive(dt) {
    const toT = T.level === 'tokyo';
    /* T2 (inspection 2026-11-29): a city that failed is never ready, and the dive waited at DIVE_HOLD for good. Short of
       its Tokyo end, a dive that can no longer be had ends: the map leaves its dive picture and the move goes on as the
       plain one (the hologram stands in for the city). (Paused or still, a move is cut first, so tau is 0 or 1 here.) */
    if (toT && DV.tau < 1 && !dive.enabled()) {
      DV.on = false; DV.tau = 0; DV.v = 0; DV.goal = 0; DV.hold = false; DV.shares = null; DV.pin = null;
      diveOver(true);
      return null;
    }
    const J = japanFrame();
    if (!toT) DV.pass += ((T.level === 'orbit' ? 1 : 0) - DV.pass) * (1 - Math.exp(-dt / PASS_LAG));   // bound for the Earth: the hologram; for Japan: its map
    const near = Math.hypot(wrapPi(J.spin - C.spin.b), J.tilt - C.tilt.b) < 0.06 && J.lz - C.lz.b < DIVE_NEAR && J.lz - C.lz.b > -0.12;
    let goal;
    if (toT) {
      goal = DV.tau > 0 || (near && dive.here()) ? 1 : 0;   // from elsewhere (the Earth) the dive starts as the base nears the Japan frame
      if (goal === 1 && DV.tau <= 0 && dominant !== 'tokyo') {   // it starts now: as much of the hologram as is there stays with it (from the Earth all, from Japan none)
        DV.pass = Math.min(1, Math.max(0, alpha[LEVELS.orbit.draw].b));
        for (const [k, c] of Object.entries(alpha)) setChannel(c, LEVELS.japan.draw === k ? 1 : 0);
        setDominant('japan');
      }
      DV.held = goal === 1 && !dive.ready(DV.pass > 0.5 && DV.tau < PASS[0]);   // a fall from the Earth waits for more than one from Japan (lowWait), over Japan and nowhere on the way
      if (DV.held) { DV.wait += dt; goal = Math.min(1, Math.max(DV.tau, (DV.pass > 0.5 ? PASS[0] : DIVE_HOLD) - 0.06 * Math.exp(-DV.wait / 2.5))); }
    } else { goal = 0; DV.held = false; }
    DV.goal = goal;
    if (DV.pin != null) { DV.tau = DV.pin; DV.v = 0; DV.hold = toT ? DV.tau > 0 && DV.tau < DIVE_BASE_FREE : DV.tau > DIVE_RELEASE; return DV.hold ? J : null; }   // debug: held at a tau (pinDive)
    // full speed at once (eased in over DIVE_LAG), slowing over the last DIVE_SOFT of the way to the goal
    const vmax = 1 / DIVE_S;
    const vt = Math.max(-vmax, Math.min(vmax, (goal - DV.tau) * vmax / DIVE_SOFT));
    DV.v += (vt - DV.v) * (1 - Math.exp(-dt / DIVE_LAG));
    DV.tau += DV.v * dt;
    if (Math.abs(goal - DV.tau) < 2e-3 && Math.abs(DV.v) < vmax * 0.1 && (goal === 0 || goal === 1)) { DV.tau = goal; DV.v = 0; }   // the last 0.2 %: the path is flat at both ends
    if (DV.tau >= 1) { DV.tau = 1; if (DV.v > 0) DV.v = 0; }
    if (DV.tau <= 0) { DV.tau = 0; if (DV.v < 0) DV.v = 0; }
    DV.hold = toT ? DV.tau > 0 && DV.tau < DIVE_BASE_FREE : DV.tau > DIVE_RELEASE;
    if (!toT && DV.tau <= 0 && Math.abs(DV.v) < 1e-9) {   // back at the Japan frame: the dive is over
      DV.on = false; diveOver(false);
      /* what stands in the ring goes on into the ordinary move: as much of the hologram as is there. DV.pass knows it for a dive that has begun; one that is taken back before it began (EARTH a moment after
         TOKYO) has changed no picture, and the channels still hold it: read from DV.pass alone, the dark map flashed up at the Earth's size */
      const g = Math.max(DV.pass, Math.min(1, alpha[LEVELS.orbit.draw].b));
      for (const [k, c] of Object.entries(alpha)) setChannel(c, LEVELS.orbit.draw === k ? g : LEVELS.japan.draw === k ? 1 - g : 0);
      if (T.level === 'orbit') { if (move) move.switched = true; setDominant('orbit'); }
      DV.pass = 0;
    }
    return DV.hold ? J : null;
  }
  const diveSettled = () => !DV.on || (DV.tau === DV.goal && (DV.goal === 0 || DV.goal === 1) && DV.v === 0);
  function arrive() {
    const m = move;
    stats.lastMoveS = +m.t.toFixed(2);
    move = null;
    if (T.free && !takenOver) { free = true; globe.drive(false); }
    onArrive({ level: dominant, cause: m.cause, section });
  }

  // ---------------------------------------------------------------- per frame
  function update(dt) {
    if (free && !move) {
      // the hero at rest: follow the globe's idle turn so the next move starts where the Earth is
      const p = globe.pose();
      setChannel(C.spin, p.spin); setChannel(C.tilt, p.tilt); setChannel(C.eye, eye.angle(), -OMEGA_EYE);
      stepChannel(C.veil, T.veil, dt); stepChannel(C.solid, T.solid, dt);
      for (const k of alphaKeys) { const c = alpha[k]; stepChannel(c, LEVELS[dominant].draw === k ? 1 : 0, dt); drawSets[k].set(Math.min(1, Math.max(0, c.b))); }
      globe.setZoom(Math.exp(C.lz.b));
      return;
    }
    let spinT = T.spin, tiltT = T.tilt, lzT = T.lz;
    if (move) move.t += dt;
    const held = DV.on && dive ? stepDive(dt) : null;   // T7 dive: the base waits at the Japan frame while the dive needs it
    if (held) { spinT = held.spin; tiltT = held.tilt; lzT = held.lz; }
    else if (move && DV.on && T.level === 'tokyo' && DV.tau >= DIVE_BASE_FREE) { move.gateZoom = false; move.gateTurn = false; }   // unseen now: straight to the level's targets
    else if (move) {
      // a turn, then the descent; for a climb, the climb leads and the turn follows
      if (move.gateZoom && aimDist() > move.turn0 * 0.6) lzT = C.lz.a;
      else move.gateZoom = false;
      if (move.gateTurn && Math.abs(C.lz.b - T.lz) > Math.abs(move.lz0 - T.lz) * 0.6) { spinT = C.spin.a; tiltT = C.tilt.a; }
      else move.gateTurn = false;
    }
    if (DV.on && T.level === 'tokyo' && !held) {
      // EARTH to TOKYO: the ordinary move aims at the Japan frame until the dive has started
      if (DV.tau <= 0) { const J = japanFrame(); spinT = J.spin; tiltT = J.tilt; lzT = (move && move.gateZoom) ? lzT : J.lz; }
    }
    stepChannel(C.spin, spinT, dt); stepChannel(C.tilt, tiltT, dt); stepChannel(C.lz, lzT, dt);
    stepChannel(C.solid, T.solid, dt); stepChannel(C.veil, T.veil, dt);
    const eyeT = T.eye === 'front' ? eyeTarget() : C.eye.b;
    if (T.eye === 'front') stepChannel(C.eye, eyeT, dt);
    if (DV.on) {
      /* T7 dive: the level shown is the dive's (TOKYO from the middle of the hand-over); the ordinary switch only for the
         part of the way off the dive's path (to and from the Earth) */
      if (DV.tau >= 0.45) setDominant('tokyo');
      else if (dominant === 'tokyo' && (T.level !== 'tokyo' || DV.tau > 0)) setDominant('japan');
      if (move && !move.switched && T.level !== 'tokyo' && !DV.hold && (move.D0 < 2e-3 || 1 - distance() / move.D0 >= 0.5)) { move.switched = true; setDominant(move.to); }
      /* (EARTH to TOKYO: until the dive starts the picture is the Earth's; the dive itself takes the Japan level's, stepDive. Switched half way as other moves are, a dive that waits for its map lost the hologram.) */
      if (move && dominant === move.to) move.switched = true;
    } else if (move && !move.switched && (move.D0 < 2e-3 || 1 - distance() / move.D0 >= 0.5)) { move.switched = true; setDominant(move.to); }
    for (const k of alphaKeys) stepChannel(alpha[k], LEVELS[alphaLevel()].draw === k ? 1 : 0, dt);
    apply();
    if (move && move.switched && diveSettled() && !move.gateZoom && !move.gateTurn
      && settled(C.spin, T.spin, 0.003) && settled(C.tilt, T.tilt, 0.003) && settled(C.lz, T.lz, 0.006)
      && settled(C.solid, T.solid, 0.006) && (T.eye !== 'front' || settled(C.eye, eyeT, 0.004))
      && Object.entries(alpha).every(([k, c]) => settled(c, LEVELS[alphaLevel()].draw === k ? 1 : 0, 0.004))) arrive();
  }

  // ---------------------------------------------------------------- the page's sections
  function focus(id) {
    const next = SECTIONS[id] ? id : 'home';
    if (next === section && !takenOver) return;   // the same section again: nothing to do
    /* a level the visitor chose holds over a section change: it ends when the Earth leaves (leave()), Escape or a press */
    if (levelHeld() && SECTIONS[next].level === SECTIONS[section]?.level) { section = next; return; }
    section = next;
    takenOver = false; handOn = false; clearTimeout(idleTimer);
    leaveFree();
    sectionView(section);
    startMove('section');
  }

  // ---------------------------------------------------------------- taking over (controls.mjs)
  /** The visitor holds a level other than the section's own: it stays until they leave it (LV1). */
  const levelHeld = () => takenOver && T.level !== (SECTIONS[section] || SECTIONS.home).level;
  function armIdle() {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      if (holding) armIdle();
      else if (levelHeld()) handOn = false;   // a drag below orbit lapses for the cursor follow; the level stays
      else if (takenOver) release();
    }, IDLE_MS);
  }
  /** Radians per css px at the point that faces the viewer. */
  const perPx = () => 1 / (globe.layout.r * 1.1 * Math.exp(C.lz.b));
  /** run: how fast the globe still turns from the visitor's own flick, css px a second (controls.mjs): the move takes that speed over. */
  function takeOver({ level = null, lat = null, lon = null, why = 'controls', run = null } = {}) {
    takenOver = true; armIdle();
    leaveFree();
    if (run && !stillNow) { const k = perPx(); setChannel(C.spin, C.spin.b, run.x * k); setChannel(C.tilt, C.tilt.b, run.y * k); }
    const L = LEVELS[level || T.level] || LEVELS.orbit;
    const p = Number.isFinite(lat) && Number.isFinite(lon) ? globe.poseFor(lat, lon, C.spin.b) : (level && L.place && (why === 'button' || level !== T.level) ? lookAt(level) : { spin: C.spin.b, tilt: C.tilt.b });
    if (Number.isFinite(lat) && Number.isFinite(lon)) stats.lastPick = { lat: +lat.toFixed(3), lon: +lon.toFixed(3), why };
    const s = SECTIONS[section] || SECTIONS.home;
    Object.assign(T, { spin: p.spin, tilt: p.tilt, lz: Math.log(L.zoom), solid: L.draw ? 0 : 1, level: L.name, free: false, eye: s.eye === 'gone' ? 'front' : s.eye });
    aim();
    startMove('takeover');
  }
  /** One level deeper (+1) or up (-1), centred on lat/lon when given, else on whatever faces the viewer. */
  function stepLevel(dir, at = null) {
    const i = LADDER.indexOf(T.level);
    const next = i < 0 ? 'orbit' : LADDER[Math.max(0, Math.min(LADDER.length - 1, i + dir))];
    /* nothing lies deeper than Tokyo: there the place asked for comes to the middle of the view instead */
    if (next === T.level && hand?.on()) { takenOver = true; armIdle(); if (at) { stats.lastPick = { lat: +at.lat.toFixed(3), lon: +at.lon.toFixed(3), why: at.why || 'pick' }; hand.look(at.x, at.y); } return Boolean(at); }
    if (next === T.level && !at) { takenOver = true; armIdle(); return false; }
    if (at) takeOver({ level: next, lat: at.lat, lon: at.lon, why: at.why || 'pick' });
    else takeOver({ level: next, ...(T.free ? {} : globe.facing()) });   // T.free: the Earth sways by itself, no hand has turned it: deeper is then the level's own view, not where the sway happens to stand
    return true;
  }
  /** Turn (orbit) or pan (below orbit) by a screen distance in css px. immediate: follow a finger or a mouse, now at x, y. */
  function nudge(dx, dy, immediate = true, x = NaN, y = NaN) {
    if (hand?.on()) { takenOver = true; armIdle(); if (immediate) hand.drag(dx, dy, x, y); else hand.push(dx, dy); return; }
    leaveFree();
    takenOver = true; armIdle();
    /* a hand on the globe wins over a move in flight; but one that is still on its way to another level it bends, and the goal stays, as on the dive: only a move switches the level and its
       picture, and without it the view went on to Japan's height with the Earth's hologram in the ring and EARTH lit, for good */
    const bends = Boolean(move && immediate && !move.switched);
    if (move && immediate && !bends) move = null;
    const k = perPx();
    const ds = dx * k, dt = dy * k;
    stats.userTurn = +(stats.userTurn + Math.abs(ds) + Math.abs(dt)).toFixed(4);
    if (bends) { setChannel(C.spin, C.spin.b + ds); setChannel(C.tilt, Math.max(-1.3, Math.min(1.3, C.tilt.b + dt))); apply(); return; }
    T.spin = (immediate ? C.spin.b : T.spin) + ds;
    T.tilt = Math.max(-1.3, Math.min(1.3, (immediate ? C.tilt.b : T.tilt) + dt));
    T.free = false;
    if (immediate) { setChannel(C.spin, T.spin); setChannel(C.tilt, T.tilt); apply(); }
    else if (!move) startMove('takeover');
  }
  /** Escape, or the idle timer: back to the section's own view. */
  function release() {
    clearTimeout(idleTimer);
    handOn = false;
    if (!takenOver) return;
    takenOver = false;
    leaveFree();
    sectionView(section);
    startMove('return');
  }
  function hold(on) { holding = on; if (!on) hand?.letGo(); if (on) handOn = true; if (!on && takenOver) armIdle(); }
  /** The Earth has left (next.mjs: presence.e past LEAVE_E): any take-over ends, so the Earth comes back at the section's own view. */
  function leave() { if (takenOver) release(); }
  const moving = () => Boolean(move);

  return {
    LEVELS, focus, update, takeOver, stepLevel, nudge, release, hold, leave, levelHeld,
    /** P6: while paused a change of view is a cut, not a move (nothing travels by itself). */
    /* P6b: a move in flight when the pause comes lands at once: a frozen frame never holds a level half-faded */
    setStill(v) { const was = stillNow; stillNow = still || v; if (stillNow && !was && move) cut(move.cause); },
    section: () => section, level: () => dominant, sectionLevel: () => (SECTIONS[section] || SECTIONS.home).level,
    viewLevel: () => T.level, takenOver: () => takenOver, moving, isFree: () => free && !move,
    /** T2a: a drag's take-over: from the drag's start until the take-over lapses or is released. */
    handled: () => holding || (takenOver && handOn),
    solid: () => C.solid.b, veil: () => C.veil.b, eyeDrifts: () => free && !move && T.eye === 'drift',
    /** T7 dive: the base's zoom (the floor's push reads it: the dive's own zoom stays inside the ring), and the dive. */
    baseZoom: () => Math.exp(C.lz.b), diving: () => DV.on && DV.tau > 0 && DV.tau < 1, /* over Japan, on the way from the Earth, not falling yet */ diveHeld: () => DV.on && DV.tau < 1 && DV.held && DV.pass > 0.5, diveTau: () => DV.tau,
    /** Debug (?sceneDebug=1, next.mjs __sceneDebugDive): hold the dive at tau (a number) while its move runs; null lets it go. */
    pinDive(t) { DV.pin = Number.isFinite(t) ? Math.min(1, Math.max(0, t)) : null; return DV.on; },
    debug: () => ({
      level: dominant, sectionLevel: (SECTIONS[section] || SECTIONS.home).level, viewLevel: T.level, takenOver, held: levelHeld(), moving: Boolean(move),
      zoom: +Math.exp(C.lz.b).toFixed(3), free, moves: stats.moves, cuts: stats.cuts, retargets: stats.retargets,
      userTurn: stats.userTurn, lastPick: stats.lastPick, lastMoveS: stats.lastMoveS, veil: +C.veil.b.toFixed(3), solid: +C.solid.b.toFixed(3),
      /* T7 dive: where it is (stage: japan, zoom, handover, landing, tokyo; tau 0..1; v tau a second; goal; waiting for the city) */
      dive: { on: DV.on, stage: DV.on ? diveStage(DV.tau) : 'off', tau: +DV.tau.toFixed(4), v: +DV.v.toFixed(4), goal: +DV.goal.toFixed(3), hold: DV.hold, waited: +DV.wait.toFixed(2), map: DV.shares ? +DV.shares.map.toFixed(3) : null, city: DV.shares ? +DV.shares.city.toFixed(3) : null },
      fade: Object.fromEntries(Object.entries(alpha).map(([k, c]) => [k, +c.b.toFixed(3)])),
      /* the move's gates (a turn, then the descent; a climb, then the turn) and how far the base has still to turn to its aim */
      gate: move ? { zoom: move.gateZoom, turn: move.gateTurn, turn0: +move.turn0.toFixed(4), left: +aimDist().toFixed(4), toLevel: +turnDist().toFixed(4) } : null,
    }),
  };
}
