import { ROOF_LAMP, ROOF_SNOW } from './tokyo-calendar.mjs?v=1';
import { R_EARTH } from './tokyo.mjs?v=4';
import { LOOK, amberFilm, amberNight, filmLight, num, vec3 } from './look.mjs?v=4';

const VEX = 1.35;
const MORNING = LOOK.tokyo.morning.map(v => -v);

export function relitLook(LS) {
  const n = Math.min(1, Math.max(0, (-LS.el - 3) / 8)), o = LS.over, to = (k, v) => { LS[k] = LS[k].map((x, i) => x + (v[i] - x) * n); };
  to('zen', o ? [0.050, 0.064, 0.098] : [0.018, 0.044, 0.120]); to('mid', o ? [0.075, 0.086, 0.125] : [0.040, 0.080, 0.190]); to('hor', o ? [0.135, 0.132, 0.170] : [0.110, 0.128, 0.250]);
  to('amb', o ? [0.13, 0.15, 0.23] : [0.105, 0.150, 0.290]);
  LS.amber = amberNight(LS.el, LS.dawn > 0.5);
  if (LS.amber > 0) { const A = amberFilm()[o ? 'deck' : 'sky']; for (const k in A) LS[k] = LS[k].map((x, i) => x + (A[k][i] - x) * LS.amber); }
  return LS;
}
export function relitGrade(LS) {
  const n = 1 - LS.day, w = LS.wet, t = LS.twi * (1 - LS.over), film = filmLight(LS.el, LS.dawn ? MORNING : LOOK.tokyo.sun), mix = (a, b, k) => a + (b - a) * k, glow = 0.10 * n + 0.04 * w * n + 0.05 * t + LOOK.tokyo.bloom * film;
  return { exposure: mix(mix(1.18, 1.23, t), 1.02, n) * (LS.over ? mix(1.38, 1.0, n) : 1), bloom: Math.max(0, glow - 0.004),
    contrast: mix(1.27, 1.10, n) + 0.06 * t * (1 - 3 * LS.dawn) + 0.03 * LS.over * LS.day + 0.02 * film, film, amber: LS.amber ?? 0, sky: filmLight(-LS.el, [5, 10]), evening: filmLight(-LS.el, LOOK.tokyo.blueHour), sat: mix(1.14, 1.18, n) - 0.10 * t,
    shade: [mix(0.94, 0.86, n), mix(0.99, 0.97, n), mix(1.08, 1.20, n)], high: [1.03, 1.0, mix(0.96, 0.97, n)] };
}

export function filmed(c, amber = 0) {
  const T = LOOK.tokyo, sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, k) => a + (b - a) * k;
  const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], blue = c[2] / Math.max(c[0], 1e-4), own = 0.94 * sm(1.05, 1.5, blue) * sm(0.045, 0.17, l), N = amber > 0 ? amberFilm() : null;
  return c.map((v, i) => {
    const lit = mix(mix(l * mix(T.lamp[i], T.lampBright[i], sm(0.2, 1.2, l)), v * [1.15, 0.94, 0.68][i], T.ownColours), l * [0.66, 1.10, 1.14][i], 0.85 * sm(0.62, 0.92, blue));
    const was = mix(mix(l * T.dark[i], lit, sm(0.018, 0.22, l)) + [0.0010, 0.0026, 0.0030][i], v, own); if (!N) return was;
    const a = mix(mix(l * mix(N.lamp[i], N.lampBright[i], sm(0.16, 0.95, l)), v, N.own), l * [0.74, 1.06, 1.06][i], N.cool * sm(0.75, 1.15, blue));
    return mix(was, mix(l * N.dark[i], a, sm(0.018, 0.22, l)) + [0.0006, 0.0034, 0.0044][i], amber);
  });
}
export function developed(c, g) {
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, x = c.map(v => v * g.exposure), l = 0.2126 * x[0] + 0.7152 * x[1] + 0.0722 * x[2], s = sm(0.02, 0.55, l);
  for (let i = 0; i < 3; i++) x[i] = 0.18 * ((Math.max(0, l + (x[i] - l) * g.sat) * (g.shade[i] + (g.high[i] - g.shade[i]) * s)) / 0.18) ** g.contrast;
  if (g.film > 0) filmed(x, g.amber).forEach((v, i) => { x[i] += (v - x[i]) * g.film; });
  const m = Math.max(...x, 1e-5), k = (m < 0.55 ? m : 0.55 + 0.45 * (1 - Math.exp(-(m - 0.55) / 0.45))) / m;
  const out = x.map(v => { v = Math.min(1, v * k); return v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055; }), top = Math.max(...out), w = 0.5 * sm(0.9, 7, m);
  return out.map(v => v + (top - v) * w);
}
export function relitTones(LS, sz) {
  const g = relitGrade(LS), up = Math.max(sz, 0), n = 1 - Math.min(1, Math.max(0, (LS.day - 0.02) / 0.38)), lin = v => Math.max(0, v) ** 2.2;
  const land = [0.46, 0.448, 0.425].map((v, i) => lin(v * (LS.amb[i] * 0.63 + LS.sunCol[i] * LS.sunK * (up * 1.12 + 0.10) * 0.86)) + [0.012, 0.007, 0.004][i] * LS.lamps * n);
  const roof = [0.51, 0.50, 0.48].map((v, i) => lin((v + 0.20 * LS.twi) * (LS.amb[i] * 0.66 + LS.sunCol[i] * LS.sunK * (up * 1.12 + 0.12)) * 0.86) + [0.012, 0.007, 0.004][i] * LS.lamps * n);
  const sea = [0.055, 0.14, 0.18].map((v, i) => lin(v * (LS.amb[i] * 0.8 + LS.sunCol[i] * LS.sunK * up * 0.55)) + (lin(LS.zen[i]) + [0.05, 0.02, 0.018][i] * n * LS.cityGlow) * (0.03 + 0.43 * n));
  return { land: developed(land, g), roof: developed(roof, g), sea: developed(sea, g) };
}

