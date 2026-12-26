/* The Tokyo level's LIGHT, worked out in linear light and drawn on the level's own film (tokyo-film.mjs), which has room above
 * white: what glows is brighter than white there, and the film's bloom and shoulder do the rest. Everything the light is made
 * of for an hour and a weather (colours, lit shares, haze) is tokyo-light.mjs's; this module is what light does in the city:
 *  - AIR. Haze lies low over the ground (it thins with height, so towers stand out of it) and takes the sky's colour in the
 *    direction looked at: gold toward the low sun, blue away from it, the city's own glow by night.
 *  - NIGHT. Blue shadow, warm light. Streets glow by district (sodium amber to LED white), their light climbs the walls,
 *    the hubs carry neon, lit rooms are brighter than white and bloom; the far city keeps its light (averaged as light).
 *    The main roads are two streams, white coming, red going.
 *  - WATER mirrors the banks: a short march over the height field finds the wall a ripple shows, lit rooms by night; the
 *    Rainbow Bridge stands in it by its own upright plane; the far shore's lights are drawn out toward the eye.
 *  - DAY. Varied walls, deep shade between close blocks, real asphalt, and a picture as crisp as the ring's own pixels.
 * The strings here are appended to tokyo3d.mjs's shader heads (its uniforms and helpers: skyOf, sunShadow, hAt, occAt...).
 * relitLook and relitGrade are pure. */

import { R_EARTH } from './tokyo.mjs?v=3';
import { LOOK, filmLight } from './look.mjs?v=2';

const VEX = 1.35;   // tokyo3d.mjs VEX: the heights' exaggeration
const MORNING = LOOK.tokyo.morning.map(v => -v);   // as heights of the Sun

/** The night's own sky and shade (display rgb, as tokyo-light.mjs): blue, never brown. Eased in under the horizon. */
export function relitLook(LS) {
  const n = Math.min(1, Math.max(0, (-LS.el - 3) / 8)), o = LS.over, to = (k, v) => { LS[k] = LS[k].map((x, i) => x + (v[i] - x) * n); };
  to('zen', o ? [0.050, 0.064, 0.098] : [0.018, 0.044, 0.120]); to('mid', o ? [0.075, 0.086, 0.125] : [0.040, 0.080, 0.190]); to('hor', o ? [0.135, 0.132, 0.170] : [0.110, 0.128, 0.250]);
  to('amb', o ? [0.13, 0.15, 0.23] : [0.105, 0.150, 0.290]);
  return LS;
}
/** The film's grade by the hour and the weather (tokyo-film.mjs grade). film: how much of the film's light (LOOK.tokyo: whole from dusk to dawn, none by day);
    sky: how much light of its own the sky has (whole until the Sun is five degrees under the horizon, none at ten); evening: how
    much of its deep blue (LOOK.tokyo.blueHour). */
export function relitGrade(LS) {
  const n = 1 - LS.day, w = LS.wet, t = LS.twi * (1 - LS.over), film = filmLight(LS.el, LS.dawn ? MORNING : LOOK.tokyo.sun), mix = (a, b, k) => a + (b - a) * k, glow = 0.10 * n + 0.04 * w * n + 0.05 * t + LOOK.tokyo.bloom * film;
  return { exposure: mix(mix(1.18, 1.23, t), 1.02, n) * (LS.over ? mix(1.38, 1.0, n) : 1), bloom: Math.max(0, glow - 0.004),   // none by day, exactly: its passes do not run
    contrast: mix(1.27, 1.10, n) + 0.06 * t * (1 - 3 * LS.dawn) + 0.03 * LS.over * LS.day + 0.02 * film, film, sky: filmLight(-LS.el, [5, 10]), evening: filmLight(-LS.el, LOOK.tokyo.blueHour), sat: mix(1.14, 1.18, n) - 0.10 * t,
    shade: [mix(0.94, 0.86, n), mix(0.99, 0.97, n), mix(1.08, 1.20, n)], high: [1.03, 1.0, mix(0.96, 0.97, n)] };
}

/** tokyo-film.mjs filmed, off the GPU and without the smoke: what the film's light makes of a graded colour (linear rgb). */
export function filmed(c) {
  const T = LOOK.tokyo, sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, k) => a + (b - a) * k;
  const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], blue = c[2] / Math.max(c[0], 1e-4), own = 0.94 * sm(1.05, 1.5, blue) * sm(0.045, 0.17, l);
  return c.map((v, i) => {
    const lit = mix(mix(l * mix(T.lamp[i], T.lampBright[i], sm(0.2, 1.2, l)), v * [1.15, 0.94, 0.68][i], T.ownColours), l * [0.66, 1.10, 1.14][i], 0.85 * sm(0.62, 0.92, blue));
    return mix(mix(l * T.dark[i], lit, sm(0.018, 0.22, l)) + [0.0010, 0.0026, 0.0030][i], v, own);
  });
}
/** A light (linear rgb) as the film shows it (display rgb) under a grade: tokyo-film.mjs DEVELOP, for the few colours made off the GPU. */
export function developed(c, g) {
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, x = c.map(v => v * g.exposure), l = 0.2126 * x[0] + 0.7152 * x[1] + 0.0722 * x[2], s = sm(0.02, 0.55, l);
  for (let i = 0; i < 3; i++) x[i] = 0.18 * ((Math.max(0, l + (x[i] - l) * g.sat) * (g.shade[i] + (g.high[i] - g.shade[i]) * s)) / 0.18) ** g.contrast;
  if (g.film > 0) filmed(x).forEach((v, i) => { x[i] += (v - x[i]) * g.film; });
  const m = Math.max(...x, 1e-5), k = (m < 0.55 ? m : 0.55 + 0.45 * (1 - Math.exp(-(m - 0.55) / 0.45))) / m;
  const out = x.map(v => { v = Math.min(1, v * k); return v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055; }), top = Math.max(...out), w = 0.5 * sm(0.9, 7, m);
  return out.map(v => v + (top - v) * w);
}
/** The city's ground and water as the fall sees them, straight down from high above (display rgb): the plain round the wards and the
    bay, by the ground shader's own sums below. The Japan map takes them on round the city's disc. sz: the sine of the Sun's height. */
export function relitTones(LS, sz) {
  const g = relitGrade(LS), up = Math.max(sz, 0), n = 1 - Math.min(1, Math.max(0, (LS.day - 0.02) / 0.38)), lin = v => Math.max(0, v) ** 2.2;
  const land = [0.46, 0.448, 0.425].map((v, i) => lin(v * (LS.amb[i] * 0.63 + LS.sunCol[i] * LS.sunK * (up * 1.12 + 0.10) * 0.86)) + [0.012, 0.007, 0.004][i] * LS.lamps * n);
  const roof = [0.51, 0.50, 0.48].map((v, i) => lin((v + 0.20 * LS.twi) * (LS.amb[i] * 0.66 + LS.sunCol[i] * LS.sunK * (up * 1.12 + 0.12)) * 0.86) + [0.012, 0.007, 0.004][i] * LS.lamps * n);   // the houses' roofs, which lie in the open; at the golden hour they hold the sky's light longer than the streets
  const sea = [0.055, 0.14, 0.18].map((v, i) => lin(v * (LS.amb[i] * 0.8 + LS.sunCol[i] * LS.sunK * up * 0.55)) + (lin(LS.zen[i]) + [0.05, 0.02, 0.018][i] * n * LS.cityGlow) * (0.03 + 0.43 * n));
  return { land: developed(land, g), roof: developed(roof, g), sea: developed(sea, g) };
}

