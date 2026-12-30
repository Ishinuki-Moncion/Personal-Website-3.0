export const PIXEL_BUDGET = 3.2e6;

export function isPhone(w, h) { return w / h < 0.7 || w < 700 || h > w; }

export const PIXEL_BUDGET_SHARP = PIXEL_BUDGET / (0.75 * 0.75);

export function pixelRatioFor(w, h, cap, deviceRatio = globalThis.devicePixelRatio || 1, budget = PIXEL_BUDGET, floor = 0) {
  let dpr = Math.min(deviceRatio, cap);
  if (w * h * dpr * dpr > budget) dpr = Math.max(Math.sqrt(budget / (w * h)), Math.min(floor, deviceRatio, cap));
  return dpr;
}

const TOP = 66;

export function readHeroAnchors(doc = document) {
  const box = sel => {
    const el = doc.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return r.height > 0 ? { top: r.top + scrollY, bottom: r.bottom + scrollY } : null;
  };
  return { kicker: box('.hero-kicker span:not(.bar)') || box('.hero-kicker'), sentence: box('.hero-sub'), buttons: box('.hero-cta') };
}

export const STAGE = { top: 90, gap: 24, rVw: 0.30, side: 82, fit: 555, rMax: 160, rMin: 44, tabletW: 700, rVhTablet: 0.22 };
export function isTablet(w, h) { return w >= STAGE.tabletW && h > w; }
function stageRadius(w, svh, tablet) {
  const cap = tablet ? STAGE.rVhTablet * svh : STAGE.rMax;
  return Math.max(STAGE.rMin, Math.min(STAGE.rVw * w, 0.5 * w - STAGE.side, (svh - STAGE.fit) / 2, cap));
}

export function keysBeside(w, { cx, cy, r }) {
  const narrow = w < 860, right = narrow ? 10 : Math.max(20, Math.min(40, 0.04 * w)), wide = Math.max(narrow ? 56 : 74, Math.min(148, w - cx - r - 22 - (narrow ? 0 : right)));
  return { room: right + wide, top: cy - 71, foot: cy + 120 };
}

export function composition(w, h, anchors = null, { stage = false, svh = h, phone = isPhone(w, h), tablet = isTablet(w, h) } = {}) {
  if (!phone) {
    const at = { cx: 0.66 * w, cy: 0.378 * h, r: Math.min(0.262 * h, 0.26 * w) };
    return { ...at, phone: false, horizon: 0.50, reflCap: 1, imageTop: null, keys: keysBeside(w, at) };
  }
  const rMax = 0.31 * w;
  let r;
  if (stage) {
    r = stageRadius(w, svh, tablet);
  } else if (anchors?.kicker) {
    r = Math.max(36, Math.min(rMax, (anchors.kicker.top - 10 - TOP) / 2));
  } else {
    r = Math.min(rMax, Math.max(76, (h - 490) / 2));
  }
  const s = anchors?.sentence;
  const horizon = s ? Math.min(0.86, Math.max(0.70, (s.bottom + 10) / h)) : 0.80;
  return { cx: 0.5 * w, cy: (stage ? STAGE.top : TOP) + r, r, phone: true, horizon, reflCap: 1, imageTop: anchors?.buttons ? anchors.buttons.bottom + 12 : horizon * h + 0.4 * (h - horizon * h) };
}