const A = amberFilm();
export const RELIT = `
  const vec3 HAZE_A = ${vec3(A.smoke)};   // its haze, as light
  /* the haze of the amber night over the horizon, e0 (sine) above it: thick over the roofs, soon gone; the city's own light in it */
  vec3 hazeOver(float e0){ return HAZE_A * (${A.haze.map(([k, w]) => `${num(k)} * exp(-e0 * ${num(w)})`).join(' + ')}); }
  vec3 glowOver(float e0){ return ((vec3(0.130, 0.052, 0.024) * exp(-e0 * 17.0) + vec3(0.016, 0.010, 0.024) * exp(-e0 * 4.0)) * (1.0 - smoothstep(0.35, 1.0, uAmber)) + hazeOver(e0) * smoothstep(0.0, 0.65, uAmber)) * mix(uCityGlow, 1.0 + 0.25 * (uCityGlow - 1.0), uAmber); }   // the city's own light in the haze: rose at the roofs, violet above; in the amber night his orange. (It comes before the violet goes: light adds up to rose, and one mixed into the other went through grey)
  /* ---- relit: helpers. lin: a colour authored for the screen, as light. asLight: a lamp's colour, its strength kept */
  vec3 lin(vec3 c){ return pow(max(c, 0.0), vec3(2.2)); }
  vec2 cityUV(vec2 g){ return (g - uCity.xy) / (uCity.zw - uCity.xy); }
  vec3 asLight(vec3 c){ float m = max(max(c.r, c.g), max(c.b, 1e-4)); return m * pow(c / m, vec3(1.45)); }
  /* seen from high above (uRoofK: in a flight, in the fall) the roofs of the blocks that are not built lie flat on the ground, the map's and the one a place lays by hand. col: the ground at g; covr: the share of it that is built on; n2: its own grain */
  /* A LOW TOWN PAINTED ON THE GROUND, for land whose houses are not there (uLow: a phone, a slow line): blocks between narrow streets, in each two rows of houses, turned from district to district. It has depth without a corner in it (relief mapping): v is how
     far the look moves over the ground for each metre it comes down, and the same plan is asked at four heights from the top: does it meet a roof there, a wall, or the street. Heights in drawn metres; lit: by night, the light at that point (windows, lamps) */
  #ifdef WAYS
  vec3 plotAt(vec2 q){   // the house at q: its number, its height (0: a street, a yard), its storey's light
    vec2 B = vec2(66.0, 37.0), b = floor(q / B), f = q - b * B, H = vec2(10.2, 16.2), c = floor((f - 2.4) / H), r = fract((f - 2.4) / H) - 0.5; float way = min(min(f.x, B.x - f.x), min(f.y, B.y - f.y)), id = h2(b * 7.31 + c * 3.17), k = h2(b + c * 5.3);
    float on = step(2.4, way) * step(max(abs(r.x) * H.x - 4.3, abs(r.y) * H.y - 7.1), 0.0) * step(0.07, h2(b * 3.1 + c * 9.7)); return vec3(id, on * (k < 0.46 ? 7.4 : k < 0.86 ? 10.2 : 15.0), way); }
  vec3 lowTown(vec2 g, vec3 look, out float lit){
    float th = 0.42 * floor(6.0 * vn2(g / 1000.0 + 3.0)); vec2 cs = vec2(cos(th), sin(th)), q = vec2(dot(g, cs), dot(g, vec2(-cs.y, cs.x))) + 22.0 * vec2(vn2(g / 150.0), vn2(g / 150.0 + 9.0)), v = look.xy / max(-look.z, 0.16); v = vec2(dot(v, cs), dot(v, vec2(-cs.y, cs.x)));
    float z = 15.0, hit = 0.0; vec3 p = vec3(0.0); vec2 at = q; for (int i = 0; i < 4; i++) { z = i == 0 ? 15.0 : i == 1 ? 10.2 : i == 2 ? 7.4 : 0.0; at = q - v * z; p = plotAt(at); if (p.y > z - 0.1 && p.y > 0.0) { hit = p.y - z < 0.1 ? 1.0 : 2.0; break; } }
    vec3 roof = p.x < 0.30 ? vec3(0.66, 0.665, 0.67) : p.x < 0.56 ? vec3(0.53, 0.54, 0.555) : p.x < 0.76 ? vec3(0.40, 0.415, 0.44) : p.x < 0.90 ? vec3(0.58, 0.535, 0.49) : vec3(0.36, 0.40, 0.37); lit = 0.0;
    if (hit > 1.5) { float face = smoothstep(-0.3, 0.9, dot(normalize(-look.xy + 1e-5), normalize(uSun.xy + 1e-5))) * uSunK * step(0.03, uSun.z); lit = step(0.70, h2(floor(at / 2.9) + floor(z / 3.7) * 3.0)); return mix(vec3(0.60, 0.605, 0.61), roof * 1.15, 0.45) * mix(0.50, 1.0, face); }   // a wall: it is the one that looks at the eye
    if (hit > 0.5) return roof; lit = 0.10 * (1.0 - step(2.4, p.z)); return p.z < 2.4 ? vec3(0.275, 0.28, 0.29) : mix(vec3(0.30, 0.30, 0.29), vec3(0.21, 0.255, 0.19), step(0.55, vn2(g / 5.0))); }
  #else
  #define lowTown(g, look, lit) vec3(0.0)
  #endif
  vec3 flatRoofs(vec3 col, vec2 g, float covr, float n2){
    float rk = smoothstep(0.25, 0.6, covr) * uRoofK * (1.0 - uWay * uLow) * smoothstep(uWhole.x, uWhole.y, length(vec3(g, 0.0) - uCamPos)); vec3 roofC = mix(vec3(0.56, 0.55, 0.52), vec3(0.64, 0.60, 0.54), h2(floor(g / 30.0))) * (0.9 + 0.2 * n2); if (uPaint > 0.004) roofC = mix(roofC, vec3(0.545, 0.55, 0.56) * (0.72 + 0.56 * vn2(g / 21.0)), uPaint * 0.9);
    vec3 lightR = uAmb * 0.62 + uSunCol * uSunK * (max(uSun.z, 0.0) * 1.05 + 0.10);   // roofs lie in the open: no street's shade
    col = mix(col, lin(roofC * lightR * (0.72 + 0.22 * h2(floor(g / 46.0) + 5.0))), rk);
    return col + asLight(vec3(1.0, 0.72, 0.42)) * rk * (uWin.x + uWin.y) * 0.22 * (1.0 - uDay) * step(mix(0.45, 0.95, uFall * uAmber), h2(floor(g / 18.0) + 2.0)) * uWin.w;   // (in a fall by night: a window here and there)
  }
  float softMax(float a, float b){ return a + b - a * b; }
  /* FROM THE AIR A TOKYO NIGHT IS A PLAN: the avenues are lines of light and the stations knots of it; the small streets between them are dim, with points of light, and the woods black. road: how near a main road is, hub: a centre (0..1). As one stands in the city: 1 */
  float fromAbove(){ return max(uWay, uFall * uAmber); }   // on a way, and by the amber night high in a fall or a climb (uFall: tokyo3d.mjs setDive); 0 for one who stands
  float asDisc(){ return uDiveBall * uFall * uAmber; }   // so high in it that the town is still a disc in the land round it (tokyo-plain.mjs)
  float planOf(float road, float hub){ return mix(1.0, min(1.0, 0.13 + 0.95 * road + 0.55 * hub), fromAbove()); }
  float quarter(vec2 g){ return 0.30 + 1.35 * smoothstep(0.22, 0.80, vn2(g / 820.0 + 9.3) * 0.62 + vn2(g / 260.0 + 2.1) * 0.38); }
  /* the street lamps' colour by district: old sodium amber, warm LED, a few cool white quarters */
  vec3 lampOf(vec2 g){ float a = vn2(g / 1300.0 + 4.2), b = vn2(g / 420.0 + 1.7); float k = a * 0.65 + b * 0.35;
    vec3 c = mix(vec3(1.0, 0.44, 0.12), vec3(1.0, 0.66, 0.34), smoothstep(0.30, 0.52, k)); return mix(c, vec3(0.92, 0.90, 0.86), smoothstep(0.62, 0.74, k) * 0.8); }
  /* on a way, over wide streets: the pools of light under their lamps, for the ground and for the floor a place has laid itself (tokyo-kit.mjs), so that the one goes on where the other ends */
  #ifdef WAYS
  float poolsAt(vec2 g){ vec2 pa = mat2(0.9563, 0.2924, -0.2924, 0.9563) * g, ca = floor(pa / 27.0), da = pa - (ca + 0.5) * 27.0 - (vec2(h2(ca + 1.7), h2(ca + 6.1)) - 0.5) * 6.0; return 0.17 + 1.05 * mix(0.55, 1.0, h2(ca + 5.5)) * exp(-dot(da, da) / 62.0); }
  #else
  #define poolsAt(g) 0.0
  #endif
  vec3 neonOf(float h){ return h < 0.30 ? vec3(1.0, 0.08, 0.36) : h < 0.55 ? vec3(0.05, 0.50, 1.0) : h < 0.76 ? vec3(1.0, 0.42, 0.06) : h < 0.9 ? vec3(0.42, 0.10, 1.0) : vec3(0.10, 1.0, 0.55); }
  /* FAR OFF A HOUSE IS SMALLER THAN A FEW POINTS OF THE PICTURE, and in flight the picture takes one sample a point: its pale roof, its dark wall and the street beside it would flicker from picture to picture (aliasing). So on a way the houses, the flat roofs and
     the ground between them lose what sets them off from one another as they get smaller than that, toward one tone, the town's own mean at that place and hour: what the smaller copies of a picture do for a texture (its mipmaps), by hand.
     smallAt: how far that has gone for what is so many metres large (size), t metres off. townTone: the mean, with a grain so that it does not end as an even field; its cells are never finer than four points, and grow from one size into the next */
  #ifdef WAYS
  float smallAt(float t, float size){ return uWay < 0.004 ? 0.0 : uWay * (1.0 - smoothstep(1.7, 6.5, size * uFocal * uLens.z / max(t, 1.0))); }
  float grainOf(vec2 g, float t){ float l = log2(max(4.2 * t / (uFocal * uLens.z) / 15.0, 1.0)), i = floor(l); return mix(vn2(g / (15.0 * exp2(i)) + 5.0 * i), vn2(g / (15.0 * exp2(i + 1.0)) + 5.0 * (i + 1.0)), fract(l)); }
  vec3 townTone(vec2 g, float t){
    float k = grainOf(g, t); vec3 light = uAmb * 0.60 + uSunCol * uSunK * (max(uSun.z, 0.0) * 0.86 + 0.08);
    vec3 c = lin(mix(vec3(0.505, 0.51, 0.52), vec3(0.88, 0.90, 0.94), snowLies() * 0.62) * light * (0.60 + 0.80 * k)); if (uWin.w > 0.0) c += lampOf(g) * uWin.w * (1.0 - 0.85 * asDisc()) * (0.010 + 0.075 * k * k * k) * mix(0.75, 1.25, quarter(g)); return c; }
  #else
  #define smallAt(t, size) 0.0
  #define townTone(g, t) vec3(0.0)
  #endif
  /* the air between the eye and a point: how much of it (0..1) and its colour. Two layers: a thin even haze, and a low one
     that thins with height (drawn metres), thicker at dawn and dusk, under cloud and in rain */
  float airK(float t, float z){
    t = min(t, uFogT);
    float zc = max(uCamPos.z, 1.0), H = mix(300.0, 520.0, uDay) * mix(1.0, 1.5, uOver);
    float dz = max(zc - z, 1.0), low = H * (exp(-max(z, 0.0) / H) - exp(-zc / H)) / dz;     // the mean of exp(-z / H) along the way
    float rhoLow = mix(1.0 / 9000.0, 1.0 / 14000.0, uDay) * (1.0 + 0.25 * uTwi * (1.0 - uOver)) * uHazeK, rho = mix(1.0 / 46000.0, 1.0 / 36000.0, uDay) * uHazeK;
    float thin = mix(1.0, 0.60, uDay * (1.0 - uOver)) * mix(1.0, 0.66, uTwi * (1.0 - uOver)) * mix(1.0, 0.30, uOver * (1.0 - uWet) * uDay);   // beside the owner's reference: shade must stay shade
    float k = clamp(1.0 - exp(-max(t - mix(2600.0, 4200.0, uDay), 0.0) * (rho + rhoLow * low * 2.1) * thin), 0.0, 0.985);
    return max(k, uWay * (0.96 * smoothstep(6000.0, 17000.0, t) + 0.04 * smoothstep(17000.0, 34000.0, t)));   // on a way the town runs on to the horizon: ground, water, parks and houses go into the same air by the same rule, before the last houses end
  }
  vec3 airC(vec3 d){
    float az = clamp(dot(normalize(d.xy + vec2(1e-5, 0.0)), normalize(uSun.xy + vec2(1e-5, 0.0))) * 0.5 + 0.5, 0.0, 1.0);
    vec3 away = mix(lin(uHor) * vec3(0.56, 0.72, 0.95), mix(vec3(0.150, 0.118, 0.262), vec3(0.250, 0.292, 0.385), uDawn), uTwi * 0.92);
    vec3 day = mix(away, lin(uSunSide) * 0.66, clamp(uTwi * (0.02 + 0.98 * pow(az, 5.0)), 0.0, 1.0));
    day = mix(day, lin(uHor) * vec3(0.44, 0.50, 0.58), uOver);
    vec3 night = mix(lin(uHor) * 1.5 + vec3(0.048, 0.024, 0.014) * uCityGlow, HAZE_A * ${num(A.air)}, uAmber);                    // the city lights its own haze, rose over blue
    return mix(night, day, smoothstep(0.02, 0.45, uDay));
  }
  /* on a way, far out: from the air's blue into the sky's own colour just over the horizon, so that the land has no last line. In the amber night the city's glow is most of that sky, and the land goes into it from as near as the ground
     does for one who stands (below, open): in the air's light alone, half as strong, the town ended in a dark board across the picture */
  #ifdef WAYS
  vec3 airTo(vec3 d, float t){ vec3 a = airC(d); float n = uWay * smoothstep(0.0, 0.5, uAmber) * smoothstep(3600.0, 11500.0, t) * mix(0.62, 0.98, smoothstep(9000.0, 26000.0, t)); if (uWay < 0.004 || (t < 9000.0 && n < 0.002)) return a; vec3 s = lin(skyBase(normalize(vec3(d.xy, (uDipZ + 0.003) * length(d.xy))))); s *= mix(vec3(1.0), mix(vec3(1.02, 0.94, 0.86), vec3(0.98, 0.98, 1.0), uDawn), uTwi * (1.0 - uOver) * smoothstep(0.1, 0.5, uDay)); s = mix(s, pow(max(s, 0.0), vec3(1.45)) * vec3(0.80, 0.86, 0.96), uOver * uDay);   // (as the ground's shader tones its sky)
    return mix(mix(a, s, uWay * smoothstep(9000.0, 30000.0, t) * max(uDay, uTwi)), s + glowOver(0.0), n); }
  #else
  #define airTo(d, t) airC(d)
  #endif
  vec3 throughAir(vec3 c, vec3 p, float t){ vec3 d = bend(p) - uCamPos; return mix(c, airTo(d, t), airK(t, p.z)); }
  /* past the wards' blocks the plain is bare in the data, not in life: from uBare on it lies in a mist (along a low look only: from high above, in the fall, it had lain over whole districts). How much of it there is at g, t metres from
     the eye (without water and parks); and its colour, along the unit look d: the sky's own just over the horizon, for in the air's blue the plain behind Shinjuku read as a sea with islands of houses */
  uniform sampler2D uWide;
  float bareLand(vec2 g, float t){
    vec2 c = (g - uCity.xy) / (uCity.zw - uCity.xy), i = step(vec2(0.0), c) * step(c, vec2(1.0));
    return (1.0 - uWay) * (1.0 - smoothstep(0.01, 0.08, builtOf(texture2D(uWide, c)) * i.x * i.y)) * smoothstep(uBare, uBare * 1.73, t) * (1.0 - smoothstep(900.0, 1500.0, uCamPos.z));   // (on a way houses stand there)
  }
  vec3 mistOf(vec3 d, float bare){ float k = bare * max(uDay, uTwi); return k > 0.01 ? mix(airC(d), lin(skyBase(normalize(vec3(d.xy, uDipZ + 0.030)))), 0.92 * k) : airC(d); }
  /* a house's air: the last ones on that plain stand in the same mist, and only what is tall rises out of it. (Where a place asks for the mist near by; from the bay the land's end is far, and stays as it was) */
  vec3 houseAir(vec3 c, vec3 p, float t){
    c = throughAir(c, p, t); float bare = uBare < 5000.0 || uWay > 0.004 ? bareLand(p.xy, t) : 0.0; if (bare < 0.004) return c;
    return mix(c, mistOf(normalize(bend(p) - uCamPos), bare), bare * mix(0.35, 0.86, max(uDay, uTwi)) * exp(-max(p.z, 0.0) / 110.0));
  }
`;