export const RELIT = /* glsl */`
  /* ---- relit: helpers. lin: a colour authored for the screen, as light. asLight: a lamp's colour, its strength kept */
  vec3 lin(vec3 c){ return pow(max(c, 0.0), vec3(2.2)); }
  vec3 asLight(vec3 c){ float m = max(max(c.r, c.g), max(c.b, 1e-4)); return m * pow(c / m, vec3(1.45)); }
  float softMax(float a, float b){ return a + b - a * b; }
  float quarter(vec2 g){ return 0.30 + 1.35 * smoothstep(0.22, 0.80, vn2(g / 820.0 + 9.3) * 0.62 + vn2(g / 260.0 + 2.1) * 0.38); }
  /* the street lamps' colour by district: old sodium amber, warm LED, a few cool white quarters */
  vec3 lampOf(vec2 g){ float a = vn2(g / 1300.0 + 4.2), b = vn2(g / 420.0 + 1.7); float k = a * 0.65 + b * 0.35;
    vec3 c = mix(vec3(1.0, 0.44, 0.12), vec3(1.0, 0.66, 0.34), smoothstep(0.30, 0.52, k)); return mix(c, vec3(0.92, 0.90, 0.86), smoothstep(0.62, 0.74, k) * 0.8); }
  vec3 neonOf(float h){ return h < 0.30 ? vec3(1.0, 0.08, 0.36) : h < 0.55 ? vec3(0.05, 0.50, 1.0) : h < 0.76 ? vec3(1.0, 0.42, 0.06) : h < 0.9 ? vec3(0.42, 0.10, 1.0) : vec3(0.10, 1.0, 0.55); }
  /* the air between the eye and a point: how much of it (0..1) and its colour. Two layers: a thin even haze, and a low one
     that thins with height (drawn metres), thicker at dawn and dusk, under cloud and in rain */
  float airK(float t, float z){
    t = min(t, uFogT);
    float zc = max(uCamPos.z, 1.0), H = mix(300.0, 520.0, uDay) * mix(1.0, 1.5, uOver);
    float dz = max(zc - z, 1.0), low = H * (exp(-max(z, 0.0) / H) - exp(-zc / H)) / dz;     // the mean of exp(-z / H) along the way
    float rhoLow = mix(1.0 / 9000.0, 1.0 / 14000.0, uDay) * (1.0 + 0.25 * uTwi * (1.0 - uOver)) * uHazeK, rho = mix(1.0 / 46000.0, 1.0 / 36000.0, uDay) * uHazeK;
    float thin = mix(1.0, 0.60, uDay * (1.0 - uOver)) * mix(1.0, 0.66, uTwi * (1.0 - uOver)) * mix(1.0, 0.30, uOver * (1.0 - uWet) * uDay);   // beside the owner's reference: shade must stay shade
    return clamp(1.0 - exp(-max(t - mix(2600.0, 4200.0, uDay), 0.0) * (rho + rhoLow * low * 2.1) * thin), 0.0, 0.985);
  }
  vec3 airC(vec3 d){
    float az = clamp(dot(normalize(d.xy + vec2(1e-5, 0.0)), normalize(uSun.xy + vec2(1e-5, 0.0))) * 0.5 + 0.5, 0.0, 1.0);
    vec3 away = mix(lin(uHor) * vec3(0.56, 0.72, 0.95), mix(vec3(0.150, 0.118, 0.262), vec3(0.250, 0.292, 0.385), uDawn), uTwi * 0.92);
    vec3 day = mix(away, lin(uSunSide) * 0.66, clamp(uTwi * (0.02 + 0.98 * pow(az, 5.0)), 0.0, 1.0));
    day = mix(day, lin(uHor) * vec3(0.44, 0.50, 0.58), uOver);
    vec3 night = lin(uHor) * 1.5 + vec3(0.048, 0.024, 0.014) * uCityGlow;                    // the city lights its own haze, rose over blue
    return mix(night, day, smoothstep(0.02, 0.45, uDay));
  }
  vec3 throughAir(vec3 c, vec3 p, float t){ vec3 d = bend(p) - uCamPos; return mix(c, airC(d), airK(t, p.z)); }
`;

/* A surface of a building: tokyo3d.mjs cityShade gives its colour in the day's light (col) and its own light (emit); here both
   become light, with the shade between close blocks, the street's light on the walls and the hubs' neon */
export const RELIT_CITY = /* glsl */`
  vec3 relitSurface(vec3 p, vec3 n, float h, float seed, float top, vec3 col, vec3 emit){
    float up = clamp(n.z, 0.0, 1.0), lampK = uWin.w, night = 1.0 - uDay;
    vec4 o = occAt(p.xy + n.xy * 12.0);
    float dens = clamp(o.x * 1.5, 0.0, 1.0), hub = cityHub(p.xy);
    float tk = fract(seed * 41.3); vec3 tone = tk < 0.30 ? vec3(0.62, 0.55, 0.47) : tk < 0.55 ? vec3(0.58, 0.60, 0.63) : tk < 0.68 ? vec3(0.50, 0.37, 0.29) : tk < 0.85 ? vec3(0.95, 0.93, 0.90) : vec3(0.74, 0.70, 0.62);
    tone = mix(tone, vec3(0.82, 0.86, 0.92), step(60.0, top) * 0.75);
    vec3 c = min(lin(col), vec3(2.2)) * mix(vec3(1.0), tone * 1.12, smoothstep(0.05, 0.5, uDay)) * mix(1.0, 0.95, uOver);
    float deep = dens * (1.0 - smoothstep(0.0, max(o.w, 10.0) * 1.15, h)) * (1.0 - up);
    c *= 1.0 - mix(0.58, 0.72, uOver) * deep;
    c *= mix(vec3(1.0), mix(vec3(0.50, 0.56, 0.66) * (0.86 + 0.28 * max(dot(n.xy, normalize(uSun.xy + vec2(1e-4))), 0.0)), vec3(0.98, 1.02, 1.08), up), uOver * uDay);
    { float sf = clamp(dot(n, uSun) * 3.0, 0.0, 1.0); c *= mix(vec3(1.0), mix(mix(mix(vec3(0.92, 0.82, 0.92), vec3(0.88, 0.91, 0.98), uDawn), mix(vec3(0.74, 0.70, 1.02), vec3(0.78, 0.84, 1.00), uDawn), smoothstep(1400.0, 3200.0, length(p - uCamPos))), mix(vec3(1.10, 0.98, 0.86), vec3(1.04, 0.99, 0.95), uDawn), sf * (1.0 - up * 0.6)), uTwi * (1.0 - uOver) * uDay); }   // the far shade blue, the near one closer to its own colour
    float wall = 1.0 - up, hh = max(h, 0.0);
    float reach = 6.0 + 18.0 * hub + 7.0 * h1(vec3(floor(p.xy / 70.0), 3.0));
    c += lampOf(p.xy) * wall * exp(-hh / reach) * (0.05 + 0.34 * dens + 0.55 * hub) * mix(1.0, quarter(p.xy), 0.7) * lampK * mix(0.62, 0.85, uWet) * mix(1.0, 0.18, 1.0 - smoothstep(180.0, 1100.0, length(p - uCamPos)));
    float pick = fract(seed * 17.7); float nearK = 1.0 - smoothstep(180.0, 1100.0, length(p - uCamPos)); hub *= mix(1.0, 0.24, nearK); emit *= mix(1.0, 0.34, nearK * (1.0 - uDay));   // up close: signs and rooms, not a wash
    c += neonOf(fract(seed * 5.31)) * wall * hub * hub * exp(-max(hh - 5.0, 0.0) / (18.0 + 40.0 * pick)) * lampK * (pick > 0.35 ? 0.85 : 0.1) * (0.4 + 0.9 * h1(vec3(floor(hh / 7.0), seed, 8.0)));
    c += lin(uZen + 0.05) * up * night * 0.35;                                              // roofs hold a little of the blue
    vec3 e = asLight(emit);
    c += e * uLit.y * mix(1.5, 2.35, night) * mix(1.0, quarter(p.xy), night * (1.0 - 0.8 * hub)) * drawK(DRAW_W);
    return c;
  }
`;

