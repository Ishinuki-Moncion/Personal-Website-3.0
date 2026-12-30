import { CONTOURS, by, c } from './japan-hand-kit.mjs?v=1';
import { CLOUDS, METAL } from './japan-hand-more.mjs?v=1';

const PRINT = `
  vec3 tones(vec3 plain, vec3 a, vec3 b, vec3 d, vec3 e, vec3 g, vec3 k, float a1, float a2, float hill, float hi){ return mix(plain, mix(mix(mix(d, b, a1), a, a2), mix(mix(k, g, a1), e, a2), hi), hill); }
  /** The hour wiped across the water: peach where the sun goes down, rose, violet, indigo where it is night already. */
  vec3 duskWipe(float s){ vec3 d = mix(${c('#1a2650')}, ${c('#434883')}, ss(-0.12, -0.03, s)); d = mix(d, ${c('#a4668f')}, ss(-0.03, 0.05, s)); d = mix(d, ${c('#e6987b')}, ss(0.05, 0.13, s)); return mix(d, ${c('#f4c998')}, ss(0.13, 0.24, s)); }
  /** The rings the printer's pad leaves in a wide flat field (zara-zuri): faint arcs, no two alike. */
  float padAt(vec2 p){ float s = 0.0; for (int j = 0; j < 2; j++) { vec2 q = p / 74.0 + float(j) * vec2(0.5, 0.43), i = floor(q), o = i + 0.5 + 0.34 * (vec2(h2(i + 1.3), h2(i + 4.1)) - 0.5), e = q - o; float d = length(e); s += (vn2(vec2(d * 30.0 + h2(i) * 50.0, atan(e.y, e.x) * 1.4 + 9.0)) - 0.5) * (1.0 - ss(0.26, 0.60, d)); } return s; }
  vec3 printLand(Facts F, out float hill, out float hi, out float a1, out float a2, out float sn){
    vec3 m = F.land > 0.002 ? massAt(F, 1.25) : vec3(0.0); float q = -dot(m.yz, F.az) / F.mpp * 46.0 + 0.022 * (vn2(F.p * 0.6) - 0.5); hill = ss(150.0 - 40.0, 150.0 + 40.0, m.x + 26.0 * (vn2(F.p * 0.3) - 0.5)); hi = ss(680.0, 800.0, m.x); a1 = ss(-0.135, -0.105, q); a2 = ss(0.085, 0.115, q);
    vec3 l = mix(mix(tones(${c('#d79b78')}, ${c('#f4ae70')}, ${c('#a8646a')}, ${c('#47396a')}, ${c('#ffc890')}, ${c('#b87b7b')}, ${c('#584c84')}, a1, a2, hill, hi), tones(${c('#e4cf96')}, ${c('#a8bd8a')}, ${c('#6d9a7a')}, ${c('#30625b')}, ${c('#d6c39f')}, ${c('#8f8f7e')}, ${c('#4f5c6c')}, a1, a2, hill, hi), F.day),
      tones(${c('#1a2c4e')}, ${c('#284368')}, ${c('#1a2e50')}, ${c('#0d1a36')}, ${c('#3e5a84')}, ${c('#253b60')}, ${c('#132241')}, a1, a2, hill, hi), F.night);
    sn = ss(0.25, 0.55, F.snow) * F.own; vec3 white = mix(mix(mix(${c('#8088bb')}, ${c('#ffdabb')}, ss(-0.05, -0.01, q)), mix(${c('#a6c1da')}, ${c('#fdf8ec')}, ss(-0.07, -0.03, q)), F.day), mix(${c('#3b5785')}, ${c('#93adcc')}, ss(-0.05, 0.03, q)), F.night); return mix(l, white, sn);
  }
`;

const F1 = METAL + CLOUDS + CONTOURS + PRINT + `
  /** Thin bands of gold along the ring's edge, stepping with it; uPart: how far they still reach in (0: drawn aside, as they rest). */
  float bandsAt(vec2 p){
    float k = 5.0, d = 1e3; vec2 a = p - vec2(uPart, 0.0), b = p + vec2(uPart, 0.0);
    d = barAt(a, vec4(-460.0, -186.0, 178.0, 7.0), d, k); d = barAt(a, vec4(-460.0, -134.0, 199.0, 9.5), d, k); d = barAt(a, vec4(-460.0, -96.0, 224.0, 11.0), d, k); d = barAt(a, vec4(-460.0, -30.0, 252.0, 12.0), d, k);
    d = barAt(b, vec4(190.0, 460.0, -172.0, 6.5), d, k); d = barAt(b, vec4(126.0, 460.0, -194.0, 10.0), d, k); d = barAt(b, vec4(84.0, 460.0, -221.0, 12.0), d, k); d = barAt(b, vec4(14.0, 460.0, -251.0, 13.0), d, k);
    d = barAt(b, vec4(222.0, 460.0, 150.0, 5.0), d, k); d = barAt(b, vec4(196.0, 460.0, 166.0, 6.0), d, k); return barAt(a, vec4(-460.0, -226.0, -146.0, 5.5), d, k);
  }
  vec3 handAt(Facts F){
    float K = 279.0 * uDpr * uK / uLens.z; vec2 P = F.p * K; float near = clamp(0.42 * F.n0 + 0.35 * F.n1 + 0.23 * F.n2, 0.0, 1.0) * (1.0 - F.land), shore = ss(0.02, 0.52, near), lit = ss(-0.05, 0.02, F.sg);
    /* the sea: one blue, wiped paler to the shore and deeper to the top of the sheet; at dusk the hour's own run of colours; by night indigo with the shore still a little pale */
    vec3 noon = mix(mix(${c('#1f5788')}, ${c('#3a83a8')}, ss(0.0, 0.55, shore)), ${c('#86bfc6')}, ss(0.55, 1.0, shore) * mix(0.5, 1.0, F.own)); noon = mix(noon, ${c('#143f6e')}, 0.75 * ss(-0.15, 0.95, F.p.y * K / 279.0));
    vec3 dusk = mix(duskWipe(F.sg), ${c('#f8dfba')}, 0.28 * shore), dark = mix(mix(${c('#091530')}, ${c('#152a54')}, ss(0.0, 0.5, shore)), ${c('#2c4f84')}, ss(0.4, 1.0, shore)), sea = mix(mix(dusk, noon, F.day), dark, F.night);
    float wood = vn2(vec2(F.p.x * 0.014 + 3.0 * vn2(F.p * vec2(0.008, 0.04)), F.p.y * 0.42)) - 0.5; sea *= 1.0 + 0.10 * wood + 0.085 * padAt(P);
    /* the sun in the water: strokes the block leaves white, and at dusk leaf */
    float gi = pow(clamp((F.nh - 0.984) / 0.016, 0.0, 1.0), 1.4) * (1.0 - F.night), cy = floor(F.p.y / 3.1), sx = (F.p.x + h2(vec2(cy, 3.0 + cy)) * 13.0) / 13.0, rr = h2(vec2(floor(sx), cy)), u = fract(sx), v = fract(F.p.y / 3.1);
    sea = mix(sea, mix(goldAt(0.70 + 0.3 * rr), ${c('#fdf3dc')}, F.day), step(rr, gi * 0.72) * ss(0.05, 0.2, u) * (1.0 - ss(0.35 + 0.55 * rr, 0.5 + 0.5 * rr, u)) * (1.0 - ss(0.17, 0.29, abs(v - 0.5))) * step(0.0001, gi) * 0.92);
    float hill, hi, a1, a2, sn; vec3 land = printLand(F, hill, hi, a1, a2, sn), far = mix(mix(mix(duskWipe(F.sg + 0.035), ${c('#d8947a')}, 0.55), ${c('#ccc7a4')}, F.day), ${c('#132038')}, F.night) * (1.0 - 0.10 * ss(200.0, 900.0, F.h) * (1.0 - a2)); land = mix(far, land, F.own);
    vec3 col = mix(sea, land, F.land);
    /* the ink: ridges in Japan, a quiet line round the neighbours; round Japan the keyline is gold, brighter where the shore turns to the light, on a hair of ink */
    float wob = 0.85 + 0.5 * vn2(F.p * 0.16), ev = max(F.night, 0.55 * F.dusk * ss(0.12, 0.0, F.sg)); vec3 key = ${by('#1b2a43', '#2a2348', '#050a18')};
    col = mix(col, key, ss(26.0, 70.0, F.rid) * F.land * hill * 0.40 * F.own * (1.0 - 0.6 * sn)); col = mix(col, key, (1.0 - ss(0.12 * wob, 0.55 * wob, abs(F.sd - 0.05))) * 0.34 * (1.0 - F.own));
    col = mix(col, key, (1.0 - ss(0.14, 0.55, abs(F.sd - 0.50))) * 0.85 * F.own); float turn = vn2(F.ll * vec2(1.0, 1.25) + 3.0 + gTurn * 9.0), line = 1.0 - ss(0.20 * wob, 0.62 * wob, abs(F.sd + 0.22)); col = mix(col, goldAt(mix(mix(0.52, 0.60, F.day), 0.40, F.night) + 0.38 * turn), line * F.own * mix(0.45, 0.96, ss(0.03, 0.16, F.n1)));
    /* the towns by night: leaf, and a warm breath of it on the paper round them */
    col = mix(col, ${c('#8a5a22')}, clamp(F.glow * 0.9, 0.0, 0.42) * ev * F.land); if (ev > 0.004 && F.land > 0.002) { vec2 lf = leafTowns(F, 1.0); col = mix(col, goldAt(0.42 + 0.58 * lf.y), lf.x * ev); }
    col = mix(col, ${by('#163c63', '#352e60', '#040919')}, ss(0.64, 1.0, F.r) * (0.55 + 0.45 * ss(-0.4, 0.9, F.p.y * K / 279.0)) * 0.72);
    col = snowOver(fujiOver(col, F, ${by('#3f6f9c', '#c2563c', '#1d3763')}, ${by('#86aeb6', '#e09a72', '#33547f')}, ${by('#fdf8ec', '#ffdcc0', '#a4bcd9')}, key), F, ${by('#ffffff', '#fff1e2', '#c3d3e8')}, 0.42);
    /* the gold clouds: whole at the rim, broken into dust toward the middle until only their outline is left (leaf is laid or it is not: it is never thinned with the blue) */
    if (F.r > 0.66 || uPart > 0.5) {   // (nowhere else is there any)
    float d = bandsAt(P) / K, whole = ss(0.79, 0.965, F.r), inside = 1.0 - ss(-0.45, 0.45, d), sheen = clamp(0.62 + dot(gTurn, vec2(2.6, 2.0)) + 0.10 * dot(P / 279.0, vec2(-0.45, 0.60)) + 0.18 * (vn2(P * vec2(0.010, 0.06)) - 0.5) + 0.14 * (vn2(F.p * 1.3) - 0.5), 0.0, 1.0) * mix(1.0, 0.66, F.night); vec3 warm = mix(vec3(1.05, 0.93, 0.80), vec3(1.0), max(F.day, F.night));
    float tooth = vn2(F.p * 1.9 + 4.0) * 0.5 + h2(floor(F.p * 1.7)) * 0.5; col = mix(col, goldAt(sheen + 0.12 * (tooth - 0.5)) * warm, inside * ss(-0.10, 0.10, whole * 1.25 - 0.10 - tooth));
    col = mix(col, goldAt(min(1.0, sheen + 0.18)) * warm, (1.0 - ss(0.20, 0.72, abs(d + 0.35))) * mix(0.75, 1.0, whole));
    vec2 dust = flakesAt(P + 0.4, 2.3, 0.50 * exp(-max(d, 0.0) / 6.5) * ss(0.72, 0.94, F.r) * step(0.0, d), 0.34, 71.0); col = mix(col, goldAt((0.35 + 0.65 * dust.y) * mix(1.0, 0.7, F.night)) * warm, dust.x);
    }
    return col * (1.0 + 0.075 * grainOf(F.p));
  }
`;

