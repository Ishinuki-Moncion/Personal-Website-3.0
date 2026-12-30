import { EARTH, shownGL } from './look.mjs?v=4';
import { CONTOURS, METAL, c } from './japan-hand-kit.mjs?v=1';

export const STRENGTH = {
  b1: { haze: 0.35, teal: 0.20, gloss: 0.40, gilt: 0.0, key: 1.08, line: 1.0, grain: 0.008, wave: 0, sky: 0.80 },
  b2: { haze: 0.95, teal: 0.75, gloss: 1.0, gilt: 1.0, key: 0.92, line: 0.92, grain: 0.014, wave: 1, sky: 1.0 },
  b3: { haze: 1.90, teal: 1.45, gloss: 1.70, gilt: 0.45, key: 0.62, line: 0.62, grain: 0.024, wave: 0, sky: 0.55 },
};
export const HOURS = { day: { ...STRENGTH.b1, sky: 1.0, wave: STRENGTH.b2.wave, teal: STRENGTH.b2.teal }, dark: { ...STRENGTH.b3, haze: 1.65, teal: 1.25, gilt: 1.0, key: 0.80, line: 0.80, grain: 0.018, wave: 0.8 }, tone: 1,
  scales: { light: [15.0, 22.0, 5.4], glint: 6.0, top: 0.55, deep: 0.36, wide: 0.45, hush: [0.64, 0.54] } };
export const AVERAGE = { one: 0.145, three: w => 0.76 * w + 0.05 };
export const CALM = 24;
const f = v => (Number.isInteger(v) ? `${v}.0` : String(+v.toFixed(6)));

