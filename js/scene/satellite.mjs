import { AMBER, EARTH, lin } from './look.mjs?v=4';

const DEG = Math.PI / 180;
export const YAW = -42 * DEG, TURN = 48 * DEG;
export const SPAN = 63, REACH = { x: 27, y: 30 }, HALF = 36;
export const spanAt = r => 66 * (r / 279) ** 0.45;
export const ORBIT_TILT = 0.21;
const M = { root: 8.2, long: 7.2, wide: 5.4, gap: 0.85, panels: 3, body: [4.5, 4.3, 3.5], dish: 4.7, dishAt: [9.0, -3.4, 2.6], dishTo: [0.42, -0.30, 1.0] };

const ICE = lin('#c3cdce'), HOT = lin(EARTH.white);
export const LOOK = {
  glass: lin('#1b2a2e'), night: 0.030, sheen: lin(AMBER.ring), sheenK: 1.05, glint: HOT,
  grid: ICE.map(v => v * 0.75), gridNight: 0.16, edge: ICE.map(v => v * 1.15), edgeNight: 0.50,
  foil: [1.0, 0.40, 0.055], foilHot: lin(EARTH.cities[1]), foilK: 1.6, crease: 0.6, rim: 0.12,
  metal: ICE, dish: HOT.map((v, i) => v * 0.62 + [0.25, 0.22, 0.20][i]), below: ICE,
};

export function stand(p, t, tokyo, v, s, out) {
  const c = Math.cos(YAW), d = Math.sin(YAW), dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z, set = (o, x, y, z) => { o.x = x; o.y = y; o.z = z; };
  const ease = (a, b, k) => { const u = Math.max(0, Math.min(1, (k - a) / (b - a))); return u * u * (3 - 2 * u); };
  const { X, Y, r, n } = out;
  set(r, p.x - tokyo.x, p.y - tokyo.y, p.z - tokyo.z); const high = dot(r, tokyo) / Math.hypot(r.x, r.y, r.z), look = ease(0, 0.45, high); out.looks = look;
  set(r, p.x - tokyo.x * look, p.y - tokyo.y * look, p.z - tokyo.z * look); const l0 = Math.hypot(r.x, r.y, r.z); set(r, r.x / l0, r.y / l0, r.z / l0);
  const f0 = dot(t, r); set(X, t.x - r.x * f0, t.y - r.y * f0, t.z - r.z * f0); const l1 = Math.hypot(X.x, X.y, X.z); set(X, X.x / l1, X.y / l1, X.z / l1);
  set(n, r.y * X.z - r.z * X.y, r.z * X.x - r.x * X.z, r.x * X.y - r.y * X.x);
  const tx = X.x, ty = X.y, tz = X.z; set(X, tx * c + n.x * d, ty * c + n.y * d, tz * c + n.z * d); set(Y, n.x * c - tx * d, n.y * c - ty * d, n.z * c - tz * d);
  set(out.right, X.x, Y.x, r.x); set(out.up, X.y, Y.y, r.y); set(out.view, dot(X, v), dot(Y, v), dot(r, v)); set(out.sun, dot(X, s), dot(Y, s), dot(r, s));
  const pv = Math.atan2(out.view.x, out.view.z), ps = Math.atan2(out.sun.x, out.sun.z), phi = pv + TURN * Math.sin(ps - pv) * ease(0, 0.4, Math.hypot(out.sun.x, out.sun.z)), C = Math.cos(phi), S = Math.sin(phi);
  out.turn.x = C; out.turn.y = S;
  const hx = out.view.x + out.sun.x, hz = out.view.z + out.sun.z, l = Math.hypot(hx, out.view.y + out.sun.y, hz) || 1;
  const facing = (S * hx + C * hz) / l, y = ((facing - 0.80) * 2.6 + 0.10) * 40, ay = Math.abs(y), tip = M.root + M.panels * (M.long + M.gap) - M.gap, w = -M.wide * 0.55;
  out.sheen = y; out.glint.k = ease(M.root, M.root + 2.5, ay) * (1 - ease(tip - 2, tip, ay)) * ease(0.25, 0.7, S * out.sun.x + C * out.sun.z);
  const gx = C * w, gz = -S * w; out.glint.x = out.right.x * gx + out.right.y * y + out.right.z * gz; out.glint.y = out.up.x * gx + out.up.y * y + out.up.z * gz;
  const L = [-M.body[0] * 0.55, -M.body[1] * 0.8, M.body[2] + 0.4]; out.lamp.x = out.right.x * L[0] + out.right.y * L[1] + out.right.z * L[2]; out.lamp.y = out.up.x * L[0] + out.up.y * L[1] + out.up.z * L[2];
  return out;
}
export const standing = () => { const v = () => ({ x: 0, y: 0, z: 0 }); return { X: v(), Y: v(), r: v(), n: v(), looks: 0, right: v(), up: v(), view: v(), sun: v(), turn: { x: 1, y: 0 }, glint: { x: 0, y: 0, k: 0 }, lamp: { x: 0, y: 0 }, sheen: 0 }; };

