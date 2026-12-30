export const RICH_THRESHOLD_MS = 4.5;

export const INCAPABLE_PROBE_REASONS = ['no-webgl2', 'error', 'budget'];

export const DESKTOP_LITE_THRESHOLD_MS = 60;

export const DEMOTE_BELOW_FPS = { 'mobile-rich': 45, high: 20 };

export const TIER_PROBE_KEY = 'v34.tierProbe';

export function floorDemotion(tier, fps) {
  const bar = DEMOTE_BELOW_FPS[tier];
  if (bar === undefined || !(fps < bar)) return null;
  return { tier: 'lite', score: null, demoted: true, by: 'governor', fps: Math.round(fps * 10) / 10 };
}

export function classifyTier({ reduced, coarse, small, forced, software, probeTier, probeReason, probeDemoted, score }) {
  if (reduced) return 'reduced';
  if (coarse) {
    if (forced === 'rich') return 'mobile-rich';
    if (forced === 'lite' || software) return 'lite';
    if (probeTier === 'mobile-rich' || probeTier === 'lite') return probeTier;
    return Number.isFinite(score) && score <= RICH_THRESHOLD_MS ? 'mobile-rich' : 'lite';
  }
  const full = small ? 'mobile-rich' : 'high';
  if (forced === 'rich') return full;
  if (forced === 'lite' || software) return 'lite';
  if (probeDemoted) return 'lite';
  return INCAPABLE_PROBE_REASONS.includes(probeReason) ||
    (Number.isFinite(score) && score > DESKTOP_LITE_THRESHOLD_MS)
    ? 'lite'
    : full;
}

export function standsStill({ tier, forced, software, play }) {
  if (tier === 'reduced') return true;
  return Boolean(software && !play && forced !== 'rich' && forced !== 'lite');
}

export function profileOf({ tier, coarse, small, forced, software }) {
  if (tier !== 'reduced') return tier;
  if (software && forced !== 'rich') return 'lite';
  return coarse || small ? 'mobile-rich' : 'high';
}