const KEYS = { HAZE: 'haze', TEAL: 'teal', GLOSS: 'gloss', GILT: 'gilt', KEY: 'key', LINE: 'line', GRAIN: 'grain', WAVE: 'wave', SKY: 'sky' };
export const noirGlsl = (s, earth = false) => METAL + CONTOURS + `
  uniform sampler2D uGlowW;   // the world's night lights with their smaller sizes: the towns' light, spread
  ${s.day ? `float ${Object.keys(KEYS).join(', ')};   // set by the hour, in handAt
  void byTheHour(float day){ ${Object.entries(KEYS).map(([k, v]) => `${k} = mix(${f(s.dark[v])}, ${f(s.day[v])}, day);`).join(' ')} }` : `const float ${Object.entries(KEYS).map(([k, v]) => `${k} = ${f(v === 'wave' && earth ? 0 : s[v])}`).join(', ')};`}
  const float TONE = ${f(s.tone ?? 0)}, wide_ = ${earth ? '1.0' : '0.0'};   // TONE: how far the shore's gold goes to the towns' orange; wide_: 1 at the Earth
  float hair(float d, float w){ float aa = 0.55 / (uDpr * uK); return 1.0 - ss(w - aa, w + aa, abs(d)); }
  float glowLL(vec2 ll, float lod){ float v = textureLod(uGlowW, vec2((ll.x + 180.0) / 360.0, (90.0 - ll.y) / 180.0), lod).r; return v * v; }
  float lampLL(vec2 ll){ vec2 q = vec2((ll.x - 122.0) / 24.0, (46.0 - ll.y) / 22.0); float v = q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0 ? textureLod(uLightsJ, q, 0.0).r : textureLod(uGlowW, vec2((ll.x + 180.0) / 360.0, (90.0 - ll.y) / 180.0), 0.0).r; return v * v; }
  /** Map px a degree in the middle of the view, at the level's own height: what lies on the ground is laid out by it, and so it turns with the ground. */
  float perDeg(){ return uLens.z / (uDpr * uK) * mix(0.09804, 0.01969, wide_); }
  /** The scales, wrapped on the ground: how far to the nearest line, map px. */
  float wavesAt(vec2 p, float s){ float row = floor(p.y / (s * 0.5)); for (int j = -2; j < 2; j++) { float n = row + float(j), x = fract(p.x / s - 0.5 * mod(n, 2.0) + 0.5) - 0.5, d = length(vec2(x * s, p.y - n * s * 0.5)); if (d < s * 0.5) return min(min(abs(d - s * 0.475), abs(d - s * 0.335)), abs(d - s * 0.195)); } return 9.0; }
  ${s.scales ? `/** THE SCALES, smoothed by the pixel they fall on (q: map px to a pixel), so that they are lines on every screen: toward the ring, and on a phone, where three arcs are finer than the pixels, the outer arc alone, and at
      last its average. x: how much of a line lies here; y: the average of the lines there; z: how far the outer arc stands alone. */
  vec3 scalesAt(vec2 p, float q, float r){
    float s = 17.0, row = floor(p.y / (s * 0.5)); vec2 a = vec2(9.0);
    for (int j = -2; j < 2; j++) { float n = row + float(j), x = fract(p.x / s - 0.5 * mod(n, 2.0) + 0.5) - 0.5, d = length(vec2(x * s, p.y - n * s * 0.5)); if (d < s * 0.5) { a = vec2(min(min(abs(d - s * 0.475), abs(d - s * 0.335)), abs(d - s * 0.195)), abs(d - s * 0.475)); break; } }
    vec2 l = 1.0 - smoothstep(vec2(${f(s.scales.wide)} - 0.60 * q), vec2(${f(s.scales.wide)} + 0.60 * q), a); float z = ss(0.72, 1.55, q);
    return vec3(vec2(mix(l.x, mix(l.y, ${f(AVERAGE.one)}, ss(2.2, 3.6, q)), z), mix(${f(AVERAGE.three(s.scales.wide))}, ${f(AVERAGE.one)}, z)) * (1.0 - ss(0.86, 0.99, r)), z);
  }
  /** THE WATER LIES CALM UNDER A NAME: 1 there, 0 a finger's breadth from it (uCalm: the names' middles and half sizes, map px from the ring's middle; uCalmK: how far each is there; japan.mjs calmUnder). */
  float calmAt(vec2 p){ float k = 0.0; for (int i = 0; i < ${CALM}; i++) { if (float(i) >= uCalmN) break; k = max(k, uCalmK[i] * (1.0 - ss(0.0, 9.0, length(max(abs(p - uCalm[i].xy) - uCalm[i].zw, 0.0))))); } return k; }` : ''}
  /** Where a mark of the page stands, map px from a place. */
  vec2 fromPlace(Facts F, float lon, float lat){ return vec2((F.ll.x - lon) * cos(radians(F.ll.y)), F.ll.y - lat) * 111320.0 / F.mpp; }
  vec3 handAt(Facts F){
    /* THE RELIEF IS LIT FROM THE TOP OF THE SHEET in broad day, as a mapmaker lights it: lit from below, by the true sun in the south, mountains read as hollows (relief inversion). It keeps the sun's hour, from the
       right in the morning and from the left after it. At dusk and dawn the sun is low and in the picture, and there the light is its own. */
    ${s.day ? 'byTheHour(F.mid);' : ''}
    { float x = clamp(F.az.x * 0.9 - 0.5, -0.85, 0.6); F.az = normalize(mix(F.az, vec2(x, sqrt(1.0 - x * x)), ss(0.10, 0.40, F.sg) * (1.0 - F.night))); }
    float K = 279.0 * uDpr * uK / uLens.z, Z = clamp(F.mpp / 4070.0, mix(0.6, 2.0, wide_), mix(1.8, 6.0, wide_)), own = max(F.own, wide_), pd = perDeg(); vec2 P = F.p * K, gp = vec2((F.ll.x - 137.9) * 0.786, F.ll.y - 38.2) * pd;   // Z: how much farther off than the Japan level; gp: the place on the ground, map px
    float known = mix(1.0, ss(0.0, 7.0, min(min(F.ll.x - 100.0, 170.0 - F.ll.x), min(F.ll.y - 10.0, 60.0 - F.ll.y))), wide_);   // where the heights are true (earth-pictures.py)
    float day = max(F.day, F.mid * (1.0 - wide_)), low = clamp(1.0 - day - F.night, 0.0, 1.0), ev = max(F.night, F.dusk * ss(0.17, 0.03, F.sg)), up1 = max(ss(-0.10, 0.06, F.sg), F.night);
    vec3 amber = ${c('#ff9a3c')}, ember = vec3(0.88, 0.34, 0.07), teal = vec3(0.020, 0.120, 0.135), white = mix(mix(vec3(0.94, 0.975, 1.0), vec3(1.0, 0.93, 0.83), min(0.55 * HAZE, 0.9)), vec3(1.0, 0.76, 0.52), low);
    /* the towns' light round a place: how much, and which way it comes from */
    float dg = F.mpp / 111320.0, lz = clamp(1.7 + 0.35 * log2(Z), 0.6, 3.0), town = 0.0; vec2 from_ = vec2(0.0);
    if (ev > 0.004) {
      town = 0.55 * glowLL(F.ll, lz - 0.8) + 0.45 * glowLL(F.ll, lz) + 0.50 * glowLL(F.ll, lz + 1.1) + 0.45 * glowLL(F.ll, lz + 2.1); float e = 12.0 * dg / sqrt(Z);
      from_ = vec2(glowLL(F.ll + vec2(e / F.cl, 0.0), lz + 0.4) - glowLL(F.ll - vec2(e / F.cl, 0.0), lz + 0.4), glowLL(F.ll + vec2(0.0, e), lz + 0.4) - glowLL(F.ll - vec2(0.0, e), lz + 0.4)); town = 1.0 - exp(-mix(1.5, 5.0, wide_) * town);
    }
    /* the glass: black, a breath of teal in it where no light falls; by day one soft light lying in it, at dusk the low sun and, over against it, the first of the night */
    float plain_ = 1.0 - ss(1.2, 1.7, uDpr), wv = ${s.scales ? '0.0' : 'WAVE > 0.0 && plain_ < 0.99 ? (1.0 - plain_) * (1.0 - ss(0.14, 0.62, wavesAt(gp, 17.0))) * (1.0 - ss(0.72, 0.96, F.r)) : 0.0'}, high_ = F.mid * (1.0 - wide_), soft = ss(0.80, 1.0, F.nh) * (1.0 - high_), core = ss(0.978, 1.0, F.nh) * (1.0 - high_); vec3 sea = ${c('#040608')} + teal * TEAL * (0.10 + 0.30 * day * (1.0 - soft) + 0.22 * F.night + 0.55 * low * ss(0.10, -0.06, F.sg)) * (1.0 - 0.55 * F.r * F.r);
    /* the sun's path on the water stops short of a name of the map (Osaka's at noon, Fukuoka's when the sun is low): the word is read first */
    vec2 at_ = P - vec2(-8.0, -118.5), bt_ = P - vec2(-203.0, -99.5); float under = 1.0 - 0.75 * exp(-(at_.x * at_.x / 1300.0 + at_.y * at_.y / 320.0)) - 0.80 * exp(-(bt_.x * bt_.x / 2200.0 + bt_.y * bt_.y / 320.0));
    /* (from far off the sun is an image in the ball: a point, and round it a light that falls away evenly) */
    float round_ = 0.62 * pow(F.nh, 26.0) + 0.55 * pow(F.nh, 160.0) + 1.5 * pow(F.nh, 2600.0); vec3 lamp_ = mix(vec3(0.94, 0.985, 1.04), vec3(1.05, 0.98, 0.90), min(0.5 * HAZE, 0.8));
    sea += lamp_ * mix(vec3(0.088, 0.096, 0.106) * (0.42 + 1.05 * soft * soft * under) + vec3(0.15, 0.16, 0.175) * core * core * under, vec3(0.030, 0.034, 0.038) + vec3(0.21, 0.225, 0.24) * round_, wide_) * day * mix(1.0, 0.72, ss(1.0, 1.8, HAZE));
    /* ONE LIGHT: in broad day the relief is lit from the top left of the sheet, so no patch of a sun in the south lies in the water (that is for the hours when the sun is low and in the picture); the sky in the glass is brighter on the light's side */
    /* by day the glass gives back the blue sky above it, little where one looks straight down into it, much toward the edge (Fresnel reflection): so noon has a colour, and it is Tokyo's */
    float glance = (0.16 + 0.84 * pow(clamp(F.r, 0.0, 1.0), 3.0)) * (1.0 + 0.30 * high_ * dot(P / 279.0, vec2(-0.62, 0.78))); sea += mix(vec3(0.010, 0.050, 0.120), vec3(0.060, 0.170, 0.300), glance) * glance * day * SKY * mix(1.0, 0.80, wide_);
    /* (from far off the dusk is a thread of air: red on the night's side, amber, pale on the day's; thin where one looks straight down through it, burning at the edge where one looks along it) */
    float th = F.sg - 0.025, thread = exp(-th * th / 0.0062) * (0.30 + 0.55 * F.r * F.r + 1.5 * pow(F.r, 7.0)); vec3 dusk_ = mix(mix(vec3(0.42, 0.085, 0.025), vec3(0.86, 0.36, 0.10), ss(-0.07, 0.03, F.sg)), vec3(0.95, 0.68, 0.46), ss(0.04, 0.16, F.sg));
    sea += mix(low * (vec3(0.128, 0.052, 0.018) * (0.55 + 0.75 * HAZE) * ss(-0.08, 0.20, F.sg) * (0.6 + 0.8 * soft) + amber * 0.46 * pow(ss(0.988, 1.0, F.nh), 1.5) * under), dusk_ * thread * (0.20 + 0.20 * HAZE) + teal * TEAL * 0.62 * ss(0.02, -0.09, F.sg) * exp(min(F.sg + 0.09, 0.0) / 0.30) * (0.55 + 0.75 * F.r * F.r), wide_);
    /* the shadow the plate throws on the glass, and the floor of the sea engraved in it (not where the ball has turned away: its lines would crowd into a fan at the ring; nor under the scales of HOURS) */
    vec2 pxUv = exp2(F.lod) / uGround.yz * vec2(1.0 / F.cl, -1.0); if (F.land < 0.99) { float sh = textureLod(uShoreT, F.uv + F.az * pxUv * 2.6, F.lod + 0.8).r; sea *= 1.0 - 0.62 * ss(0.46, 0.60, sh) * mix(0.75, 1.0, day) * (1.0 - 0.7 * F.night); }
    ${s.scales ? '' : `if (wide_ < 0.5) { float zs = abs(fract(F.z / 1500.0 - 0.5) - 0.5) * 1500.0 / max(fwidth(F.z) * uDpr * uK, 40.0); sea += ${earth ? '' : '(1.0 - ss(0.80, 0.93, F.r) * (2.0 - uRound.y)) * '}mix(vec3(0.052, 0.058, 0.064), vec3(0.060, 0.044, 0.030), low) * (1.0 - ss(0.10, 0.62, zs)) * ss(300.0, 1200.0, F.z) * (0.36 + 0.62 * day + 0.35 * low) * (1.0 - 0.72 * WAVE * (1.0 - plain_)); }`}
    /* the towns in the black water: drawn out below them, a little uneven, as in lacquer */
    if (ev > 0.004 && F.land < 0.99) { float g = 0.0, zz = 1.0 / sqrt(Z); for (int i = 0; i < 8; i++) { float t = (float(i) + 0.5) / 8.0, y = (1.0 + 46.0 * t * t) * zz; g += exp(-y / (15.0 * zz)) * glowLL(F.ll + vec2(0.0, y * dg), max(lz - 1.3 + 1.6 * t, 0.0)); } g *= 0.70 + 0.60 * vn2(vec2(F.p.x * 0.8, F.p.y * 0.05 + 5.0)); sea += (amber * 0.85 * (1.0 - exp(-1.1 * g)) * GLOSS * 0.42 + ember * town * HAZE * mix(0.34, 0.60, wide_)) * ev; }
    ${s.scales ? `/* the scales: how much light they give back by the hour (gain_). On the way down to the city they part from the middle outward (held_), or they would grow with the ground into great rings on the water; the light
       that is left there is what the faint ones gave the sea before, so that it meets the city's as it did. hush_: one hour for the whole map, by the Sun's height over Japan (up_) and by its side: 1 from dawn to the afternoon */
    vec2 u_ = dFdx(gp), v_ = dFdy(gp); vec3 d_ = scalesAt(gp, clamp(max(length(vec2(u_.x, v_.x)), length(vec2(u_.y, v_.y))), 0.3, 8.0), F.r); float gain_ = mix(mix(${f(s.scales.light[0])}, ${f(s.scales.light[1])}, F.night), ${f(s.scales.light[2])}, F.mid), held_ = 1.0 - ss(1.25, 2.8, 111320.0 / (F.mpp * pd));
    vec3 sun_ = uObjRot * uSun; float up_ = dot(uJapanC, sun_), am_ = ss(-0.25, 0.25, dot(normalize(vec3(uJapanC.z, 0.0, -uJapanC.x)), sun_)), hush_ = mix(${f(s.scales.hush[1])}, mix(mix(${f(s.scales.hush[0])}, 1.0, ss(0.08, 0.34, up_)), 1.0, am_), ss(mix(-0.10, -0.16, am_), mix(0.04, -0.03, am_), up_));
    wv = mix(0.34 * (1.0 - plain_) / gain_, hush_ * mix(d_.x, d_.y, 0.92 * calmAt(P)), held_); sea *= 1.0 - ${f(s.scales.deep)} * held_ * (1.0 - 0.62 * d_.z) * (1.0 - wv) * (1.0 - ss(0.72, 0.97, F.r));
    { vec3 a_ = WAVE * (gain_ * (sea * mix(0.60, 0.42, day) + vec3(0.007, 0.006, 0.005) * (day + low)) + ${f(s.scales.glint)} * F.night * vec3(0.046, 0.028, 0.012) * ss(-0.2, 0.9, dot(P / 279.0, vec2(0.62, -0.78)))); sea += wv * a_ / (1.0 + (1.0 - F.mid) * ${f(1 / s.scales.top)} * max(a_.r, max(a_.g, a_.b))); }`
      : 'if (WAVE > 0.0) sea += wv * WAVE * (sea * mix(0.60, 0.42, day) + mix(vec3(0.0), vec3(0.046, 0.028, 0.012), F.night) * ss(-0.2, 0.9, dot(P / 279.0, vec2(0.62, -0.78))) + vec3(0.007, 0.006, 0.005) * (day + low));'}
    /* the land: a flat satin tone for each step of height, the light laid softly over it */
    vec3 m = F.land > 0.002 ? massAt(F, mix(1.35, 0.9, wide_)) : vec3(0.0); float every = mix(K > 1.12 ? 400.0 : 250.0, K > 1.12 ? 1600.0 : 900.0, wide_), slope = length(m.yz), face = slope > 1e-3 ? dot(-m.yz / slope, F.az) : 0.0, form = face * (1.0 - exp(-slope / mix(60.0, 150.0, wide_))), fine = -dot(F.g, F.az) * 9.0 * Z, step_ = floor(m.x / every), hi = ss(200.0, 1700.0, m.x);
    float base = mix(0.058, 0.290 * KEY, day) + 0.024 * min(step_, 7.0) * (0.35 + day), key = mix(mix(1.40, 0.92 * KEY, day), 0.24, F.night) * up1, lum = base * mix(0.45 + 0.55 * up1, 1.0, max(day, F.night)) + key * (0.17 * form + 0.10 * clamp(fine, -0.8, 0.8) + 0.03) + 0.060 * low * (1.0 - 0.6 * max(form, 0.0)) * (1.0 - wide_), snow = ss(0.25, 0.60, F.snow) * own;
    /* THE SHEEN of satin metal: a soft highlight where a slope throws the light to the eye; it slides over the mountains as the pointer turns the Earth, and that is what says metal */
    if (wide_ < 0.5) { vec3 nm = normalize(vec3(-m.yz / 150.0, 1.0)), hv_ = normalize(normalize(vec3(F.az * 0.95 + gTurn * 26.0, 1.15)) + vec3(0.0, 0.0, 1.0)); float sheen = pow(max(dot(nm, hv_), 0.0), 42.0); lum += sheen * own * (0.17 * day + 0.10 * low * ss(-0.03, 0.12, F.sg) + 0.035 * F.night) * (1.0 - 0.5 * snow); }
    lum += 0.19 * snow * mix(0.26, 1.0, max(day, 0.55 * low * ss(-0.03, 0.12, F.sg))) * (0.85 + 0.45 * form); vec3 metal = max(lum, 0.0) * mix(vec3(0.95, 1.0, 1.05), white * 1.06, low * ss(-0.2, 0.5, form)); metal = mix(metal, metal * vec3(0.72, 1.0, 1.08) + teal * 0.10, 0.60 * TEAL * max(F.night, low * ss(0.1, -0.4, form)));
    /* snow by night: pearl, turning a little with the pointer */
    vec3 pearl = mix(mix(vec3(0.44, 0.65, 0.67), vec3(0.63, 0.56, 0.69), ss(0.30, 0.70, vn2(gp * 0.05 + 4.0 + gTurn * 14.0))), vec3(0.78, 0.79, 0.75), ss(0.40, 0.85, vn2(gp * 0.11 + 9.0))) * (0.40 + 0.34 * ss(-0.25, 0.35, form)); metal = mix(metal, pearl, snow * F.night * min(GILT, 1.0) * mix(0.86, 0.16, wide_));
    /* THE SEASON, strewn as a lacquerer strews it: under it a breath of its colour in the metal, over it dust, thick where it stands and thin at its edge. Blossom: the rose of mother-of-pearl, and shell. The fresh green: verdigris, as copper
       takes it, darker in summer. Autumn: the copper itself, down from the mountains. (All of them the look's own colours, its pearl, its teal, its amber: the owner likes its colour theme.) Snow by day: the metal frosted, and round it the bare metal a step darker, so that it reads. By night only the dust is seen, faintly */
    if (own > 0.01 && wide_ < 0.5) {
      float open_ = 1.0 - ss(0.12, 0.45, F.snow), lit_ = mix(0.42, 1.0, max(day, 0.7 * low)), bl = F.bloom * open_, tu = F.turned * open_, fr = F.fresh * open_, su = F.leaf * open_ * (1.0 - fr) * (1.0 - tu), g_ = mix(1.15, 2.0, plain_);
      metal *= 1.0 - 0.20 * day * (1.0 - ss(0.10, 0.50, F.snow)); metal = mix(metal, vec3(dot(metal, vec3(0.30, 0.59, 0.11))) * vec3(1.03, 1.06, 1.10) + 0.10, 0.75 * ss(0.30, 0.75, F.snow) * day * own);
      metal = mix(metal, metal * vec3(0.70, 0.91, 0.88), 0.66 * su * lit_); metal = mix(metal, metal * vec3(0.73, 1.08, 0.99), 0.84 * fr * lit_); metal = mix(metal, metal * vec3(1.18, 0.83, 0.62), 0.80 * tu * lit_); metal = mix(metal, metal * vec3(1.15, 0.98, 1.02) + vec3(0.062, 0.035, 0.041) * lit_, 0.80 * bl);
      float edge_s = ss(0.02, 0.30, F.snow) * (1.0 - ss(0.40, 0.75, F.snow)); vec2 f1 = flakesAt(gp, g_, 0.66 * max(max(bl, 0.72 * tu), 0.55 * edge_s), 0.40, 11.0);
      vec3 rose = mix(${c('#f0b6c0')}, ${c('#fff4f1')}, f1.y), copper = mix(${c('#9a4a22')}, ${c('#ffb070')}, f1.y), frost = mix(${c('#aab6c2')}, ${c('#ffffff')}, f1.y); vec3 dust = mix(mix(frost, copper, step(0.02, tu)), rose, step(tu, bl) * step(0.02, bl));
      metal = mix(metal, dust * mix(0.50, 1.0, lit_), f1.x * mix(0.55, 0.95, lit_) * own);
    }
    /* the lines */
    float w = mix(0.13, 0.44, abs(face)), ln = contourAt(m.x, slope, every, w), bright = mix(mix(0.82, 0.88, day), 0.30, F.night) * up1 * LINE; metal = mix(metal, face > 0.0 ? mix(metal, white, bright) : metal * mix(0.10, 0.45, F.night), ln * mix(0.40, 0.95, abs(face)) * own * mix(1.0, 0.75, wide_) * known);
    /* the towns light the mountains round them, on the side that faces them, and the plains between; the heights stand dark out of it */
    float dl = length(from_), lit = dl > 1e-5 && slope > 1e-3 ? max(dot(-m.yz / slope, from_ / dl), 0.0) * (1.0 - exp(-slope / 70.0)) * (1.0 - exp(-dl * 9.0)) : 0.0; metal += ev * (amber * lit * (0.10 + 0.42 * HAZE) * (0.35 + 0.9 * town) + ember * town * (1.0 - 0.80 * hi) * HAZE * mix(0.36, 0.70, wide_));
    vec3 other = ${c('#0a0d10')} + vec3(0.150, 0.160, 0.172) * KEY * day * (1.0 + 0.35 * form) + vec3(0.085, 0.052, 0.030) * low * ss(-0.06, 0.2, F.sg) * (1.0 + 0.8 * form) + ember * town * HAZE * 0.14 * ev;
    if (GILT > 0.01 && F.night > 0.002 && own < 0.999 && F.land > 0.002) { vec2 du = flakesAt(gp, 1.35, clamp(0.08 + 0.24 * ss(-0.10, 0.35, fine) + 0.12 * hi, 0.0, 0.45) * GILT, 0.34, 5.0); other = mix(other, goldAt(0.22 + 0.44 * du.y), du.x * F.night * 0.88); }
    metal += wide_ * dusk_ * thread * (0.05 + 0.07 * HAZE) * (0.6 + 0.8 * max(form, 0.0)); vec3 col = mix(sea, mix(other, metal, own), F.land);
${earth ? '' : `    /* ON THE WAY DOWN (front.mjs): behind the front the Earth's black ground and its white shores stand first, the amber comes on in them, the white drains, and the metal arrives under it */
    float bf = uFront.w < 0.0 || uFront.z >= 2.0999 ? 9.0 : behindFront(gl_FragCoord.xy), aLight = ss(0.0, 0.14, bf), aShore = ss(0.16, 0.50, bf), aMetal = ss(0.24, 0.74, bf); if (bf < 1.0) {
      /* (the hologram's own ground, by the hour: from one dark ground at every hour a black ring ran over the blue sea of noon) */
      vec3 was_ = ${shownGL(EARTH.black)}, land_ = mix(mix(vec3(0.020, 0.024, 0.024), vec3(0.120, 0.126, 0.125), F.day), vec3(0.008, 0.014, 0.015), F.night);   // read from the page's own pictures of it
      col = mix(was_ + land_ * F.land, col, aMetal); }`}
    /* the shore: one bevelled hairline, brighter where it faces the light; by night gilt */
    vec2 sl = vec2(dFdx(F.sd), dFdy(F.sd)); float bevel = 0.62 + 0.38 * dot(-sl / max(length(sl), 1e-4), F.az); vec3 edge = mix(mix(vec3(0.88, 0.93, 0.97), vec3(1.0, 0.80, 0.60), low) * bevel, mix(vec3(0.34, 0.40, 0.45), mix(goldAt(0.50 + 0.36 * vn2(F.ll * vec2(1.0, 1.25) + 3.0 + gTurn * 9.0)), vec3(0.80, 0.44, 0.165) * (0.72 + 0.42 * vn2(F.ll * vec2(1.0, 1.25) + 3.0 + gTurn * 9.0)), TONE), min(GILT, 1.0)), F.night);
    /* (thin gold over a teal ground turns olive: under the line the ground is taken to bronze first) */
    float giltAt = hair(F.sd, mix(0.16, mix(0.34, 0.24, wide_), own)) * mix(0.26, mix(0.94, 0.70, wide_), own) * mix(1.0, 0.8, F.night * wide_);
    /* where the coast is a knot of islands and inlets (the Inland Sea) its line draws back: a coast is generalised for its scale. How straight it runs: the slope of the shore's picture, read broad */
    if (giltAt > 0.004 && wide_ < 0.5) { float l3 = F.lod + 3.2, e3 = exp2(l3); vec2 d3 = vec2(e3 / uGround.y, e3 / uGround.z), g3 = vec2(textureLod(uShoreT, F.uv + vec2(d3.x, 0.0), l3).r - textureLod(uShoreT, F.uv - vec2(d3.x, 0.0), l3).r, textureLod(uShoreT, F.uv + vec2(0.0, d3.y), l3).r - textureLod(uShoreT, F.uv - vec2(0.0, d3.y), l3).r);
      giltAt *= 1.0 - 0.74 * (1.0 - ss(0.26, 0.62, length(g3))) * ss(0.26, 0.42, F.n2); }
    col = mix(col, vec3(dot(col, vec3(0.30, 0.59, 0.11))) * vec3(1.45, 0.98, 0.56), min(giltAt * 3.0, 1.0) * F.night * min(GILT, 1.0));
${earth ? '' : `    if (bf < 1.0) { edge = mix(${shownGL(EARTH.coast)}, edge, aShore); giltAt = mix(hair(F.sd, 0.26) * 0.95, giltAt, aShore); }`}
    col = mix(col, edge, giltAt);
    /* THE PLATE IS PERFORATED, on one grid laid on the ground, as a loudspeaker's is: a hole where a town is, as large as its light is strong; on the Earth a fine one everywhere (the hologram's dots, half a degree
       apart as they are, in metal). By day they are dark, their far edge catching the light; by night the towns' light comes through them. */
    if (F.land > 0.002${s.whole ? ' && false' : ''}) {
      float cell_ = wide_ > 0.5 ? max(0.5, mix(2.6, 4.0, plain_) / pd) : mix(2.4, 4.0, plain_) / pd, row = floor(F.ll.y / cell_), fine_ = min(uDpr, 2.0) * 0.5; vec2 cell = vec2(fract(F.ll.x * cos(radians((row + 0.5) * cell_)) / cell_ + 0.5 * mod(row, 2.0)), fract(F.ll.y / cell_)) - 0.5;
      float want = clamp((F.lamp * 0.95 + F.glow * 0.50) * mix(1.0, 2.3, wide_) - 0.035, 0.0, 1.0), rad = 0.46 * pow(want, 0.42), hole = max(rad * 0.86, 0.25 * wide_), edge_ = mix(1.0, 1.0 - ss(0.80, 0.97, F.r), wide_), r0 = length(cell);
      float dark_ = (1.0 - ss(-0.13, 0.13, r0 - hole)) * step(0.02, hole), lip = (1.0 - ss(-0.13, 0.13, length(cell + F.az * 0.15) - hole)) * (1.0 - dark_) * step(0.02, hole);
      float show = (1.0 - ev) * mix(1.0, 0.75 * edge_, wide_) * fine_ * own * max(day, 0.6 * low); col = mix(col, col * 0.30, dark_ * show * mix(0.85, 0.74, wide_) * F.land); col += lip * show * 0.075 * F.land;
      if (ev > 0.004) { float pt = 1.0 - ss(-0.10, 0.12, r0 - rad); col = mix(col, mix(amber, ${c('#fff0d8')}, ss(0.22, 0.85, want)), pt * mix(1.0, 1.0 - ss(0.93, 0.995, F.r), wide_) * ss(0.0, 0.03, want) * mix(0.35, 1.0, ss(0.02, 0.35, want)) * ${earth ? '1.0' : 'aLight'} * F.land * ev * mix(0.40, 1.0, own)); }
    }
${earth ? '' : `    if (bf < 1.0) col += amber * (0.62 * exp(-pow((bf - 0.055) / 0.028, 2.0)) + 0.20 * exp(-pow((bf - 0.12) / 0.10, 2.0))) * mix(0.10, mix(0.45, 1.0, own), F.land);`}
    /* where one can go (the Japan level alone): Tokyo, a ring and a rule to its name */
    if (wide_ < 0.5 && max(abs(F.ll.x - 139.767), abs(F.ll.y - 35.681)) < 6.0) { vec2 t = fromPlace(F, 139.767, 35.681); vec2 a = vec2(0.86, -0.51) * 4.6, b = vec2(24.0, -14.0), d1 = t - a, bb = b - a; float hh = clamp(dot(d1, bb) / dot(bb, bb), 0.0, 1.0); col = mix(col, amber, clamp(hair(length(t) - 4.4, 0.30) + (1.0 - ss(0.75, 1.25, length(t))) + hair(length(d1 - bb * hh), 0.20) + hair(t.y + 14.0, 0.20) * step(24.0, t.x) * step(t.x, 34.0 + 8.0 / uK), 0.0, 1.0)); }
    /* the edge: dark, then a thread of air on it, white by day, amber where the sun is low, teal by night (while it is broad day over Japan the ring has the day's all round: it reaches the polar night) */
${earth ? '' : `    /* the ball turns away toward the ring (round.mjs), and what lies on it has less light there. Not the glow of the day (the owner: "keep today's blue glow along the ring at noon"): the sea gives back the sky as brightly as it did,
       and the land has its light again where the air lies on it, at the ring itself */
    col *= turnedAway(F.r, day, F.land);