const F2 = METAL + CLOUDS + CONTOURS + PRINT + `
  /** One bank of cloud, low, and away from the name on the page's left. */
  float bankAt(vec2 p){
    float k = 8.0, d = 1e3; vec2 a = p - vec2(uPart, 0.0), b = p + vec2(uPart, 0.0);
    d = barAt(b, vec4(224.0, 460.0, -146.0, 6.0), d, k); d = barAt(b, vec4(176.0, 460.0, -168.0, 10.0), d, k); d = barAt(b, vec4(132.0, 460.0, -200.0, 16.0), d, k); d = barAt(b, vec4(58.0, 460.0, -238.0, 19.0), d, k); return barAt(b, vec4(-24.0, 460.0, -268.0, 12.0), d, k);
  }
  /** Leaf as it lies on an old screen: laid in squares, each a breath lighter or darker than the next, where two lie over each other a hair lighter; the light on it is one broad fall and nothing else. */
  float leafLight(vec2 p, float seed){ vec2 g = (p + vec2(3.0, 9.0)) / 34.0, e = abs(fract(g) - 0.5); return 0.565 + 0.050 * (h2(floor(g) + seed) - 0.5) + 0.050 * (vn2(p * vec2(0.9, 0.35)) - 0.5) + 0.030 * (vn2(p * 2.1) - 0.5) + 0.030 * ss(0.476, 0.490, max(e.x, e.y)); }
  /** The waves as overlapping scales, wrapped on the ball: how far to the nearest line, map px. */
  float scalesAt(Facts F, float s){
    float k = asin(min(F.r, 0.9995)) / max(F.r, 1e-4) / 1.15; vec2 p = F.p * k; float row = floor(p.y / (s * 0.5));
    for (int j = -2; j < 2; j++) { float n = row + float(j), x = fract(p.x / s - 0.5 * mod(n, 2.0) + 0.5) - 0.5, d = length(vec2(x * s, p.y - n * s * 0.5)); if (d < s * 0.5) return min(min(abs(d - s * 0.475), abs(d - s * 0.335)), abs(d - s * 0.195)); }
    return 9.0;
  }
  vec3 handAt(Facts F){
    float K = 279.0 * uDpr * uK / uLens.z; vec2 P = F.p * K; float near = clamp(0.42 * F.n0 + 0.35 * F.n1 + 0.23 * F.n2, 0.0, 1.0) * (1.0 - F.land), shore = ss(0.02, 0.60, near);
    /* the sea: lapis, the print's dusk laid over it thinly, black lacquer by night */
    vec3 noon = mix(mix(${c('#17427a')}, ${c('#1f5a92')}, shore), ${c('#0f2f60')}, 0.8 * ss(0.0, 1.0, F.r * F.r)), dusk = mix(mix(mix(mix(${c('#101a42')}, ${c('#33377a')}, ss(-0.12, -0.03, F.sg)), ${c('#7d4a83')}, ss(-0.03, 0.05, F.sg)), ${c('#b8636f')}, ss(0.05, 0.13, F.sg)), ${c('#d99070')}, ss(0.13, 0.24, F.sg)), dark = mix(${c('#04070f')}, ${c('#0a1530')}, shore), sea = mix(mix(dusk, noon, F.day), dark, F.night) * (1.0 + 0.12 * (vn2(F.p * 0.045) - 0.5));
    /* the scales, drawn only where the light lies on the water, and thinning out from there: the rest of the sea is still */
    float lies = mix(0.16 + 0.84 * ss(0.900, 0.9990, F.nh), 0.18 + 0.60 * ss(-0.10, 0.85, dot(P / 279.0, vec2(0.62, -0.78))), F.night), wave = 1.0 - ss(0.16, 0.66, scalesAt(F, 17.0)); sea = mix(sea, ${by('#d9c68f', '#f3c795', '#a47f3c')}, wave * lies * (0.55 + 0.45 * vn2(F.p * 0.03 + 6.0)) * mix(0.62, 0.50, F.night));
    /* the mainland: a ground of old gold, whole along the shore that faces Japan and thinning to dust toward the page's name; by night gold dust on lacquer, thicker where the hills stand to the moon */
    float q = -(dot(F.g, F.az) * 20.0), lie = dot(P / 279.0, vec2(0.80, -0.60)), whole = ss(-0.98, -0.30, lie + 0.10 * (vn2(P * 0.02 + 8.0) - 0.5)); vec3 tone = mix(vec3(1.02, 0.88, 0.80), vec3(1.0, 0.985, 0.95), F.day), G = goldAt(leafLight(P, 1.0) - 0.16 * (1.0 - whole) + 0.05 * clamp(q, -0.8, 0.8)) * tone, lac = ${c('#080a10')};
    vec2 du = vec2(0.0); if (F.night > 0.002 && F.own < 0.999 && F.land > 0.002) du = flakesAt(P, 1.35, clamp(0.10 + 0.26 * ss(-0.10, 0.35, q) + 0.10 * ss(200.0, 1500.0, F.h), 0.0, 0.5), 0.34, 5.0); float tooth = 0.55 * vn2(P * 1.7 + 4.0) + 0.45 * h2(floor(P * 1.5) + 2.0); vec3 under = sea * 0.62 + goldAt(0.24) * 0.16, far = mix(mix(under, G, ss(-0.12, 0.12, whole * 1.30 - 0.12 - tooth)), mix(lac, goldAt(0.22 + 0.42 * du.y), du.x * 0.85), F.night);
    float hill, hi, a1, a2, sn; vec3 land = printLand(F, hill, hi, a1, a2, sn); land *= mix(1.0, 0.90, F.day);
    vec3 pearl = mix(mix(${c('#7fb0b6')}, ${c('#b9a2c8')}, ss(0.30, 0.70, vn2(P * 0.05 + 4.0))), ${c('#d6d8cf')}, ss(0.35, 0.8, vn2(P * 0.11 + 9.0))) * (0.50 + 0.34 * ss(-0.10, 0.08, q)); land = mix(land, mix(mix(${c('#0c1322')}, ${c('#1a2c42')}, a1 * hill), pearl, sn), F.night * 0.92);
    vec3 col = mix(sea, mix(far, land, F.own), F.land);
    float ev = max(F.night, 0.55 * F.dusk * ss(0.12, 0.0, F.sg)); col = mix(col, ${c('#6b4417')}, clamp(F.glow * 0.8, 0.0, 0.40) * ev * F.land); if (ev > 0.004 && F.land > 0.002) { vec2 lf = leafTowns(F, 1.1); col = mix(col, goldAt(0.44 + 0.56 * lf.y), lf.x * ev); }
    /* the line: ink, and gold outside it round Japan; the neighbours have the ink alone */
    float wob = 0.8 + 0.6 * vn2(F.p * 0.13); col = mix(col, ${by('#1a1a24', '#1c1424', '#020308')}, (1.0 - ss(0.16 * wob, 0.62 * wob, abs(F.sd - 0.18))) * mix(0.45 * (1.0 - 0.8 * F.night), 0.88, F.own));
    col = mix(col, goldAt(mix(0.56, 0.42, F.night) + 0.36 * vn2(F.p * 0.045 + 3.0)) * mix(tone, vec3(1.0), F.night), (1.0 - ss(0.24, 0.66, abs(F.sd + 0.62))) * mix(0.30 * F.night, 0.92 * mix(0.45, 1.0, ss(0.03, 0.16, F.n1)), F.own));
    col = mix(col, ${c('#15161f')}, ss(28.0, 76.0, F.rid) * F.land * hill * 0.40 * F.own * (1.0 - 0.7 * sn)); col *= 1.0 - 0.42 * ss(0.66, 1.0, F.r);
    col = snowOver(fujiOver(col, F, ${by('#33638c', '#a94f3e', '#152a44')}, ${by('#7fa8a4', '#d3906a', '#24425e')}, ${by('#fbf6e8', '#ffe2c0', '#c3ccd2')}, ${c('#14121c')}), F, ${by('#fffaf0', '#ffe9cf', '#c9cfd4')}, 0.30);
    /* the clouds: the same old gold, a soft shadow under them, their outline pressed in; by night dust again, thick at the foot */
    if (F.r > 0.66 || uPart > 0.5) {   // (nowhere else is there any)
    float d = bankAt(P) / K, inside = 1.0 - ss(-0.45, 0.45, d), cx = clamp(leafLight(P + 40.0, 7.0) - 0.09 + 0.22 * exp(-pow((dot(P / 279.0, vec2(0.86, 0.50)) - 0.16 - dot(gTurn, vec2(7.0, 5.0))) / 0.22, 2.0)) + 0.10 * ss(0.2, 0.9, P.x / 279.0), 0.0, 1.0); col *= 1.0 - 0.26 * exp(-max(d, 0.0) / 3.5) * (1.0 - inside) * (1.0 - F.night);
    vec2 cd = flakesAt(P + 0.6, 1.5, 0.30 + 0.42 * ss(-150.0, -270.0, P.y), 0.36, 31.0); vec3 cg = mix(goldAt(cx) * tone, mix(lac, goldAt(0.24 + 0.46 * cd.y), cd.x), F.night); col = mix(col, cg, inside);
    col = mix(col, goldAt(mix(0.80, 0.52, F.night)) * tone, (1.0 - ss(0.18, 0.62, abs(d + 0.4))) * 0.85); col = mix(col, goldAt(0.30), (1.0 - ss(0.12, 0.50, abs(d + 2.6))) * 0.40 * (1.0 - F.night));
    vec2 sd2 = flakesAt(P + 0.4, 2.6, 0.30 * exp(-max(d, 0.0) / 9.0) * step(0.0, d), 0.32, 71.0); col = mix(col, goldAt((0.30 + 0.6 * sd2.y) * mix(1.0, 0.75, F.night)) * tone, sd2.x);
    }
    return col * (1.0 + 0.05 * grainOf(F.p));
  }
`;

