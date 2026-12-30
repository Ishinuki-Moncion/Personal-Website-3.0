import { GLSL_SEASON } from './japan-season.mjs?v=1';

export const GROUND = { west: 100, east: 170, south: 10, north: 60 };
export const LAND_M = 4200, DEPTH_M = 10000, SHORE_STEP = 12;
export const GROUND_PX = { desktop: 4096, phone: 2048 };
export const groundURL = (name, ext) => new URL(`../../images/plate/japan-${name}.${ext}`, import.meta.url).href;
export const groundFiles = detail => { const w = GROUND_PX[detail === 'phone' ? 'phone' : 'desktop']; return { land: `land-${w}`, shore: `shore-${w}`, depth: 'depth-1024' }; };

export async function loadPictures(detail) {
  const files = groundFiles(detail), got = {};
  const ask = async (name, ext) => { const url = groundURL(name, ext), res = await fetch(url); if (!res.ok) throw new Error(name); return { url, ext, blob: await res.blob() }; };
  const image = url => new Promise((resolve, reject) => { const img = new Image(); img.decoding = 'async'; img.onerror = () => reject(new Error(url)); img.onload = () => (img.decode ? img.decode().then(() => resolve(img), () => resolve(img)) : resolve(img)); img.src = url; });
  const decode = async f => { if (typeof createImageBitmap === 'function') try { return await createImageBitmap(f.blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); } catch {  } return image(f.url); };
  await Promise.all(Object.entries(files).map(async ([k, name]) => { try { got[k] = await ask(name, 'avif'); } catch { got[k] = await ask(name, 'jpg'); } }));
  return {
    names: Object.keys(files), files: () => Object.entries(files).map(([k, name]) => `japan-${name}.${got[k].ext}`).sort(),
    async open(k) { try { return await decode(got[k]); } catch { if (got[k].ext === 'jpg') throw new Error(files[k]); got[k] = await ask(files[k], 'jpg'); return decode(got[k]); } },
  };
}

export const LIGHT = {
  sun: 2.6, lowGain: 1.5,
  sky: [0.070, 0.125, 0.245], duskSky: [0.085, 0.088, 0.200],
  relief: [7, 12.5],
  shadow: 4.5,
  plain: [0.158, 0.130, 0.082], wood: [0.044, 0.054, 0.036], rock: [0.235, 0.210, 0.185], town: [0.165, 0.158, 0.155],
  shelf: [0.0055, 0.029, 0.046], sea: [0.0021, 0.0130, 0.0365], deep: [0.0010, 0.0060, 0.0200],
  sheen: 0.55, gloss: 0.020, wide: 0.42, lowSheen: 0.30,
  shoreDay: 0.45, shoreNight: 0.55,
  nightLand: [0.0042, 0.0062, 0.0130], nightSea: [0.0009, 0.0024, 0.0068],
  lampDim: [1.0, 0.33, 0.06], lampBright: [1.0, 0.66, 0.32], lamps: 1.7,
  halo: [0.26, 0.094, 0.021], haloDeg: 0.22,
  air: 0.050,
  airDay: [0.100, 0.185, 0.335], airDusk: [0.260, 0.105, 0.085], airNight: [0.0014, 0.0052, 0.0090],
};

