/* GP1, the live speed governor (pure: no DOM, no three.js, no clock of its own). The caller feeds it one timestamp per
   drawn frame; when frames drop it steps quality down one level at a time, with hysteresis so it never flip-flops.
   Techniques from GitHub's globe (step down below ~55 fps over a run of frames) and drei's PerformanceMonitor (short
   sample windows, fps bounds, a share of samples that must be out of bounds, a flip-flop limit).
   tests/unit/scene-governor.test.mjs pins the rules. */

import { DEMOTE_BELOW_FPS } from '../quality-policy.mjs?v=7';   // C1b: the desktop bar, one number with floorDemotion's

export const GOVERNOR_DEFAULTS = {
  windowMs: 250,      // one sample = the mean fps over this long
  samples: 10,        // a verdict needs this many samples (2.5 s)
  lower: 50,          // fps: a sample under this is "slow"
  upper: 58,          // fps: a sample at or over this is "fast"
  threshold: 0.75,    // share of the samples that must be slow (or fast) for a verdict
  warmupMs: 4000,     // nothing is judged this long after start() (loading, shader compiles)
  /* C1 (inspection 2026-11-29): a pause and a slow frame look the same from two timestamps, so the line between them
     must sit ABOVE the slowest real frame. At 250 ms a device drawing 3 frames a second was never judged (every frame
     was a "pause") and one 400 ms frame wiped the samples collected. A hidden tab never reaches here (the scene stops
     its loop and calls start() again on return, which re-arms the warm-up); what is left is a debugger or a frozen
     page, seconds long. Under 3 s a frame is a frame: a device at 1-5 fps is slow, and is judged. */
  gapMs: 3000,        // a frame longer than this is a pause (a debugger, a frozen page): the window in progress and the verdict's samples are thrown away
  /* The blind spot (December 2026): a machine whose frames take longer than gapMs was never judged, every frame was a pause.
     A pause stands among quick frames, or lasts longer than any frame (a machine asleep); a slow frame follows a slow one. */
  slowMs: 500,        // a gap over gapMs after a frame over this is a frame too
  asleepMs: 30000,    // a gap over this is a machine that slept, whatever came before it: as a tab that comes back, start() again
  crawlBelow: 1,      // under this many fps a verdict needs crawlSamples only: such a page answers nothing meanwhile
  crawlSamples: 3,
  onCrawl: null,      // (fps, now) => void, called on such a verdict: the scene stands still
  hitchMs: 250,       // C1: a frame longer than this AND hitchK times the typical frame is a hitch among quick frames (a long task): its window is
  hitchK: 4,          //   thrown away, the samples kept. Long frames in a row raise the typical frame, so a device that IS slow is judged
  settleMs: 1500,     // after any change of level nothing is judged this long (the change itself costs frames)
  upWindows: 4,       // this many "fast" verdicts in a row before one step back up
  maxFlips: 2,        // after this many down-after-up reversals it stays at the lower level for good (state 'settled')
  capTolerance: 0.06, // the steps bought nothing if the fps moved less than this share: the display is capped
  capSteps: 2,        // that many steps down in a row are tested for the cap
  capMinFps: 10,      // C1: no display is capped under this; a device this slow that the steps do not help is slow, not capped
  /* C1b: a capped display runs at 24, 30, 48, 50 or 60 a second (power savers cap at 30); nothing caps one under 20. So
     a cap test under the desktop bar (quality-policy.mjs DEMOTE_BELOW_FPS.high, the bar floorDemotion stores a demotion
     under) is a slow machine the steps did not help: it goes to the floor (reason 'floor'), never 'capped'. One bar for
     every tier: a phone under 20 is not capped either. */
  notCappedBelow: DEMOTE_BELOW_FPS.high,
  floorBelow: 10,     // C1: a slow verdict under this many fps goes straight to the floor (no one step rescues a device this slow)
  onFloor: null,      // C1: (fps, now) => void, called on every slow verdict at the floor: the scene stores a demotion for the next load
};

const MAX_CHANGES = 8;