export function outline(at, x, y, k) {
  const put = (a, b, c) => [x + (at.right.x * a + at.right.y * b + at.right.z * c) * k, y - (at.up.x * a + at.up.y * b + at.up.z * c) * k], tip = SPAN / 2, C = at.turn.x, S = at.turn.y;
  const across = [at.right.x * C - at.right.z * S, at.up.x * C - at.up.z * S], along = [at.right.y, at.up.y], l = Math.hypot(...along) || 1, wide = M.wide * Math.abs(across[0] * along[1] - across[1] * along[0]) / l * k;
  const w = Math.max(1, wide), root = put(0, M.root, 0), end = put(0, tip - w / k, 0), root2 = put(0, -M.root, 0), end2 = put(0, w / k - tip, 0), body = put(0, 0, 0), dish = put(...M.dishAt);
  return [[root, end, w], [root2, end2, w], [body, body, (M.body[0] + 1.6) * k], [dish, dish, M.dish * k]];
}
export function hides(at, x, y, k, x0, y0, x1, y1) {
  const l = Math.hypot(at.right.y, at.up.y) || 1, ax = at.right.y / l, ay = -at.up.y / l, dx = x1 - x0, dy = y1 - y0, u = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1))); let from = 1, to = 0;
  if (Math.hypot(x - x0 - dx * u, y - y0 - dy * u) > (SPAN / 2 + 1) * k) return null;
  for (const [long, wide] of [[SPAN / 2 * l + 0.5, M.wide + 0.5], [M.body[1] + 2, M.body[0] + 2]]) {
    let a = 0, b = 1;
    for (const [p, d, h] of [[(x0 - x) * ax + (y0 - y) * ay, dx * ax + dy * ay, long * k], [(y0 - y) * ax - (x0 - x) * ay, dy * ax - dx * ay, wide * k]]) {
      if (Math.abs(d) < 1e-6) { if (Math.abs(p) > h) b = -1; continue; }
      a = Math.max(a, Math.min((-h - p) / d, (h - p) / d)); b = Math.min(b, Math.max((-h - p) / d, (h - p) / d));
    }
    if (b > a) { from = Math.min(from, a); to = Math.max(to, b); }
  }
  return to > from ? [from, to] : null;
}

export function seenBy(words, x, y, k) {
  let near = Infinity;
  for (const [l, t, r, b] of words) { const dx = Math.max(l - x - REACH.x * k, x - REACH.x * k - r, 0), dy = Math.max(t - y - REACH.y * k, y - REACH.y * k - b, 0); near = Math.min(near, Math.hypot(dx, dy)); }
  const u = Math.max(0, Math.min(1, (near - 3) / 15)); return u * u * (3 - 2 * u);
}

