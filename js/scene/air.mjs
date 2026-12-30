import { AMBER, EARTH, litGL, shownGL, vec3 } from './look.mjs?v=4';

export const AIR_STRENGTH = 1;
export const HAZE = { colour: AMBER.haze, toward: [-1, 0.10], from: 0.12, near: [0.35, 0.104, 1.9], far: [0.0, 0.15], rim: [0.08, 0.014], dims: 0.55 };
export const AIR = {
  light: 0.90,
  night: 0.03,
  over: 0.50,
  reach: [2.2, 4.5],
  gather: [10, 4.4],
  from: [0.89, 0.985],
  flare: 1,
};
export const AIR_GONE = [1.15, 1.90];
const ease = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export function riseAt(sun, north, far, out) {
  const sinB = 1 / far, cosB = Math.sqrt(1 - sinB * sinB), flat = Math.max(1e-4, Math.hypot(sun.x, sun.y));
  const c = -(sinB / cosB) * sun.z / flat, at = Math.atan2(sun.y, sun.x), off = Math.acos(Math.max(-1, Math.min(1, c)));
  let best = -2;
  for (let way = -1; way <= 1; way += 2) {
    const x = Math.cos(at + way * off) * cosB, y = Math.sin(at + way * off) * cosB;
    const rate = north.x * (y * sun.z - sinB * sun.y) + north.y * (sinB * sun.x - x * sun.z) + north.z * (x * sun.y - y * sun.x);
    if (rate > best) { best = rate; out.x = x / cosB; out.y = y / cosB; }
  }
  out.z = ease(0, 0.3, best) * (1 - ease(0.85, 1, Math.abs(c)));
  return out;
}

export function wordsAt(boxes, cx, cy, r) {
  let out = null;
  for (const [l, t, e, b] of boxes) { if (Math.hypot(Math.max(l - cx, cx - e, 0), Math.max(t - cy, cy - b, 0)) > r + 12) continue; out = out ? [Math.min(out[0], l), Math.min(out[1], t), Math.max(out[2], e), Math.max(out[3], b)] : [l, t, e, b]; }
  return out;
}

export const airAt = z => 1 - ease(AIR_GONE[0], AIR_GONE[1], z);

