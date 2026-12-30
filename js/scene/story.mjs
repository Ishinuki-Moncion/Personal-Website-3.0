import { TOKYO, DALLAS, latLonToXYZ, xyzToLatLon } from './data/places.mjs?v=2';
import { EYE_PERIOD_S } from './eye.mjs?v=13';

export const IDLE_MS = 4000;
export const LEAVE_E = 0.5;
const LZ_FULL = Math.log(8);

export const LEVELS = {
  ring: { name: 'ring', depth: -1, zoom: 1, draw: null, word: null },
  orbit: { name: 'orbit', depth: 0, zoom: 1, draw: 'globe', word: 'Orbit', label: 'Earth' },
  japan: { name: 'japan', depth: 1, zoom: 5.0, draw: 'japan', word: 'Japan', label: 'Japan', place: { lat: 38.2, lon: 137.9 } },
  tokyo: { name: 'tokyo', depth: 2, zoom: 5.4, draw: 'tokyo', word: 'Tokyo', label: 'Tokyo', place: { lat: TOKYO.lat, lon: TOKYO.lon } },
};
export const LADDER = ['orbit', 'japan', 'tokyo'];

const HERO_VIEW = { level: 'orbit', look: 'hero', eye: 'drift' };
export const SECTIONS = {
  home: { ...HERO_VIEW, veil: 0 }, about: { ...HERO_VIEW, veil: 0.4 }, work: { ...HERO_VIEW, veil: 0.4 },
  gallery: { ...HERO_VIEW, veil: 0.4 }, projects: { ...HERO_VIEW, veil: 0.85 }, contact: { ...HERO_VIEW, veil: 0 },
};
const SECTIONS_TABLE = SECTIONS;
const wrapPi = a => Math.atan2(Math.sin(a), Math.cos(a));
const OMEGA_EYE = (2 * Math.PI) / EYE_PERIOD_S;

function channel(x = 0, w = 8) { return { a: x, av: 0, b: x, bv: 0, w }; }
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

export const DIVE_S = 2.6, DIVE_LAG = 0.12, DIVE_SOFT = 0.07;
export const DIVE_BASE_FREE = 0.62, DIVE_RELEASE = 0.12;
export const DIVE_HOLD = 0.27;
export const DIVE_NEAR = 0.95, PASS = [0.10, 0.28], PASS_LAG = 0.12;
export const lowWait = most => { let since = null, yes = false; return (state, now) => { since ??= now; return (yes ||= state !== 'building' || now - since > most); }; };
const passing = tau => { const x = Math.min(1, Math.max(0, (tau - PASS[0]) / (PASS[1] - PASS[0]))); return 1 - x * x * (3 - 2 * x); };
export const TURN_FIRST = 0.16;
export const diveStage = tau => (tau <= 0 ? 'japan' : tau >= 1 ? 'tokyo' : tau < 0.3 ? 'zoom' : tau < 0.6 ? 'handover' : 'landing');