const T1 = CONTOURS + `
  vec2 fromPlace(Facts F, float lon, float lat){ return vec2((F.ll.x - lon) * cos(radians(F.ll.y)), F.ll.y - lat) * ${(279 / 10.2).toFixed(3)} * uLens.z / (uDpr * uK * 279.0); }
  float hair(float d, float w){ float aa = 0.55 / (uDpr * uK); return 1.0 - ss(w - aa, w + aa, abs(d)); }
  vec3 handAt(Facts F){
    float K = 279.0 * uDpr * uK / uLens.z, day = F.day, low = F.dusk, ev = max(F.night, 0.70 * F.dusk * ss(0.12, 0.0, F.sg)); vec2 P = F.p * K; vec3 amber = ${c('#ff9a3c')};
    /* the glass: black, the floor of the sea engraved in it at a tenth of the strength, and one soft light lying in it: broad and white at noon, low and warm at dusk */
    float soft = ss(0.80, 1.0, F.nh), core = ss(0.978, 1.0, F.nh), d1_ = max(F.day, F.mid); vec3 sea = ${c('#050709')} + vec3(0.088, 0.096, 0.106) * d1_ * (0.42 + 1.25 * soft * soft) + vec3(0.15, 0.16, 0.175) * d1_ * core * core;
    sea += low * (1.0 - d1_) * (vec3(0.105, 0.064, 0.038) * ss(-0.06, 0.24, F.sg) + amber * 0.66 * pow(ss(0.988, 1.0, F.nh), 1.6));
    float zs = abs(fract(F.z / 1500.0 - 0.5) - 0.5) * 1500.0 / max(fwidth(F.z) * uDpr * uK, 40.0); sea += vec3(0.052, 0.058, 0.064) * (1.0 - ss(0.10, 0.62, zs)) * ss(300.0, 1200.0, F.z) * (0.38 + 0.62 * day + 0.3 * low);
    /* the land: satin, a flat tone for each step of height, the light laid softly over it from where the sun stands */
    vec3 m = F.land > 0.002 ? massAt(F, 1.35) : vec3(0.0); float every = K > 1.12 ? 400.0 : 250.0, slope = length(m.yz), face = slope > 1e-3 ? dot(-m.yz / slope, F.az) : 0.0, form = face * (1.0 - exp(-slope / 60.0)), fine = -dot(F.g, F.az) * 9.0, step_ = floor(m.x / every), up1 = max(ss(-0.10, 0.06, F.sg), F.night);
    float base = mix(0.066, 0.290, day) + 0.026 * min(step_, 7.0) * (0.35 + day), key = mix(mix(1.35, 0.92, day), 0.28, F.night) * up1, lum = base * mix(0.45 + 0.55 * up1, 1.0, max(day, F.night)) + key * (0.17 * form + 0.10 * clamp(fine, -0.8, 0.8) + 0.03);
    lum += 0.19 * ss(0.25, 0.60, F.snow) * mix(0.30, 1.0, max(day, 0.55 * low * ss(-0.03, 0.12, F.sg))) * (0.85 + 0.45 * form); vec3 sunny = mix(vec3(1.0), vec3(1.0, 0.80, 0.60), low), metal = max(lum, 0.0) * mix(vec3(0.95, 1.0, 1.05), sunny * 1.08, low * ss(-0.2, 0.5, form));
    /* the lines */
    float wide = mix(0.13, 0.44, abs(face)), ln = contourAt(m.x, slope, every, wide), bright = mix(mix(0.80, 0.86, day), 0.34, F.night) * up1; metal = mix(metal, face > 0.0 ? mix(metal, sunny, bright) : metal * mix(0.10, 0.45, F.night), ln * mix(0.40, 0.95, abs(face)) * F.own);
    vec3 other = ${c('#0b0e11')} + vec3(0.150, 0.160, 0.172) * d1_ * (1.0 + 0.35 * form) + vec3(0.070, 0.050, 0.036) * low * (1.0 - d1_) * ss(-0.06, 0.2, F.sg) * (1.0 + 0.8 * form); vec3 col = mix(sea, mix(other, metal, F.own), F.land);
    /* the shore: one hairline */
    col = mix(col, mix(vec3(0.86, 0.91, 0.95), vec3(0.40, 0.45, 0.50), F.night), hair(F.sd, mix(0.16, 0.34, F.own)) * mix(0.26, 0.92, F.own));
    /* the lit towns: exact round points on one grid, each as large as its light is strong */
    vec2 cell = fract(F.p / 2.4) - 0.5; float want = clamp(F.lamp * 0.95 + F.glow * 0.50 - 0.035, 0.0, 1.0), pt = 1.0 - ss(-0.10, 0.12, length(cell) - 0.46 * pow(want, 0.42)); col = mix(col, mix(amber, ${c('#fff0d8')}, ss(0.25, 0.9, want)), pt * ss(0.0, 0.03, want) * mix(0.35, 1.0, ss(0.02, 0.35, want)) * F.land * ev * mix(0.40, 1.0, F.own)); col += amber * 0.10 * clamp(F.glow, 0.0, 0.6) * ev * F.land;
    /* where one can go: Tokyo, a ring and a rule to its name */
    vec2 t = fromPlace(F, 139.767, 35.681); float rg = hair(length(t) - 4.4, 0.30) + (1.0 - ss(0.75, 1.25, length(t))), e1 = clamp((t.x * 0.8 - t.y * 0.6 - 4.6) / 17.0, 0.0, 1.0); vec2 a = vec2(0.86, -0.51) * 4.6, b = vec2(24.0, -14.0), d1 = t - a, bb = b - a; float h1_ = clamp(dot(d1, bb) / dot(bb, bb), 0.0, 1.0); float rule = hair(length(d1 - bb * h1_), 0.20) + hair(t.y + 14.0, 0.20) * step(24.0, t.x) * step(t.x, 34.0 + 8.0 / uK); col = mix(col, amber, clamp(rg + rule, 0.0, 1.0));
    /* the edge of the glass */
    col *= 1.0 - 0.55 * ss(0.70, 1.0, F.r); col += vec3(0.10, 0.12, 0.135) * pow(clamp(F.r, 0.0, 1.0), 26.0) * (0.25 + 0.75 * ss(-0.3, 1.0, dot(P / 279.0, vec2(-0.5, 0.86))));
    return col + (h2(gl_FragCoord.xy + 7.0) - 0.5) * 0.010;
  }
`;