/* The ground, the water and the sky: one quad over the ring, each pixel casting the lens's ray onto the bent ground. Inside the
   ground file's box the water is the baked signed distance (crisp at any zoom: the edge is one pixel's footprint wide), outside
   it the old map's coarse mask (far, in the haze). It is drawn after the buildings, at the far plane, so it is worked out only
   where it shows. */
export const RELIT_GROUND = /* glsl */`
  uniform sampler2D uMasks, uSoft, uWide, uWater, uPark; uniform vec4 uBox, uGBox; uniform vec2 uHubs[5];
  vec2 cityUV(vec2 g){ return (g - uCity.xy) / (uCity.zw - uCity.xy); }
  float softAt(vec2 g){ vec2 c = cityUV(g); return c.x < 0.0 || c.y < 0.0 || c.x > 1.0 || c.y > 1.0 ? 0.0 : texture2D(uSoft, c).g; }
  float hubAt(vec2 g, float r){ float k = 0.0; for (int i = 0; i < 5; i++) { vec2 d = g - uHubs[i]; k = max(k, exp(-dot(d, d) / (r * r))); } return k; }
  /* what a ripple shows: the reflected ray walked over the blocks' heights; the wall it meets by its lit rooms at night, its shade by day */
  vec4 mirrorAt(vec2 g, vec3 rf, float j){
    float d = 9.0 + 9.0 * j;
    for (int i = 0; i < 10; i++) {
      vec2 x = g + rf.xy * d; float z = rf.z * d, H = hAt(x);
      if (H > z && H > 4.0) {
        vec2 cell = floor(x / 30.0); float s = h2(cell + 3.1), hh = z / ${VEX.toFixed(2)};
        float share = 0.5 * (uWin.x + uWin.y), storey = step(1.0 - share * mix(0.35, 0.95, s), h2(vec2(floor(hh / 3.6), s * 71.0)));
        vec3 room = mix(vec3(1.0, 0.52, 0.20), vec3(0.62, 0.80, 1.0), step(0.66, h2(cell + 9.7)));
        vec3 nightL = room * (0.05 + 0.95 * storey) * 0.75 * uWin.w + lampOf(x) * exp(-hh / 9.0) * 0.75 * uWin.w + neonOf(s) * hubAt(x, 900.0) * 0.6 * uWin.w;
        vec3 dayL = lin(uAmb) * (0.18 + 0.12 * s) + lin(uSunCol) * uSunK * 0.10;
        return vec4(mix(nightL, dayL, smoothstep(0.05, 0.6, uDay)), 1.0);
      }
      d *= 1.42;
    }
    return vec4(0.0);
  }
    /* the Rainbow Bridge in the water: the mirrored ray against the bridge's own upright plane, and what stands there:
     its two towers, the deck and the lamps along the cables (tokyo-landmarks.mjs has the same curves) */
  vec4 bridgeIn(vec2 g, vec3 r){
    const vec2 M = vec2(-579.0, -2599.0), X = vec2(0.9371, -0.3492), N = vec2(0.3492, 0.9371);
    float dn = dot(r.xy, N), tt = dot(M - g, N) / (abs(dn) < 1e-4 ? 1e-4 : dn); if (tt < 0.0 || tt > 5000.0) return vec4(0.0);
    vec2 h = g + r.xy * tt; float a = abs(dot(h - M, X)), z = r.z * tt / 1.35; if (a > 455.0 || z > 132.0) return vec4(0.0);
    float q = a / 399.0, deck = a < 399.0 ? 62.0 - 11.5 * q * q : 50.0, cab = a < 285.0 ? 66.0 + 59.0 * (a / 285.0) * (a / 285.0) : mix(125.0, 52.0, clamp((a - 285.0) / 114.0, 0.0, 1.0));
    float tw = (1.0 - smoothstep(5.0, 11.0, abs(a - 285.0))) * step(z, 127.0), dk = (1.0 - smoothstep(5.0, 8.0, abs(z - deck + 4.5))), an = step(399.0, a) * step(z, 58.0), cb = exp(-(z - cab) * (z - cab) / 30.0) * step(a, 399.0);
/* by night what the water gives back of them is a glow in columns, not a drawing: the towers' light spread, the cables' only a breath */
    float twN = exp(-(a - 285.0) * (a - 285.0) / 700.0) * step(z, 127.0), cbN = exp(-(z - cab) * (z - cab) / 420.0) * step(a, 399.0), dayB = smoothstep(0.05, 0.6, uDay);
    vec3 night = (vec3(0.96, 1.0, 0.97) * twN * 0.22 + vec3(1.0, 0.85, 0.64) * an * (0.012 + 0.135 * exp(-z / 9.0)) + vec3(0.9, 0.62, 0.32) * dk * 0.13 + vec3(0.85, 1.0, 0.93) * cbN * 0.04) * uWin.w;
    vec3 day = lin(vec3(0.70, 0.72, 0.74) * (uAmb * 0.75 + uSunCol * uSunK * 0.35));
    float k = mix(min(1.0, max(twN * 0.9, dk * 0.35) + an + cbN * 0.15), max(max(tw, dk * 0.8), max(an, cb * 0.12)), dayB); return vec4(mix(night, day, dayB), k * mix(0.18, 1.0, smoothstep(140.0, 620.0, length(g - uCamPos.xy))));
  }
  void main(){
    vec2 q = (gl_FragCoord.xy - uLens.xy) / uLens.z;
    vec3 le = lensRay(q), rd = normalize(uCamF * le.z + uCamR * le.x + uCamU * le.y);   // the lens's own ray
    float kS = drawK(DRAW_S), kW = drawK(DRAW_W);
    /* the ray against the bent ground: z = -|xy - focus|^2 kB - |xy - cam|^2 kE (the Earth's own curve, under a
       metre here, kept as the old level had it) */
    vec2 ef = uCamPos.xy - uFocus;
    float A = dot(rd.xy, rd.xy) * (uBendK + ${(1 / (2 * R_EARTH)).toExponential(6)});
    float B = 2.0 * uBendK * dot(ef, rd.xy) + rd.z, Cc = uBendK * dot(ef, ef) + uCamPos.z;
    float D = B * B - 4.0 * A * Cc;
    bool onGround = B < 0.0 && D > 0.0;
    float t = onGround ? 2.0 * Cc / (-B + sqrt(D)) : 1e9;
    // how near the ray passes the planet's edge: 0 at the tangent (the curved horizon)
    float hmin = B < 0.0 ? max(Cc - B * B / (4.0 * A), 0.0) : Cc;
    float graze = onGround ? sqrt(D) / max(-B, 1e-6) : 0.0;
    vec2 hd = normalize(rd.xy + vec2(1e-6, 0.0));
    float e0 = max(rd.z - uDipZ, 0.0), nightS = 1.0 - smoothstep(0.02, 0.4, uDay), tt = uStill > 0.5 ? 0.0 : uClock;
    /* what the ray meets on the ground: how far from the shore (sd, metres, under 0 on the water), the coarse map's masks, a pixel's
       footprint there (pxm) */
    vec2 g = uCamPos.xy + rd.xy * (onGround ? t : 0.0);
    vec2 uv = vec2((g.x - uBox.x) / (uBox.z - uBox.x), (uBox.w - g.y) / (uBox.w - uBox.y)), inB = step(vec2(0.0), uv) * step(uv, vec2(1.0));
    float inside = inB.x * inB.y; vec4 mk = texture2D(uMasks, clamp(uv, 0.0, 1.0));
    vec2 gu = vec2((g.x - uGBox.x) / (uGBox.z - uGBox.x), (uGBox.w - g.y) / (uGBox.w - uGBox.y));
    float inG = step(0.0005, gu.x) * step(gu.x, 0.9995) * step(0.0005, gu.y) * step(gu.y, 0.9995);
    float sd = inG > 0.5 ? (texture2D(uWater, gu).r * 255.0 - 128.0) * 0.5 : mix(40.0, -40.0, smoothstep(0.3, 0.7, mk.r * inside));
    vec2 gw = fwidth(g) * FINE; float pxm = max(max(gw.x, gw.y), 0.25), water = onGround ? 1.0 - smoothstep(-0.5 * pxm, 0.5 * pxm, sd) : 0.0;
    // the water's face: ripples, each a small mirror
    vec2 fw2 = normalize(rd.xy), side = vec2(-fw2.y, fw2.x); vec3 nrm = vec3(0.0, 0.0, 1.0);
    if (water > 0.002) {
      vec2 wp = g / mix(9.0, 4.5, uWet); float e1 = vn2(wp + vec2(tt * 0.35, 0.0)), e2 = vn2(wp * 1.9 - vec2(0.0, tt * 0.5) + 4.0);
      vec2 wn = vec2(vn2(wp + vec2(tt * 0.35 + 0.37, 0.0)) - e1, vn2(wp * 1.9 - vec2(0.0, tt * 0.5) + vec2(4.0, 4.37)) - e2) * (1.0 - smoothstep(4.0, 34.0, pxm));
      nrm = normalize(vec3(wn * mix(0.16, 0.7, uWet) + side * (vn2(vec2(dot(g, side) / 11.0, dot(g, fw2) / 60.0 + tt * 0.2)) - 0.5) * 0.10, 1.0));
    }
    vec3 rf = reflect(rd, nrm); if (water > 0.002) rf.z = max(abs(rf.z), 0.02);
    /* THE SKY, worked out with its clouds once a pixel, where it is seen: along the ray itself, or in the water and the wet street
       along the mirrored one. (Along a ray that meets the ground there are none to see: at the horizon they have thinned to nothing.) */
    vec3 l1 = lensRay(vec2(1.0, 0.0)), seen = vec3(0.0);
    if (!onGround || water > 0.002 || uWet > 0.01) {
      if (!onGround) gCloudK = 1.0 - smoothstep(0.72, 1.0, length(le.xy) / le.z * l1.z / l1.x);   // the clouds thin toward the ring's edge (by the angle, not by the lens)
      seen = lin(skyOf(onGround ? rf : rd)); gCloudK = 1.0;
    }
    vec3 sky = onGround ? lin(skyBase(rd)) : seen;
    { float gl = uTwi * (1.0 - uOver) * smoothstep(0.1, 0.5, uDay); sky *= mix(vec3(1.0), mix(mix(vec3(1.02, 0.94, 0.86), vec3(0.98, 0.98, 1.0), uDawn), mix(vec3(0.80, 0.84, 0.94), vec3(0.94, 0.98, 1.0), uDawn), smoothstep(0.04, 0.30, e0)), gl);
      float cc = onGround ? 0.0 : gCloudCv * uCloudA; sky = mix(sky, sky * mix(vec3(1.06, 0.97, 0.92), mix(vec3(0.84, 0.72, 0.76), vec3(0.94, 0.90, 0.94), uDawn), smoothstep(0.35, 0.95, cc)), gl * smoothstep(0.05, 0.4, cc)); }
    sky = mix(sky, pow(max(sky, 0.0), vec3(1.45)) * vec3(0.80, 0.86, 0.96), uOver * uDay);
    sky += (vec3(0.130, 0.052, 0.024) * exp(-e0 * 17.0) + vec3(0.016, 0.010, 0.024) * exp(-e0 * 4.0)) * nightS * uCityGlow;   // the glow over the city, rose at the roofs, violet above
    vec3 col, veil = vec3(0.0); float alpha = 1.0;
    float dm = diveMaskK(uCamPos.xy + rd.xy * (onGround ? t : max(-B / (2.0 * A), 0.0)));
    if (uDiveOpen > 0.0) dm *= mix(1.0, smoothstep(0.03, 0.22, texture2D(uWide, clamp(cityUV(g), 0.0, 1.0)).g), uDiveOpen);   // in the fall the plain lies under the city (tokyo-plain.mjs): here only as far as the blocks go
    if (onGround) {
      float park = max(inG > 0.5 ? texture2D(uPark, gu).r : 0.0, mk.a * inside);
      vec2 cu = cityUV(g), inC = step(vec2(0.0), cu) * step(cu, vec2(1.0)); float inCity = inC.x * inC.y;
      float covr = texture2D(uCov, cu).g * inCity, softr = texture2D(uSoft, cu).g * inCity, wider = texture2D(uWide, cu).g * inCity, built = smoothstep(0.01, 0.08, wider);
      float n3 = vn2(g / 420.0 + 7.0), n2 = vn2(g / 23.0 + 3.0), hub = hubAt(g, 900.0), major = mk.g * inside;
      // ---- the ground's own colours (screen values; lit below, then taken as light)
      vec3 stone = vec3(0.64, 0.615, 0.575) * (0.92 + 0.12 * n3), asph = vec3(0.335, 0.34, 0.35) * (0.94 + 0.10 * n2);
      float street = smoothstep(0.08, 0.36, softr) * (1.0 - covr);
      vec3 land = mix(stone, asph, street * 0.9);
      /* near the eye the open ground is laid out (in Odaiba's own grid, turned 33 degrees): slabs with their joints, car parks with their
         bays and the cars in them, lawns. All of it fades into its mean before it is finer than a pixel */
      float nearG = (1.0 - smoothstep(1000.0, 2600.0, t)) * (1.0 - covr) * step(6.0, sd);
      if (nearG > 0.01) {
        vec2 gr = mat2(0.8387, -0.5446, 0.5446, 0.8387) * g, zc = floor(gr / vec2(58.0, 46.0)); float zh = h2(zc + 3.7), fine = 1.0 - smoothstep(0.5, 1.7, pxm), mid = 1.0 - smoothstep(2.5, 7.0, pxm);
        vec2 sl = gr / 12.0, sf = min(fract(sl), 1.0 - fract(sl)) * 12.0; float joint = (1.0 - smoothstep(0.0, max(0.5, pxm), min(sf.x, sf.y))) * min(1.0, 0.6 / pxm);
        vec3 slab = mix(vec3(0.60, 0.595, 0.58), vec3(0.67, 0.65, 0.61), h2(zc + 8.1)) * (0.93 + 0.13 * h2(floor(sl)) * mid) * (1.0 - 0.22 * joint * mid);
        float row = mod(gr.y, 17.0), inRow = step(row, 5.2) + step(11.8, row) * step(row, 17.0), bay = floor(gr.x / 2.7), bf = fract(gr.x / 2.7) * 2.7;
        float line = (1.0 - smoothstep(0.10, 0.10 + max(pxm, 0.12), min(bf, 2.7 - bf))) * inRow * fine;
        vec2 ci = vec2(bay, floor((gr.y + 5.2) / 17.0) * 2.0 + step(8.5, row)); float cd = row < 8.5 ? abs(row - 2.6) : abs(row - 14.4), has = step(h2(ci + 1.9), 0.62) * inRow;
        float car = has * (1.0 - smoothstep(0.85, 0.85 + max(pxm * 0.7, 0.2), abs(bf - 1.35))) * (1.0 - smoothstep(2.1, 2.1 + max(pxm * 0.7, 0.2), cd)); float ch = h2(ci + 6.6);
        vec3 paintC = ch < 0.36 ? vec3(0.90) : ch < 0.60 ? vec3(0.62, 0.64, 0.66) : ch < 0.80 ? vec3(0.13, 0.13, 0.15) : ch < 0.90 ? vec3(0.17, 0.27, 0.52) : vec3(0.62, 0.15, 0.13);
        vec3 park0 = mix(mix(asph * 0.98, vec3(0.88), line * 0.7), paintC, car * mix(0.35, 1.0, mid)), lawn0 = mix(vec3(0.36, 0.45, 0.24), vec3(0.45, 0.52, 0.28), vn2(g / 7.0)) * (0.9 + 0.2 * n2);
        land = mix(land, zh < 0.30 ? park0 : zh < 0.46 ? lawn0 : slab, nearG * (1.0 - 0.75 * street * step(0.30, zh)));
      }
      vec2 rcell = floor(g / 14.0); float rh = h2(rcell + 0.37);
      vec3 roofT = rh < 0.42 ? vec3(0.52, 0.50, 0.47) : rh < 0.66 ? vec3(0.43, 0.45, 0.49) : rh < 0.82 ? vec3(0.49, 0.38, 0.32) : rh < 0.93 ? vec3(0.62, 0.60, 0.56) : vec3(0.33, 0.35, 0.37); hub *= mix(0.12, 1.0, smoothstep(250.0, 1500.0, t));
      float lane = max(step(0.80, fract(g.x / 66.0 + 0.4 * vn2(g / 310.0))), step(0.80, fract(g.y / 58.0 + 0.4 * vn2(g / 290.0 + 3.0))));
      vec3 plainC = mix(mix(roofT, vec3(0.34), lane * 0.85), vec3(0.455, 0.445, 0.43), smoothstep(5.0, 16.0, pxm));
      plainC *= (0.76 + 0.40 * vn2(g / 700.0 + 4.0)) * (0.90 + 0.18 * vn2(g / 170.0));
      plainC = mix(plainC, vec3(0.36, 0.43, 0.30), smoothstep(0.70, 0.8, vn2(g / 900.0 + 2.0)) * 0.6);
      land = mix(plainC, land, built);
      float parkK = smoothstep(0.3, 0.75, park) * (1.0 - covr);
      float treeK = 1.0;
      if (parkK > 0.01) {
        float wood = smoothstep(0.30, 0.44, vn2(g / 70.0 + 2.3) * 0.65 + vn2(g / 22.0 + 5.1) * 0.35);
        vec3 lawn = mix(vec3(0.58, 0.64, 0.35), vec3(0.52, 0.60, 0.32), vn2(g / 9.0));
        float nearT = 1.0 - smoothstep(2.5, 6.5, pxm);
        // the far mean: the canopy's clumps still grained at the crowns' scale, lit and shaded by the Sun's side
        float clump = vn2(g / 8.0) * 0.6 + vn2(g / 3.7 + 1.3) * 0.4;
        float clumpL = mix(1.0, clamp(1.0 + 2.4 * (vn2(g / 8.0) - vn2(g / 8.0 - normalize(uSun.xy + vec2(1e-5, 0.0)) * 0.35)), 0.55, 1.4), uSunK * (1.0 - uOver));   // lit on the Sun's side of each clump
        vec3 green = mix(lawn, vec3(0.19, 0.29, 0.21) * mix(0.7, 1.15, clump) * clumpL, wood * 0.92);
        float shT = 1.0;
        if (nearT > 0.0) {
          vec2 ta = g / 7.0, tb = mat2(0.866, 0.5, -0.5, 0.866) * g / 9.0 + 3.7;
          vec2 ia = floor(ta), ib = floor(tb);
          vec2 da = (fract(ta) - 0.5 - (vec2(h2(ia + 1.3), h2(ia + 4.1)) - 0.5) * 0.4) * 7.0;
          vec2 db = (fract(tb) - 0.5 - (vec2(h2(ib + 2.9), h2(ib + 6.7)) - 0.5) * 0.4) * 9.0;
          float pT = mix(0.06, 0.97, wood);
          float ra = mix(2.6, 3.9, h2(ia + 8.1)) * step(h2(ia + 0.7), pT), rb = mix(3.2, 4.9, h2(ib + 5.3)) * step(h2(ib + 9.2), pT);
          float qa = ra > 0.0 ? 1.0 - dot(da, da) / (ra * ra) : -1.0, qb = rb > 0.0 ? 1.0 - dot(db, db) / (rb * rb) : -1.0;
          float hA = qa > 0.0 ? sqrt(qa) * ra : -1.0, hB = qb > 0.0 ? sqrt(qb) * rb : -1.0;
          vec3 nT = vec3(0.0, 0.0, 1.0); float inC = 0.0; float hue = 0.5;
          if (hA > 0.0 || hB > 0.0) {
            inC = 1.0;
            if (hA >= hB) { nT = normalize(vec3(da / ra, sqrt(qa))); hue = h2(ia + 3.3); }
            else { nT = normalize(vec3(db / rb, sqrt(qb))); hue = h2(ib + 7.7); }
          }
          vec3 crownC = mix(vec3(0.18, 0.29, 0.21), vec3(0.25, 0.34, 0.19), hue);
          float lam = clamp(dot(nT, uSun), 0.0, 1.0);
          float shadeC = mix(mix(0.55, 1.35, lam) , 0.7 + 0.4 * nT.z, clamp(uOver + 1.0 - uSunK, 0.0, 1.0));
          float gap = wood * (1.0 - inC);   // between crowns in the woods: their shade
          vec3 nearC = mix(lawn, crownC, max(inC, wood * 0.9));
          green = mix(green, nearC, nearT);
          shT = mix(1.0, mix(1.0, shadeC, inC) * (1.0 - 0.55 * gap), nearT);
        }
        land = mix(land, green, parkK);
        treeK = mix(1.0, shT, parkK);
      }
      {   // the beach of Odaiba's inner bay (tokyo-near.mjs BEACH): dry sand, wet sand along the water, a line of foam
        vec2 gb = mat2(0.8387, -0.5446, 0.5446, 0.8387) * g;
        float bk = smoothstep(BEACH.x, BEACH.x + 30.0, gb.x) * (1.0 - smoothstep(BEACH.y - 30.0, BEACH.y, gb.x)) * step(BEACH.z, gb.y) * step(gb.y, BEACH.w) * step(0.0, sd) * (1.0 - smoothstep(10.0, 13.0, sd + 5.0 * vn2(g / 26.0) - 2.5));
        vec3 sand = mix(vec3(0.62, 0.54, 0.42), vec3(0.86, 0.79, 0.65), smoothstep(2.0, 5.5, sd + 2.0 * vn2(g / 11.0))) * (0.93 + 0.12 * vn2(g / 3.0)); sand = mix(sand, vec3(0.95), 1.0 - smoothstep(0.4, 0.4 + max(1.2, pxm), sd));
        land = mix(land, sand, bk); treeK = mix(treeK, 1.0, bk);
      }
      float quay = clamp(sd / pxm + 0.5, 0.0, 1.0) - clamp((sd - 3.0) / pxm + 0.5, 0.0, 1.0);   // three metres of stone, by the share of the pixel it fills: thinner than a pixel it had broken into dashes
      land = mix(land, vec3(0.74, 0.72, 0.69), quay * 0.8);
      // ---- the day's light
      float sh = sunShadow(vec3(g, 0.5)) * cloudShade(g), openG = mix(1.0, groundOpen(g), mix(0.35, 1.0, smoothstep(260.0, 1500.0, t))), footG = 1.0 - 0.45 * smoothstep(0.04, 0.5, covr) * built;
      vec3 lightD = uAmb * 0.66 * openG * footG + uSunCol * uSunK * (max(uSun.z, 0.0) * 1.12 + 0.10) * sh;
      lightD *= 1.0 + 1.1 * uTwi * parkK * (1.0 - uOver);   // the golden hour's sky reaches the crowns: the islands are dark green, not holes
      col = lin(land * lightD * treeK);
      if (uRoofK > 0.004) {   // the dive: the unbuilt blocks' roofs from high above
        float rk = smoothstep(0.25, 0.6, covr) * uRoofK; vec3 roofC = mix(vec3(0.56, 0.55, 0.52), vec3(0.64, 0.60, 0.54), h2(floor(g / 30.0))) * (0.9 + 0.2 * n2);
        vec3 lightR = uAmb * 0.62 + uSunCol * uSunK * (max(uSun.z, 0.0) * 1.05 + 0.10);   // roofs lie in the open: no street's shade
        col = mix(col, lin(roofC * lightR * (0.72 + 0.22 * h2(floor(g / 46.0) + 5.0))), rk);
        col += asLight(vec3(1.0, 0.72, 0.42)) * rk * (uWin.x + uWin.y) * 0.22 * (1.0 - uDay) * step(0.45, h2(floor(g / 18.0) + 2.0)) * uWin.w;
      }
      // ---- the city's own light
      vec3 lampC = lampOf(g); float lampK = uWin.w, nG = 1.0 - smoothstep(0.35, 0.7, uDay), far = length(g - uCamPos.xy) / 1000.0;
      float onStreet = (1.0 - covr) * smoothstep(0.03, 0.22, softr) * built * (1.0 - water) * (1.0 - 0.9 * park);
      // lamps along the streets: pools near, their mean far
      vec2 pa = mat2(0.9563, 0.2924, -0.2924, 0.9563) * g, ca = floor(pa / 32.0), da = pa - (ca + 0.5) * 32.0 - (vec2(h2(ca + 1.7), h2(ca + 6.1)) - 0.5) * 8.0;
      float ka = step(h2(ca + 9.3), 0.8) * mix(0.35, 1.0, h2(ca + 5.5)), poolN = ka * exp(-dot(da, da) / 52.0) * 1.9, pool = mix(poolN, 0.20, smoothstep(4.0, 13.0, pxm));
      float glowS = onStreet * (0.10 + 0.42 * softr + pool * mix(0.30, 1.0, smoothstep(300.0, 1700.0, t))) * mix(1.0, quarter(g), 0.75) * (1.0 + 1.1 * major) * mix(0.55, 1.0, smoothstep(300.0, 1700.0, t));
      col += lampC * glowS * 0.52 * lampK * kS;
      /* the parks and the islands by night: the city's glow on the crowns, a lamp here and there along the paths */
      if (park > 0.05 && nightS > 0.01) {
        vec2 pc = floor(g / 46.0), pf = g - (pc + 0.5) * 46.0 - (vec2(h2(pc + 2.3), h2(pc + 7.9)) - 0.5) * 24.0; float pr = max(5.0, pxm * 0.8);
        col += park * nightS * uCityGlow * vec3(0.0085, 0.0118, 0.0125) * (0.45 + 1.1 * vn2(g / 8.0));
        col += park * vec3(1.0, 0.70, 0.40) * step(h2(pc + 4.4), 0.42) * (exp(-dot(pf, pf) / (pr * pr)) * (5.0 / pr) * (5.0 / pr) * 0.55 + 0.05 * exp(-dot(pf, pf) / 260.0)) * lampK * kS;
      }
      col += neonOf(h2(floor(g / vec2(46.0, 30.0)) + 3.1)) * onStreet * hub * hub * 0.60 * lampK * kS;
      // the blocks' rooms seen from far: light, not screen values, so the far wards keep glowing
      float share = 0.5 * (uWin.x + uWin.y);
      col += vec3(1.0, 0.56, 0.24) * (softr * 0.5 + wider * 0.22) * share * 0.16 * (1.0 + 2.2 * hub) * lampK * kS * (1.0 - water) * (1.0 - park) * nG;
      // the plain beyond the wards: a scatter of points, denser along its own centres; far, their mean
      float plain = (vn2(g / 4200.0) * 0.6 + vn2(g / 1500.0 + 5.0) * 0.4) * (1.0 - smoothstep(55.0, 110.0, far)), dens = clamp(plain * 0.95 + major * 0.8, 0.0, 1.0) * (1.0 - water) * (1.0 - park) * (1.0 - built);
      float rad = max(4.0, pxm * 0.75); vec2 ga = mat2(0.8253, 0.5646, -0.5646, 0.8253) * g, cb = floor(ga / 52.0), fb = ga - (cb + 0.5) * 52.0 - (vec2(h2(cb + 7.1), h2(cb + 3.3)) - 0.5) * 26.0;
      float pt = step(h2(cb), dens * 0.62) * mix(0.4, 1.3, h2(cb + 4.4)) * exp(-dot(fb, fb) / (rad * rad)) * (4.0 / rad) * (4.0 / rad);
      col += mix(lampC, vec3(0.75, 0.86, 1.0), step(0.8, h2(cb + 1.9))) * mix(pt * 2.4, dens * mix(0.085, 0.018, uDiveBall), smoothstep(9.0, 26.0, pxm)) * lampK * kW;
      vec2 lq = floor(g / 26.0), fq = g - (lq + 0.5) * 26.0; float qk = step(0.0, sd) * (1.0 - smoothstep(4.0, 9.0, sd)) * built, qr = max(2.6, pxm * 0.7);
      col += lampC * qk * mix(exp(-dot(fq, fq) / (qr * qr)) * (2.6 / qr) * (2.6 / qr) * 2.2, 0.10, smoothstep(7.0, 22.0, pxm)) * lampK * kS;
      // wet streets: a mirror for the lamps and the signs
      if (uWet > 0.01) {
        float strk = 0.25 + 0.95 * vn2(vec2(dot(g, side) / 5.0, dot(g, fw2) / 220.0)), rs = softAt(g + fw2 * 40.0) * 0.5 + softAt(g + fw2 * 120.0) * 0.4 + softAt(g + fw2 * 260.0) * 0.25;
        vec3 rc = mix(lampOf(g + fw2 * 90.0), neonOf(h2(floor(g / vec2(80.0, 60.0)) + 5.0)), 0.30 + 0.6 * hub);
        col = mix(col, col * 0.62 + seen * (0.05 + 0.95 * pow(clamp(1.0 + rd.z, 0.0, 1.0), 5.0)) * 0.7, uWet * (1.0 - water));
        col += rc * rs * strk * onStreet * 0.85 * uWet * lampK * kS;
      }
      // ---- the water
      if (water > 0.002) {
        float fr = 0.03 + 0.97 * pow(clamp(1.0 - dot(-rd, nrm), 0.0, 1.0), 4.0), bank = smoothstep(0.5, 18.0, -sd);
        vec3 deep = lin(mix(vec3(0.05, 0.13, 0.17), vec3(0.09, 0.22, 0.27), smoothstep(-70.0, -14.0, sd)) * (uAmb * 0.8 + uSunCol * uSunK * max(uSun.z, 0.0) * 0.6 * sh));
        // three ripples high and low: a light on the bank is drawn out toward the eye
        vec3 mir = vec3(0.0); vec3 skyR = seen + vec3(0.10, 0.04, 0.036) * nightS * uCityGlow * 0.5;
        vec3 rb = reflect(rd, normalize(vec3(nrm.xy * mix(1.0, 0.20, nightS), 1.0))); rb.z = max(abs(rb.z), 0.02);   // the bridge's lights: calm columns by night, no glitter
        for (int i = 0; i < 3; i++) { vec3 r2 = normalize(vec3(rf.xy, rf.z * (i == 0 ? 0.55 : i == 1 ? 1.0 : 1.9))); vec4 mh = mirrorAt(g, r2, pxm < 1.6 ? vn2(g / 3.4 + float(i) * 7.3) : h2(floor(g / 3.0) + float(i) * 7.3)); vec3 mc = mix(skyR, mh.rgb, mh.a); vec4 bi = bridgeIn(g, normalize(vec3(rb.xy, rb.z * (i == 0 ? 0.55 : i == 1 ? 1.0 : 1.9)))); mc = mix(mc, bi.rgb, bi.a); mir += mc; }
        vec3 wc = deep * mix(0.7, 1.0, bank) + mir / 3.0 * mix(fr, softMax(fr, 0.34), nightS) * mix(1.0, 1.35, nightS);
        if (nightS > 0.01) {   // the far shore's lights drawn out over the bay toward the eye, in streaks that waver
          float far = 0.0, d = 240.0; for (int i = 0; i < 6; i++) { far += softAt(g + fw2 * d) * exp(-float(i) * 0.75); d *= 1.6; }
          float sl = length(g - uCamPos.xy), th = atan(rd.x, rd.y), st = vn2(vec2(th * 150.0, sl / 1100.0 + tt * 0.03)) * 0.68 + vn2(vec2(th * 370.0 + 7.0, sl / 300.0 - tt * 0.06)) * 0.32, br = 0.50 + 0.85 * vn2(vec2(th * sl / 7.0, sl / 6.0 + tt * 0.5));   // by the line of sight, so they run toward the eye
          wc += mix(lampOf(floor((g + fw2 * 700.0) / 260.0) * 260.0), vec3(0.75, 0.84, 1.0), 0.45 * step(0.70, h2(vec2(floor(th * 150.0), 3.0)))) * far * smoothstep(0.44, 0.86, st) * br * 0.17 * uWin.w * nightS * bank * (1.0 - smoothstep(900.0, 2800.0, uCamPos.z));   // a low view's: from high above, in the fall, they would fan out from under the eye
        }
        float lowW = 1.0 - smoothstep(0.06, 0.4, uSun.z); vec3 rfF = reflect(rd, vec3(0.0, 0.0, 1.0));
        float path = pow(max(dot(rfF, uSun), 0.0), mix(400.0, 22.0, lowW)), spk = step(1.0 - 0.5 * path, h2(floor(g / max(2.5, pxm)) + floor(tt * 5.0) * 1.37));
        wc += lin(uSunCol) * uGlitter * sh * (path * 0.55 * lowW + spk * 5.0 * mix(0.35, 1.0, lowW)) * bank;
        col = mix(col, wc, water);
      }
      /* past the wards' blocks the plain is bare in the data, not in life: rows of roofs in the haze, and more of the haze (along a low
         look only: from high above, in the fall, it had lain over whole districts) */
      float bare = (1.0 - built) * (1.0 - water) * (1.0 - park) * smoothstep(5200.0, 9000.0, t) * (1.0 - smoothstep(900.0, 1500.0, uCamPos.z));
      if (bare > 0.01) { float th = atan(rd.x, rd.y), lt = log(t); col *= mix(1.0, 0.80 + 0.44 * vn2(vec2(th * 620.0, lt * 150.0)) * (0.6 + 0.8 * vn2(vec2(th * 90.0, lt * 26.0))), bare * uDay); }
      col = mix(col, airC(rd), max(airK(t, 0.0), bare * mix(0.35, 0.80, uDay)));
      float hz = 1.0 - smoothstep(0.0, 0.30, graze);
      col = mix(col, mix(airC(rd), sky, 0.5), hz * hz * 0.85);
    } else {
      col = sky;
      alpha = mix(1.0 - 0.80 * smoothstep(0.03, 0.30, e0), 1.0, max(max(uDay, uOver), smoothstep(0.06, 0.34, uTwi)));   // the stars come through the clear night
      veil = lin(gCloudCol) * gCloudCv * uCloudA * (1.0 - alpha) * 0.7;
    }
    // the planet's edge: a line of air, not a white rule
    float rimGlow = exp(-hmin / 420.0), limbK = (uBendK > 0.0 ? 1.0 : 0.35) * mix(0.35, 0.8, uDay) * (1.0 - 0.6 * uOver);
    vec3 limbC = mix(airC(rd), lin(uLimb), 0.4) * rimGlow * limbK * 0.5;
    if (!onGround) { col += limbC; alpha = max(alpha, min(1.0, rimGlow * limbK)); } else col += limbC * (1.0 - smoothstep(0.0, 0.08, graze)) * 0.5;
    if (uDiveBall > 0.0) col = mix(col, lin(diveBall(pow(max(col, 0.0), vec3(0.4545)), q)), uDiveBall);
    gl_FragColor = vec4((col * alpha + veil) * dm * mix(1.0, dm, nightS), dm * alpha);   // in the fall, by night, the city's lights go out toward its disc's edge: no lit round on the dark map
  }`;

