import { GROUND, LAND_M, SHORE_STEP } from './japan-ground.mjs?v=1';

export const f = v => (Number.isInteger(v) ? `${v}.0` : String(+v.toFixed(6)));
export const c = hex => `vec3(${[1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(4)).join(', ')})`;
export const by = (noon, dusk, night) => `mix(mix(${c(dusk)}, ${c(noon)}, F.day), ${c(night)}, F.night)`;

export const factsFor = G => `
  struct Facts { vec2 p, ll, uv, tj, g, gf, az, tilt; float lod, cl, mpp, mid, r, land, sd, sg, night, day, dusk, h, broad, q, rid, own, snow, bloom, leaf, fresh, turned, lamp, glow, z, nh, n0, n1, n2; };
  float ss(float a, float b, float x){ return smoothstep(a, b, x); }
  vec2 gTurn;   // how far the Earth has turned from its rest under the pointer, toward east and north (0 at rest, about 0.04 at most): what gold glints by, on the ground or on the sheet
  float heightAt(vec2 uv, float lod){ float v = textureLod(uLandT, uv, lod).r; return v * v * ${f(LAND_M)}; }
  /** What is there, as a hand would mass it: the slopes and heights read broad, not to the pixel. p: map px from the ring's middle, y up; ll: longitude, latitude; sd: the shore's distance in map px, over land over 0;
      g, gf: the slope, massed and fine (metres up a metre, toward east and north); az: which way the light comes from (the sun; by night a moon in the north-west); mpp: metres of ground a map px. uv, lod: where to read the ground's pictures further.
      tilt: how the place is turned to the eye (it changes as the Earth turns under the pointer); mid: 1 while it is broad day over the middle of the map, wherever this place is. snow, bloom, leaf, fresh, turned: what the date has done there (japan-season.mjs), each 0 to 1. */
  Facts factsAt(vec3 up, vec3 sun, vec3 eye, float lat, float lon, float px, float far){
    Facts F; F.ll = vec2(lon, lat); F.p = (gl_FragCoord.xy - uLens.xy) / (uDpr * uK); F.r = length(gl_FragCoord.xy - uLens.xy) / uLens.z;
    vec2 uv = vec2((lon - ${f(G.west)}) / ${f(G.east - G.west)}, (${f(G.north)} - lat) / ${f(G.north - G.south)}); float tpd = uGround.y / ${f(G.east - G.west)}, cl = max(cos(radians(lat)), 0.2), inB = groundIn(lat, lon);
    vec3 E = normalize(vec3(up.z, 0.0, -up.x)), N = cross(up, E); float t = max(px * uDpr * uK * tpd, 0.7), lod = log2(t); F.uv = uv; F.lod = lod; F.cl = cl; F.tilt = vec2(dot(eye, E), dot(eye, N)); { vec3 e = normalize(vec3(uJapanC.z, 0.0, -uJapanC.x)), o = uObjRot * vec3(0.0, 0.0, 1.0); gTurn = vec2(dot(o, e), dot(o, cross(uJapanC, e))); } F.mid = ss(0.24, 0.40, dot(uJapanC, sun)); F.tj = vec2((lon - 122.0) / 24.0, (46.0 - lat) / 22.0);   // t: texels a map px; uv, tj: the place in the ground's pictures and in the lights'
    float s0 = (textureLod(uShoreT, uv, log2(clamp(px * tpd, 1.0, 24.0))).r - 0.50196) * ${f(255 / SHORE_STEP)}, w = clamp(px * tpd * 1.3, 0.05, 6.0);
    F.land = mix(far, smoothstep(-0.7 * w, 0.7 * w, s0), inB); F.sd = abs(s0) > 9.4 ? sign(s0) * 999.0 : s0 / t; if (inB < 0.99) F.sd = 999.0;
    F.sg = dot(up, sun); F.night = 1.0 - smoothstep(-0.13, 0.03, F.sg); F.day = smoothstep(0.10, 0.40, F.sg); F.dusk = clamp(1.0 - F.night - F.day, 0.0, 1.0);
    F.n0 = textureLod(uShoreT, uv, lod + 2.9).r * inB; F.n1 = textureLod(uShoreT, uv, lod + 3.9).r * inB; F.n2 = textureLod(uShoreT, uv, lod + 4.9).r * inB;   // how much land there is about, wider and wider
    F.az = vec2(dot(sun, E), dot(sun, N)); F.az = mix(F.az / max(length(F.az), 1e-3), vec2(-0.55, 0.65), F.night); F.mpp = ${f(111320)} / tpd * t; F.g = vec2(0.0); F.gf = vec2(0.0);
    /* the heights massed: a step of about three map px; the light on them from the sun by day and from a moon in the north-west by night */
    F.h = 0.0; F.broad = 0.0; F.q = 0.0; F.rid = 0.0;
    if (F.land > 0.002) {
      float l = lod + 1.0, s = exp2(l); vec2 d = vec2(s / uGround.y, s / uGround.z), m = vec2(${f(111320)} * cl, ${f(111320)}) / tpd * 2.0 * s;
      float hc = heightAt(uv, l), he = heightAt(uv + vec2(d.x, 0.0), l), hw = heightAt(uv - vec2(d.x, 0.0), l), hn = heightAt(uv - vec2(0.0, d.y), l), hs = heightAt(uv + vec2(0.0, d.y), l);
      vec2 g = vec2(he - hw, hn - hs) / m, a = F.az;
      float lf = lod - 0.6, sf = exp2(max(lf, 0.0)); vec2 df = vec2(sf / uGround.y, sf / uGround.z), mf = vec2(${f(111320)} * cl, ${f(111320)}) / tpd * 2.0 * sf;
      vec2 gf = vec2(heightAt(uv + vec2(df.x, 0.0), lf) - heightAt(uv - vec2(df.x, 0.0), lf), heightAt(uv - vec2(0.0, df.y), lf) - heightAt(uv + vec2(0.0, df.y), lf)) / mf;
      F.g = g * inB; F.gf = gf * inB; F.h = hc * inB; F.broad = (heightAt(uv, lod + 2.4) * 0.55 + hc * 0.45) * inB; F.q = -(dot(g, a) * 26.0 + dot(gf, a) * 4.2) * inB; F.rid = (hc - 0.25 * (he + hw + hn + hs)) * inB;
    }
    F.z = textureLod(uDepthT, uv, 0.0).r; F.z = F.z * F.z * 10000.0; F.nh = max(dot(up, normalize(sun + eye)), 0.0);
    vec2 tj = vec2((lon - 122.0) / 24.0, (46.0 - lat) / 22.0); bool inJ = tj.x > 0.0 && tj.x < 1.0 && tj.y > 0.0 && tj.y < 1.0;
    float lv = inJ ? texture2D(uLightsJ, tj).r : texture2D(uLightsW, vec2((lon + 180.0) / 360.0, (90.0 - lat) / 180.0)).r; F.lamp = lv * lv; F.glow = 0.0;
    if (inJ && F.sg < 0.12) for (int i = 0; i < 8; i++) { float a = float(i) * 0.785398, b = textureLod(uLightsJ, tj + vec2(cos(a) / (24.0 * cl), sin(a) / 22.0) * 0.20, 0.0).r; F.glow += b * b * 0.125; } else F.glow = F.lamp;
    vec4 s = seasonSigns(lat, lon, F.h, vn2(vec2(lon * cl, lat) * 9.0 + 7.0), F.own); { float on = step(1e-4, uSeason), hue = (s.a * 255.0 - 128.0) * on; F.snow = s.r * on; F.bloom = s.g * on; F.leaf = s.b * on; F.fresh = max(hue, 0.0) / 127.0; F.turned = max(-hue, 0.0) / 128.0; }
    return F;
  }
  float grainOf(vec2 p){ return (vn2(p * 0.9) * 0.55 + vn2(p * 1.9 + 3.0) * 0.45 - 0.5) * 0.6 + (h2(floor(gl_FragCoord.xy)) - 0.5) * 0.35; }   // the paper's tooth
  /** Windows lit by night: small squares on a grid of g map px, as many as there is light. 1 inside one. */
  float windowsAt(Facts F, float g, float most, float size){ vec2 q = F.p / g, i = floor(q), e = abs(fract(q) - 0.5); float on = step(h2(i + vec2(17.0, 5.0)), min(F.lamp * 1.5 + F.glow * 0.25, most) * ss(0.02, 0.10, F.glow + 0.3 * F.lamp)); return on * F.land * (1.0 - ss(size - 0.06, size + 0.06, max(e.x, e.y))) * (0.65 + 0.35 * h2(i)); }
`;
export const FACTS = factsFor(GROUND);