const T2 = CONTOURS + `
  /** What stands above a place in the picture, as wet ground smears it downward: x how much land, y how much town. */
  vec2 wetAt(Facts F){
    float dg = F.mpp / 111320.0, col_ = floor(F.p.x * uDpr * 0.8), j = h1(col_ * 0.137 + 3.0), land = 0.0, town = 0.0;
    for (int i = 0; i < 10; i++) {
      float t = (float(i) + 0.25 + 0.7 * j) / 10.0, y = 1.0 + 74.0 * t * t, x = (vn2(vec2(F.p.x * 0.22 + y, F.p.y * 0.35)) - 0.5) * (1.0 + 0.10 * y), w = exp(-y / 24.0); vec2 o = vec2(x / F.cl, y) * dg;
      land += w * ss(0.25, 0.9, textureLod(uShoreT, F.uv + vec2(o.x / 70.0, -o.y / 50.0), F.lod + 1.2 + 2.2 * t).r); vec2 q = F.tj + vec2(o.x / 24.0, -o.y / 22.0); if (q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0) { float b = texture2D(uLightsJ, q).r; town += w * b * b; }
    }
    return vec2(land, town) / 3.2;
  }
  vec3 handAt(Facts F){
    float K = 279.0 * uDpr * uK / uLens.z, day = max(F.day, F.mid), low = F.dusk * (1.0 - F.mid), lit = mix(mix(0.92, 0.72, day), 1.0, F.night), ev = max(F.night, 0.75 * F.dusk * ss(0.14, 0.0, F.sg)); vec2 P = F.p * K; vec3 cy = ${c('#1fe4ff')}, mg = ${c('#ff2f9e')}, vi = ${c('#6a2cff')}, hot = ${c('#ffe9f6')};
    /* which way a shore looks: cyan to the north-west, magenta to the south-east */
    vec2 sl = vec2(dFdx(F.sd), dFdy(F.sd)); float side = ss(-0.55, 0.55, dot(sl / max(length(sl), 1e-4), normalize(vec2(0.62, -0.78)))); vec3 tube = mix(mg, cy, side); float near = clamp(0.5 * F.n0 + 0.3 * F.n1 + 0.2 * F.n2, 0.0, 1.0);
    /* the wet ground: near black, smog by day, the sun going down in it at dusk, and what it gives back, in broken upright streaks */
    vec3 sea = mix(${c('#04030a')}, ${c('#071a26')}, day) + mix(vi * 0.030, cy * 0.105, day) * ss(1.0, 0.0, F.r) + mg * 0.055 * day * ss(0.2, 1.0, -P.y / 279.0 + 0.3 * F.r);
    vec3 sundown = mix(vec3(0.0), vi * 0.20, ss(-0.13, -0.02, F.sg)); sundown = mix(sundown, mg * 0.36, ss(-0.02, 0.07, F.sg)); sundown = mix(sundown, ${c('#ff4d4d')} * 0.56, ss(0.05, 0.13, F.sg)); sundown = mix(sundown, ${c('#ff8a3d')} * 0.72, ss(0.12, 0.22, F.sg)); sea = mix(sea, sea * 0.6 + sundown, low);
    float streak = vn2(vec2(F.p.x * 0.95, F.p.y * 0.035 + 5.0)) * 0.6 + vn2(vec2(F.p.x * 2.3, F.p.y * 0.09)) * 0.4, rough = vn2(vec2(F.p.x * 0.8, F.p.y * 2.6)); vec2 wet = F.land < 0.99 ? wetAt(F) : vec2(0.0); float brk = ss(0.25, 0.75, streak) * (0.55 + 0.9 * ss(0.35, 0.75, rough));
    sea += (mix(mg, vi, 0.35) * 0.34 * wet.x + (mix(mg, hot, ss(0.10, 0.45, wet.y)) * 1.15 + cy * 0.55 * ss(0.45, 0.8, vn2(vec2(F.p.x * 0.16, 3.0)))) * wet.y * ev) * brk * lit;
    float gi = ss(mix(0.955, 0.935, day), 1.0, F.nh); sea += mix(mix(${c('#ff9a4a')}, mg, 0.25), ${c('#bff4ff')}, day) * gi * gi * (0.35 + 0.65 * ss(0.4, 0.8, rough)) * (0.30 + 0.35 * streak) * (1.0 - F.night) * mix(1.15, 0.62, day);
    /* the land: dark, its slopes lit from both sides, its heights drawn as a projection of light */
    vec3 m = F.land > 0.002 ? massAt(F, 0.9) : vec3(0.0); float slope = length(m.yz), q = -(dot(F.g, F.az) * 20.0 + dot(F.gf, F.az) * 3.0), hi = ss(100.0, 1900.0, m.x); vec3 keyC = mix(mix(${c('#ff6f4a')}, ${c('#c9f8ff')}, day), cy, F.night), fillC = mix(mix(${c('#3d4dff')}, mg, day), mg, F.night);
    vec3 land = mix(${c('#080512')}, ${c('#0a1620')}, day) + vi * 0.045 * (1.0 - day) + keyC * pow(clamp(q, 0.0, 1.0), 1.15) * mix(mix(0.74, 0.86, day), 0.30, F.night) + fillC * pow(clamp(-q, 0.0, 1.0), 1.1) * mix(mix(0.42, 0.62, day), 0.30, F.night);
    land += mix(mix(vi, mg, ss(0.0, 0.45, hi)), cy, ss(0.35, 0.9, hi)) * contourAt(m.x, slope, K > 1.12 ? 500.0 : 300.0, 0.17) * mix(0.42, 0.55, F.night); land = mix(land, mix(mix(${c('#5a5fd0')}, ${c('#a24fb4')}, day), ${c('#d8f6ff')}, ss(-0.12, 0.16, q)) * mix(mix(0.62, 0.92, day), 0.42, F.night), 0.62 * ss(0.3, 0.6, F.snow) * F.own);
    vec3 other = mix(${c('#07050f')}, ${c('#0c1a22')}, day) + vi * 0.05 * ss(-0.1, 0.5, q); vec3 col = mix(sea, mix(other, land, F.own), F.land);
    /* the tubes: a white-hot thread, its colour round it, its breath on the ground */
    float w1 = exp(-F.sd * F.sd / 0.30), w2 = exp(-abs(F.sd) / 1.15), own = mix(0.22, 1.0, F.own); col += tube * (0.95 * w2 + 0.16 * near * (1.0 - F.land) + 0.05 * F.land) * own * lit; col = mix(col, mix(tube, hot, 0.72), w1 * own * mix(0.85, 0.95, lit));
    /* the towns: signs, upright, in the two colours and now and then a third; and their glow in the damp air */
    vec2 g = F.p / vec2(1.55, 2.5), i = floor(g), e = abs(fract(g) - 0.5); float want = min(F.lamp * 1.35 + F.glow * 0.30, 0.94), r = h2(i + 13.0), on = step(h2(i + 3.0), want * ss(0.015, 0.10, want)) * (1.0 - ss(0.30, 0.46, e.x)) * (1.0 - ss(0.24, 0.46, e.y)); vec3 sign_ = r < 0.52 ? mg : r < 0.88 ? cy : ${c('#ffd23c')};
    col += (mg * 0.95 + vi * 0.35) * pow(clamp(F.glow, 0.0, 1.0), 0.85) * ev * mix(0.35, 0.70, F.land); col = mix(col, mix(sign_, hot, 0.25 + 0.55 * step(0.72, h2(i + 29.0))), on * F.land * ev * mix(0.6, 1.0, F.own));
    /* rain, by night: rings where a drop has fallen, and drops caught in the light */
    float rain = ss(0.35, 1.0, F.night) * (1.0 - F.land); if (rain > 0.01) {
      for (int k = 0; k < 2; k++) { float s = k == 0 ? 25.0 : 17.0; vec2 c0 = F.p / s + float(k) * 7.3, id = floor(c0); float ph = fract(uFlow * 0.55 + h2(id + 2.0)), rr = length(fract(c0) - 0.32 - 0.36 * vec2(h2(id + 5.0), h2(id + 8.0))) * s, R = 1.0 + 7.5 * ph; col += mix(cy, mg, h2(id + 1.0)) * exp(-pow((rr - R) / 0.42, 2.0)) * (1.0 - ph) * (1.0 - ph) * (0.16 + 0.9 * min(wet.x * 0.5 + wet.y * 2.0, 0.7)) * rain * step(h2(id + 11.0), 0.40); }
      vec2 c1 = vec2(F.p.x + 0.10 * F.p.y, F.p.y + uFlow * 46.0) / vec2(4.6, 21.0), id = floor(c1), f1 = fract(c1); float dr = step(h2(id + 17.0), 0.16) * (1.0 - ss(0.035, 0.085, abs(f1.x - 0.2 - 0.6 * h2(id + 19.0)))) * ss(0.0, 0.10, f1.y) * (1.0 - ss(0.14, 0.42, f1.y)); col += mix(${c('#9fe9f7')}, hot, 0.4) * dr * rain * (0.16 + 0.9 * min(wet.y * 2.0 + wet.x * 0.35, 0.8));
    }
    col = fujiOver(col, F, mix(mg, cy, day) * 0.45, ${c('#090614')}, mix(${c('#a9dcff')}, ${c('#e9fbff')}, day) * mix(0.72, 1.0, day), mix(tube, hot, 0.5)); col *= 1.0 - mix(0.62, 0.40, low) * ss(0.58, 1.0, F.r);
    return max(col, 0.0) * (1.0 + 0.06 * grainOf(F.p));
  }
`;