export function createStory({ globe, eye, drawSets, still = false, onArrive = () => {}, onAim = () => {}, sections = null, dive = null, hand = null }) {
  const SECTIONS = sections || SECTIONS_TABLE;
  const routeMid = (() => {
    const a = latLonToXYZ(DALLAS.lat, DALLAS.lon), b = latLonToXYZ(TOKYO.lat, TOKYO.lon);
    return xyzToLatLon(a[0] + b[0], a[1] + b[1], a[2] + b[2]);
  })();
  let stillNow = still;
  const p0 = globe.pose();
  const C = {
    spin: channel(p0.spin, 9), tilt: channel(p0.tilt, 9), lz: channel(0, 8.5),
    eye: channel(eye.angle(), 7.5), solid: channel(0, 7.5), veil: channel(0, 8),
  };
  const alpha = Object.fromEntries(Object.keys(drawSets).map(k => [k, channel(LEVELS.orbit.draw === k ? 1 : 0, 9)]));
  const alphaKeys = Object.keys(alpha), share = {};
  const T = { spin: p0.spin, tilt: p0.tilt, lz: 0, eye: 'drift', solid: 0, veil: 0, level: 'orbit', free: true };
  let section = 'home', dominant = 'orbit';
  let free = true;
  let move = null;
  let takenOver = false, holding = false, idleTimer = 0;
  let handOn = false;
  const stats = { moves: 0, cuts: 0, retargets: 0, userTurn: 0, lastPick: null, lastMoveS: null };
  const DV = { pass: 0, held: false, on: false, tau: 0, v: 0, goal: 0, wait: 0, hold: false, base: { spin: 0, tilt: 0, lz: 0 }, shares: null };
  const japanFrame = () => { const p = lookAt('japan'); return { spin: p.spin, tilt: p.tilt, lz: Math.log(LEVELS.japan.zoom) }; };
  const diveWanted = () => Boolean(dive) && !stillNow && dive.enabled() && (T.level === 'tokyo' || DV.tau > 1e-6);

  function lookAt(look) {
    if (look === 'hero') { const h = globe.hero(); return { spin: C.spin.b + wrapPi(h.spin - C.spin.b), tilt: h.tilt }; }
    if (look === 'stay') return { spin: C.spin.b, tilt: C.tilt.b };
    let g = null;
    if (look === 'route') g = routeMid;
    else if (look === 'night') { const s = globe.sun; g = xyzToLatLon(-s.x, -s.y, -s.z); }
    else if (LEVELS[look]?.place) g = LEVELS[look].place;
    else if (look && Number.isFinite(look.lat)) g = look;
    return g ? globe.poseFor(g.lat, g.lon, C.spin.b) : { spin: C.spin.b, tilt: C.tilt.b };
  }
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
  const diveAim = () => (DV.on && T.level === 'tokyo' && DV.tau <= 0 ? japanFrame() : null);
  const aimDist = () => { const a = diveAim(); return a ? Math.hypot(wrapPi(a.spin - C.spin.b), a.tilt - C.tilt.b) : turnDist(); };

  function leaveFree() {
    if (!free) return;
    free = false;
    const p = globe.pose();
    setChannel(C.spin, p.spin); setChannel(C.tilt, p.tilt);
    setChannel(C.eye, eye.angle(), -OMEGA_EYE);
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
      const b = DV.tau < DIVE_BASE_FREE ? { spin: C.spin.b, tilt: C.tilt.b, lz: C.lz.b } : japanFrame();
      const r = dive.apply(DV.tau, b, T.level === 'tokyo');
      DV.shares = r;
      if (share.tokyo != null) share.tokyo = Math.min(1, share.tokyo + (share.japan ?? 0) * r.city);
      if (share.japan != null) share.japan *= r.map;
      const g = DV.pass * passing(DV.tau), earth = LEVELS.orbit.draw;
      if (g > 0) { share.japan *= 1 - g; share[earth] = Math.max(share[earth], g); }
    }
    for (const k of alphaKeys) drawSets[k].set(share[k]);
  }
  const alphaLevel = () => (DV.on && (T.level === 'tokyo' || DV.tau > DIVE_RELEASE) && (dominant === 'japan' || dominant === 'tokyo') ? 'japan' : dominant);
  function cut(cause) {
    leaveFree();
    move = null;
    setChannel(C.spin, T.spin); setChannel(C.tilt, T.tilt); setChannel(C.lz, T.lz);
    setChannel(C.solid, T.solid); setChannel(C.veil, T.veil);
    if (T.eye === 'front') setChannel(C.eye, eyeTarget());
    else if (T.eye === 'drift' && T.free) eye.park();
    setDominant(T.level);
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
    if (!DV.on && dominant === 'tokyo' && dive?.enabled()) {
      DV.on = true; DV.tau = DV.goal = 1; DV.v = 0;
      for (const [k, c] of Object.entries(alpha)) setChannel(c, LEVELS.japan.draw === k ? 1 : 0);
    }
    if (!DV.on && diveWanted()) {
      DV.on = true; DV.wait = 0;
      for (const [k, c] of Object.entries(alpha)) if (dominant === 'japan') setChannel(c, LEVELS.japan.draw === k ? 1 : 0, 0);
    }
    const turn0 = aimDist();
    move = { t: 0, cause, to: T.level, D0, switched: dominant === T.level, gateZoom: descend && turn0 > TURN_FIRST, gateTurn: climb, turn0, lz0: C.lz.b };
  }
  function diveOver(toT) { dive.apply(0, { spin: C.spin.b, tilt: C.tilt.b, lz: C.lz.b }, toT); }
  function stepDive(dt) {
    const toT = T.level === 'tokyo';
    if (toT && DV.tau < 1 && !dive.enabled()) {
      DV.on = false; DV.tau = 0; DV.v = 0; DV.goal = 0; DV.hold = false; DV.shares = null; DV.pin = null;
      diveOver(true);
      return null;
    }
    const J = japanFrame();
    if (!toT) DV.pass += ((T.level === 'orbit' ? 1 : 0) - DV.pass) * (1 - Math.exp(-dt / PASS_LAG));
    const near = Math.hypot(wrapPi(J.spin - C.spin.b), J.tilt - C.tilt.b) < 0.06 && J.lz - C.lz.b < DIVE_NEAR && J.lz - C.lz.b > -0.12;
    let goal;
    if (toT) {
      goal = DV.tau > 0 || (near && dive.here()) ? 1 : 0;
      if (goal === 1 && DV.tau <= 0 && dominant !== 'tokyo') {
        DV.pass = Math.min(1, Math.max(0, alpha[LEVELS.orbit.draw].b));
        for (const [k, c] of Object.entries(alpha)) setChannel(c, LEVELS.japan.draw === k ? 1 : 0);
        setDominant('japan');
      }
      DV.held = goal === 1 && !dive.ready(DV.pass > 0.5 && DV.tau < PASS[0]);
      if (DV.held) { DV.wait += dt; goal = Math.min(1, Math.max(DV.tau, (DV.pass > 0.5 ? PASS[0] : DIVE_HOLD) - 0.06 * Math.exp(-DV.wait / 2.5))); }
    } else { goal = 0; DV.held = false; }
    DV.goal = goal;
    if (DV.pin != null) { DV.tau = DV.pin; DV.v = 0; DV.hold = toT ? DV.tau > 0 && DV.tau < DIVE_BASE_FREE : DV.tau > DIVE_RELEASE; return DV.hold ? J : null; }
    const vmax = 1 / DIVE_S;
    const vt = Math.max(-vmax, Math.min(vmax, (goal - DV.tau) * vmax / DIVE_SOFT));
    DV.v += (vt - DV.v) * (1 - Math.exp(-dt / DIVE_LAG));
    DV.tau += DV.v * dt;
    if (Math.abs(goal - DV.tau) < 2e-3 && Math.abs(DV.v) < vmax * 0.1 && (goal === 0 || goal === 1)) { DV.tau = goal; DV.v = 0; }
    if (DV.tau >= 1) { DV.tau = 1; if (DV.v > 0) DV.v = 0; }
    if (DV.tau <= 0) { DV.tau = 0; if (DV.v < 0) DV.v = 0; }
    DV.hold = toT ? DV.tau > 0 && DV.tau < DIVE_BASE_FREE : DV.tau > DIVE_RELEASE;
    if (!toT && DV.tau <= 0 && Math.abs(DV.v) < 1e-9) {
      DV.on = false; diveOver(false);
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

  function update(dt) {
    if (free && !move) {
      const p = globe.pose();
      setChannel(C.spin, p.spin); setChannel(C.tilt, p.tilt); setChannel(C.eye, eye.angle(), -OMEGA_EYE);
      stepChannel(C.veil, T.veil, dt); stepChannel(C.solid, T.solid, dt);
      for (const k of alphaKeys) { const c = alpha[k]; stepChannel(c, LEVELS[dominant].draw === k ? 1 : 0, dt); drawSets[k].set(Math.min(1, Math.max(0, c.b))); }
      globe.setZoom(Math.exp(C.lz.b));
      return;
    }
    let spinT = T.spin, tiltT = T.tilt, lzT = T.lz;
    if (move) move.t += dt;
    const held = DV.on && dive ? stepDive(dt) : null;
    if (held) { spinT = held.spin; tiltT = held.tilt; lzT = held.lz; }
    else if (move && DV.on && T.level === 'tokyo' && DV.tau >= DIVE_BASE_FREE) { move.gateZoom = false; move.gateTurn = false; }
    else if (move) {
      if (move.gateZoom && aimDist() > move.turn0 * 0.6) lzT = C.lz.a;
      else move.gateZoom = false;
      if (move.gateTurn && Math.abs(C.lz.b - T.lz) > Math.abs(move.lz0 - T.lz) * 0.6) { spinT = C.spin.a; tiltT = C.tilt.a; }
      else move.gateTurn = false;
    }
    if (DV.on && T.level === 'tokyo' && !held) {
      if (DV.tau <= 0) { const J = japanFrame(); spinT = J.spin; tiltT = J.tilt; lzT = (move && move.gateZoom) ? lzT : J.lz; }
    }
    stepChannel(C.spin, spinT, dt); stepChannel(C.tilt, tiltT, dt); stepChannel(C.lz, lzT, dt);
    stepChannel(C.solid, T.solid, dt); stepChannel(C.veil, T.veil, dt);
    const eyeT = T.eye === 'front' ? eyeTarget() : C.eye.b;
    if (T.eye === 'front') stepChannel(C.eye, eyeT, dt);
    if (DV.on) {
      if (DV.tau >= 0.45) setDominant('tokyo');
      else if (dominant === 'tokyo' && (T.level !== 'tokyo' || DV.tau > 0)) setDominant('japan');
      if (move && !move.switched && T.level !== 'tokyo' && !DV.hold && (move.D0 < 2e-3 || 1 - distance() / move.D0 >= 0.5)) { move.switched = true; setDominant(move.to); }
      if (move && dominant === move.to) move.switched = true;
    } else if (move && !move.switched && (move.D0 < 2e-3 || 1 - distance() / move.D0 >= 0.5)) { move.switched = true; setDominant(move.to); }
    for (const k of alphaKeys) stepChannel(alpha[k], LEVELS[alphaLevel()].draw === k ? 1 : 0, dt);
    apply();
    if (move && move.switched && diveSettled() && !move.gateZoom && !move.gateTurn
      && settled(C.spin, T.spin, 0.003) && settled(C.tilt, T.tilt, 0.003) && settled(C.lz, T.lz, 0.006)
      && settled(C.solid, T.solid, 0.006) && (T.eye !== 'front' || settled(C.eye, eyeT, 0.004))
      && Object.entries(alpha).every(([k, c]) => settled(c, LEVELS[alphaLevel()].draw === k ? 1 : 0, 0.004))) arrive();
  }

  function focus(id) {
    const next = SECTIONS[id] ? id : 'home';
    if (next === section && !takenOver) return;
    if (levelHeld() && SECTIONS[next].level === SECTIONS[section]?.level) { section = next; return; }
    section = next;
    takenOver = false; handOn = false; clearTimeout(idleTimer);
    leaveFree();
    sectionView(section);
    startMove('section');
  }

  const levelHeld = () => takenOver && T.level !== (SECTIONS[section] || SECTIONS.home).level;
  function armIdle() {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      if (holding) armIdle();
      else if (levelHeld()) handOn = false;
      else if (takenOver) release();
    }, IDLE_MS);
  }
  const perPx = () => 1 / (globe.layout.r * 1.1 * Math.exp(C.lz.b));
  function takeOver({ level = null, lat = null, lon = null, why = 'controls', run = null } = {}) {
    takenOver = true; armIdle();
    if (stillNow && level === (SECTIONS[section] || SECTIONS.home).level) { release(); return; }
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
  function stepLevel(dir, at = null) {
    const i = LADDER.indexOf(T.level);
    const next = i < 0 ? 'orbit' : LADDER[Math.max(0, Math.min(LADDER.length - 1, i + dir))];
    if (next === T.level && hand?.on()) { takenOver = true; armIdle(); if (at) { stats.lastPick = { lat: +at.lat.toFixed(3), lon: +at.lon.toFixed(3), why: at.why || 'pick' }; hand.look(at.x, at.y); } return Boolean(at); }
    if (next === T.level && !at) { takenOver = true; armIdle(); return false; }
    if (at) takeOver({ level: next, lat: at.lat, lon: at.lon, why: at.why || 'pick' });
    else takeOver({ level: next, ...(T.free ? {} : globe.facing()) });
    return true;
  }
  function nudge(dx, dy, immediate = true, x = NaN, y = NaN) {
    if (hand?.on()) { takenOver = true; armIdle(); if (immediate) hand.drag(dx, dy, x, y); else hand.push(dx, dy); return; }
    leaveFree();
    takenOver = true; armIdle();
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
  function leave() { if (takenOver) release(); }
  const moving = () => Boolean(move);

  return {
    LEVELS, focus, update, takeOver, stepLevel, nudge, release, hold, leave, levelHeld,
    setStill(v) { const was = stillNow; stillNow = still || v; if (stillNow && !was && move) cut(move.cause); },
    section: () => section, level: () => dominant, sectionLevel: () => (SECTIONS[section] || SECTIONS.home).level,
    viewLevel: () => T.level, takenOver: () => takenOver, moving, isFree: () => free && !move,
    handled: () => holding || (takenOver && handOn),
    solid: () => C.solid.b, veil: () => C.veil.b, eyeDrifts: () => free && !move && T.eye === 'drift',
    baseZoom: () => Math.exp(C.lz.b), diving: () => DV.on && DV.tau > 0 && DV.tau < 1,  diveHeld: () => DV.on && DV.tau < 1 && DV.held && DV.pass > 0.5, diveTau: () => DV.tau,
    pinDive(t) { DV.pin = Number.isFinite(t) ? Math.min(1, Math.max(0, t)) : null; return DV.on; },
    debug: () => ({
      level: dominant, sectionLevel: (SECTIONS[section] || SECTIONS.home).level, viewLevel: T.level, takenOver, held: levelHeld(), moving: Boolean(move),
      zoom: +Math.exp(C.lz.b).toFixed(3), free, moves: stats.moves, cuts: stats.cuts, retargets: stats.retargets,
      userTurn: stats.userTurn, lastPick: stats.lastPick, lastMoveS: stats.lastMoveS, veil: +C.veil.b.toFixed(3), solid: +C.solid.b.toFixed(3),
      dive: { on: DV.on, stage: DV.on ? diveStage(DV.tau) : 'off', tau: +DV.tau.toFixed(4), v: +DV.v.toFixed(4), goal: +DV.goal.toFixed(3), hold: DV.hold, waited: +DV.wait.toFixed(2), map: DV.shares ? +DV.shares.map.toFixed(3) : null, city: DV.shares ? +DV.shares.city.toFixed(3) : null },
      fade: Object.fromEntries(Object.entries(alpha).map(([k, c]) => [k, +c.b.toFixed(3)])),
      gate: move ? { zoom: move.gateZoom, turn: move.gateTurn, turn0: +move.turn0.toFixed(4), left: +aimDist().toFixed(4), toLevel: +turnDist().toFixed(4) } : null,
    }),
  };
}