/** A governor for `levels` steps down (level 0 = full quality, level `levels` = the floor). */
export function createGovernor({ levels = 0, ...options } = {}) {
  const o = { ...GOVERNOR_DEFAULTS, ...options };
  const top = Math.max(0, Math.floor(levels) || 0);
  // per level: was it ever stepped UP from (a step down back to it is a flip), and the verdict fps that stepped down from it
  const upFrom = new Uint8Array(top + 1);
  const downFps = new Float64Array(top + 1);
  const changes = [];

  let level = 0, started = false, warmUntil = 0, judgeFrom = 0, prev = NaN, before = NaN, typical = NaN;   // typical: the frame's length, eased (C1)
  let winStart = NaN, winFrames = 0;                       // the window in progress
  let nSamples = 0, nSlow = 0, nFast = 0, fpsSum = 0;     // the samples of the current verdict
  let lastFps = NaN, slowVerdicts = 0, fastVerdicts = 0;
  let fastRun = 0, downRun = 0, flips = 0, settled = false, capped = false;

  const dropSamples = () => { nSamples = 0; nSlow = 0; nFast = 0; fpsSum = 0; };

  function change(now, to, reason) {
    const from = level;
    level = to;
    judgeFrom = now + o.settleMs;
    winStart = NaN; winFrames = 0;
    dropSamples();
    changes.push({ at: now, level: to, from, reason });
    if (changes.length > MAX_CHANGES) changes.shift();
    return { level: to, from, reason };
  }

  // a finished verdict window: returns a change or null
  function verdict(now) {
    const fps = fpsSum / nSamples;
    if (fps < o.crawlBelow && typeof o.onCrawl === 'function') o.onCrawl(fps, now);
    const slow = nSlow / nSamples >= o.threshold;
    const fast = !slow && nFast / nSamples >= o.threshold;
    dropSamples();
    if (slow) {
      slowVerdicts++;
      fastRun = 0;
      // the cap test first: the last capSteps changes were all steps down and the fps did not improve
      let unhelped = false;                               // C1b: looks capped, but too slow to be a capped display
      if (downRun >= o.capSteps && o.capSteps > 0 && fps >= o.capMinFps) {
        const before = downFps[level - o.capSteps];
        if (Math.abs(fps - before) <= o.capTolerance * before) {
          if (!(fps < o.notCappedBelow)) {
            capped = true;
            return change(now, Math.max(0, level - o.capSteps), 'capped');
          }
          unhelped = true;
        }
      }
      if (level >= top) {                                 // C1: slow at the floor: the scene may store a demotion
        if (typeof o.onFloor === 'function') o.onFloor(fps, now);
        return null;
      }
      // C1: far too slow for one step, or (C1b) the steps did not help a slow machine: straight to the floor
      const to = unhelped || fps < o.floorBelow ? top : level + 1;
      for (let l = level; l < to; l++) downFps[l] = fps;
      downRun += to - level;
      if (upFrom[to]) {                                   // down to a level it once stepped up from
        flips++;
        if (flips >= o.maxFlips) settled = true;
      }
      return change(now, to, unhelped ? 'floor' : 'slow');
    }
    if (!fast) { fastRun = 0; return null; }
    fastVerdicts++;
    fastRun++;
    if (fastRun < o.upWindows || level === 0 || settled) return null;
    fastRun = 0;
    downRun = 0;
    upFrom[level] = 1;
    return change(now, level - 1, 'fast');
  }

  function frame(now) {
    if (!started || capped || top === 0) { prev = now; return null; }
    const dt = now - prev;
    prev = now;
    if (dt < 0) { judgeFrom += dt; warmUntil += dt; }      // a clock that went back keeps the delay still to run
    if (dt > o.asleepMs) { start(now); return null; }      // it may wake slowly: the warm-up again, and nothing learnt from the gap
    // C1: a hitch is long against the frames around it; the typical frame follows every real frame (a run of slow ones too)
    const slowBefore = before > o.slowMs; before = dt;   // among slow frames a long one is a frame like the others: no pause, no hitch
    const pause = dt > o.gapMs && !slowBefore;
    const hitch = dt > o.hitchMs && typical === typical && dt > o.hitchK * typical && !slowBefore;
    if (dt > 0 && !pause) typical = typical === typical ? typical + (dt - typical) * 0.25 : dt;
    if (now < judgeFrom) { winStart = NaN; return null; }
    if (!(dt >= 0) || pause || winStart !== winStart) {
      // a pause or a clock that went back (or the first judged frame): a new window here; a pause drops the verdict too
      if (winStart === winStart) dropSamples();
      winStart = now; winFrames = 0;
      return null;
    }
    if (hitch) { winStart = now; winFrames = 0; return null; }   // C1: one long frame among quick ones: its window goes, the samples stay
    if (dt === 0) return null;                            // the same timestamp twice is not a frame
    winFrames++;
    const elapsed = now - winStart;
    if (elapsed < o.windowMs) return null;
    const fps = winFrames * 1000 / elapsed;
    lastFps = fps;
    nSamples++;
    if (fps < o.lower) nSlow++;
    else if (fps >= o.upper) nFast++;
    fpsSum += fps;
    winStart = now; winFrames = 0;
    return nSamples >= o.samples || (nSamples >= o.crawlSamples && fpsSum / nSamples < o.crawlBelow) ? verdict(now) : null;
  }

  function start(now) {
    started = true;
    prev = now;
    warmUntil = now + o.warmupMs;
    judgeFrom = Math.max(judgeFrom, warmUntil);
    winStart = NaN; winFrames = 0; typical = before = NaN;   // after a pause the frames are learnt again
    dropSamples();
  }

  function state() {
    if (capped) return 'capped';
    if (settled) return 'settled';
    if (!started || !(prev >= warmUntil)) return 'warmup';
    return 'watching';
  }

  function reset(to = 0) {
    level = Math.min(top, Math.max(0, Math.floor(to) || 0));
    started = false; warmUntil = 0; judgeFrom = 0; prev = NaN; typical = before = NaN;
    winStart = NaN; winFrames = 0;
    dropSamples();
    lastFps = NaN; slowVerdicts = 0; fastVerdicts = 0;
    fastRun = 0; downRun = 0; flips = 0; settled = false; capped = false;
    upFrom.fill(0); downFps.fill(0);
    changes.length = 0;
  }

  const debug = () => ({
    level,
    state: state(),
    fps: lastFps === lastFps ? Math.round(lastFps * 10) / 10 : null,
    verdicts: { slow: slowVerdicts, fast: fastVerdicts },
    flips,
    samples: nSamples,
    changes: changes.map(c => ({ ...c })),
  });

  return { start, frame, level: () => level, state, debug, reset };
}
