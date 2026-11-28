/* GP1, the live speed governor (pure: no DOM, no three.js, no clock of its own). The caller feeds it one timestamp per
   drawn frame; when frames drop it steps quality down one level at a time, with hysteresis so it never flip-flops.
   Techniques from GitHub's globe (step down below ~55 fps over a run of frames) and drei's PerformanceMonitor (short
   sample windows, fps bounds, a share of samples that must be out of bounds, a flip-flop limit).
   tests/unit/scene-governor.test.mjs pins the rules. */

export const GOVERNOR_DEFAULTS = {
  windowMs: 250,      // one sample = the mean fps over this long
  samples: 10,        // a verdict needs this many samples (2.5 s)
  lower: 50,          // fps: a sample under this is "slow"
  upper: 58,          // fps: a sample at or over this is "fast"
  threshold: 0.75,    // share of the samples that must be slow (or fast) for a verdict
  warmupMs: 4000,     // nothing is judged this long after start() (loading, shader compiles)
  gapMs: 250,         // a frame longer than this is a pause (hidden tab, a long task): the window in progress is thrown away, it is never a slow sample
  settleMs: 1500,     // after any change of level nothing is judged this long (the change itself costs frames)
  upWindows: 4,       // this many "fast" verdicts in a row before one step back up
  maxFlips: 2,        // after this many down-after-up reversals it stays at the lower level for good (state 'settled')
  capTolerance: 0.06, // the steps bought nothing if the fps moved less than this share: the display is capped
  capSteps: 2,        // that many steps down in a row are tested for the cap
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

  let level = 0, started = false, warmUntil = 0, judgeFrom = 0, prev = NaN;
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
    const slow = nSlow / nSamples >= o.threshold;
    const fast = !slow && nFast / nSamples >= o.threshold;
    dropSamples();
    if (slow) {
      slowVerdicts++;
      fastRun = 0;
      // the cap test first: the last capSteps changes were all steps down and the fps did not improve
      if (downRun >= o.capSteps && o.capSteps > 0) {
        const before = downFps[level - o.capSteps];
        if (Math.abs(fps - before) <= o.capTolerance * before) {
          capped = true;
          return change(now, Math.max(0, level - o.capSteps), 'capped');
        }
      }
      if (level >= top) return null;
      downFps[level] = fps;
      downRun++;
      if (upFrom[level + 1]) {                            // down to a level it once stepped up from
        flips++;
        if (flips >= o.maxFlips) settled = true;
      }
      return change(now, level + 1, 'slow');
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
    if (now < judgeFrom) { winStart = NaN; return null; }
    if (!(dt >= 0) || dt > o.gapMs || winStart !== winStart) {
      // a pause or a clock that went back (or the first judged frame): a new window here; a pause drops the verdict too
      if (winStart === winStart) dropSamples();
      winStart = now; winFrames = 0;
      return null;
    }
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
    return nSamples >= o.samples ? verdict(now) : null;
  }

  function start(now) {
    started = true;
    prev = now;
    warmUntil = now + o.warmupMs;
    judgeFrom = Math.max(judgeFrom, warmUntil);
    winStart = NaN; winFrames = 0;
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
    started = false; warmUntil = 0; judgeFrom = 0; prev = NaN;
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