`}    col *= 1.0 - mix(0.55, 0.30, wide_) * ss(0.70, 1.0, F.r); vec3 air = mix(mix(vec3(0.95, 0.46, 0.16) * (0.35 + 0.35 * HAZE), vec3(0.42, 0.50, 0.56), day), teal * (0.5 + TEAL), F.night${earth ? '' : ' * (1.0 - F.mid * (2.0 - uRound.y))'}); col += air * (0.55 * pow(clamp(F.r, 0.0, 1.0), 44.0) + 0.13 * pow(clamp(F.r, 0.0, 1.0), 9.0) * mix(1.0, 0.5, day));
    return max(col, 0.0) + ((h2(gl_FragCoord.xy + 7.0) - 0.5) + 0.7 * (vn2(F.p * 1.7) - 0.5)) * GRAIN;
  }
`;

const OF = (train, flight, ship, lamp, rail) => [train, flight, ship, lamp, rail];
const names = (night, tokyo) => ({ plain: true, seal: false, glowW: true, figures: [{ name: '3776 m', lat: 35.361, lon: 138.727, side: 'r', place: [24, 64], figure: true }], marks: ['#6d757d', '#f2f5f7'], face: { family: 'var(--font-display)', size: 'var(--label-map, 12px)', near: 'var(--label-map, 12px)', track: '0', weight: '500', small: true },
  paper: [['#e9eef2', '#07090b'], ['#e6dcd0', '#090706'], [night, '#040607']], tokyo: [[tokyo, '#07090b'], [tokyo, '#090706'], [tokyo, '#040607']], frame: 'none', shadow: 'none' });