const f = v => v.toFixed(4), v3 = a => `vec3(${a.map(f).join(', ')})`;
export const satelliteGLSL = (finer = 3, look = LOOK) => `
uniform float uA, uShade; uniform vec3 uRight, uUp, uView, uSunL, uGlint; uniform vec2 uTurn, uLamp; uniform float uSheen;
uniform vec3 cHot, cSignal, cEvent;
varying vec2 vP;
float coarse, thin;   // coarse: 1 where a pixel is too coarse for the lines between the cells: they would crawl as it flies, and melt into their mean; thin: the width of a frame, a pixel at the least
float hash2(vec2 p){ return fract(sin(p.x * 127.1 + p.y * 311.7) * 43758.5453); }
/* a surface in the scene's light: the Sun, its own shine, the light of the Earth from below, and an outline */
vec3 lit(vec3 n, vec3 base, float shine, float gloss, vec3 hot){
  float sunny = 1.0 - uShade, d = clamp((dot(n, uSunL) + 0.15) / 1.15, 0.0, 1.0) * sunny, g = pow(clamp(dot(n, normalize(uSunL + uView)), 0.0, 1.0), gloss) * shine * sunny;
  return base * (d * 1.55 + 0.05) + hot * g + base * vec3(0.26, 0.30, 0.34) * (0.62 - 0.38 * n.z) * 0.55 + ${v3(look.below)} * pow(1.0 - abs(dot(n, uView)), 2.0) * ${f(look.rim)} * (0.35 + 0.65 * uShade);
}
/* the ray through a pixel meets a box: how far toward the viewer (-1e4: not at all), and there the normal */
float box(vec3 o, vec3 c, vec3 h, out vec3 n){
  vec3 q = o - c, v = uView + vec3(equal(uView, vec3(0.0))) * 1e-5, a = (-h - q) / v, b = (h - q) / v, hi = max(a, b), lo = min(a, b);
  float near = min(hi.x, min(hi.y, hi.z)), far = max(lo.x, max(lo.y, lo.z));
  n = vec3(equal(vec3(near), hi)) * sign(v); return near > far ? near : -1e4;
}
vec4 trace(vec2 p){
  vec3 o = p.x * uRight + p.y * uUp, n; float at = -1e4; vec3 c = vec3(0.0); float sunny = 1.0 - uShade;
  // the arm of the dish, behind everything
  vec2 arm = vec2(dot(uRight, ${v3(M.dishAt)}), dot(uUp, ${v3(M.dishAt)})); float k = clamp(dot(p, arm) / max(dot(arm, arm), 1e-4), 0.0, 1.0);
  if (length(p - arm * k) < 0.55) { at = -90.0; c = lit(uView, ${v3(look.metal)} * 0.7, 0.3, 30.0, cHot); }
  // the wings: one plane through the body
  vec3 wn = vec3(uTurn.y, 0.0, uTurn.x), wa = vec3(uTurn.x, 0.0, -uTurn.y); float wt = -dot(o, wn) / max(dot(uView, wn), 0.05); vec3 q = o + uView * wt; float w = dot(q, wa), y = abs(q.y) - ${f(M.root)}, side = sign(q.y);
  if (y > 0.0 && y < ${f(M.panels * (M.long + M.gap) - M.gap)} && abs(w) < ${f(M.wide)}) {
    float i = floor(y / ${f(M.long + M.gap)}), l = y - i * ${f(M.long + M.gap)} - ${f(M.long / 2)};
    if (abs(l) < ${f(M.long / 2)}) {
      vec2 u = vec2(w / ${f(M.wide)} * 0.5 + 0.5, l / ${f(M.long)} + 0.5) * 3.0, e = abs(fract(u) - 0.5) * 2.0, th = 0.72 / vec2(${f(M.wide * 2 / 3)}, ${f(M.long / 3)});
      vec2 gl = smoothstep(1.0 - th * 1.4, 1.0 - th * 0.4, e); float grid = mix(max(gl.x, gl.y), 0.24, coarse);
      float edge = max(smoothstep(${f(M.wide)} - thin, ${f(M.wide + 0.4)} - thin, abs(w)), smoothstep(${f(M.long / 2)} - thin, ${f(M.long / 2 + 0.4)} - thin, abs(l)));
      float nd = clamp(dot(wn, uSunL), 0.0, 1.0) * sunny, s = (q.y - uSheen) / 40.0 + w / ${f(M.wide)} * 0.22, sheen = exp(-s * s / 0.0484) * sqrt(nd) * ${f(look.sheenK)};
      vec3 cell = ${v3(look.glass)} * (0.85 + 0.30 * hash2(floor(u) + vec2(i * 7.0, side * 3.0))) * (nd * 2.0 + 0.06) + ${v3(look.sheen)} * sheen + ${v3(look.below)} * ${f(look.night)} * uShade;
      c = mix(mix(cell, ${v3(look.grid)} * (nd + ${f(look.gridNight)}), grid), ${v3(look.edge)} * nd * 1.1 + ${v3(look.below)} * ${f(look.edgeNight)}, edge); at = wt;
    }
  } else if (y <= 0.0 && y > ${f(M.body[1] - M.root)} && (abs(w) < 0.45 || (y > -0.9 && abs(w) < ${f(M.wide * 0.62)}))) { at = wt; c = lit(wn, ${v3(look.metal)} * 0.8, 0.6, 40.0, cHot); }
  // the barrel that looks down, and the body in its foil, with a dark plate on its back
  float b = box(o, vec3(0.7, 0.9, ${f(-M.body[2] - 1.5)}), vec3(1.5, 1.5, 1.6), n); if (b > at) { at = b; c = n.z < -0.5 ? cSignal * 0.7 + cHot * 0.5 : lit(n, ${v3(look.metal)} * 0.35, 0.5, 30.0, cHot); }
  b = box(o, vec3(0.0), ${v3(M.body)}, n);
  if (b > at) {
    at = b; q = o + uView * b;
    if (n.z > 0.5 && abs(q.x + 0.54) < 2.34 && abs(q.y - 1.3) < 1.72) c = lit(n, ${v3(look.metal)} * 0.62, 0.5, 40.0, cHot);
    else {
      float a1 = hash2(floor(vec2(q.x * 1.1 + q.z * 0.7, q.y * 1.1 - q.z * 0.4))), a2 = hash2(floor(vec2(q.y * 1.6 + 9.0, q.x * 1.3 + q.z)));
      c = lit(normalize(n + vec3(a1 - 0.5, a2 - 0.5, a1 * a2 - 0.25) * ${f(look.crease)}), ${v3(look.foil)}, ${f(look.foilK)}, 14.0, ${v3(look.foilHot)});
    }
  }
  // the dish: a bowl cut from a ball, open to the sky above it
  {
    vec3 ax = normalize(${v3(M.dishTo)}), d0 = ${v3(M.dishAt)}; const float R = ${f(M.dish * 1.55)}, RD = ${f(M.dish)}; vec3 oc = o - (d0 + ax * R); float bb = dot(oc, uView), di = bb * bb - dot(oc, oc) + R * R;
    if (di > 0.0) for (int j = 0; j < 2; j++) {
      float h = -bb + (j == 0 ? 1.0 : -1.0) * sqrt(di); vec3 r = oc + uView * h; float up = dot(r, ax);
      if (up < ${f(-Math.sqrt((M.dish * 1.55) ** 2 - M.dish ** 2))} && h > at) {
        vec3 dn = r / R; dn *= sign(dot(dn, uView)); float rr = sqrt(max(dot(r, r) - up * up, 0.0)) / RD, lip = smoothstep(0.84, 0.95, rr);
        at = h; c = lit(dn, ${v3(look.dish)}, 0.5, 22.0, cHot) * mix(0.42, 1.0, smoothstep(0.05, 0.95, rr)) + ${v3(look.metal)} * lip * 0.45 * sunny + ${v3(look.below)} * lip * ${f(look.edgeNight)};
      }
    }
  }
  b = box(o, ${v3(M.dishAt.map((v, i) => { const l = Math.hypot(...M.dishTo); return v + M.dishTo[i] / l * M.dish * 0.9; }))}, vec3(0.62), n); if (b > at) { at = b; c = lit(n, ${v3(look.metal)} * 0.9, 0.8, 20.0, cHot); }   // its horn
  return at > -1e3 ? vec4(toSRGB(tonemap(c)), 1.0) : vec4(0.0);
}
void main(){
  float px = max(abs(dFdx(vP.x)), 1e-4); vec4 s = vec4(0.0); coarse = smoothstep(0.58, 0.92, px); thin = max(0.75, px * 1.35);
  if (length(vP) > ${f(HALF)}) discard;
  for (int j = 0; j < ${finer}; j++) for (int i = 0; i < ${finer}; i++) s += trace(vP + (vec2(float(i), float(j)) + 0.5 - ${f(finer / 2)}) / ${f(finer)} * px);
  s /= ${f(finer * finer)};
  // light that is no surface: its one amber lamp, on in the shadow, and the hot point of the sheen
  vec2 a = vP - uLamp, g = vP - uGlint.xy; float d2 = dot(a, a), e2 = dot(g, g);
  vec3 l = cEvent * (exp(-d2 / 1.3) * 3.4 + exp(-d2 / 11.0) * 0.34) * uShade + ${v3(look.glint)} * (exp(-e2 / 0.9) * 2.6 + exp(-e2 / 9.0) * 0.22) * uGlint.z * (1.0 - uShade);
  float lens = mix(1.0, 1.0 - smoothstep(uLens.z - 1.5, uLens.z + 0.5, length(FRAG_XY - uLens.xy)), uLens.w);   // below the orbit one looks through the ring: nothing past it
  gl_FragColor = vec4(s.rgb + toSRGB(tonemap(l)) * (1.0 - s.rgb), s.a) * uA * lens;   // laid over what is there by its own cover: it hides what is behind it
}`;
