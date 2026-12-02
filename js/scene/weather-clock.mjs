/* C6 (inspection 2026-11-29), the weather's clock (weather.mjs). Pure: no three.js, no DOM; tests/unit/weather-clock.test.mjs.

   The clock used to wrap at 3600 s on the CPU (`if (time > 3600) time -= 3600`) while the shaders and the gusts used it in
   terms that are not periodic in 3600 s (a ripple cell's period of 0.85-1.35 s, a drop's fall, the glints' sin(7t), the
   beam's mist drifting at 0.22 and 0.41 a second, the gusts' sin(0.29t)...), so once an hour the rain, the ripples,
   the glints and the wind jumped at once.

   Now: the CPU keeps the time unwrapped (a float64: exact for centuries) and the gusts read it. The shaders are given
   the time reduced to LOOP_S (a GLSL float: under 3600 it keeps a quarter of a millisecond, as before), and every term
   that reads it runs at a rate moved to the nearest one with a whole number of cycles in LOOP_S (loopRate: under
   0.5/LOOP_S a second of change, nothing anyone can see), so each is the same at t and t + LOOP_S: the reduction is
   seamless. A term that needs a cycle index (the ripples re-rolled each cycle) takes it modulo its count (loopCount);
   the beam's mist drifts through a value noise that tiles every loopCount cycles in its drift direction (vnoiseY). */

export const LOOP_S = 3600;

/** Whole cycles in LOOP_S at `rate` cycles a second (at least 1). */
export function loopCount(rate) { return Math.max(1, Math.round(rate * LOOP_S)); }
/** `rate` moved to the nearest one with a whole number of cycles in LOOP_S. */
export function loopRate(rate) { return loopCount(rate) / LOOP_S; }
/** What the shaders are given (uTime): the unwrapped time reduced to LOOP_S. */
export function shaderTime(t) { const r = t % LOOP_S; return r < 0 ? r + LOOP_S : r; }
/** The wind's gusts (weather.mjs update), from the unwrapped time: never periodic, never jumps. */
export function gustAt(t) { return 0.16 * Math.sin(t * 0.29) + 0.09 * Math.sin(t * 0.71 + 1.3) + 0.04 * Math.sin(t * 1.9 + 0.4); }

/** The same reductions in GLSL, for COMMON (weather.mjs). Needs hash12 above it. */
export const LOOP_GLSL = /* glsl */`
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