const n = v => v.toFixed(4), OUT = { dim: vec3([0.0869, 0.2072, 0.2150]), lit: vec3([0.5050, 0.6737, 0.6625]) };
export const AIR_GLSL = `
vec2 p = FRAG_XY - uLens.xy; float len = length(p), R = uLens.z / uDpr, e = (len - uLens.z) / uDpr;
if (e < -0.5 * R) discard;                                         // none over the middle of the ball
vec2 u = p / len; float x = min(len / uLens.z, 1.0), size = pow(R / 279.0, 0.6), over = max(e, 0.0), g = e / size;   // a small Earth (a phone) has its air a little thicker for its size
float face = sqrt(max(1.0 - x * x, 0.0));                          // how squarely one looks at the ball here: 0 at its edge
vec3 n = normalize(vec3(u * x, face + x / length(cameraPosition)));
float ndl = dot(n, uSun), day = smoothstep(-0.16, 0.55, ndl);
// with the Sun behind the Earth its light comes through the air on that side
float through = smoothstep(0.1, -0.9, uSun.z) * pow(max(dot(u, normalize(uSun.xy + 1e-5)), 0.0), 3.0), lit = ${n(AIR.night)} + ${n(1 - AIR.night)} * day + 0.55 * through;
// in front of the ball it gathers toward the edge; over it, it thins out, and gives way a little round the ring's own line, 3 px over the edge
float off = smoothstep(-2.6, 1.0, e);
float k = mix(pow(1.0 - face, mix(${n(AIR.gather[0])}, ${n(AIR.gather[1])}, day)) * smoothstep(${n(AIR.from[0])}, ${n(AIR.from[1])}, x), exp(-over / (mix(${n(AIR.reach[0])}, ${n(AIR.reach[1])}, day) * size)) * (1.0 - smoothstep(4.5, 10.0, over)) * mix(0.35, 1.0, smoothstep(2.4, 5.6, e)) * ${n(AIR.over)}, off);
// a faint teal by night, as the room behind it; white where the Sun is on it; and on the line between day and night, in front of the ball, the evening's colour in place of its own
// (over the edge, between the ball and the ring, it is quiet and pale: the globe's outline is the ring's thin line, with no blue one beside it)
float smoke = smoothstep(${n(HAZE.from)}, 0.75, dot(u, normalize(vec2(${HAZE.toward.map(v => v.toFixed(4)).join(', ')})))), full = smoothstep(0.45, 1.0, day) * (1.0 - smoke), turned = 0.73 * smoothstep(-0.80, -0.55, uSun.z) + 0.27 * smoothstep(0.08, 0.25, uSun.z), smoked = 1.0 - ${n(HAZE.dims)} * smoke * turned;   // turned: how far the Sun stands on the viewer's side (toward him 1, behind the Earth -1). Behind the smoke inside the left edge the light is never white, which goes pink under orange: in the depth of the night teal, by day a cool grey, and dimmer. The two steps keep the glow from flaring up between dusk and night
vec3 c = mix(mix(mix(mix(${litGL(EARTH.air[0])}, ${litGL(EARTH.air[2])}, smoke * turned), ${litGL(EARTH.air[1])} * 0.55, full), ${litGL(EARTH.air[1])}, k * full) * smoked, mix(${OUT.dim}, ${OUT.lit}, k * day), off) * k * lit * 0.42;
c = mix(c, mix(cEvent, cEventHot, 0.25 * k) * pow(k, 0.7) * 0.09, exp(-pow((ndl - 0.01) / 0.085, 2.0)) * (1.0 - off)) * ${n(AIR.light)};
// where the Sun is rising there: a white heart on the edge, its light running along the edge toward the day with an amber hem under it, and a breath of glow
if (uRise.z > 0.0) {
  float a = atan(u.x * uRise.y - u.y * uRise.x, dot(u, uRise.xy)) * R / size * sign(uSun.x * uRise.y - uSun.y * uRise.x + 1e-6);   // css px along the edge from there, over 0 toward the day
  float d2 = a * a + g * g, h = g - 0.6, along = a > 0.0 ? exp(-a / 58.0) : exp(a / 24.0);
  vec3 fl = vec3(1.0, 0.95, 0.86) * exp(-a * a / 26.0 - h * h / 2.6) * 4.2
          + mix(cEventHot, mix(cSignal, cHot, 0.8), smoothstep(14.0, 84.0, a)) * along * exp(-h * h / 1.7) * 1.05
          + mix(cEvent, cEventHot, 0.12) * pow(along, 1.35) * exp(-pow((g + 3.6) / 3.4, 2.0)) * 0.26 * (1.0 - smoothstep(20.0, 90.0, a))
          + mix(cEvent, cEventHot, 0.20) * (exp(-d2 / 150.0) * 0.08 + exp(-sqrt(d2) / 9.0) * 0.03) * (g > 1.5 ? 0.3 : 1.0);
  c += fl * uRise.z * ${n(AIR.flare)} * (1.0 - smoothstep(5.0, 10.0, over));
}
if (uWords.z > uWords.x) { float o = clamp((length(max(max(uWords.xy - FRAG_XY, FRAG_XY - uWords.zw), 0.0)) / uDpr - 3.0) / 90.0, 0.0, 1.0); c *= o * o * o; }   // a word of the page: none behind it, and all of it again from 93 px off (cubed: to the eye an even fade)
`;

export const HAZE_GLSL = `
vec2 p = FRAG_XY - uLens.xy; float len = length(p), R = uLens.z / uDpr, e = (len - uLens.z) / uDpr, in_ = max(-e, 0.0) / R; vec2 u = p / max(len, 1.0);
if (e > 1.2 || in_ > 0.6) discard;
float hz = smoothstep(${n(HAZE.from)}, 1.0, dot(u, normalize(vec2(${HAZE.toward.map(n).join(', ')})))) * (${n(HAZE.near[0])} * exp(-pow(in_ / ${n(HAZE.near[1])}, ${n(HAZE.near[2])})) + ${n(HAZE.far[0])} * exp(-in_ / ${n(HAZE.far[1])}) + ${n(HAZE.rim[0])} * exp(-in_ / ${n(HAZE.rim[1])})) * smoothstep(1.2, -0.8, e) * uHazeK;
if (uWords.z > uWords.x) { float o = clamp((length(max(max(uWords.xy - FRAG_XY, FRAG_XY - uWords.zw), 0.0)) / uDpr - 3.0) / 90.0, 0.0, 1.0); hz *= o * o * o; }   // none behind a word of the page, as the air
`;
