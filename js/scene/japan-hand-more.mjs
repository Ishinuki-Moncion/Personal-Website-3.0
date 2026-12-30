import { METAL as GOLD_METAL, f } from './japan-hand-kit.mjs?v=1';

export const SMALL = `
  uniform float uFuji, uFlow;
  vec3 fujiOver(vec3 col, Facts F, vec3 body, vec3 foot, vec3 snow, vec3 key){
    vec2 p = vec2((F.ll.x - 138.73) * cos(radians(F.ll.y)), F.ll.y - 35.36) * ${f(+(279 / 10.2).toFixed(3))} * uLens.z / (uDpr * uK * 279.0) + vec2(0.0, 1.5); if (abs(p.x) > 28.0 || p.y < -2.0 || p.y > 24.0) return col;
    float a = abs(p.x), t = clamp((a - 2.0) / 25.0, 0.0, 1.0), top = a < 2.0 ? 20.0 - 0.6 * step(a, 0.9) : 20.0 * pow(1.0 - t, 1.85) + (p.x > 0.0 ? 0.7 * exp(-pow((p.x - 9.0) / 1.9, 2.0)) : 0.0), sl = a < 2.0 ? 1.0 : length(vec2(1.0, 1.48 * pow(1.0 - t, 0.85))), d = (p.y - top) / sl;
    float m = (1.0 - ss(-0.35, 0.35, d)) * ss(-0.5, 5.5, p.y), zig = abs(fract(p.x * 0.24 + 0.11 * sin(p.x * 1.4)) - 0.5) * 2.0, cap = ss(-0.35, 0.35, p.y - (20.0 * (1.0 - uFuji) - 3.0 + 4.4 * zig + 0.05 * p.x)) * step(0.02, uFuji);
    col = mix(col, mix(foot, body, ss(0.05, 0.75, p.y / 20.0)), m); col = mix(col, snow, m * cap); col = mix(col, key, m * ss(0.5, 3.6, p.x - 0.12 * (20.0 - p.y)) * 0.20);
    return mix(col, key, (1.0 - ss(0.10, 0.62, abs(d))) * ss(1.5, 8.0, p.y) * 0.9);
  }
  vec3 snowOver(vec3 col, Facts F, vec3 white, float much){
    float own; vec4 s = seasonSigns(F.ll.y, F.ll.x, max(F.h, 260.0), 0.5, own);
    /* thinning out from the islands' backbone: soon on the Pacific's side, slowly over the Sea of Japan */
    float la = F.ll.y, axis = la < 36.0 ? mix(131.0, 138.0, (la - 33.0) / 3.0) : la < 39.0 ? mix(138.0, 140.8, (la - 36.0) / 3.0) : mix(140.8, 142.8, clamp((la - 39.0) / 4.0, 0.0, 1.0)), off = (F.ll.x - axis) * cos(radians(la));
    float m = uSeason * ss(0.12, 0.90, s.r) * ss(-6.2, -1.6, off) * (1.0 - ss(1.2, 3.8, off)), k = 0.0; if (m < 0.01) return col;
    vec3 L[3] = vec3[3](vec3(8.5, 0.95, 1.5), vec3(6.0, 0.62, 1.05), vec3(4.6, 0.42, 0.75));
    for (int i = 0; i < 3; i++) { float g = L[i].x; vec2 q = (F.p + vec2(sin(uFlow * 0.4 + g) * 2.0, uFlow * L[i].z * 2.4)) / g, c = floor(q); float r = h2(c + vec2(31.0, 11.0)), rad = L[i].y * (0.7 + 0.6 * r), d = length(fract(q) - 0.18 - 0.64 * vec2(h2(c + vec2(g, 0.0)), h2(c + vec2(0.0, 7.0 * g)))) * g; k = max(k, (1.0 - ss(rad - 0.3, rad + 0.3, d)) * step(r, 0.62 * m * much) * (1.0 - 0.15 * float(i))); }
    return mix(col, white, k);
  }
`;

export const METAL = GOLD_METAL + `
  /** The towns' lights as leaf: dust where a village is, cut flakes where a city is. x: its cover, y: how it lies. */
  vec2 leafTowns(Facts F, float k){
    float want = ss(0.012, 0.42, F.glow * 0.8 + F.lamp * 0.9), big = ss(0.16, 0.55, F.glow + 0.5 * F.lamp); vec2 a = flakesAt(F.p, 1.55 * k, 0.75 * want, 0.36, 3.0), b = flakesAt(F.p + 0.7, 2.5 * k, 0.62 * big, 0.40, 21.0), d = flakesAt(F.p + 1.9, 4.1 * k, 0.34 * big * big, 0.36, 47.0), m = a; if (b.x > m.x) m = b; if (d.x > m.x) m = d; return vec2(m.x * F.land, m.y);
  }
`;
export const CLOUDS = `
  float barAt(vec2 p, vec4 b, float d, float k){ float e = length(vec2(max(max(b.x - p.x, p.x - b.y), 0.0), p.y - b.z)) - b.w, t = clamp(0.5 + 0.5 * (d - e) / k, 0.0, 1.0); return mix(d, e, t) - k * t * (1.0 - t); }
`;
