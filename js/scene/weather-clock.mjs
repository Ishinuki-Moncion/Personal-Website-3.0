export const LOOP_S = 3600;

export function loopCount(rate) { return Math.max(1, Math.round(rate * LOOP_S)); }
export function loopRate(rate) { return loopCount(rate) / LOOP_S; }
export function shaderTime(t) { const r = t % LOOP_S; return r < 0 ? r + LOOP_S : r; }

export const LOOP_GLSL = `
const float LOOP_S = ${LOOP_S.toFixed(1)};
float loopCount(float rate) { return max(1.0, floor(rate * LOOP_S + 0.5)); }
float loopRate(float rate) { return loopCount(rate) / LOOP_S; }
// value noise that tiles every n cells in y (n whole): a drift of n cells a loop comes back to where it began
float vnoiseY(vec2 p, float n) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  float y0 = mod(i.y, n), y1 = mod(i.y + 1.0, n);
  return mix(mix(hash12(vec2(i.x, y0)), hash12(vec2(i.x + 1.0, y0)), u.x), mix(hash12(vec2(i.x, y1)), hash12(vec2(i.x + 1.0, y1)), u.x), u.y);
}
`;
