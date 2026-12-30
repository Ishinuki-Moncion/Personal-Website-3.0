import { DEMOTE_BELOW_FPS } from '../quality-policy.mjs?v=8';

export const GOVERNOR_DEFAULTS = {
  windowMs: 250,
  samples: 10,
  lower: 50,
  upper: 58,
  threshold: 0.75,
  warmupMs: 4000,
  gapMs: 3000,
  slowMs: 500,
  asleepMs: 30000,
  crawlBelow: 1,
  crawlSamples: 3,
  onCrawl: null,
  hitchMs: 250,
  hitchK: 4,
  settleMs: 1500,
  upWindows: 4,
  maxFlips: 2,
  capTolerance: 0.06,
  capSteps: 2,
  capMinFps: 10,
  notCappedBelow: DEMOTE_BELOW_FPS.high,
  floorBelow: 10,
  onFloor: null,
};

const MAX_CHANGES = 8;

export function createGovernor({ levels = 0, ...options } = {}) {
  const o = { ...GOVERNOR_DEFAULTS, ...options };
  const top = Math.max(0, Math.floor(levels) || 0);
  const upFrom = new Uint8Array(top + 1);
  const downFps = new Float64Array(top + 1);
  const changes = [];

  let level = 0, started = false, warmUntil = 0, judgeFrom = 0, prev = NaN, before = NaN, typical = NaN;
  let winStart = NaN, winFrames = 0;
  let nSamples = 0, nSlow = 0, nFast = 0, fpsSum = 0;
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

  function verdict(now) {
    const fps = fpsSum / nSamples;
    if (fps < o.crawlBelow && typeof o.onCrawl === 'function') o.onCrawl(fps, now);
    const slow = nSlow / nSamples >= o.threshold;
    const fast = !slow && nFast / nSamples >= o.threshold;
    dropSamples();
    if (slow) {
      slowVerdicts++;
      fastRun = 0;
      let unhelped = false;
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
      if (level >= top) {
        if (typeof o.onFloor === 'function') o.onFloor(fps, now);
        return null;
      }
      const to = unhelped || fps < o.floorBelow ? top : level + 1;
      for (let l = level; l < to; l++) downFps[l] = fps;
      downRun += to - level;
      if (upFrom[to]) {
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
    if (dt < 0) { judgeFrom += dt; warmUntil += dt; }
    if (dt > o.asleepMs) { start(now); return null; }
    const slowBefore = before > o.slowMs; before = dt;
    const pause = dt > o.gapMs && !slowBefore;
    const hitch = dt > o.hitchMs && typical === typical && dt > o.hitchK * typical && !slowBefore;
    if (dt > 0 && !pause) typical = typical === typical ? typical + (dt - typical) * 0.25 : dt;
    if (now < judgeFrom) { winStart = NaN; return null; }
    if (!(dt >= 0) || pause || winStart !== winStart) {
      if (winStart === winStart) dropSamples();
      winStart = now; winFrames = 0;
      return null;
    }
    if (hitch) { winStart = now; winFrames = 0; return null; }
    if (dt === 0) return null;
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
    winStart = NaN; winFrames = 0; typical = before = NaN;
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