/* the main roads: asphalt by day; by night two streams of light, the lamps between them. Japan drives on the left: the side to the
   left of the run goes along it, the other against it; a stream that comes toward the eye is white, one that goes away red, and
   where the road crosses the view the one turns into the other */
export const RELIT_ROAD = /* glsl */`
  varying float vK, vT, vEdge, vHalf, vAl, vW, vTo, vNear, vPx, vDeck;
  float flowOf(float a, float fa){ float n = vn2(vec2(a, vW)); return mix(0.18 + 1.5 * smoothstep(0.42, 0.86, n), 0.62, smoothstep(0.35, 1.1, fa)); }
  void main(){
    float m = drawK(DRAW_S), e = 1.0 - smoothstep(vHalf - 0.5 * uDpr, vHalf + 0.5 * uDpr, abs(vEdge));
    float base = vK * e * m; if (base < 0.002) discard;
    float rail = step(vW, 5.5), big = step(8.0, vW), left = smoothstep(-0.35, 0.35, vEdge / max(vHalf, 1e-3)), come = smoothstep(-0.28, 0.28, vTo);
    float v = mix(120.0, 230.0, big), fa = fwidth(vAl / 60.0), tt = uStill > 0.5 ? 0.0 : uClock;
    vec3 white = vec3(1.0, 0.80, 0.55) * 1.35, red = vec3(1.0, 0.055, 0.015) * 1.15;
    vec3 stream = mix(mix(white, red, come) * flowOf((vAl + tt * v) / 60.0 + 37.0, fa), mix(red, white, come) * flowOf((vAl - tt * v) / 60.0, fa), left) * uTraffic * (1.0 - rail);
    vec3 night = (stream + vec3(1.0, 0.50, 0.18) * mix(0.55, 0.03, rail)) * mix(2.1, 2.3, big) * uWin.w * mix(1.0, 0.13, vDeck);   // on a deck over the water the lamps stand one by one (tokyo-landmarks.mjs), and the cars drive: the road itself is dark, or they drown in one band
    vec3 asph = lin(vec3(0.30, 0.305, 0.315) * (uAmb * 0.66 + uSunCol * uSunK * max(uSun.z, 0.0) * 1.1));
    float kD = min(1.0, base * mix(3.2, 1.2, rail)) * (1.0 - 0.7 * uWin.w), k = 1.0 - airK(vT, 10.0);
    vec3 d = vec3(0.0, 0.0, 0.0) + airC(uCamF) * (1.0 - k) + asph * k;
    if (vNear > 0.01) {   // near the eye: the road's own surface, its edge lines, the lanes' dashes, the line down the middle
      float px = vEdge, hm = vHalf, lw = max(0.10 * vPx, 0.42 * uDpr), dim = min(1.0, 0.10 * vPx / (0.42 * uDpr)) * 0.85, L = 0.0;
      float edge = abs(abs(px) - hm * 0.93), lane = min(abs(abs(px) - hm * 0.47), abs(abs(px) - hm * 0.70)), mid = abs(px);
      L = max(1.0 - smoothstep(lw - 0.5 * uDpr, lw + 0.5 * uDpr, edge), 1.0 - smoothstep(lw * 1.5 - 0.5 * uDpr, lw * 1.5 + 0.5 * uDpr, mid));
      float ds = abs(fract(vAl / 12.0) - 0.5), dw = fwidth(vAl / 12.0); L = max(L, (1.0 - smoothstep(lw - 0.5 * uDpr, lw + 0.5 * uDpr, lane)) * (1.0 - smoothstep(0.24 - dw, 0.24 + dw, ds)));
      vec3 light = uAmb * 0.62 + uSunCol * uSunK * (max(uSun.z, 0.0) * 1.05 + 0.06), tar = lin(vec3(0.30, 0.305, 0.315) * light), paint = lin(vec3(0.90, 0.90, 0.86) * light);
      float kN = e * vNear * m; vec3 dn = mix(d, mix(tar, paint, L * dim) + vec3(1.0, 0.62, 0.30) * mix(0.030, 0.008, vDeck) * uWin.w, vNear);
      gl_FragColor = vec4(night * base * k * mix(1.0, 0.55, vNear) + dn * max(kD, kN), max(kD, kN)); return;
    }
    gl_FragColor = vec4(night * base * k + d * kD, kD);
  }`;