export const RELIT_CITY = `
  uniform float uPale;   // how pale the snow lies on the roofs (tokyo-calendar.mjs)
  vec3 relitSurface(vec3 p, vec3 n, float h, float seed, float top, vec3 col, vec3 emit){
    float up = clamp(n.z, 0.0, 1.0), lampK = uWin.w, night = 1.0 - uDay;
    vec4 o = occBy(p.xy, n.xy, 12.0, top);
    float dens = clamp(o.x * 1.5, 0.0, 1.0), hub = cityHub(p.xy);
    float tk = fract(seed * 41.3); vec3 tone = tk < 0.30 ? vec3(0.62, 0.55, 0.47) : tk < 0.55 ? vec3(0.58, 0.60, 0.63) : tk < 0.68 ? vec3(0.50, 0.37, 0.29) : tk < 0.85 ? vec3(0.95, 0.93, 0.90) : vec3(0.74, 0.70, 0.62);
    tone = mix(tone, vec3(0.82, 0.86, 0.92), step(60.0, top) * 0.75);
    vec3 c = min(lin(col), vec3(2.2)) * mix(vec3(1.0), tone * 1.12, smoothstep(0.05, 0.5, uDay)) * mix(1.0, 0.95, uOver);
    float deep = dens * (1.0 - smoothstep(0.0, max(o.w, 10.0) * 1.15, h)) * (1.0 - up);
    c *= 1.0 - mix(0.58, 0.72, uOver) * deep;
    c *= mix(vec3(1.0), mix(vec3(0.50, 0.56, 0.66) * (0.86 + 0.28 * max(dot(n.xy, normalize(uSun.xy + vec2(1e-4))), 0.0)), vec3(0.98, 1.02, 1.08), up), uOver * uDay);
    { float sf = clamp(dot(n, uSun) * 3.0, 0.0, 1.0); c *= mix(vec3(1.0), mix(mix(mix(vec3(0.92, 0.82, 0.92), vec3(0.88, 0.91, 0.98), uDawn), mix(vec3(0.74, 0.70, 1.02), vec3(0.78, 0.84, 1.00), uDawn), smoothstep(1400.0, 3200.0, length(p - uCamPos))), mix(vec3(1.10, 0.98, 0.86), vec3(1.04, 0.99, 0.95), uDawn), sf * (1.0 - up * 0.6)), uTwi * (1.0 - uOver) * uDay); }   // the far shade blue, the near one closer to its own colour
    float wall = 1.0 - up, hh = max(h, 0.0), pick = fract(seed * 17.7), nearK = 1.0 - smoothstep(180.0, 1100.0, length(p - uCamPos)), signs = hub * mix(1.0, 0.24, nearK);   // signs: up close signs and rooms, not a wash
    if (lampK > 0.0) {   // (by day no lamp burns: nothing of this is worked out)
    float reach = 6.0 + 18.0 * hub + 7.0 * h1(vec3(floor(p.xy / 70.0), 3.0));
    c += lampOf(p.xy) * wall * exp(-hh / reach) * (0.05 + 0.34 * dens + 0.55 * hub) * mix(1.0, quarter(p.xy), 0.7) * mix(1.0, 0.34 + 0.66 * hub, fromAbove()) * lampK * mix(0.62, 0.85, uWet) * mix(1.0, 0.18, 1.0 - smoothstep(180.0, 1100.0, length(p - uCamPos)));
    c += neonOf(fract(seed * 5.31)) * wall * signs * signs * exp(-max(hh - 5.0, 0.0) / (18.0 + 40.0 * pick)) * lampK * (pick > 0.35 ? 0.85 : 0.1) * (0.4 + 0.9 * h1(vec3(floor(hh / 7.0), seed, 8.0)));
    }
    hub = signs; emit *= mix(1.0, 0.34, nearK * (1.0 - uDay));
    c += lin(uZen + 0.05) * up * night * 0.35;                                              // roofs hold a little of the blue
    if (uSnow > 0.0) { float lie = smoothstep(0.35, 0.75, n.z) * (0.86 + 0.14 * vn2(p.xy / 2.7)) * snowLies(); c = mix(c, lin(vec3(0.93, 0.95, 1.0) * (uAmb * 0.92 + uSunCol * uSunK * 0.4)) + lampOf(p.xy) * ${ROOF_LAMP} * lampK * night + ${ROOF_SNOW}, lie * 0.94); }
  #ifdef WAYS
    if (uPaint > 0.004) { float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(c, mix(vec3(l), c, 0.60) * vec3(0.965, 1.0, 1.05), uPaint * smoothstep(0.25, 0.9, uDay) * (1.0 - 0.75 * uTwi)); }   // from the air by day the town is grey, white and a little blue, brown only here and there (measured on photographs from the air)
  #endif
    vec3 e = asLight(emit);
    float part = 1.0; if (night > 0.0) part = mix(1.0, quarter(p.xy), night * (1.0 - 0.8 * hub));
    float k = max(fromAbove() - uWay, asDisc()); if (k > 0.0) { k *= mix(0.72 - 0.25 * hub, 0.97, uDiveBall) * (1.0 - smoothstep(1.7, 6.5, max(11.0, 0.62 * top) * uFocal * uLens.z / length(p - uCamPos))); c = mix(c, min(c, vec3(0.03)), k); part *= 1.0 - k; }   // in the fall: a house of a few points gives up most of its light (on a way: smallAt)
    c += e * uLit.y * mix(1.5, 2.35, night) * part * drawK(DRAW_W);
  #ifdef WAYS
    if (uWay > 0.004) { float t = length(p - uCamPos), k = smallAt(t, max(11.0, 0.62 * top)); if (k > 0.004) c = mix(c, townTone(p.xy, t), 0.66 * k); }
  #endif
    return c;
  }
`;