const T3 = METAL + CLOUDS + CONTOURS + `
  vec3 foilAt(float x, Facts F, float own){ float t = 0.5 + 0.5 * sin(6.2832 * (dot(F.tilt, vec2(1.7, 1.2)) + dot(gTurn, vec2(9.0, 7.0)) + own)); return goldAt(x) * mix(mix(${c('#ffab94')}, ${c('#fff3e2')}, ss(0.05, 0.50, t)), ${c('#eefadb')}, ss(0.70, 1.0, t)) * 1.03; }   // rose, gold, a breath of green
  float bandsAt(vec2 p){
    float k = 6.0, d = 1e3; vec2 a = p - vec2(uPart, 0.0), b = p + vec2(uPart, 0.0);
    d = barAt(a, vec4(-460.0, -170.0, 186.0, 9.0), d, k); d = barAt(a, vec4(-460.0, -112.0, 211.0, 12.0), d, k); d = barAt(a, vec4(-460.0, -58.0, 243.0, 15.0), d, k);
    d = barAt(b, vec4(196.0, 460.0, -158.0, 7.0), d, k); d = barAt(b, vec4(140.0, 460.0, -181.0, 12.0), d, k); d = barAt(b, vec4(84.0, 460.0, -212.0, 15.0), d, k); return barAt(b, vec4(8.0, 460.0, -247.0, 16.0), d, k);
  }
  float scalesAt(Facts F, float s){
    float k = asin(min(F.r, 0.9995)) / max(F.r, 1e-4) / 1.15; vec2 p = F.p * k; float row = floor(p.y / (s * 0.5));
    for (int j = -2; j < 2; j++) { float n = row + float(j), x = fract(p.x / s - 0.5 * mod(n, 2.0) + 0.5) - 0.5, d = length(vec2(x * s, p.y - n * s * 0.5)); if (d < s * 0.5) return min(min(abs(d - s * 0.475), abs(d - s * 0.335)), abs(d - s * 0.195)); }
    return 9.0;
  }
  /** A line of light: its thread and its breath. */
  float ray_(float d, float w){ return 1.0 - ss(w - 0.28, w + 0.28, abs(d)); }
  vec3 hourLight(float s){ vec3 d = mix(${c('#0a1238')}, ${c('#2a2a78')}, ss(-0.12, -0.02, s)); d = mix(d, ${c('#8f4a93')}, ss(-0.02, 0.06, s)); d = mix(d, ${c('#ef8078')}, ss(0.06, 0.14, s)); return mix(d, ${c('#ffc184')}, ss(0.14, 0.25, s)); }
  vec3 handAt(Facts F){
    float K = 279.0 * uDpr * uK / uLens.z, day = max(F.day, F.mid * 0.8), low = clamp(1.0 - day - F.night, 0.0, 1.0), ev = max(F.night, 0.62 * F.dusk * ss(0.13, 0.0, F.sg)); vec2 P = F.p * K; float near = clamp(0.42 * F.n0 + 0.35 * F.n1 + 0.23 * F.n2, 0.0, 1.0);
    float bowl = F.r * F.r, lies = mix(ss(0.90, 0.998, F.nh), 0.45 * ss(-0.2, 0.9, dot(P / 279.0, vec2(0.62, -0.78))), F.night);
    /* the glass, lit from under by the hour */
    vec3 sea = mix(mix(hourLight(F.sg) * mix(0.86, 0.66, bowl), mix(${c('#0f2f6b')}, ${c('#07163a')}, bowl), day), mix(${c('#070d26')}, ${c('#03050f')}, bowl), F.night); sea += mix(mix(${c('#ff9c5a')}, ${c('#5fa4ff')}, day), ${c('#2a3f8a')}, F.night) * (mix(0.10, 0.26, max(day, F.night)) * lies * lies + mix(0.05, 0.10, max(day, F.night)) * near * (1.0 - F.land)) * mix(1.0, 0.45, F.night);
    float sc = scalesAt(F, 18.0), show = (0.05 + 0.95 * lies) * (0.45 + 0.55 * vn2(F.p * 0.03 + 6.0)); vec3 thread = foilAt(0.66, F, 0.15 * vn2(P * 0.02)); sea = mix(sea, thread, ray_(sc, 0.14) * show * mix(0.62, 0.42, F.night)); sea += ${c('#ff9a45')} * exp(-sc * 1.1) * 0.07 * show;
    /* the panes: flat, one on another by height, warmer toward the light, cooler away from it; the snow a pane of milk glass */
    vec3 m = F.land > 0.002 ? massAt(F, 1.45) : vec3(0.0); float slope = length(m.yz), q = -dot(m.yz, F.az) / F.mpp * 46.0 + 0.018 * (vn2(F.p * 0.6) - 0.5), a1 = ss(-0.125, -0.095, q), a2 = ss(0.080, 0.110, q), h1_ = ss(180.0, 220.0, m.x), h2_ = ss(600.0, 660.0, m.x), h3_ = ss(1250.0, 1330.0, m.x), sn = ss(0.25, 0.55, F.snow) * F.own;
    vec3 pane = mix(mix(${c('#5a3a78')}, ${c('#1b4787')}, day), ${c('#0c1a40')}, F.night); pane = mix(pane, mix(mix(${c('#74457f')}, ${c('#2660a3')}, day), ${c('#122352')}, F.night), h1_); pane = mix(pane, mix(mix(${c('#96597f')}, ${c('#3b7bbb')}, day), ${c('#1a2f66')}, F.night), h2_); pane = mix(pane, mix(mix(${c('#b97b8a')}, ${c('#6aa3d2')}, day), ${c('#27407c')}, F.night), h3_);
    pane *= mix(mix(0.66, 1.0, a1), 1.0, 1.0 - h1_); pane = mix(pane, mix(mix(${c('#ffab72')}, ${c('#f4d793')}, day), ${c('#5f7fc6')}, F.night), a2 * (0.30 + 0.70 * h1_) * mix(mix(0.58, 0.62, day), 0.30, F.night)); vec3 milk = mix(mix(mix(${c('#8f8fd0')}, ${c('#ffdcc6')}, a2), mix(${c('#8fb2e2')}, ${c('#fbf6ea')}, ss(-0.06, -0.02, q)), day), mix(${c('#39558f')}, ${c('#7f9ed6')}, ss(-0.05, 0.03, q)), F.night); pane = mix(pane, milk, sn * 0.90);
    float l1 = 1.0 - ss(0.12, 0.60, abs(m.x - 200.0) / max(slope, 14.0)), l2 = 1.0 - ss(0.14, 0.64, abs(m.x - 630.0) / max(slope, 24.0)), l3 = 1.0 - ss(0.14, 0.66, abs(m.x - 1290.0) / max(slope, 40.0)); pane = mix(pane, foilAt(0.60 + 0.20 * a2, F, 0.0) * mix(1.0, 0.72, F.night), max(max(l1 * 0.50, l2 * 0.72), l3 * 0.88));
    /* the neighbours: hardly glass at all, a little foil dust on the dark */
    vec3 other = sea * 0.55 + mix(hourLight(F.sg) * 0.16, ${c('#122a55')} * 0.55, day) * (1.0 - F.night); vec2 du = vec2(0.0); if (F.own < 0.999 && F.land > 0.002) du = flakesAt(P, 1.7, 0.07 + 0.15 * ss(0.0, 0.3, q), 0.34, 5.0); other = mix(other, foilAt(0.24 + 0.50 * du.y, F, 0.4 * du.y), du.x * 0.70);
    vec3 col = mix(sea, mix(other, pane, F.own), F.land);
    /* the shore: gold light */
    float turn = vn2(F.p * 0.045 + 3.0), own = mix(0.30, 1.0, F.own) * mix(0.5, 1.0, ss(0.03, 0.16, F.n1)); vec3 gl = mix(${c('#ff8a2e')}, ${c('#ffb35a')}, turn); col += gl * (0.50 * exp(-abs(F.sd) / 1.3) + 0.12 * near * (1.0 - F.land)) * own * mix(0.62, 1.0, F.night); col = mix(col, foilAt(0.80 + 0.2 * turn, F, 0.2 * turn), (1.0 - ss(0.20, 0.62, abs(F.sd))) * own * 0.95);
    /* the towns: amber, points in their own glow */
    col += ${c('#ff8a2a')} * pow(clamp(F.glow, 0.0, 1.0), 0.8) * ev * mix(0.18, 0.46, F.land); if (ev > 0.004 && F.land > 0.002) { vec2 lf = leafTowns(F, 1.05); col = mix(col, mix(${c('#ffb14a')}, ${c('#fff3d6')}, lf.y), lf.x * ev); }
    col = snowOver(fujiOver(col, F, mix(mix(${c('#a8485a')}, ${c('#2a66b0')}, day), ${c('#152c62')}, F.night), mix(mix(${c('#e08a6a')}, ${c('#5d95cc')}, day), ${c('#24407c')}, F.night), mix(mix(${c('#ffe0cc')}, ${c('#eef4ff')}, day), ${c('#a9bfe6')}, F.night), foilAt(0.72, F, 0.1)), F, mix(${c('#ffffff')}, ${c('#a9bfe6')}, F.night), 0.26);
    col *= 1.0 - 0.40 * ss(0.66, 1.0, F.r);
    /* clouds of foil: two threads of light and the dust between them */
    if (F.r > 0.66 || uPart > 0.5) {   // (nowhere else is there any)
    float d = bandsAt(P) / K, inside = 1.0 - ss(-0.4, 0.4, d), rim = ss(0.70, 0.98, F.r); vec2 cd = flakesAt(P + 0.4, 1.45, 0.06 + 0.50 * rim * rim, 0.38, 31.0), ce = flakesAt(P + 2.1, 3.3, 0.05 + 0.24 * rim, 0.40, 53.0), out_ = flakesAt(P + 0.9, 2.6, 0.30 * exp(-max(d, 0.0) / 9.0) * step(0.0, d) * ss(0.70, 0.94, F.r), 0.32, 71.0);
    if (ce.x > cd.x) cd = ce; col = mix(col, mix(col * 0.60, ${c('#4a2a10')}, rim * 0.62), inside); col = mix(col, foilAt(0.34 + 0.66 * cd.y, F, 0.30 * cd.y), cd.x * inside * mix(1.0, 0.8, F.night)); col = mix(col, foilAt(0.30 + 0.66 * out_.y, F, 0.35 * out_.y), out_.x);
    col += ${c('#ff8f36')} * exp(-abs(d + 0.3) / 1.6) * 0.34; col = mix(col, foilAt(0.90, F, 0.05), (1.0 - ss(0.16, 0.60, abs(d + 0.3))) * 0.95); col = mix(col, foilAt(0.66, F, 0.12), (1.0 - ss(0.10, 0.46, abs(d + 3.4))) * 0.50 * step(K, 1.12));
    }
    return max(col, 0.0) * (1.0 + 0.035 * grainOf(F.p));
  }
`;