const f = v => (Number.isInteger(v) ? `${v}.0` : String(+v.toFixed(6))), v3 = a => `vec3(${a.map(f).join(', ')})`;
export const GLSL_GROUND = GLSL_SEASON + `
  uniform sampler2D uLandT, uShoreT, uDepthT;   // and uGround, uDiveJ (japan.mjs)
  float gLand, gForm;   // left by groundAt: land or sea (1, 0), and the relief's own light and shade, 1 on the flat
  float landM(vec2 uv, float lod){ float c = textureLod(uLandT, uv, lod).r; return c * c * ${f(LAND_M)}; }
  float seaM(vec2 uv, float lod){ float c = textureLod(uDepthT, uv, lod).r; return c * c * ${f(DEPTH_M)}; }
  float groundIn(float lat, float lon){ float e = min(min(lon - ${f(GROUND.west)}, ${f(GROUND.east)} - lon), min(lat - ${f(GROUND.south)}, ${f(GROUND.north)} - lat)); return smoothstep(0.0, 2.0, e); }
  /* the sun by its height over the place: red on the horizon, gold, then white */
  vec3 sunHue(float s){ return mix(mix(vec3(1.0, 0.27, 0.08), vec3(1.0, 0.60, 0.29), smoothstep(0.0, 0.10, s)), vec3(1.0, 0.955, 0.89), smoothstep(0.07, 0.42, s)) * smoothstep(-0.035, 0.06, s); }
  /** The ground in this light. up, sun, eye: the place's vertical, the way to the sun and to the eye, in the Earth's own frame; px: degrees a device px; far: land by the world's coarse picture. */
  vec3 groundAt(vec3 up, vec3 sun, vec3 eye, float lat, float lon, float px, float far){
    vec2 uv = vec2((lon - ${f(GROUND.west)}) / ${f(GROUND.east - GROUND.west)}, (${f(GROUND.north)} - lat) / ${f(GROUND.north - GROUND.south)}), one = 1.0 / uGround.yz;
    float inB = groundIn(lat, lon), tpd = uGround.y / ${f(GROUND.east - GROUND.west)}, cl = max(cos(radians(lat)), 0.2);
    vec3 E = normalize(vec3(up.z, 0.0, -up.x)), N = cross(up, E);
    float s = clamp(px * tpd, 1.0, 24.0), lod = log2(s); vec2 d = one * s, m = vec2(${f(111320)} * cl, ${f(111320)}) / tpd;   // a step of the slopes: a texel, or a pixel where that is more; metres a texel
    // ---- where: land or sea, how high, how steep
    float sd = (textureLod(uShoreT, uv, lod).r - 0.50196) * ${f(255 / SHORE_STEP)}, w = clamp(fwidth(sd), 0.05, 6.0), land = mix(far, smoothstep(-0.7 * w, 0.7 * w, sd), inB);
    /* (almost every pixel is land or sea and not both: each side's pictures are read for its own alone; the levels are given, so a branch may read them) */
    float h = 0.0; vec2 sl = vec2(0.0);
    if (land > 0.002) { h = landM(uv, lod) * inB; sl = inB * vec2(landM(uv + vec2(d.x, 0.0), lod) - landM(uv - vec2(d.x, 0.0), lod), landM(uv - vec2(0.0, d.y), lod) - landM(uv + vec2(0.0, d.y), lod)) / (2.0 * s * m); }
    float sg = dot(up, sun), high = smoothstep(0.03, 0.42, sg), day = smoothstep(-0.08, 0.10, sg), night = 1.0 - smoothstep(-0.13, 0.035, sg);
    vec3 nr = normalize(up - (E * sl.x + N * sl.y) * mix(${f(LIGHT.relief[0])}, ${f(LIGHT.relief[1])}, high));
    float ndl = max(dot(nr, sun), 0.0), shade = 1.0;
    if (uGround.w > 0.5 && land > 0.01 && sg > -0.02 && sg < 0.62) {   // the shadows the mountains throw: the heights walked toward the sun
      vec2 az = vec2(dot(sun, E), dot(sun, N)); float l = max(length(az), 1e-3), rise = max(sg, 0.02) / l; az /= l; float t = 1.6 * s;
      for (int i = 0; i < 9; i++) { float hh = landM(uv + az * vec2(1.0 / cl, -1.0) * one * t, lod + 0.3 * float(i)); shade = min(shade, 1.0 - smoothstep(-0.02, 0.10 + 0.25 * rise, (hh - h) * ${f(LIGHT.shadow)} / (t * m.y) - rise)); t *= 1.42; }
    }
    gLand = land; gForm = clamp(1.0 + 1.6 * (dot(nr, normalize(up + 0.8 * (N - E))) - 0.6623), 0.6, 1.5);   // (the flat: 1 / sqrt(1 + 2 x 0.64))
    float low = (1.0 - high) * smoothstep(-0.05, 0.03, sg);
    vec3 sunL = sunHue(sg) * ${f(LIGHT.sun)} * (1.0 + ${f(LIGHT.lowGain)} * low), skyL = mix(${v3(LIGHT.sky)}, ${v3(LIGHT.duskSky)}, low) * day;
    // ---- the towns' light: NASA's picture (its levels are roots), the finer one inside its box
    vec2 tj = vec2((lon - 122.0) / 24.0, (46.0 - lat) / 22.0); bool inJ = tj.x > 0.0 && tj.x < 1.0 && tj.y > 0.0 && tj.y < 1.0;
    float lv = inJ ? texture2D(uLightsJ, tj).r : texture2D(uLightsW, vec2((lon + 180.0) / 360.0, (90.0 - lat) / 180.0)).r, lamp = lv * lv;
    // ---- the land
    vec3 cLand = vec3(0.0), cSea = vec3(0.0); float z = 3500.0;
    if (land > 0.002) {
    float n1 = vn2(vec2(lon * cl, lat) * 34.0), n2 = vn2(vec2(lon * cl, lat) * 9.0 + 7.0);
    float wood = smoothstep(50.0, 380.0, h + 150.0 * (n2 - 0.5)), rock = smoothstep(1700.0, 2700.0, h + 500.0 * (n1 - 0.5));
    vec3 alb = mix(mix(mix(${v3(LIGHT.plain)}, ${v3(LIGHT.wood)}, wood), ${v3(LIGHT.rock)}, rock), ${v3(LIGHT.town)}, smoothstep(0.10, 0.55, lamp));
    alb = inSeason(alb, lat, lon, h, n1, n2, wood, rock) * (0.90 + 0.20 * n1);
    cLand = alb * (sunL * ndl * shade + skyL * (0.55 + 0.45 * dot(nr, up)));
    }
    // ---- the sea: by its depth, its floor a little modelled, the sun in it
    if (land < 0.998) {
    z = mix(3500.0, seaM(uv, lod), inB); vec2 ds = max(one * s, vec2(1.0 / 1024.0)); vec2 fl = vec2(seaM(uv + vec2(ds.x, 0.0), lod) - seaM(uv - vec2(ds.x, 0.0), lod), seaM(uv + vec2(0.0, ds.y), lod) - seaM(uv - vec2(0.0, ds.y), lod));
    vec3 wat = mix(mix(${v3(LIGHT.shelf)}, ${v3(LIGHT.sea)}, smoothstep(20.0, 900.0, z)), ${v3(LIGHT.deep)}, smoothstep(1800.0, 7200.0, z)); wat *= 1.0 + inB * clamp(dot(fl, vec2(0.6, 0.8)) * 0.00022, -0.32, 0.32);
    vec3 hv = normalize(sun + eye); float nh = max(dot(up, hv), 0.0), a2 = ${f(LIGHT.gloss)}, gl = a2 / (3.14159 * pow(nh * nh * (a2 - 1.0) + 1.0, 2.0)) + ${f(LIGHT.wide)} * exp(-(1.0 / max(nh * nh, 0.05) - 1.0) / 0.24), fr = pow(1.0 - max(dot(up, eye), 0.0), 5.0) * (1.0 - uDiveJ.y) * (1.0 - uDiveJ.y);   // (fr: the sky in the water, toward the Earth's edge; in the fall the lens grows so wide that it would lie over all of it)
    float swell = 0.82 + 0.36 * vn2(vec2(lon * cl, lat) * vec2(7.0, 11.0));
    cSea = wat * (sunL * max(sg, 0.0) * 1.25 + skyL * 1.7) + sunHue(sg) * gl * swell * ${f(LIGHT.sheen)} * mix(1.0, ${f(LIGHT.lowSheen)}, low) * (0.030 + 0.5 * pow(1.0 - max(dot(hv, eye), 0.0), 5.0)) + skyL * fr * 0.55;
    }
    vec3 c = mix(cSea, cLand, land);
    // ---- what is left in the dark: the land's forms by the sky's own faint light, the sea nearly black
    float moon = 0.55 + 1.5 * pow(max(dot(nr, normalize(up * 0.5 + E * 0.7 - N * 0.3)), 0.0), 2.0);
    c += mix(${v3(LIGHT.nightSea)} * (1.0 + 2.2 * exp(-z / 500.0)), ${v3(LIGHT.nightLand)} * moon, land) * (1.0 - day);
    // ---- the shore: a thin line whatever the height, foam by day and ink by night
    float line = (1.0 - smoothstep(0.15 * w, 0.80 * w, abs(sd))) * inB;
    c = mix(c, vec3(0.62, 0.66, 0.64) * (sunL * max(sg, 0.05) * 0.42 + skyL), line * ${f(LIGHT.shoreDay)} * day);
    c += vec3(0.105, 0.150, 0.160) * line * ${f(LIGHT.shoreNight)} * (1.0 - day);
    // ---- the lights: points where they are few, whole where they are many, and what they throw into the air
    if (night > 0.001) {
      vec2 g = vec2(lon * cl, lat) * 42.0; float grain = h2(floor(g)), pts = mix(0.35 + 2.2 * grain * grain * grain, 1.0, smoothstep(0.15, 0.7, lamp)), halo = 0.0;
      if (inJ) for (int i = 0; i < 8; i++) { float a = float(i) * 0.785398, b = textureLod(uLightsJ, tj + vec2(cos(a) / (24.0 * cl), sin(a) / 22.0) * ${f(LIGHT.haloDeg)}, 0.0).r; halo += b * b * 0.125; }
      c += (mix(${v3(LIGHT.lampDim)}, ${v3(LIGHT.lampBright)}, smoothstep(0.10, 0.85, lamp)) * (lamp * pts * ${f(LIGHT.lamps)}) + ${v3(LIGHT.halo)} * halo) * night;
    }
    return c;
  }
`;
export const GLSL_AIR = `
  /* the air's light over a place, by the sun's height there */
  vec3 airHue(float s){ return mix(mix(${v3(LIGHT.airNight)}, ${v3(LIGHT.airDusk)}, smoothstep(-0.13, 0.02, s)), ${v3(LIGHT.airDay)}, smoothstep(0.02, 0.22, s)); }
  /** What the air between leaves of the ground's light, and adds: none straight below, more toward the Earth's edge. sg: the sun's height there (its sine), mu: how steeply the eye looks down on the place. */
  vec3 airOver(vec3 c, float sg, float mu){ float k = (1.0 - exp(-max(${f(LIGHT.air)} / (max(mu, 0.0) + 0.05) - ${f(+(LIGHT.air / 0.86).toFixed(4))}, 0.0))) * mix(0.62, 1.0, smoothstep(-0.06, 0.12, sg)); return c * (1.0 - 0.92 * k) + airHue(sg) * k * 1.25; }
`;