export const RELIT_GROUND = `
  uniform sampler2D uMasks, uSoft, uWater, uPark, uGreen; uniform vec4 uBox, uGBox, uGreenAt[2]; uniform vec3 uGreenOf; uniform vec2 uHubs[5];
  /* on a way: what is green among the streets laid by rule (tokyo-streets.mjs greensMap), drawn as the parks are. uGreenAt: a square's corner and side (m), its first column; uGreenOf: metres a point, the map's columns and rows */
  #ifdef WAYS
  float greenAt(vec2 g){ if (uStreets > 0.004) for (int i = 0; i < 2; i++) { vec4 a = uGreenAt[i]; vec2 c = g - a.xy; if (min(c.x, c.y) > 0.0 && max(c.x, c.y) < a.z) return uStreets * texture2D(uGreen, (vec2(a.w, 0.0) + c / uGreenOf.x) / uGreenOf.yz).r; } return 0.0; }
  #else
  #define greenAt(g) 0.0
  #endif
  /* lamps as points: cells of so many pixels whatever the height, one size giving way to the next as the view comes down (cell, px: metres; k: the share that burns) */
  float lampsIn(vec2 g, float c, float px, float k){ vec2 i = floor(g / c), p = (fract(g / c) - 0.5 - (vec2(h2(i + 1.3), h2(i + 7.7)) - 0.5) * 0.84) * c / px; float b = h2(i + 9.9); return step(h2(i + 3.1), k) * (0.25 + 1.5 * b * b * b) * exp(-dot(p, p) * mix(1.1, 0.6, b)); }
  float lampsAt(vec2 g, float cell, float px, float k){ float l = log2(cell / 30.0), c = 30.0 * exp2(floor(l)); vec2 t = mat2(0.866, -0.5, 0.5, 0.866) * g + 311.0; return mix(lampsIn(g, c, px, k), lampsIn(g + 97.0, 2.0 * c, px, k), fract(l)) + mix(lampsIn(t, c, px, k * 0.7), lampsIn(t + 53.0, 2.0 * c, px, k * 0.7), fract(l)); }
  float softAt(vec2 g){ vec2 c = cityUV(g); return c.x < 0.0 || c.y < 0.0 || c.x > 1.0 || c.y > 1.0 ? 0.0 : builtOf(texture2D(uSoft, c)); }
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
    vec3 night = (vec3(0.96, 1.0, 0.97) * twN * 0.22 + vec3(1.0, 0.85, 0.64) * an * (0.012 + 0.135 * exp(-z / 9.0)) + vec3(0.9, 0.62, 0.32) * dk * 0.13 + mix(vec3(0.85, 1.0, 0.93), sevenAt((dot(h - M, X) + 399.0) / 798.0) * 6.0, uLampsK) * cbN * 0.04) * uWin.w;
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
    sky += glowOver(e0) * nightS;   // the glow over the city
    vec3 col, veil = vec3(0.0); float alpha = 1.0;
    float dm = diveMaskK(uCamPos.xy + rd.xy * (onGround ? t : max(-B / (2.0 * A), 0.0)));
    if (uDiveOpen > 0.0) dm *= mix(1.0, smoothstep(0.03, 0.22, builtOf(texture2D(uWide, clamp(cityUV(g), 0.0, 1.0)))), uDiveOpen);   // in the fall the plain lies under the city (tokyo-plain.mjs): here only as far as the blocks go
    if (onGround) {
      float park = max(max(inG > 0.5 ? texture2D(uPark, gu).r : 0.0, mk.a * inside), greenAt(g));
      vec2 cu = cityUV(g), inC = step(vec2(0.0), cu) * step(cu, vec2(1.0)); float inCity = inC.x * inC.y;
      float covr = builtOf(texture2D(uCov, cu)) * inCity, softr = builtOf(texture2D(uSoft, cu)) * inCity, wider = builtOf(texture2D(uWide, cu)) * inCity, built = smoothstep(0.01, 0.08, wider), past = 0.0, open = 0.0, nearRoad = 0.0, yard = 0.0, low = 0.0, lowLit = 0.0, major = mk.g * inside;
  #ifdef WAYS
      if (uWay > 0.004) {   // on a way: past the wards (tokyo-whole.mjs), and wide open ground among our own houses: most of it is planted, drawn as the parks are
        float away = beyondAt(g); nearRoad = roadNear(g); built = max(built, uWay - away);   // (within the wards the wide map, a point every 440 m, may find no house: by Yoyogi's park the old plain's tiles showed)
        low = uWay * uLow * (1.0 - step(-2800.0, g.x) * step(g.x, 7600.0) * step(g.y, -400.0)) * (1.0 - smoothstep(0.3, 0.6, park)) * step(6.0, sd);   // (not on the bay's made land, where few houses stand in life either)
        past = away * (1.0 - smoothstep(0.02, 0.2, softr)); open = uWay * (1.0 - uLow) * built * (1.0 - smoothstep(0.0, 0.10, softr)) * (1.0 - past) * (1.0 - (uStreets > 0.0 ? laidAt(g) : 0.0));
        if (open > 0.0) park = max(park, open * smoothstep(0.485, 0.515, vn2(g / 96.0 + 1.0) * 0.66 + vn2(g / 27.0) * 0.34 + 0.22 - 0.8 * softr) * step(4.0, sd));
        yard = uWay * (1.0 - uLow) * built * (1.0 - past) * (1.0 - covr) * (1.0 - (uStreets > 0.0 ? laidAt(g) : 0.0)) * (1.0 - smoothstep(0.26, 0.46, softr)) * (1.0 - smoothstep(0.62, 0.86, nearRoad)) * step(3.0, sd);   // where the houses stand loose: yards, car parks and school grounds, and trees between them
        if (yard > 0.0) park = max(park, yard * smoothstep(0.535, 0.575, vn2(g / 19.0 + 4.0) * 0.62 + vn2(g / 8.0 + 1.0) * 0.38 + 0.05));
      }
  #endif
      float n3 = vn2(g / 420.0 + 7.0), n2 = vn2(g / 23.0 + 3.0), hub = hubAt(g, 900.0);
      // ---- the ground's own colours (screen values; lit below, then taken as light)
      vec3 stone = vec3(0.64, 0.615, 0.575) * (0.92 + 0.12 * n3), asph = vec3(0.335, 0.34, 0.35) * (0.94 + 0.10 * n2);
      float laid = 0.0;
  #ifdef WAYS
      if (uStreets > 0.0) laid = laidAt(g); if (laid > 0.0) stone = mix(stone, vec3(0.516, 0.503, 0.482) * (0.92 + 0.10 * vn2(g * 1.7) * (1.0 - smoothstep(0.4, 1.5, pxm)) + 0.08 * vn2(g / 7.0)), laid);   // LAID: one even paving, for the streets to be drawn into (tokyo-streets.mjs)
      stone = mix(stone, vec3(0.52, 0.51, 0.48) * (0.92 + 0.12 * n3), uWay * (1.0 - laid));   // (between the places the paving is not what the eye stands before: the pale rim of every open ground had shone out of the city)
  #endif
      float street = smoothstep(0.08, 0.36, softr) * (1.0 - covr) * (1.0 - laid);
      vec3 land = mix(stone, asph, street * 0.9);
      /* near the eye the open ground is laid out (in Odaiba's own grid, turned 33 degrees): slabs with their joints, car parks with their
         bays and the cars in them, lawns. All of it fades into its mean before it is finer than a pixel */
      float nearG = (1.0 - smoothstep(1000.0, 2600.0, t)) * (1.0 - covr) * step(6.0, sd) * (1.0 - laid) * (1.0 - uWay * (1.0 - step(-1500.0, g.x) * step(g.y, -1200.0)));   // (on a way only there, on the bay's made land)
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
      hub *= mix(0.12, 1.0, smoothstep(250.0, 1500.0, t));
      if (built < 1.0) {   // the open plain past the wards' blocks
      vec2 rcell = floor(g / 14.0); float rh = h2(rcell + 0.37);
      vec3 roofT = rh < 0.42 ? vec3(0.52, 0.50, 0.47) : rh < 0.66 ? vec3(0.43, 0.45, 0.49) : rh < 0.82 ? vec3(0.49, 0.38, 0.32) : rh < 0.93 ? vec3(0.62, 0.60, 0.56) : vec3(0.33, 0.35, 0.37);
      float lane = max(step(0.80, fract(g.x / 66.0 + 0.4 * vn2(g / 310.0))), step(0.80, fract(g.y / 58.0 + 0.4 * vn2(g / 290.0 + 3.0))));
      vec3 plainC = mix(mix(roofT, vec3(0.34), lane * 0.85), vec3(0.455, 0.445, 0.43), smoothstep(5.0, 16.0, pxm));
      plainC *= (0.76 + 0.40 * vn2(g / 700.0 + 4.0)) * (0.90 + 0.18 * vn2(g / 170.0));
      plainC = mix(plainC, vec3(0.36, 0.43, 0.30), smoothstep(0.70, 0.8, vn2(g / 900.0 + 2.0)) * 0.6);
      land = mix(plainC, land, built);
      }
  #ifdef WAYS
      if (uWay > 0.004) {   // on a way: past the wards the ground between their blocks' echoes is as a street's; wide open ground among our own houses is gravel where it is not planted, not one pale floor
        if (past > 0.0) {
        vec3 between = mix(mix(stone, asph, 0.62) * (0.92 + 0.16 * vn2(g / 46.0)), vec3(0.37, 0.43, 0.29), smoothstep(0.66, 0.78, vn2(g / 240.0 + 2.0)) * 0.7);
        land = mix(land, between, past);
        }
        if (open > 0.0) land = mix(land, vec3(0.49, 0.48, 0.44) * (0.88 + 0.16 * n2 + 0.10 * vn2(g / 61.0)), open * (1.0 - nearG) * 0.85);
        if (yard > 0.01) {   // laid out in lots, turned from district to district; what is finer than a pixel is its mean
          float th = 0.35 * floor(4.0 * vn2(g / 900.0 + 5.0)); vec2 cs = vec2(cos(th), sin(th)), lq = vec2(dot(g, cs), dot(g, vec2(-cs.y, cs.x))) + 9.0 * vec2(vn2(g / 70.0), vn2(g / 70.0 + 7.0)), lc = floor(lq / vec2(43.0, 31.0)), lf = fract(lq / vec2(43.0, 31.0)) * vec2(43.0, 31.0); float lh = h2(lc + 2.9), le = min(min(lf.x, 43.0 - lf.x), min(lf.y, 31.0 - lf.y));
          vec3 lot = lh < 0.46 ? vec3(0.365, 0.37, 0.38) : lh < 0.74 ? vec3(0.45, 0.445, 0.435) : lh < 0.86 ? vec3(0.53, 0.50, 0.43) : vec3(0.40, 0.43, 0.32); lot *= 1.0 - 0.24 * (1.0 - smoothstep(0.6, 0.6 + max(1.4, pxm), le));
          land = mix(land, mix(lot, vec3(0.42, 0.42, 0.405), smoothstep(9.0, 24.0, pxm)) * (0.94 + 0.10 * n2), yard * (1.0 - nearG) * 0.85);
        }
      }
  #endif
      if (low > 0.004) { land = mix(land, lowTown(g, rd, lowLit), low); lowLit *= low; }
      float parkK = smoothstep(0.3, 0.75, park) * (1.0 - covr);
      float treeK = 1.0, lit = 0.0, woods = 0.0;
      if (parkK > 0.01) {
        float wood = vn2(g / 70.0 + 2.3) * 0.65 + vn2(g / 22.0 + 5.1) * 0.35; wood = mix(smoothstep(0.30, 0.44, wood), smoothstep(0.19, 0.27, wood), uWay);   // on a way: one closed canopy with a few clearings, as the woods of Meiji and of the palace are from the air
        vec3 lawn = mix(vec3(0.58, 0.64, 0.35), vec3(0.52, 0.60, 0.32), vn2(g / 9.0)); lawn = mix(lawn, mix(vec3(0.505, 0.475, 0.345), vec3(0.415, 0.465, 0.29), smoothstep(0.25, 0.9, uSeason.z)) * (0.92 + 0.14 * vn2(g / 9.0)), uWay);   // (from the air the meadows had glared out of the woods; in winter they are straw)
        float nearT = 1.0 - smoothstep(2.5, 6.5, pxm);
        // the far mean: the canopy's clumps still grained at the crowns' scale, lit and shaded by the Sun's side
        float clump = vn2(g / 8.0) * 0.6 + vn2(g / 3.7 + 1.3) * 0.4;
        float clumpL = mix(1.0, clamp(1.0 + 2.4 * (vn2(g / 8.0) - vn2(g / 8.0 - normalize(uSun.xy + vec2(1e-5, 0.0)) * 0.35)), 0.55, 1.4), uSunK * (1.0 - uOver));   // lit on the Sun's side of each clump
        vec3 canopy = mix(vec3(0.19, 0.29, 0.21), vec3(0.205, 0.262, 0.205), uWay), green = mix(lawn, canopy * mix(0.7, 1.15, clump) * clumpL, wood * 0.92);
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
          vec3 crownC = mix(mix(vec3(0.18, 0.29, 0.21), vec3(0.25, 0.34, 0.19), hue), mix(vec3(0.185, 0.25, 0.195), vec3(0.245, 0.30, 0.20), hue), uWay);
          float lam = clamp(dot(nT, uSun), 0.0, 1.0);
          float shadeC = mix(mix(0.55, 1.35, lam) , 0.7 + 0.4 * nT.z, clamp(uOver + 1.0 - uSunK, 0.0, 1.0));
          float gap = wood * (1.0 - inC);   // between crowns in the woods: their shade
          vec3 nearC = mix(lawn, crownC, max(inC, wood * 0.9));
          green = mix(green, nearC, nearT);
          shT = mix(1.0, mix(1.0, shadeC, inC) * (1.0 - 0.55 * gap), nearT);
        }
        if (uBlossom + uSeason.x + uSeason.y + 1.0 - uSeason.z > 0.0) {   // the trees that shed their leaves, in stands; the cherries among them
          float its = vn2(g / 11.0 + 1.0), tone = mix(0.78, 1.14, clump);
          green = crownBy(green, wood * smoothstep(mix(0.50, 0.63, uWay), mix(0.58, 0.72, uWay), vn2(g / 70.0 + 9.0) * 0.68 + vn2(g / 8.0 + 2.0) * 0.32) * mix(1.0, 0.8, uWay), smoothstep(0.42, 0.58, vn2(g / 37.0 + 3.0) * 0.5 + vn2(g / 9.0 + 6.0) * 0.5), its, tone);
          green = mix(green, vec3(0.90, 0.66, 0.73) * mix(0.82, 1.12, clump), itsTurn(uBlossom, its) * wood * smoothstep(0.44, 0.60, vn2(g / 88.0 + 4.0)));
        }
        land = mix(land, green, parkK); woods = wood * parkK;
        treeK = mix(1.0, shT, parkK); if (uWay > 0.004) treeK *= mix(1.0, 0.80 + 0.32 * clump, uWay * woods * (1.0 - nearT));   // (its grain, as far as it is seen)
  #ifdef WAYS
        if (uWay > 0.004) {   // on a way: paths that wind through it, as wide as they are or the share of the pixel they fill. (At the rim of a green plot the neighbour that fwidth asks for is not worked out: there a pixel's shade is the chip's own)
          float n1 = vn2(g / 310.0 + 3.0) * 0.88 + vn2(g / 105.0) * 0.12 - 0.5, n2p = vn2(mat2(0.78, 0.63, -0.63, 0.78) * g / 270.0 + 11.0) * 0.88 + vn2(g / 90.0 + 5.0) * 0.12 - 0.5, h = 1.7 / pxm, d1 = abs(n1) / max(fwidth(n1), 1e-6), d2 = abs(n2p) / max(fwidth(n2p), 1e-6), hw = max(h, 0.5);
          float path = max(1.0 - smoothstep(hw - 0.5, hw + 0.5, d1), 1.0 - smoothstep(hw - 0.5, hw + 0.5, d2)) * min(1.0, 2.0 * h) * mix(1.0, 0.45, wood) * parkK * uWay; land = mix(land, vec3(0.60, 0.565, 0.50), path); treeK = mix(treeK, 1.0, path);
          float off = min(d1, d2) * pxm, wide = max(5.0, 0.8 * pxm); lit = parkK * uWay * (1.0 - 0.85 * wood) * exp(-off * off / (wide * wide)) * smoothstep(0.52, 0.74, vn2(g / 15.0 + 2.0));   // (by night a string of lamps along each; none in the woods)
        }
  #endif
      }
      {   // the beach of Odaiba's inner bay (tokyo-near.mjs BEACH): dry sand, wet sand along the water, a line of foam
        vec2 gb = mat2(0.8387, -0.5446, 0.5446, 0.8387) * g;
        float bk = smoothstep(BEACH.x, BEACH.x + 30.0, gb.x) * (1.0 - smoothstep(BEACH.y - 30.0, BEACH.y, gb.x)) * step(BEACH.z, gb.y) * step(gb.y, BEACH.w) * step(0.0, sd);
        if (bk > 0.0) {
        bk *= 1.0 - smoothstep(10.0, 13.0, sd + 5.0 * vn2(g / 26.0) - 2.5);
        vec3 sand = mix(vec3(0.62, 0.54, 0.42), vec3(0.86, 0.79, 0.65), smoothstep(2.0, 5.5, sd + 2.0 * vn2(g / 11.0))) * (0.93 + 0.12 * vn2(g / 3.0)); sand = mix(sand, vec3(0.95), 1.0 - smoothstep(0.4, 0.4 + max(1.2, pxm), sd));
        land = mix(land, sand, bk); treeK = mix(treeK, 1.0, bk);
        }
      }
      float quay = clamp(sd / pxm + 0.5, 0.0, 1.0) - clamp((sd - 3.0) / pxm + 0.5, 0.0, 1.0);   // three metres of stone, by the share of the pixel it fills: thinner than a pixel it had broken into dashes
      float bank = 0.0;
  #ifdef WAYS
      if (quay > 0.0) bank = uWay * smoothstep(0.05, 0.4, texture2D(uPark, clamp(gu + vec2(12.0, 0.0) / (uGBox.zw - uGBox.xy), 0.0, 1.0)).r + texture2D(uPark, clamp(gu - vec2(12.0, 0.0) / (uGBox.zw - uGBox.xy), 0.0, 1.0)).r + park);   // on a way, round a park's ponds and the moat: grey stone in the shade of the trees, not a white pen's line
  #endif
      land = mix(land, mix(vec3(0.74, 0.72, 0.69), vec3(0.43, 0.435, 0.39), bank), quay * mix(0.8, 0.7, bank));
      // ---- the day's light
      /* the town painted on the ground (low) is roofs: its shadow and its share of the sky are those at a roof's height, not the street's. At the street's, the houses that the map of heights knows and nobody draws yet lay on it as dark stains: so only what stands 25 m over them throws one */
      float sh = sunShadow(vec3(g, 0.5 + 34.0 * low)) * cloudShade(g), openG = mix(1.0, groundOpen(g), mix(0.35, 1.0, smoothstep(260.0, 1500.0, t)) * (1.0 - 0.75 * low)), footG = 1.0 - 0.45 * smoothstep(0.04, 0.5, covr) * built * (1.0 - low);
      vec3 lightD = uAmb * 0.66 * openG * footG + uSunCol * uSunK * (max(uSun.z, 0.0) * 1.12 + 0.10) * sh;
      lightD *= 1.0 + 1.1 * uTwi * parkK * (1.0 - uOver);   // the golden hour's sky reaches the crowns: the islands are dark green, not holes
      col = lin(land * lightD * treeK);
      if (uRoofK > 0.004) col = flatRoofs(col, g, covr, n2);
      if (past * uRoofK > 0.004 && water < 0.5) col = flatRoofs(col, g, past * (1.0 - parkK) * mix(step(0.52, h2(floor(g / 14.0) + 1.3)), 0.47, smoothstep(5.0, 12.0, pxm)), n2);   // past the wards the small roofs lie there too, further off than the houses are drawn
      float town = uWay > 0.004 ? smallAt(t, 11.0) * (1.0 - parkK) * (1.0 - water) * max(max(past, low), smoothstep(0.02, 0.14, softr)) : 0.0;
      if (uSnow > 0.0) {   // it lies on the open ground, thinner on the streets that are driven, over the parks as over crowns
        float lie = (1.0 - water) * mix(0.94, 0.42, smoothstep(0.10, 0.35, softr) * (1.0 - covr)) * mix(1.0, 0.55, smoothstep(0.2, 0.6, major)) * snowLies() * (1.0 - 0.85 * asDisc());
        col = mix(col, lin(vec3(0.90, 0.93, 1.0) * (uAmb * 0.86 + uSunCol * uSunK * 0.35)) * mix(1.0, 0.72 + 0.4 * vn2(g / 5.0), park) * mix(1.0, 0.42 + 0.55 * treeK, uWay * parkK) + snowNight(), lie * mix(1.0, mix(0.80, 0.34 + 0.40 * smoothstep(0.35, 0.75, vn2(g / 6.0 + 1.0)), woods), uWay * parkK));   // (on a way the crowns still stand out of it: a wood in snow is white on dark, not a white field)
      }
      // ---- the city's own light
      float lampK = uWin.w, nG = 1.0 - smoothstep(0.35, 0.7, uDay), far = length(g - uCamPos.xy) / 1000.0;
      float glowN = max(softr, past * 0.40), glowW = max(wider, past * 0.40), onStreet = max((1.0 - covr) * smoothstep(0.03, 0.22, softr) * built, past * 0.62) * (1.0 - water) * (1.0 - 0.9 * park);   // (past the wards the lamps burn as among our own houses)
      if (lampK > 0.0 || nightS > 0.0) {   // (by day none of it burns, and none of it is worked out)
      vec3 lampC = lampOf(g);
      // lamps along the streets: pools near, their mean far
      vec2 pa = mat2(0.9563, 0.2924, -0.2924, 0.9563) * g, ca = floor(pa / 32.0), da = pa - (ca + 0.5) * 32.0 - (vec2(h2(ca + 1.7), h2(ca + 6.1)) - 0.5) * 8.0;
      float road = uWay * smoothstep(0.35, 0.95, nearRoad), plan = planOf(road, hub), spot = mix(52.0, 20.0, fromAbove());   // (from the air a lamp is a point, not a pool)
      float ka = step(h2(ca + 9.3), 0.8) * mix(0.35, 1.0, h2(ca + 5.5)), poolN = ka * exp(-dot(da, da) / spot) * 1.9, pool = mix(poolN, 0.20 * spot / 52.0, smoothstep(4.0, 13.0, pxm));
      float glowS = onStreet * ((0.10 + 0.42 * glowN) * plan + pool * mix(0.30, 1.0, smoothstep(300.0, 1700.0, t)) * mix(1.0, 0.45 + 0.75 * road, fromAbove())) * mix(1.0, quarter(g), 0.75) * (1.0 + 1.1 * major) * mix(0.55, 1.0, smoothstep(300.0, 1700.0, t));
  #ifdef WAYS
      if (laid * uWay > 0.004) glowS = mix(glowS, max(glowS * 0.6, 0.58 * poolsAt(g) * (1.0 - covr) * (1.0 - water) * (1.0 - parkK)), laid * uWay);
  #endif
      float disc = asDisc();   // its lamps are points then, as that land's are, and no glow. (Steep ones: a lamp's soft skirt is teal in the film, and all of them together a blue round)
      col += lampC * glowS * 0.52 * (1.0 - disc) * lampK * kS;
      if (disc > 0.004) { float pts = lampsAt(g, pxm * 4.5 * uDpr, pxm * 0.8 * uDpr, 0.55 * smoothstep(0.03, 0.26, max(softr, covr))); col += vec3(1.0, 0.60, 0.28) * mix(0.28, 0.85, min(pts, 1.0)) * smoothstep(0.10, 0.34, pts) * disc * (1.0 - water) * (1.0 - park) * lampK * kS; }
      if (low > 0.004) col += (lampC * 0.30 + vec3(0.10, 0.075, 0.045)) * lowLit * (0.5 + 1.1 * road) * lampK * kS;
      /* the parks and the islands by night: the city's glow on the crowns, a lamp here and there along the paths */
      if (park > 0.05 && nightS > 0.01) {
        vec2 pc = floor(g / 46.0), pf = g - (pc + 0.5) * 46.0 - (vec2(h2(pc + 2.3), h2(pc + 7.9)) - 0.5) * 24.0; float pr = max(5.0, pxm * 0.8);
        float crowns_ = 0.45 + 1.1 * mix(vn2(g / 8.0), 0.75 * treeK - 0.12, uWay * parkK);   // (on a way one comes near enough to see crowns)
        /* on a way and in a fall by the amber night a wood is nearly black, as it is in photographs from the air, and what light is left on it is its crowns': with the glow it has for one who stands it was as light as the water, the film made
           one teal of both, and the woods of the palace and of Meiji lay there like lakes */
        crowns_ = mix(crowns_, 0.08 + 0.42 * max(treeK - 0.45, 0.0), fromAbove() * uAmber * woods * (1.0 - snowLies()));
        col += park * nightS * uCityGlow * vec3(0.0085, 0.0118, 0.0125) * crowns_;
        col += lit * vec3(1.0, 0.74, 0.46) * 0.42 * lampK * kS;
        col += (1.0 - uWay) * park * vec3(1.0, 0.70, 0.40) * step(h2(pc + 4.4), 0.42) * (exp(-dot(pf, pf) / (pr * pr)) * (5.0 / pr) * (5.0 / pr) * 0.55 + 0.05 * exp(-dot(pf, pf) / mix(260.0, 95.0, uWay))) * lampK * kS;
      }
      col += neonOf(h2(floor(g / vec2(46.0, 30.0)) + 3.1)) * onStreet * hub * hub * mix(0.60, 0.26, fromAbove()) * lampK * kS;
      // the blocks' rooms seen from far: light, not screen values, so the far wards keep glowing
      float share = 0.5 * (uWin.x + uWin.y);
      col += vec3(1.0, 0.56, 0.24) * (glowN * 0.5 + glowW * 0.22) * share * 0.16 * (1.0 + 2.2 * hub) * mix(1.0, 0.8 * plan, fromAbove()) * (1.0 - disc) * lampK * kS * (1.0 - water) * (1.0 - park) * nG;   // (on a way the rooms are the houses' own)
      // the plain beyond the wards: a scatter of points, denser along its own centres; far, their mean
      float plain = (vn2(g / 4200.0) * 0.6 + vn2(g / 1500.0 + 5.0) * 0.4) * (1.0 - smoothstep(55.0, 110.0, far)), dens = clamp(plain * 0.95 + major * 0.8, 0.0, 1.0) * (1.0 - water) * (1.0 - park) * (1.0 - built);
      float rad = max(4.0, pxm * 0.75); vec2 ga = mat2(0.8253, 0.5646, -0.5646, 0.8253) * g, cb = floor(ga / 52.0), fb = ga - (cb + 0.5) * 52.0 - (vec2(h2(cb + 7.1), h2(cb + 3.3)) - 0.5) * 26.0;
      float pt = step(h2(cb), dens * 0.62) * mix(0.4, 1.3, h2(cb + 4.4)) * exp(-dot(fb, fb) / (rad * rad)) * (4.0 / rad) * (4.0 / rad);
      col += mix(lampC, vec3(0.75, 0.86, 1.0), step(0.8, h2(cb + 1.9))) * mix(pt * 2.4, dens * mix(0.085, 0.018, uDiveBall), smoothstep(9.0, 26.0, pxm)) * lampK * kW;
      vec2 lq = floor(g / 26.0), fq = g - (lq + 0.5) * 26.0; float qk = step(0.0, sd) * (1.0 - smoothstep(4.0, 9.0, sd)) * built, qr = max(2.6, pxm * 0.7);
      col += lampC * qk * mix(exp(-dot(fq, fq) / (qr * qr)) * (2.6 / qr) * (2.6 / qr) * 2.2, 0.10, smoothstep(7.0, 22.0, pxm)) * lampK * kS;
      }
      if (town > 0.004) col = mix(col, townTone(g, t), 0.66 * town);   // the ground between houses that are too small to be told apart: the same tone as theirs
      // wet streets: a mirror for the lamps and the signs
      if (uWet > 0.01) {
        float strk = 0.25 + 0.95 * vn2(vec2(dot(g, side) / 5.0, dot(g, fw2) / 220.0)), rs = softAt(g + fw2 * 40.0) * 0.5 + softAt(g + fw2 * 120.0) * 0.4 + softAt(g + fw2 * 260.0) * 0.25;
        vec3 rc = mix(lampOf(g + fw2 * 90.0), neonOf(h2(floor(g / vec2(80.0, 60.0)) + 5.0)), 0.30 + 0.6 * hub);
        col = mix(col, col * 0.62 + seen * (0.05 + 0.95 * pow(clamp(1.0 + rd.z, 0.0, 1.0), 5.0)) * 0.7, uWet * (1.0 - water) * (1.0 - uWay * max(parkK, 0.75 * smoothstep(1500.0, 5000.0, t))));   // (on a way: no mirror where a wood stands, and hardly any where the streets are too far to be seen: the parks had lain there like lakes)
        col += rc * rs * strk * onStreet * 0.85 * (1.0 - uFall * uAmber) * uWet * lampK * kS;   // (from high above no street mirrors a lamp to the eye: in a fall by night all of them together were one brown round)
      }
      // ---- the water
      if (water > 0.002) {
        float fr = 0.03 + 0.97 * pow(clamp(1.0 - dot(-rd, nrm), 0.0, 1.0), 4.0), bank = smoothstep(0.5, 18.0, -sd);
        vec3 deep = lin(mix(vec3(0.05, 0.13, 0.17), vec3(0.09, 0.22, 0.27), smoothstep(-70.0, -14.0, sd)) * (uAmb * 0.8 + uSunCol * uSunK * max(uSun.z, 0.0) * 0.6 * sh));
        // three ripples high and low: a light on the bank is drawn out toward the eye
        vec3 mir = vec3(0.0); vec3 skyR = seen + mix(vec3(0.10, 0.04, 0.036) * 0.5, vec3(0.006, 0.020, 0.024), uAmber) * nightS * uCityGlow;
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
        if (uMoonL.w > 0.003) wc += moonRoad(rfF, g, pxm, tt) * bank;
        col = mix(col, wc, water);
      }
      /* past the wards' blocks the plain is bare in the data, not in life: rows of roofs in the haze, and more of the haze (along a low
         look only: from high above, in the fall, it had lain over whole districts) */
      float bare = bareLand(g, t) * (1.0 - water) * (1.0 - park);
      if (bare > 0.01) { float th = atan(rd.x, rd.y), lt = log(t); col *= mix(1.0, 0.80 + 0.44 * vn2(vec2(th * 620.0, lt * 150.0)) * (0.6 + 0.8 * vn2(vec2(th * 90.0, lt * 26.0))), bare * uDay); }
      /* that haze has the sky's own colour just over the horizon: in the air's blue the plain behind Shinjuku read as a sea with islands of houses */
      float mistK = bare * max(uDay, uTwi); vec3 mist = mistOf(rd, bare);
  #ifdef WAYS
      float yon = uWay * smoothstep(7000.0, 14000.0, t) * (1.0 - water); if (yon > 0.004) { float th = atan(rd.x, rd.y), lt = log(t); col *= mix(1.0, 0.62 + 0.76 * vn2(vec2(th * 520.0, lt * 120.0)) * (0.55 + 0.9 * vn2(vec2(th * 75.0, lt * 21.0))), yon); }   // out where the last houses end the plain has their grain
  #endif
      col = mix(mix(col, airTo(rd, t), airK(t, 0.0)), mist, bare * mix(0.35, 0.86, max(uDay, uTwi)));
      { float open = (1.0 - smoothstep(0.0, 4.0e-6, uBendK)) * (1.0 - uDiveBall) * (1.0 - uWay); if (open > 0.0) col = mix(col, sky, open * smoothstep(3600.0, 11500.0, t) * mix(0.97, mix(0.62, 0.98, smoothstep(9000.0, 26000.0, t)), nightS)); }   // on ground that is not bent the plain runs on to the true horizon: out there it takes the sky's own colour (the haze's blue had read as a strip of sea)
      float hz = 1.0 - smoothstep(0.0, 0.30, graze);
      col = mix(col, mix(mix(airTo(rd, t), sky, (1.0 - uWay) * mix(0.5, 1.0, nightS * (1.0 - smoothstep(0.0, 4.0e-6, uBendK)) * (1.0 - uDiveBall))), mist, mistK), hz * hz * 0.85);
    } else {
      col = sky;
      alpha = mix(1.0 - 0.80 * smoothstep(0.03, 0.30, e0), 1.0, max(max(uDay, uOver), smoothstep(0.06, 0.34, uTwi)));   // the stars come through the clear night
      veil = lin(gCloudCol) * gCloudCv * uCloudA * (1.0 - alpha) * 0.7;
      if (uMoonL.w > 0.003) { float gw, open = 1.0 - 0.9 * clamp(gCloudCv * uCloudA * 1.3, 0.0, 1.0); vec4 mo = moonAt(vec3(rd.xy, rd.z - uDipZ), gw); col = mix(col, vec3(0.010, 0.011, 0.014), uAmber * mo.a); mo.a *= open * uMoonL.w; veil += uMoonC * gw * uMoonL.w * mix(1.6, 1.0, open) * (1.0 - mo.a); col = mix(col, col * 0.9 + mo.rgb, mo.a); alpha = max(alpha, mo.a); }   // the Moon, the clouds before it (tokyo-moon.mjs)
    }
    // the planet's edge: a line of air, not a white rule
    float rimGlow = exp(-hmin / 420.0), limbK = mix(0.35, 1.0, smoothstep(0.0, 4.0e-6, uBendK)) * mix(0.35, 0.8, uDay) * (1.0 - 0.6 * uOver);
    vec3 limbC = mix(airC(rd), lin(uLimb), 0.4) * rimGlow * limbK * 0.5;
    if (!onGround) { col += limbC; alpha = max(alpha, min(1.0, rimGlow * limbK)); } else col += limbC * (1.0 - smoothstep(0.0, 0.08, graze)) * 0.5;
    if (uDiveBall > 0.0) col = mix(col, lin(diveBall(pow(max(col, 0.0), vec3(0.4545)), q)), uDiveBall);
    gl_FragColor = vec4((col * alpha + veil) * dm * mix(1.0, dm, nightS), dm * alpha);   // in the fall, by night, the city's lights go out toward its disc's edge: no lit round on the dark map
  }`;