const T4 = CONTOURS + `
  float hair(float d, float w){ float aa = 0.55 / (uDpr * uK); return 1.0 - ss(w - aa, w + aa, abs(d)); }
  float padAt(vec2 p){ float s = 0.0; for (int j = 0; j < 2; j++) { vec2 q = p / 74.0 + float(j) * vec2(0.5, 0.43), i = floor(q), o = i + 0.5 + 0.34 * (vec2(h2(i + 1.3), h2(i + 4.1)) - 0.5), e = q - o; float d = length(e); s += (vn2(vec2(d * 30.0 + h2(i) * 50.0, atan(e.y, e.x) * 1.4 + 9.0)) - 0.5) * (1.0 - ss(0.26, 0.60, d)); } return s; }
  vec3 handAt(Facts F){
    float K = 279.0 * uDpr * uK / uLens.z, day = max(F.day, F.mid * 0.7), ev = max(F.night, 0.60 * F.dusk * ss(0.13, 0.0, F.sg)); vec2 P = F.p * K; float near = clamp(0.42 * F.n0 + 0.35 * F.n1 + 0.23 * F.n2, 0.0, 1.0);
    /* the one blue, in more or less water: x 0 the paper, 1 the full strength */
    float x = mix(mix(1.02 - 1.05 * ss(-0.10, 0.27, F.sg), 0.50 + 0.26 * ss(-0.5, 1.0, P.y / 279.0) + 0.10 * F.r * F.r, day), 1.0, F.night); x += 0.10 * (vn2(F.p * 0.035 + 2.0) - 0.5) + 0.065 * padAt(P) * mix(1.0, 0.5, F.night) - 0.10 * ss(0.05, 0.6, near) * (1.0 - F.land) * (1.0 - F.night); x = clamp(x, 0.17, 1.0);
    vec3 blue = mix(${c('#8fb4d2')}, ${c('#3f78b4')}, ss(0.0, 0.34, x)); blue = mix(blue, ${c('#17508f')}, ss(0.28, 0.62, x)); blue = mix(blue, ${c('#0c2f63')}, ss(0.58, 0.90, x)); blue = mix(blue, ${c('#081d42')}, ss(0.86, 1.0, x)); blue = mix(blue, ${c('#050f26')}, F.night * 0.72); vec3 white = mix(mix(${c('#fff6ec')}, ${c('#f3f8fc')}, day), ${c('#b9cfe6')}, F.night), col = blue;
    /* the graticule, five degrees, and a cross where two lines meet */
    vec2 ga = abs(fract(F.ll / 5.0 + 0.5) - 0.5) * 5.0 * vec2(F.cl, 1.0) * 111320.0 / F.mpp; col = mix(col, white, max(hair(ga.x, 0.10), hair(ga.y, 0.10)) * 0.20 * (1.0 - F.land * 0.6)); col = mix(col, white, max(hair(ga.x, 0.16) * step(ga.y, 3.2), hair(ga.y, 0.16) * step(ga.x, 3.2)) * 0.75 * (1.0 - F.land));
    /* the sea by the shore, lined as on a harbour chart: each line fainter than the one before; and its floor, dotted */
    float ns = 0.5 * (F.n0 + F.n1), ln = 0.0; ln = max(ln, 0.95 * (1.0 - ss(0.30, 0.95, abs(ns - 0.33) / 0.026))); ln = max(ln, 0.72 * (1.0 - ss(0.30, 0.95, abs(ns - 0.235) / 0.020))); ln = max(ln, 0.52 * (1.0 - ss(0.30, 0.95, abs(ns - 0.160) / 0.015))); ln = max(ln, 0.36 * (1.0 - ss(0.30, 0.95, abs(ns - 0.105) / 0.011))); ln = max(ln, 0.24 * (1.0 - ss(0.30, 0.95, abs(ns - 0.064) / 0.008))); col = mix(col, white, ln * (1.0 - F.land) * mix(0.30, 0.62, F.own));
    float zs = abs(fract(F.z / 2000.0 - 0.5) - 0.5) * 2000.0 / max(fwidth(F.z) * uDpr * uK, 60.0); col = mix(col, white, (1.0 - ss(0.10, 0.60, zs)) * step(0.45, fract((F.p.x + F.p.y) / 5.0)) * ss(500.0, 1800.0, F.z) * 0.20 * (1.0 - F.land));
    /* the land: contour lines, every fifth one heavier, and a hatch laid where the slopes take the light; under snow the sheet is white and the lines are blue */
    vec3 m = F.land > 0.002 ? massAt(F, 1.05) : vec3(0.0); float every = K > 1.12 ? 400.0 : 200.0, slope = length(m.yz), q = -(dot(F.g, F.az) * 22.0 + dot(F.gf, F.az) * 2.5), thin = contourAt(m.x, slope, every, 0.13), index = contourAt(m.x, slope, every * 5.0, 0.30);
    float hatch = 1.0 - ss(0.16, 0.34, abs(fract((F.p.x + F.p.y) / 2.3) - 0.5)), cross_ = 1.0 - ss(0.14, 0.32, abs(fract((F.p.x - F.p.y) / 2.3) - 0.5)), lit = ss(0.05, 0.13, q), more = ss(0.30, 0.42, q), sn = ss(0.28, 0.52, F.snow) * F.own;
    vec3 ground = mix(blue, white, 0.10 + 0.05 * ss(200.0, 1500.0, m.x)), l1 = mix(ground, white, max(max(thin * 0.62, index * 0.95), max(hatch * lit, cross_ * more) * 0.74)), l2 = mix(white, blue, max(max(thin * 0.55, index * 0.85), max(hatch * ss(-0.05, -0.13, q), cross_ * ss(-0.30, -0.42, q)) * 0.62)); vec3 land = mix(l1, l2, sn * mix(1.0, 0.80, F.night));
    col = mix(col, mix(mix(blue, white, 0.035 + 0.05 * lit * (1.0 - F.night)), land, F.own), F.land);
    col = mix(col, white, hair(F.sd, mix(0.16, 0.42, F.own)) * mix(0.42, 1.0, F.own));
    /* the towns by night: the paper left bare, in points as many as there is light */
    vec2 cell = fract(F.p / 2.2) - 0.5; float want = clamp(F.lamp * 0.95 + F.glow * 0.55 - 0.03, 0.0, 1.0); col = mix(col, white, 0.20 * clamp(F.glow, 0.0, 0.8) * ev * F.land); col = mix(col, ${c('#ffffff')}, (1.0 - ss(-0.10, 0.12, length(cell) - 0.46 * pow(want, 0.42))) * ss(0.0, 0.03, want) * mix(0.45, 1.0, ss(0.02, 0.3, want)) * F.land * ev * mix(0.45, 1.0, F.own));
    col = snowOver(fujiOver(col, F, mix(blue, white, 0.16), mix(blue, white, 0.30), white, white), F, white, 0.22); col *= 1.0 - 0.30 * ss(0.72, 1.0, F.r) * (1.0 - 0.5 * day);
    return col * (1.0 + 0.10 * grainOf(F.p));
  }
`;

