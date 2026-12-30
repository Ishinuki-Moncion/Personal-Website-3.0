import { FACTS, c } from './japan-hand-kit.mjs?v=1';
import { CALM, NOIR } from './noir.mjs?v=2';
export { c };

export const HAND = 'b4';

export const SLIPS = {}, RAILS = {}, SEALS = {}, SHEETS = {};
const GLSL = {};
export function addHands(hands, seals = {}) { Object.assign(SEALS, seals); for (const [k, h] of Object.entries(hands)) { GLSL[k] = (h.more ?? '') + h.glsl; if (h.slips) SLIPS[k] = h.slips; if (h.rails) RAILS[k] = h.rails; if (h.sheet) SHEETS[k] = h.sheet; } }
addHands(NOIR);
export const hands = () => ['light', ...Object.keys(GLSL)];
export const glslHand = hand => (hand === 'light' ? '' : `\n  #define HAND 1\n  uniform float uK, uPart, uCalmN, uCalmK[${CALM}]; uniform vec4 uCalm[${CALM}];\n${FACTS}${GLSL[hand]}`);

export function fujiCap(snowAt) { for (let h = 400; h < 3776; h += 50) if (snowAt(h) >= 0.5) return 1 - h / 3776; return 0; }

