export const RICH_THRESHOLD_MS = 4.5;

/* Reasons the probe reports when it could not complete a trivial GPU workload
   AT ALL, as distinct from completing it slower than the phone-rich bar. Only
   these override the desktop profile — see classifyTier. */
export const INCAPABLE_PROBE_REASONS = ['no-webgl2', 'error', 'budget'];

/* A desktop ceiling, not a quality bar. RICH_THRESHOLD_MS (4.5) asks "is this
   phone fast enough for the rich tier"; this asks the much cruder "did this
   machine render at all". It sits an order of magnitude above the phone bar
   precisely so that ordinary desktops — including old integrated graphics,
   which land in the teens — never approach it. A machine needing 60ms for a
   workload a mid-range phone finishes in 4.5ms is rasterising in software, and
   the full scene will not merely be slow there, it will stop the page. */
export const DESKTOP_LITE_THRESHOLD_MS = 60;

/* The sustained-FPS watchdog answers two different questions, so it uses two
   different bars.

   'mobile-rich' is a PROMOTION a device earned by measurement. Falling below
   45fps means it did not deserve it, and handing back the extra is cheap.

   'high' is the desktop default and carries the locked art direction, so it is
   demoted only when the page is not working at all — a far lower bar. 20fps
   sustained for four seconds is not a dip during a heavy scroll; it is a
   machine that cannot present this scene. Software rasterisation measured 3-7.

   A tier absent from this map is never watched: 'lite' and 'reduced' are
   already the floor, and there is nothing below them to demote to. */
export const DEMOTE_BELOW_FPS = { 'mobile-rich': 45, high: 20 };

/* C1 (inspection 2026-11-29): where a demotion is kept for the tab. js/gpu-probe.mjs reads this key on every load and
   hands `demoted` to classifyTier as probeDemoted (above). The older scene (since removed) wrote it from its watchdog;
   the scene (js/scene/next.mjs) writes it when its speed governor is slow at the floor of its ladder with a verdict
   under DEMOTE_BELOW_FPS for its tier: the ladder could not rescue this machine, so its next load starts lite. */
export const TIER_PROBE_KEY = 'v34.tierProbe';

/** The record to store for a slow verdict at the governor's floor, or null when it does not demote (a tier with no bar:
    lite and reduced are already the floor; a verdict at or over the bar). */
export function floorDemotion(tier, fps) {
  const bar = DEMOTE_BELOW_FPS[tier];
  if (bar === undefined || !(fps < bar)) return null;
  return { tier: 'lite', score: null, demoted: true, by: 'governor', fps: Math.round(fps * 10) / 10 };
}

/* software (December 2026): no graphics chip draws here, a remote or virtual desktop or a blocked driver. The browser says
   so itself, before anything is built: asked for a context that must not be slow, it refuses (js/scene/next.mjs). That is
   neither a probe (a machine with a chip pays nothing, it gets the context it asked for) nor a name. Drawn in software
   on a fast laptop, the full scene held the page for most of its first minute, up to 5 s at a time; the light one, standing
   still, has settled in 2 s and is never drawn again by itself. Firefox does not refuse: there the governor is still the
   only rescue. */
export function classifyTier({ reduced, coarse, small, forced, software, probeTier, probeReason, probeDemoted, score }) {
  if (reduced) return 'reduced';
  if (coarse) {
    if (forced === 'rich') return 'mobile-rich';
    if (forced === 'lite' || software) return 'lite';
    if (probeTier === 'mobile-rich' || probeTier === 'lite') return probeTier;
    return Number.isFinite(score) && score <= RICH_THRESHOLD_MS ? 'mobile-rich' : 'lite';
  }
  if (small) return 'lite';
  if (forced === 'rich') return 'high';
  if (forced === 'lite' || software) return 'lite';
  /* Desktop carries the locked art direction, so it stays 'high' wherever the
     machine can actually render it — a measured score merely slower than the
     phone bar is still 'high', and capable machines never reach this line.

     The override is deliberately the narrowest one that is unambiguous. A probe
     that could not obtain a WebGL2 context, threw, or exhausted its budget has
     not reported "slow"; it has reported that a trivial GPU workload did not
     finish. Handing the full scene to that machine does not degrade the page,
     it FREEZES it: measured on a GPU-less runner, the main thread stopped
     responding for 17 seconds at a single click, painting nothing and running
     no timers. Software rasterisation on a desktop is not exotic — VMs, remote
     desktops and stale drivers all land here.

     Measured, never identity: no UA, renderer string or deviceMemory (spec 3). */
  /* Owner decision 2026-07-29: the desktop rescue is the sustained-FPS watchdog,
     not a boot-time probe. Probing here would put ~200ms of GPU work on a
     critical path whose LCP is already over its 2500ms gate at ~2700ms, to
     answer a question the render loop answers for free a few seconds later.

     So `probeDemoted` is how a desktop reaches 'lite': the watchdog demotes the
     live session (see DEMOTE_BELOW_FPS) and persists that verdict, and the next
     load in the session starts lite instead of spending four more seconds
     discovering the same thing. It is a MEASUREMENT of this machine running
     this page — the same class of evidence as the probe, taken later and for
     nothing.

     The reason/score arms below stay because a desktop CAN carry a probe
     verdict: `?tier=` forcing, and a cached result from a hybrid device that
     reported a coarse pointer earlier in the session. Both are cheap reads. */
  if (probeDemoted) return 'lite';
  return INCAPABLE_PROBE_REASONS.includes(probeReason) ||
    (Number.isFinite(score) && score > DESKTOP_LITE_THRESHOLD_MS)
    ? 'lite'
    : 'high';
}

/** Does the scene stand still: one picture, drawn again only when the page changes it? For a visitor who prefers reduced
    motion, always; in software until the visitor presses play (play: their choice for the tab), because moving, even the
    light scene never lets a weak machine go (374 ms a frame, for as long as the page is open). A tier asked for by the
    address moves. */
export function standsStill({ tier, forced, software, play }) {
  if (tier === 'reduced') return true;
  return Boolean(software && !play && forced !== 'rich' && forced !== 'lite');
}

/** The counts the scene is built with (js/scene/next.mjs PROFILES). A tier has its own; under reduced motion there is none,
    so it is the full one for the screen, or the lite one in software. ?tier=rich asks for the full one there too. */
export function profileOf({ tier, coarse, small, forced, software }) {
  if (tier !== 'reduced') return tier;
  if (software && forced !== 'rich') return 'lite';
  return coarse || small ? 'mobile-rich' : 'high';
}