const rails = (night, aura) => ({ colour: OF([[1, 1, 1], [1, 0.92, 0.80]], [[0.92, 0.96, 1], [0.92, 0.96, 1]], [[0.86, 0.92, 0.96], [1, 0.80, 0.55]], [[0.80, 0.92, 1], [0.78, 0.94, 0.96]], [[0.80, 0.86, 0.92], night]), rail: [0.42, 0.55], thick: [0.62, 0.55, 0.5, 0, 0.30], glow: [[0.75, 1.05], [0.75, 0.85], [0.65, 0.8], [0.7, 0.75], [1.0, 1.3]], aura: [0, aura] });
export const SHEET = { centre: '#0b1118', rim: '#040608', day: [1.20, 1.75, 2.55], landDay: [1.50, 1.50, 1.50], night: [0.60, 0.80, 0.84], dusk: [0.150, 0.058, 0.017], edge: [0.05, 0.22, 0.27], ink: ['#e8eef2', '#e2ac74', '#cf8743'], net: '#74909c', leaf: '#ffb25c', road: '#e58a3c', wash: 1.55, mark: '#ff9a3c' };
export const NOIR = {
  b1: { sheet: SHEET, glsl: noirGlsl(STRENGTH.b1), slips: names('#b4bcc3', '#ff9a3c'), rails: rails([0.34, 0.38, 0.43], 0) },
  b2: { sheet: SHEET, glsl: noirGlsl(STRENGTH.b2), slips: names('#d3cab8', '#ffa64d'), rails: rails([0.72, 0.42, 0.17], 0.14) },
  b3: { sheet: SHEET, glsl: noirGlsl(STRENGTH.b3), slips: names('#d6c6ad', '#ffa64d'), rails: rails([0.90, 0.46, 0.14], 0.24) },
  b4: { sheet: SHEET, glsl: noirGlsl(HOURS), slips: names('#d3cab8', '#ffa64d'), rails: rails([0.84, 0.45, 0.16], 0.18) },
};