const OF = (train, flight, ship, lamp, rail) => [train, flight, ship, lamp, rail];
const FUJI_M = [{ name: '3776 m', lat: 35.361, lon: 138.727, side: 'r', place: [24, 64], figure: true }];
export const ROUND2 = {
  f1: {
    glsl: F1, rails: { colour: OF([[1, 0.98, 0.94], [1, 0.90, 0.70]], [[0.90, 0.96, 1], [0.90, 0.96, 1]], [[0.86, 0.94, 0.98], [1, 0.74, 0.42]], [[0.72, 1, 0.92], [0.72, 1, 0.92]], [[0.33, 0.07, 0.04], [0.50, 0.30, 0.09]]), rail: [0.80, 0.55] },
    slips: { part: 170, marks: ['#8f3a24', '#f7ead0'], small: [['#fff8e8', '#12304f'], ['#251a40', '#fbe3c8'], ['#cddaec', '#08122a']], paper: [['#f3e8cd', '#1d2c44'], ['#f8dcbb', '#2a2348'], ['#a9b8cf', '#0b1530']], tokyo: [['#bf3b2b', '#fff6e4'], ['#bd3d29', '#fff3e2'], ['#a93a30', '#f0e6d6']], frame: '1px solid rgba(178, 134, 52, .95)', shadow: 'none' },
  },
  f2: {
    glsl: F2, rails: { colour: OF([[1, 0.98, 0.94], [1, 0.90, 0.70]], [[0.90, 0.96, 1], [0.95, 0.92, 0.80]], [[0.86, 0.94, 0.98], [1, 0.74, 0.42]], [[0.72, 1, 0.92], [0.72, 1, 0.92]], [[0.33, 0.07, 0.04], [0.50, 0.30, 0.09]]), rail: [0.80, 0.55] },
    slips: { part: 190, marks: ['#a8761f', '#f7ead0'], letters: [['#f4dfa8', '#0d2548'], ['#ffeed6', '#1d0f2c'], ['#d8b46a', '#04060c']], paper: [['#dcc794', '#17131c'], ['#e6c39a', '#1a1218'], ['#0d1018', '#d8b46a']], tokyo: [['#b8322a', '#f8e6b4'], ['#ad3224', '#ffe8bb'], ['#8c2f28', '#ecd08a']], frame: '1px solid rgba(150, 112, 48, .75)', shadow: 'none' },
  },
  t1: {
    glsl: T1, rails: { colour: OF([[1, 1, 1], [1, 0.94, 0.86]], [[0.92, 0.96, 1], [0.92, 0.96, 1]], [[0.86, 0.92, 0.96], [0.86, 0.92, 0.96]], [[0.80, 0.92, 1], [0.80, 0.92, 1]], [[0.80, 0.86, 0.92], [0.34, 0.38, 0.43]]), rail: [0.42, 0.55], thick: [0.62, 0.55, 0.5, 0, 0.30], glow: [[0.75, 0.95], [0.75, 0.85], [0.65, 0.8], [0.7, 0.75], [0, 0]] },
    slips: { plain: true, seal: false, figures: FUJI_M, marks: ['#6d757d', '#f2f5f7'], face: { family: 'var(--font-display)', size: '11.5px', near: '10px', track: '0.02em', weight: '500', small: true }, paper: [['#e9eef2', '#07090b'], ['#dcd8d3', '#07090b'], ['#b4bcc3', '#050709']], tokyo: [['#ff9a3c', '#07090b'], ['#ff9a3c', '#07090b'], ['#ff9a3c', '#050709']], frame: 'none', shadow: 'none' },
  },
  t2: {
    glsl: T2, rails: { colour: OF([[1, 1, 1], [1, 0.93, 0.98]], [[0.70, 0.96, 1], [0.70, 0.96, 1]], [[0.86, 0.94, 0.98], [1, 0.50, 0.80]], [[0.40, 1, 0.95], [0.40, 1, 0.95]], [[0.30, 0.90, 1], [0.95, 0.62, 0.92]]), thick: [0.8, 0.6, 0.5, 0, 0.50], glow: [[1.1, 1.7], [1.0, 1.2], [0.8, 1.05], [0.95, 1.1], [1.5, 1.9]], rail: [0.85, 0.95], trail: [0.9, 0.9], aura: [0.30, 0.42] },
    slips: { plain: true, seal: 'tube', marks: ['#b04cff', '#e8fdff'], glow: '0 0 3px INK, 0 0 9px INK', sealCss: { filter: 'drop-shadow(0 0 2px var(--seal)) drop-shadow(0 0 6px var(--seal))' }, paper: [['#c9fbff', '#04030a'], ['#c4f4ff', '#07040f'], ['#a5f3ff', '#04030a']], tokyo: [['#ff8fcb', '#04030a'], ['#ff86c8', '#07040f'], ['#ff7cc4', '#04030a']], stamp: [['#ff3fa4', '#ffd9ee'], ['#ff3fa4', '#ffd9ee'], ['#ff2f9e', '#ffd9ee']], frame: 'none', shadow: 'none' },
  },
  t3: {
    glsl: T3, rails: { colour: OF([[1, 0.97, 0.88], [1, 0.88, 0.62]], [[0.90, 0.95, 1], [0.90, 0.95, 1]], [[0.90, 0.92, 1], [1, 0.74, 0.42]], [[0.72, 1, 0.92], [0.72, 1, 0.92]], [[1, 0.62, 0.24], [0.95, 0.48, 0.14]]), rail: [0.80, 0.75], aura: [0.10, 0.22], glow: [[0.95, 1.4], [0.95, 1.1], [0.8, 1.05], [0.9, 0.95], [1.1, 1.4]] },
    slips: { plain: true, seal: 'tube', part: 170, marks: ['#c98a3c', '#fff0cf'], glow: '0 0 8px rgba(255, 170, 70, .55)', sealCss: { filter: 'drop-shadow(0 0 3px var(--seal))' }, paper: [['#ffe9b8', '#07102c'], ['#fff3dc', '#1a0b26'], ['#f0cf88', '#03050f']], tokyo: [['#fff0cf', '#07102c'], ['#fff0d6', '#1c0f2e'], ['#ffe9bd', '#03050f']], stamp: [['#ff5a3c', '#ffe3c2'], ['#ff6a48', '#ffe3c2'], ['#ff5a3c', '#ffdfb8']], frame: 'none', shadow: 'none' },
  },
  t4: {
    glsl: T4, rails: { colour: OF([[1, 1, 1], [1, 1, 1]], [[1, 1, 1], [0.90, 0.95, 1]], [[1, 1, 1], [0.90, 0.95, 1]], [[1, 1, 1], [0.90, 0.95, 1]], [[1, 1, 1], [0.72, 0.82, 0.92]]), rail: [1.0, 0.85], thick: [0.62, 0.55, 0.5, 0, 0.62], dash: true },
    slips: { plain: true, seal: 'stamp', figures: FUJI_M, marks: ['#c9dcee', '#ffffff'], paper: [['#ffffff', '#12407c'], ['#fffaf2', '#173766'], ['#d5e3f2', '#050f26']], tokyo: [['#ffffff', '#12407c'], ['#fffaf2', '#173766'], ['#ffffff', '#050f26']], stamp: [['#d23c2c', '#fff6ec'], ['#d8452f', '#fff2e4'], ['#b83a2e', '#f2e8dc']], frame: 'none', shadow: 'none' },
  },
};