export const RELIT_ROAD = `
  varying float vK, vT, vEdge, vHalf, vAl, vW, vTo, vNear, vPx, vDeck, vHigh; varying vec2 vG;
  /* lamps along a line on a way: every step metres one, along: metres from the nearest, off: metres from their row; wide: how far each shines; pxm: a pixel's metres. Finer than the picture shows them: their mean */
  #ifdef WAYS
  float rowOf(float along, float off, float wide, float gap, float pxm){ float w = max(wide, 0.75 * pxm), k = (wide / w) * (wide / w); return mix(exp(-(along * along + off * off) / (w * w)) * k, 1.6 * wide / gap * exp(-off * off / (w * w)) * wide / w, smoothstep(0.35 * gap, 0.7 * gap, pxm)); }
  #else
  #define rowOf(along, off, wide, gap, pxm) 0.0
  #endif
  float flowOf(float a, float fa){ float n = vn2(vec2(a, vW)); return mix(0.18 + 1.5 * smoothstep(0.42, 0.86, n), 0.62, smoothstep(0.35, 1.1, fa)); }
  void main(){
    float m = drawK(DRAW_S), e = 1.0 - smoothstep(vHalf - 0.5 * uDpr, vHalf + 0.5 * uDpr, abs(vEdge));
    float base = vK * e * m; if (base < 0.002 || length(vG - uOwn.xy) < uOwn.z) discard;
    float rail = step(vW, 5.5), big = step(8.0, vW), left = smoothstep(-0.35, 0.35, vEdge / max(vHalf, 1e-3)), come = smoothstep(-0.28, 0.28, vTo);
    float v = mix(120.0, 230.0, big), fa = fwidth(vAl / 60.0), tt = uStill > 0.5 ? 0.0 : uClock;
    vec3 white = vec3(1.0, 0.80, 0.55) * 1.35, red = vec3(1.0, 0.055, 0.015) * 1.15;
    vec3 stream = mix(mix(white, red, come) * flowOf((vAl + tt * v) / 60.0 + 37.0, fa), mix(red, white, come) * flowOf((vAl - tt * v) / 60.0, fa), left) * uTraffic * (1.0 - rail);
    vec3 night = (stream + vec3(1.0, 0.50, 0.18) * mix(0.55, 0.03, rail)) * mix(2.1, 2.3, big) * uWin.w * mix(1.0, 0.13, vDeck);   // on a deck over the water the lamps stand one by one (tokyo-landmarks.mjs), and the cars drive: the road itself is dark, or they drown in one band
    vec3 asph = lin(vec3(0.30, 0.305, 0.315) * (uAmb * 0.66 + uSunCol * uSunK * max(uSun.z, 0.0) * 1.1));
    float kD = min(1.0, base * mix(3.2, 1.2, rail)) * (1.0 - 0.7 * uWin.w), k = 1.0 - airK(vT, 10.0);
    vec3 d = vec3(0.0, 0.0, 0.0) + airC(uCamF) * (1.0 - k) + asph * k;
  #ifdef WAYS
    if (vNear > 0.01 && rail > 0.5) {   // on a way: a railway's own bed, two tracks on it between low walls
      float x = abs(vEdge) / max(vPx, 1e-4), a = 0.6 / max(vPx, 1e-4) * uDpr, track = smoothstep(-a, a, 1.25 - abs(x - 1.9)), wall = smoothstep(-a, a, x - 5.7); vec3 light = uAmb * 0.62 + uSunCol * uSunK * (max(uSun.z, 0.0) * 1.05 + 0.06);
      float m1 = uDpr / max(vPx, 1e-4), at = (fract(vAl / 48.0) - 0.5) * 48.0, mast = min(1.0, 0.55 / m1) * (1.0 - smoothstep(0.28, 0.28 + m1, abs((fract(vAl / 48.0 + 0.5) - 0.5) * 48.0))) * step(x, 5.6);   // the masts that carry the wires, across both tracks
      vec3 bed = lin(mix(mix(mix(vec3(0.42, 0.395, 0.37), vec3(0.315, 0.295, 0.285), track), vec3(0.58, 0.57, 0.55), wall), vec3(0.62, 0.63, 0.63), mast * 0.7) * light)
        + (vec3(0.80, 0.88, 1.0) * (0.010 + 0.42 * rowOf(at, x - 5.0, 1.9, 48.0, m1)) + vec3(1.0, 0.62, 0.30) * 0.010 * wall) * uWin.w; float kN = e * vNear * m; gl_FragColor = vec4(night * base * k * (1.0 - vNear) + mix(d, throughAir(bed, vec3(vG, 10.0), vT), vNear) * max(kD * (1.0 - vNear), kN), max(kD * (1.0 - vNear), kN)); return;
    }
  #endif
    if (vNear > 0.01) {   // near the eye: the road's own surface, its edge lines, the lanes' dashes, the line down the middle
      float px = vEdge, hm = vHalf, lw = max(0.10 * vPx, 0.42 * uDpr), dim = min(1.0, 0.10 * vPx / (0.42 * uDpr)) * 0.85, L = 0.0;
      float edge = abs(abs(px) - hm * 0.93), lane = min(abs(abs(px) - hm * 0.47), abs(abs(px) - hm * 0.70)), mid = abs(px);
      L = max(1.0 - smoothstep(lw - 0.5 * uDpr, lw + 0.5 * uDpr, edge), 1.0 - smoothstep(lw * 1.5 - 0.5 * uDpr, lw * 1.5 + 0.5 * uDpr, mid));
      float ds = abs(fract(vAl / 12.0) - 0.5), dw = fwidth(vAl / 12.0); L = max(L, (1.0 - smoothstep(lw - 0.5 * uDpr, lw + 0.5 * uDpr, lane)) * (1.0 - smoothstep(0.24 - dw, 0.24 + dw, ds)));
      float up = vHigh * uWay, m1 = uDpr / max(vPx, 1e-4), in1 = (hm - abs(px)) / max(vPx, 1e-4), rail2 = up * (1.0 - smoothstep(1.0 - 0.5 * m1, 1.0 + 0.5 * m1, in1));   // on a way: an expressway's deck, paler than the streets, between low walls
      vec3 light = uAmb * 0.62 + uSunCol * uSunK * (max(uSun.z, 0.0) * 1.05 + 0.06), tar = lin(mix(mix(vec3(0.30, 0.305, 0.315), vec3(0.405, 0.405, 0.41), up), vec3(0.70, 0.69, 0.665), rail2) * light), paint = lin(vec3(0.90, 0.90, 0.86) * light);
      float g1 = mix(34.0, 42.0, vHigh), row = rowOf((fract(vAl / g1 + 0.25 * step(0.0, px)) - 0.5) * g1, in1 - 1.2, 6.5, g1, m1);   // and by night its lamps, and every main road's, along both edges
      float kN = e * vNear * m; vec3 dn = mix(d, mix(tar, paint, L * dim * (1.0 - rail2)) + vec3(1.0, 0.62, 0.30) * (mix(0.030, 0.008, vDeck) + uWay * (0.030 + 0.62 * row)) * uWin.w, vNear);
      gl_FragColor = vec4(night * base * k * mix(1.0, 0.55, vNear) + dn * max(kD, kN), max(kD, kN)); return;
    }
    gl_FragColor = vec4(night * base * k + d * kD, kD);
  }`;