export const METAL = `
  vec3 goldAt(float x){ vec3 g = mix(${c('#2f1c07')}, ${c('#7d5419')}, ss(0.0, 0.28, x)); g = mix(g, ${c('#c2923a')}, ss(0.20, 0.50, x)); g = mix(g, ${c('#ecca78')}, ss(0.44, 0.74, x)); return mix(g, ${c('#fff6d6')}, ss(0.70, 1.0, x)); }
  /** Flakes of leaf over cells of g map px, as many as much says (0..1), each cut askew. x: its cover, y: how it lies to the light (0..1, its own; it glints as the Earth turns under the pointer). */
  vec2 flakesAt(vec2 p, float g, float much, float size, float seed){
    vec2 q = p / g, i = floor(q); float a = h2(i + seed + 2.7) * 3.1416, s = size * (0.5 + 0.9 * h2(i + seed + 7.7)), aa = 0.6 / (g * uDpr * uK);
    vec2 d = fract(q) - 0.5 - 0.44 * (vec2(h2(i + seed + 5.3), h2(i + seed + 1.9)) - 0.5); d = mat2(cos(a), sin(a), -sin(a), cos(a)) * d;
    return vec2(step(h2(i + seed) + 1e-4, much) * (1.0 - ss(-aa, aa, max(abs(d.x) - s * (0.35 + 0.65 * h2(i + seed + 3.3)), abs(d.y) - s * 0.62))), 0.5 + 0.5 * sin(6.2832 * (h2(i + seed + 8.1) + dot(gTurn, vec2(9.0, 7.0)))));
  }
`;
export const CONTOURS = `
  vec3 massAt(Facts F, float more){
    float l = F.lod + more, s = exp2(l); vec2 d = vec2(s / uGround.y, s / uGround.z); float a = heightAt(F.uv + vec2(-d.x, -d.y), l), b = heightAt(F.uv + vec2(0.0, -d.y), l), c = heightAt(F.uv + vec2(d.x, -d.y), l), e = heightAt(F.uv + vec2(-d.x, 0.0), l), f = heightAt(F.uv, l), g = heightAt(F.uv + vec2(d.x, 0.0), l), h = heightAt(F.uv + vec2(-d.x, d.y), l), i = heightAt(F.uv + vec2(0.0, d.y), l), j = heightAt(F.uv + d, l);
    return vec3((4.0 * f + 2.0 * (b + e + g + i) + a + c + h + j) / 16.0, ((c + 2.0 * g + j) - (a + 2.0 * e + h)) / 8.0 / exp2(more) / F.cl, ((a + 2.0 * b + c) - (h + 2.0 * i + j)) / 8.0 / exp2(more));
  }
  float contourAt(float h, float slope, float every, float w){ float aa = 0.55 / (uDpr * uK), s = max(slope, every * 0.02), d = abs(fract(h / every - 0.5) - 0.5) * every / s; return mix(1.0 - ss(w - aa, w + aa, d), min(2.0 * w * s / every, 1.0), ss(0.30, 0.62, s / every)) * step(every * 0.5, h); }
`;
